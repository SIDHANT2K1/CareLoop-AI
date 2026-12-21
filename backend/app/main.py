"""CareLoop AI — FastAPI Application & Clinical Workflow Endpoints."""

from __future__ import annotations

import logging
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, Response, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware

from .auth import (
    AuthenticatedPrincipal,
    get_current_principal,
    hash_password,
    issue_session_token,
    require_doctor,
    require_patient_owner,
    verify_google_id_token,
    verify_password,
)
from .config import Settings, get_settings
from .repository import get_repository
from .schemas import (
    GeminiKeyUpdateRequest,
    GoogleClientConfigUpdateRequest,
    GoogleSSOLoginRequest,
    LoginRequest,
    MedicationCheckRequest,
    OAuthTokenUpdateRequest,
    PasswordLoginRequest,
    PasswordRegisterRequest,
    PatientCalendarSyncRequest,
    PatientCheckInRequest,
    SoapUpdateRequest,
    VerifyEpisodeRequest,
)
from .seed import seed_demo_data
from .services.llm_service import LLMService, get_llm_service
from .services.storage_service import StorageService, get_storage_service
from .services.workspace_service import WorkspaceService, get_workspace_service

logging.basicConfig(
    level=logging.INFO,
    format='{"severity":"%(levelname)s","logger":"%(name)s","message":"%(message)s"}',
)
logger = logging.getLogger("careloop.api")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    repo = get_repository()
    settings = get_settings()
    if settings.seed_demo_data:
        seed_demo_data(repo)
    logger.info(
        "CareLoop AI initialized (backend=%s, seed_demo_data=%s)",
        settings.data_backend,
        settings.seed_demo_data,
    )
    yield


app = FastAPI(
    title="CareLoop AI API",
    version="1.0.0",
    description="Connected Clinical Triage & Post-Discharge Recovery Companion",
    lifespan=lifespan,
)

_settings = get_settings()
_runtime_google_client_id: str = _settings.google_oauth_client_id

app.add_middleware(
    CORSMiddleware,
    allow_origins=_settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_gis_security_headers(request: Request, call_next):
    """Set COOP header required for Google Identity Services popup credential exchange."""
    response = await call_next(request)
    response.headers["Cross-Origin-Opener-Policy"] = "same-origin-allow-popups"
    return response


def _set_auth_cookie(response: Response, token: str, settings: Settings) -> None:
    response.set_cookie(
        key="careloop_session",
        value=token,
        httponly=True,
        samesite="lax",
        secure=(settings.app_env == "production"),
        max_age=86400,
    )


@app.get("/healthz")
def healthcheck() -> dict[str, str]:
    return {"status": "ok", "service": "careloop-ai-api"}


@app.get("/api/v1/system/status")
def system_status(
    settings: Settings = Depends(get_settings),
    llm: LLMService = Depends(get_llm_service),
    workspace: WorkspaceService = Depends(get_workspace_service),
) -> dict[str, Any]:
    return {
        "service": "careloop-ai-api",
        "data_backend": settings.data_backend,
        "storage_backend": settings.storage_backend,
        "gemini_model": llm.model,
        "gemini_live": llm.is_live,
        "workspace": workspace.status(),
        "demo_auth_enabled": settings.allow_demo_auth,
    }


# ============================================================================
# Role-Isolated Profile Login / Logout Endpoints
# ============================================================================


@app.get("/api/v1/auth/profiles")
def list_login_profiles(repo: Any = Depends(get_repository)) -> dict[str, Any]:
    """List available Doctor and Patient profiles for role-isolated sign-in."""
    doctors = repo.list_doctors()
    patients = repo.list_patients()
    episodes_by_patient: dict[str, str] = {}
    for ep in repo.list_episodes():
        episodes_by_patient.setdefault(ep["patient_id"], ep["id"])

    return {
        "doctors": [
            {
                "profile_id": d["id"],
                "role": "DOCTOR",
                "full_name": d["full_name"],
                "subtitle": f"{d['specialty']} • {d['clinic_name']}",
                "email": "dr.sharma@careloop.clinic",
            }
            for d in doctors
        ],
        "patients": [
            {
                "profile_id": p["id"],
                "role": "PATIENT",
                "full_name": p["full_name"],
                "subtitle": f"{(p.get('chronic_profile') or {}).get('age_sex', '')} • {p['phone_or_email']}",
                "email": p["phone_or_email"],
                "episode_id": episodes_by_patient.get(p["id"], ""),
            }
            for p in patients
        ],
    }


def _issue_user_session_payload(
    *,
    role: str,
    user_id: str,
    email: str,
    repo: Any,
    response: Response,
    settings: Settings,
) -> dict[str, Any]:
    if role == "DOCTOR":
        doc = repo.get_doctor(user_id)
        if not doc:
            raise HTTPException(status_code=404, detail="Doctor profile not found.")
        token = issue_session_token(
            uid=doc["id"], role="DOCTOR", email=email, display_name=doc["full_name"]
        )
        _set_auth_cookie(response, token, settings)
        return {
            "token": token,
            "user": {
                "uid": doc["id"],
                "role": "DOCTOR",
                "full_name": doc["full_name"],
                "email": email,
                "clinic_name": doc["clinic_name"],
            },
        }

    pat = repo.get_patient(user_id)
    if not pat:
        raise HTTPException(status_code=404, detail="Patient profile not found.")
    patient_episodes = [e for e in repo.list_episodes() if e["patient_id"] == pat["id"]]
    ep_id = patient_episodes[0]["id"] if patient_episodes else ""
    token = issue_session_token(
        uid=pat["id"],
        role="PATIENT",
        email=pat["phone_or_email"],
        display_name=pat["full_name"],
    )
    _set_auth_cookie(response, token, settings)
    return {
        "token": token,
        "user": {
            "uid": pat["id"],
            "role": "PATIENT",
            "full_name": pat["full_name"],
            "email": pat["phone_or_email"],
            "episode_id": ep_id,
            "preferred_lang": pat.get("preferred_lang", "en"),
        },
    }


@app.post("/api/v1/auth/login")
def login_to_profile(
    body: LoginRequest,
    response: Response,
    repo: Any = Depends(get_repository),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    """Authenticate strictly into a DOCTOR or PATIENT profile; cross-role spoofing is rejected."""
    if body.role == "DOCTOR":
        return _issue_user_session_payload(
            role="DOCTOR",
            user_id=body.profile_id,
            email=body.email or "dr.sharma@careloop.clinic",
            repo=repo,
            response=response,
            settings=settings,
        )
    pat = repo.get_patient(body.profile_id)
    if not pat:
        raise HTTPException(status_code=404, detail="Patient profile not found.")
    return _issue_user_session_payload(
        role="PATIENT",
        user_id=pat["id"],
        email=pat["phone_or_email"],
        repo=repo,
        response=response,
        settings=settings,
    )


@app.post("/api/v1/auth/register", status_code=status.HTTP_201_CREATED)
def register_with_password(
    body: PasswordRegisterRequest,
    response: Response,
    repo: Any = Depends(get_repository),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    """
    Create a role-isolated Doctor or Patient account using salted PBKDF2-HMAC-SHA256
    password hashing (zero plaintext or hardcoded passwords).
    """
    norm_id = body.identifier.strip().lower()
    existing_acc = repo.get_auth_account(norm_id)
    if existing_acc and existing_acc.get("password_hash"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this username/email already exists. Please sign in instead.",
        )
    if existing_acc and existing_acc["role"] != body.role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"This email/username is already registered as a {existing_acc['role']} profile.",
        )

    pw_hash = hash_password(body.password)

    if body.role == "DOCTOR":
        # Reuse existing doctor if name matches, otherwise create new doctor profile
        matched_doc = next(
            (d for d in repo.list_doctors() if d["full_name"].lower() == body.full_name.strip().lower()),
            None,
        )
        doc_record = matched_doc or repo.upsert_doctor(
            {
                "id": f"doc-{uuid.uuid4().hex[:8]}",
                "full_name": body.full_name.strip(),
                "specialty": body.specialty.strip(),
                "clinic_name": body.clinic_name.strip(),
            }
        )
        repo.upsert_auth_account(
            {
                "identifier": norm_id,
                "user_id": doc_record["id"],
                "role": "DOCTOR",
                "password_hash": pw_hash,
                "auth_provider": "BOTH" if existing_acc else "PASSWORD",
            }
        )
        return _issue_user_session_payload(
            role="DOCTOR",
            user_id=doc_record["id"],
            email=norm_id,
            repo=repo,
            response=response,
            settings=settings,
        )

    # PATIENT registration: link to existing patient if phone_or_email matches, else create new patient
    matched_pat = next(
        (p for p in repo.list_patients() if p["phone_or_email"].lower() == norm_id),
        None,
    )
    pat_id = matched_pat["id"] if matched_pat else f"pat-{uuid.uuid4().hex[:8]}"
    pat_record = repo.upsert_patient(
        {
            "id": pat_id,
            "full_name": body.full_name.strip(),
            "preferred_lang": body.preferred_lang.strip().lower(),
            "phone_or_email": norm_id,
            "chronic_profile": (matched_pat or {}).get(
                "chronic_profile",
                {
                    "age_sex": body.age_sex.strip() or "Adult",
                    "uhid": f"CL-2026-{pat_id[-4:].upper()}",
                    "visit_slot": datetime.now(_IST_TZ).strftime("%d %b • %I:%M %p"),
                    "room_group": "VISIT_ROOM",
                    "wait_minutes": 1,
                    "conditions": [],
                },
            ),
        }
    )
    repo.upsert_auth_account(
        {
            "identifier": norm_id,
            "user_id": pat_record["id"],
            "role": "PATIENT",
            "password_hash": pw_hash,
            "auth_provider": "BOTH" if existing_acc else "PASSWORD",
        }
    )
    return _issue_user_session_payload(
        role="PATIENT",
        user_id=pat_record["id"],
        email=norm_id,
        repo=repo,
        response=response,
        settings=settings,
    )


@app.post("/api/v1/auth/password-login")
def login_with_password(
    body: PasswordLoginRequest,
    response: Response,
    repo: Any = Depends(get_repository),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    """Authenticate Doctor or Patient using Username/Email + Password with strict role isolation."""
    norm_id = body.identifier.strip().lower()
    acc = repo.get_auth_account(norm_id)
    if not acc or not verify_password(body.password, acc.get("password_hash")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username/email or password.",
        )
    if acc["role"] != body.role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Role isolation error: this account belongs to a {acc['role']} profile and cannot sign into the {body.role} portal.",
        )
    return _issue_user_session_payload(
        role=acc["role"],
        user_id=acc["user_id"],
        email=norm_id,
        repo=repo,
        response=response,
        settings=settings,
    )


@app.get("/api/v1/auth/google-config")
def get_google_sso_config() -> dict[str, Any]:
    """Return public Google OAuth 2.0 Web Client ID for Google Identity Services SDK."""
    active_cid = (_runtime_google_client_id or _settings.google_oauth_client_id).strip()
    return {
        "enabled": bool(active_cid),
        "client_id": active_cid,
    }


@app.post("/api/v1/auth/google-config")
def set_runtime_google_sso_config(body: GoogleClientConfigUpdateRequest) -> dict[str, Any]:
    """Configure Google OAuth 2.0 Web Client ID in runtime memory (never hardcoded in source)."""
    global _runtime_google_client_id
    _runtime_google_client_id = body.client_id.strip()
    return {"enabled": True, "client_id": _runtime_google_client_id}


@app.post("/api/v1/auth/google")
def login_with_google_sso(
    body: GoogleSSOLoginRequest,
    response: Response,
    repo: Any = Depends(get_repository),
    settings: Settings = Depends(get_settings),
    workspace: WorkspaceService = Depends(get_workspace_service),
) -> dict[str, Any]:
    """
    Backend-For-Frontend (BFF) Sign In With Google endpoint:
    Cryptographically verifies Google Identity Services JWT against Google JWKs,
    enforces Doctor vs. Patient role isolation, and issues an HttpOnly session cookie.
    """
    active_cid = (body.client_id or _runtime_google_client_id or settings.google_oauth_client_id).strip()
    if body.client_id:
        workspace.update_runtime_oauth(access_token="", client_id=body.client_id)

    claims = verify_google_id_token(
        id_token_str=body.credential,
        expected_client_id=active_cid,
        expected_nonce=body.nonce,
    )
    email = str(claims.get("email", "")).strip().lower()
    display_name = str(claims.get("name") or email.split("@")[0]).strip()
    if not email:
        raise HTTPException(status_code=400, detail="Google token did not include an email claim.")

    existing_acc = repo.get_auth_account(email)
    if existing_acc and existing_acc["role"] != body.role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Role isolation error: {email} is already bound to a {existing_acc['role']} profile.",
        )

    if body.role == "DOCTOR":
        user_id = existing_acc["user_id"] if existing_acc else f"doc-g-{uuid.uuid4().hex[:8]}"
        if not repo.get_doctor(user_id):
            repo.upsert_doctor(
                {
                    "id": user_id,
                    "full_name": display_name if display_name.lower().startswith("dr") else f"Dr. {display_name}",
                    "specialty": "Internal Medicine",
                    "clinic_name": "CareLoop Multispecialty OPD",
                }
            )
    else:
        matched_pat = next(
            (p for p in repo.list_patients() if p["phone_or_email"].lower() == email),
            None,
        )
        user_id = (
            existing_acc["user_id"]
            if existing_acc
            else (matched_pat["id"] if matched_pat else f"pat-g-{uuid.uuid4().hex[:8]}")
        )
        if not repo.get_patient(user_id):
            repo.upsert_patient(
                {
                    "id": user_id,
                    "full_name": display_name,
                    "preferred_lang": "en",
                    "phone_or_email": email,
                    "chronic_profile": {
                        "age_sex": "Adult",
                        "uhid": f"CL-2026-{user_id[-4:].upper()}",
                        "visit_slot": datetime.now(_IST_TZ).strftime("%d %b • %I:%M %p"),
                        "room_group": "VISIT_ROOM",
                        "wait_minutes": 1,
                        "conditions": [],
                    },
                }
            )

    repo.upsert_auth_account(
        {
            "identifier": email,
            "user_id": user_id,
            "role": body.role,
            "auth_provider": "BOTH" if (existing_acc and existing_acc.get("password_hash")) else "GOOGLE",
        }
    )
    return _issue_user_session_payload(
        role=body.role,
        user_id=user_id,
        email=email,
        repo=repo,
        response=response,
        settings=settings,
    )


@app.post("/api/v1/auth/logout")
def logout_session(response: Response) -> dict[str, str]:
    """Clear HttpOnly session cookie on explicit user logout."""
    response.delete_cookie("careloop_session")
    return {"status": "logged_out"}


@app.get("/api/v1/auth/me")
def get_authenticated_me(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
) -> dict[str, Any]:
    return {
        "uid": principal.uid,
        "role": principal.role,
        "email": principal.email,
        "display_name": principal.display_name,
        "auth_source": principal.auth_source,
    }


@app.get("/api/v1/doctors")
def list_available_doctors(
    repo: Any = Depends(get_repository),
) -> dict[str, Any]:
    """Return all clinic doctors so patients can select which doctor they want to visit."""
    docs = repo.list_doctors()
    return {"count": len(docs), "doctors": docs}


def _resolve_patient_episodes(
    repo: Any, patient_id: str
) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    """
    Return (latest_verified_episode, latest_pending_episode) for a patient.
    Ensures the last verified CareLoop plan stays active even when a new visit intake is in progress,
    while keeping My CareLoop & Meal/Check locked for first-time patients with no prior verified plan.
    """
    patient_eps = [e for e in repo.list_episodes() if e["patient_id"] == patient_id]
    verified_eps: list[dict[str, Any]] = []
    pending_eps: list[dict[str, Any]] = []
    for ep in patient_eps:
        soap = repo.get_soap_note(ep["id"])
        if ep["status"] in ("ACTIVE_RECOVERY", "DOCTOR_VERIFIED") and bool(
            soap and soap.get("is_doctor_verified")
        ):
            verified_eps.append(ep)
        else:
            pending_eps.append(ep)

    verified_eps.sort(
        key=lambda e: (
            1 if e["status"] == "ACTIVE_RECOVERY" else 0,
            e.get("verified_at") or e.get("created_at") or "",
        ),
        reverse=True,
    )
    pending_eps.sort(key=lambda e: e.get("created_at") or "", reverse=True)
    return (
        verified_eps[0] if verified_eps else None,
        pending_eps[0] if pending_eps else None,
    )


_IST_TZ = timezone(timedelta(hours=5, minutes=30))


def _ist_today_str() -> str:
    return datetime.now(_IST_TZ).strftime("%Y-%m-%d")


def _expand_expected_med_slots(prescriptions: list[dict[str, Any]]) -> list[dict[str, str]]:
    items: list[dict[str, str]] = []
    for rx in prescriptions:
        if not rx.get("is_verified"):
            continue
        for m in rx.get("digitized_items") or []:
            name = str(m.get("medicine_name") or "").strip()
            dose = str(m.get("dose") or "").strip()
            freq = str(m.get("frequency") or "").upper()
            if not name:
                continue
            if "BD" in freq:
                slots = ["MORNING", "NIGHT"]
            elif "TDS" in freq:
                slots = ["MORNING", "AFTERNOON", "NIGHT"]
            elif "HS" in freq or "NIGHT" in freq:
                slots = ["NIGHT"]
            else:
                slots = ["MORNING"]
            for slot in slots:
                items.append({"medicine_name": name, "dose": dose, "slot": slot})
    return items


def _flush_eod_medication_logs(
    repo: Any,
    episode: dict[str, Any],
    force_date: str | None = None,
) -> dict[str, Any]:
    """
    Keep Daily Medication Timeline scoped to today's IST date (auto-resetting at midnight)
    and automatically write one end-of-day summary entry per completed day into
    recovery_logs with per-medication Taken/Missed status.
    """
    ep_id = episode["id"]
    today_ist = _ist_today_str()
    diet_rules = dict(episode.get("diet_rules") or {})
    by_date: dict[str, dict[str, bool]] = {
        str(k): dict(v or {})
        for k, v in (diet_rules.get("medication_checks_by_date") or {}).items()
    }
    legacy_checks = dict(diet_rules.get("medication_checks") or {})
    if legacy_checks and today_ist not in by_date:
        by_date[today_ist] = legacy_checks

    logged_dates = set(diet_rules.get("medication_eod_logged_dates") or [])
    dates_to_flush = sorted(d for d in by_date.keys() if d < today_ist and d not in logged_dates)
    if force_date and force_date not in dates_to_flush:
        dates_to_flush.append(force_date)

    changed = False
    if dates_to_flush:
        expected = _expand_expected_med_slots(repo.list_prescriptions(ep_id))
        for d_str in dates_to_flush:
            day_checks = by_date.get(d_str, {})
            lines: list[str] = []
            taken_count = 0
            for item in expected:
                key = f"{item['medicine_name']}|{item['slot']}"
                taken = bool(day_checks.get(key))
                if taken:
                    taken_count += 1
                marker = "✓ Taken" if taken else "✗ Missed"
                lines.append(f"{marker} — {item['medicine_name']} {item['dose']} ({item['slot']})")
            total = len(expected)
            verdict = "GREEN" if (total > 0 and taken_count == total) else ("AMBER" if taken_count > 0 else "RED")
            feedback = (
                f"End-of-Day Medication Summary ({d_str}): {taken_count} / {total} doses taken.\n"
                + ("\n".join(lines) if lines else "No verified medications scheduled.")
            )
            repo.add_recovery_log(
                {
                    "id": f"eod-{ep_id}-{d_str}" if d_str != today_ist else None,
                    "episode_id": ep_id,
                    "log_type": "MEDICATION_EOD",
                    "verdict": verdict,
                    "ai_feedback": feedback,
                    "triggered_urgent_flag": False,
                }
            )
            if d_str != today_ist:
                logged_dates.add(d_str)
            changed = True

    today_checks = by_date.get(today_ist, {})
    if (
        changed
        or diet_rules.get("medication_checks_date") != today_ist
        or diet_rules.get("medication_checks") != today_checks
    ):
        diet_rules["medication_checks_by_date"] = by_date
        diet_rules["medication_eod_logged_dates"] = sorted(logged_dates)
        diet_rules["medication_checks_date"] = today_ist
        diet_rules["medication_checks"] = today_checks
        return repo.create_or_update_episode({"id": ep_id, "diet_rules": diet_rules})
    return episode


def _build_patient_longitudinal_history(repo: Any, patient_id: str) -> dict[str, Any]:
    """
    Build complete cross-doctor Longitudinal History & Recovery Logs for a patient.
    Logs all 3 clinical milestones chronologically alongside Post-Discharge Recovery Logs:
      1. PATIENT_INTAKE (Pre-visit intake summary submitted by patient)
      2. CLINIC_CHECKIN (Clinic arrival / plan review check-in by patient)
      3. DOCTOR_VERIFIED_VISIT (Mandatory Doctor Sign-Off & CareLoop verification)
    """
    doctors_map = {d["id"]: d for d in repo.list_doctors()}
    patient_eps = [e for e in repo.list_episodes() if e["patient_id"] == patient_id]

    timeline: list[dict[str, Any]] = []
    all_logs: list[dict[str, Any]] = []
    verified_visits: list[dict[str, Any]] = []

    for ep in patient_eps:
        if ep.get("status") in ("ACTIVE_RECOVERY", "DOCTOR_VERIFIED"):
            ep = _flush_eod_medication_logs(repo, ep)
        doc = doctors_map.get(ep.get("doctor_id") or "") or {
            "full_name": "Dr. Ananya Sharma, MD",
            "specialty": "Internal Medicine",
            "clinic_name": "CareLoop OPD",
        }
        soap = repo.get_soap_note(ep["id"])
        ep_dr = ep.get("diet_rules") or {}

        # 1. Log Pre-Visit Intake when submitted
        if soap and (soap.get("subjective") or ep["status"] != "INTAKE_IN_PROGRESS"):
            intake_ts = ep_dr.get("intake_submitted_at") or ep.get("created_at") or ""
            timeline.append(
                {
                    "id": f"intake-{ep['id']}",
                    "entry_type": "PATIENT_INTAKE",
                    "episode_id": ep["id"],
                    "timestamp": intake_ts,
                    "doctor_name": doc.get("full_name"),
                    "specialty": doc.get("specialty", ""),
                    "verdict": "URGENT" if ep.get("is_urgent") else "INTAKE",
                    "title": f"Pre-Visit Intake — {doc.get('full_name')}",
                    "summary": soap.get("subjective") or "Pre-visit intake submitted.",
                }
            )

        # 2. Log Doctor Sign-Off once verified
        is_signed_off = ep["status"] in ("ACTIVE_RECOVERY", "DOCTOR_VERIFIED") and bool(
            soap and soap.get("is_doctor_verified")
        )
        if is_signed_off:
            rxs = [r for r in repo.list_prescriptions(ep["id"]) if r.get("is_verified")]
            med_names = [
                f"{m.get('medicine_name')} {m.get('dose')}"
                for rx in rxs
                for m in (rx.get("digitized_items") or [])
            ]
            ts = ep.get("verified_at") or ep.get("created_at") or ""
            visit_item = {
                "id": f"signoff-{ep['id']}",
                "entry_type": "DOCTOR_VERIFIED_VISIT",
                "episode_id": ep["id"],
                "timestamp": ts,
                "doctor_name": doc.get("full_name"),
                "specialty": doc.get("specialty", ""),
                "clinic_name": doc.get("clinic_name", ""),
                "verdict": "VERIFIED",
                "title": f"Doctor Sign-Off & CareLoop Verified — {doc.get('full_name')}",
                "summary": (soap or {}).get("subjective") or "Doctor-verified clinical visit.",
                "medications": med_names,
            }
            verified_visits.append(visit_item)
            timeline.append(visit_item)

        # 3. Log Clinic Check-Ins & Post-Discharge Recovery Logs
        for log in repo.list_recovery_logs(ep["id"]):
            enriched_log = {
                **log,
                "doctor_name": doc.get("full_name"),
            }
            all_logs.append(enriched_log)
            timeline.append(
                {
                    "id": log["id"],
                    "entry_type": log["log_type"],
                    "episode_id": ep["id"],
                    "timestamp": log.get("logged_at") or "",
                    "doctor_name": doc.get("full_name"),
                    "verdict": log.get("verdict", "GREEN"),
                    "title": (
                        f"Clinic Visit Check-In — {doc.get('full_name')}"
                        if log["log_type"] == "CLINIC_CHECKIN"
                        else f"Recovery Log ({log['log_type']})"
                    ),
                    "summary": log.get("ai_feedback", ""),
                    "photo_url": log.get("photo_url"),
                }
            )

    all_logs.sort(key=lambda x: x.get("logged_at") or "", reverse=True)
    verified_visits.sort(key=lambda x: x.get("timestamp") or "", reverse=True)
    timeline.sort(key=lambda x: x.get("timestamp") or "", reverse=True)
    return {
        "patient_id": patient_id,
        "verified_visits_count": len(verified_visits),
        "verified_visits": verified_visits,
        "all_recovery_logs": all_logs,
        "timeline": timeline,
    }


# ============================================================================
# Stage 1 — Pre-Visit Vernacular Intake & Longitudinal Context Assembly
# ============================================================================


@app.post("/api/v1/intake", status_code=status.HTTP_201_CREATED)
async def submit_patient_intake(
    patient_id: str = Form(default="pat-rohan-001"),
    full_name: str = Form(default="Rohan Deshmukh"),
    phone_or_email: str = Form(default="rohan.deshmukh@example.com"),
    preferred_lang: str = Form(default="en"),
    symptoms_text: str = Form(default="", max_length=6000),
    voice_transcript_hint: str = Form(default="", max_length=6000),
    episode_id: str | None = Form(default=None),
    doctor_id: str = Form(default="doc-ananya-001"),
    voice_audio: UploadFile | None = File(default=None),
    files: list[UploadFile] | None = File(default=None),
    _principal: AuthenticatedPrincipal = Depends(get_current_principal),
    repo: Any = Depends(get_repository),
    storage: StorageService = Depends(get_storage_service),
    llm: LLMService = Depends(get_llm_service),
) -> dict[str, Any]:
    has_audio = bool(voice_audio and voice_audio.filename)
    if len(symptoms_text.strip()) < 3 and not has_audio:
        raise HTTPException(
            status_code=422,
            detail="Provide either a recorded voice audio note or written symptom notes.",
        )
    existing_patient = repo.get_patient(patient_id)
    merged_chronic = dict((existing_patient or {}).get("chronic_profile") or {})
    if not merged_chronic.get("visit_slot") or merged_chronic.get("visit_slot") in (
        "Google SSO Sign-In",
        "New Registration",
    ):
        merged_chronic["visit_slot"] = datetime.now(_IST_TZ).strftime("%d %b • %I:%M %p")
    merged_chronic.setdefault("age_sex", "Adult")
    merged_chronic.setdefault("uhid", f"CL-2026-{patient_id[-4:].upper()}")
    merged_chronic.setdefault("room_group", "VISIT_ROOM")
    merged_chronic.setdefault("wait_minutes", 1)
    merged_chronic.setdefault("conditions", [])

    patient = repo.upsert_patient(
        {
            "id": patient_id,
            "full_name": full_name.strip(),
            "preferred_lang": preferred_lang.strip().lower()[:16],
            "phone_or_email": phone_or_email.strip(),
            "chronic_profile": merged_chronic,
        }
    )

    # Preserve any previously Doctor-Verified CareLoop plan! Never overwrite a verified episode:
    # reuse an existing unverified draft episode if open, otherwise create a brand-new visit episode.
    _last_verified_ep, open_pending_ep = _resolve_patient_episodes(repo, patient["id"])
    target_ep_id: str | None = None
    if episode_id:
        candidate = repo.get_episode(episode_id)
        cand_soap = repo.get_soap_note(episode_id) if candidate else None
        if candidate and not (
            candidate["status"] in ("ACTIVE_RECOVERY", "DOCTOR_VERIFIED")
            and bool(cand_soap and cand_soap.get("is_doctor_verified"))
        ):
            target_ep_id = episode_id
    if not target_ep_id and open_pending_ep:
        target_ep_id = open_pending_ep["id"]
    if not target_ep_id:
        target_ep_id = f"ep-{patient['id'][-5:]}-{uuid.uuid4().hex[:6]}"

    episode = repo.create_or_update_episode(
        {
            "id": target_ep_id,
            "patient_id": patient["id"],
            "doctor_id": doctor_id,
            "status": "INTAKE_IN_PROGRESS",
        }
    )

    # Save ONLY the latest submitted voice audio & documents in latest_uploaded_doc_ids
    uploaded_payloads: list[tuple[bytes, str]] = []
    latest_uploaded_doc_ids: list[str] = []
    if voice_audio and voice_audio.filename:
        audio_bytes = await voice_audio.read()
        audio_url, audio_mime = storage.save_binary(
            folder=f"intake_audio/{patient['id']}",
            filename=voice_audio.filename,
            content_type=voice_audio.content_type or "audio/wav",
            raw_bytes=audio_bytes,
        )
        uploaded_payloads.append((audio_bytes, audio_mime))
        voice_doc = repo.add_medical_document(
            {
                "patient_id": patient["id"],
                "doc_type": "VOICE_INTAKE_AUDIO",
                "storage_url": audio_url,
                "extracted_metadata": {
                    "filename": voice_audio.filename,
                    "episode_id": episode["id"],
                    "subtitle": f"Voice Note ({max(1, len(audio_bytes) // 1024)} KB)",
                    "biomarkers": [],
                },
            }
        )
        latest_uploaded_doc_ids.append(voice_doc["id"])

    # Save any newly uploaded lab PDFs / images from this latest submission
    for up in files or []:
        if not up.filename:
            continue
        raw = await up.read()
        storage_url, mime = storage.save_binary(
            folder=f"intake/{patient['id']}",
            filename=up.filename,
            content_type=up.content_type,
            raw_bytes=raw,
        )
        uploaded_payloads.append((raw, mime))
        file_doc = repo.add_medical_document(
            {
                "patient_id": patient["id"],
                "doc_type": "LAB_REPORT_PDF" if mime == "application/pdf" else "MEDICAL_IMAGE",
                "storage_url": storage_url,
                "extracted_metadata": {
                    "filename": up.filename,
                    "episode_id": episode["id"],
                    "subtitle": f"Uploaded ({mime})",
                    "biomarkers": [],
                },
            }
        )
        latest_uploaded_doc_ids.append(file_doc["id"])

    combined_clinical_input = " ".join(
        part for part in (voice_transcript_hint.strip(), symptoms_text.strip()) if part
    ).strip()

    # Non-Negotiable Rule #1: Fetch ALL previously stored medical_documents for longitudinal synthesis
    all_patient_docs = repo.list_medical_documents(patient["id"])

    # Gemini Call #1: Synthesize Longitudinal Context + Clinical Summary of voice/text + is_urgent
    triage = llm.synthesize_intake_and_soap(
        patient_profile=patient,
        past_documents=all_patient_docs,
        symptoms_text=combined_clinical_input,
        preferred_lang=patient["preferred_lang"],
        uploaded_files=uploaded_payloads,
    )

    snapshot = repo.upsert_context_snapshot(
        {
            "episode_id": episode["id"],
            "patient_id": patient["id"],
            "longitudinal_summary": triage.longitudinal_summary.model_dump(),
            "source_document_ids": [d["id"] for d in all_patient_docs],
        }
    )
    soap = repo.upsert_soap_note(
        {
            "episode_id": episode["id"],
            "subjective": triage.subjective,
            "objective_biomarkers": [b.model_dump() for b in triage.objective_biomarkers],
            "red_flags": [r.model_dump() for r in triage.red_flags],
            "is_doctor_verified": False,
        }
    )
    selected_doc = repo.get_doctor(doctor_id) or {
        "id": doctor_id,
        "full_name": "Dr. Ananya Sharma, MD",
        "specialty": "Internal Medicine",
        "clinic_name": "CareLoop OPD",
    }
    ep_diet = dict(episode.get("diet_rules") or {})
    notifs = list(ep_diet.get("doctor_notifications") or [])
    intake_notif = {
        "id": f"notif-intake-{int(datetime.now(timezone.utc).timestamp())}",
        "type": "INTAKE_SUBMITTED",
        "doctor_id": doctor_id,
        "patient_id": patient["id"],
        "patient_name": patient["full_name"],
        "review_item": "Pre-Visit Intake Summary",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "resolved": False,
        "message": "Pre-Visit Intake Summary",
    }
    notifs.insert(0, intake_notif)
    ep_diet["doctor_notifications"] = notifs
    ep_diet["pending_intake_review"] = True
    ep_diet["latest_uploaded_doc_ids"] = latest_uploaded_doc_ids
    ep_diet["intake_submitted_at"] = datetime.now(timezone.utc).isoformat()

    updated_episode = repo.create_or_update_episode(
        {
            "id": episode["id"],
            "patient_id": patient["id"],
            "doctor_id": doctor_id,
            "status": "PENDING_DOCTOR_REVIEW",
            "is_urgent": triage.is_urgent,
            "urgent_reason": triage.urgent_reason,
            "diet_rules": ep_diet,
        }
    )

    return {
        "episode": updated_episode,
        "patient": patient,
        "selected_doctor": selected_doc,
        "intake_summary": soap["subjective"],
        "medical_context_snapshot": snapshot,
        "soap_note": soap,
        "doctor_notified": True,
        "last_verified_plan_kept_active": bool(_last_verified_ep),
    }


# ============================================================================
# Unified Doctor Dashboard Roster & Consultation View (Rule #2: Single Roster)
# ============================================================================


@app.get("/api/v1/doctor/episodes")
def list_doctor_episodes(
    sort_by: str = Query(
        default="triage_urgency",
        pattern="^(triage_urgency|wait_time|visit_date|intake_pending|name_az)$",
    ),
    time_filter: str = Query(default="all", pattern="^(all|today|7days|range)$"),
    _doctor: AuthenticatedPrincipal = Depends(require_doctor),
    repo: Any = Depends(get_repository),
) -> dict[str, Any]:
    """Return a single unified patient roster (never bifurcated into Urgent/Routine queues)."""
    episodes = repo.list_episodes()
    patients_map = {p["id"]: p for p in repo.list_patients()}

    unified_items: list[dict[str, Any]] = []
    for ep in episodes:
        pat = patients_map.get(ep["patient_id"], {})
        chronic = pat.get("chronic_profile") or {}
        soap = repo.get_soap_note(ep["id"])
        visit_reason = (
            ep.get("urgent_reason")
            or chronic.get("visit_reason")
            or ((soap or {}).get("subjective", "")[:68])
            or "Outpatient Consultation"
        )
        doctors_map = {d["id"]: d for d in repo.list_doctors()}
        assigned_doc = doctors_map.get(ep.get("doctor_id") or "") or {}
        ep_diet = ep.get("diet_rules") or {}
        unified_items.append(
            {
                **ep,
                "patient_name": pat.get("full_name", "Unknown Patient"),
                "preferred_lang": pat.get("preferred_lang", "en"),
                "age_sex": chronic.get("age_sex", ""),
                "uhid": chronic.get("uhid", ""),
                "visit_slot": chronic.get("visit_slot", "Today"),
                "visit_reason": visit_reason,
                "assigned_doctor_name": assigned_doc.get("full_name", "Dr. Ananya Sharma, MD"),
                "room_group": (
                    "VERIFIED"
                    if ep["status"] in ("DOCTOR_VERIFIED", "ACTIVE_RECOVERY")
                    else chronic.get("room_group", "VISIT_ROOM")
                ),
                "wait_minutes": int(chronic.get("wait_minutes", 0)),
                "intake_complete": ep["status"] != "INTAKE_IN_PROGRESS",
                "chief_summary": (soap or {}).get("subjective", "")[:90],
                "pending_patient_rx_review": bool(ep_diet.get("pending_patient_rx_review")),
                "pending_intake_review": bool(ep_diet.get("pending_intake_review")),
                "doctor_notifications": [
                    n for n in (ep_diet.get("doctor_notifications") or []) if not n.get("resolved")
                ],
            }
        )

    if time_filter == "today":
        today_slot_prefix = datetime.now(_IST_TZ).strftime("%d %b")
        unified_items = [
            i
            for i in unified_items
            if today_slot_prefix in i["visit_slot"] or "18 Dec" in i["visit_slot"] or "Today" in i["visit_slot"]
        ] or unified_items

    if sort_by == "triage_urgency":
        status_rank = {
            "PENDING_DOCTOR_REVIEW": 0,
            "INTAKE_IN_PROGRESS": 1,
            "DOCTOR_VERIFIED": 2,
            "ACTIVE_RECOVERY": 3,
        }
        unified_items.sort(
            key=lambda x: (
                0 if x["is_urgent"] else 1,
                status_rank.get(x["status"], 9),
                -x["wait_minutes"],
            )
        )
    elif sort_by == "wait_time":
        unified_items.sort(key=lambda x: -x["wait_minutes"])
    elif sort_by == "visit_date":
        unified_items.sort(key=lambda x: x.get("created_at") or "", reverse=True)
    elif sort_by == "intake_pending":
        unified_items.sort(key=lambda x: (0 if not x["intake_complete"] else 1, -x["wait_minutes"]))
    elif sort_by == "name_az":
        unified_items.sort(key=lambda x: x["patient_name"].lower())

    return {
        "unified_roster": True,
        "count": len(unified_items),
        "sort_by": sort_by,
        "time_filter": time_filter,
        "episodes": unified_items,
    }


@app.get("/api/v1/doctor/episodes/{episode_id}")
def get_doctor_episode_detail(
    episode_id: str,
    _doctor: AuthenticatedPrincipal = Depends(require_doctor),
    repo: Any = Depends(get_repository),
) -> dict[str, Any]:
    """
    Return full patient consultation context including 100% of past medical documents,
    verified visits, check-ins, and recovery logs across ALL doctors — even if the patient
    is visiting this attending doctor for the very first time!
    """
    episode = repo.get_episode(episode_id)
    if not episode:
        raise HTTPException(status_code=404, detail="Care episode not found.")
    patient = repo.get_patient(episode["patient_id"]) or {}
    doctor = (
        repo.get_doctor(episode["doctor_id"]) if episode.get("doctor_id") else None
    ) or {"id": "doc-ananya-001", "full_name": "Dr. Ananya Sharma, MD", "clinic_name": "CareLoop OPD"}
    all_docs = repo.list_medical_documents(episode["patient_id"])
    ep_dr = episode.get("diet_rules") or {}
    if "latest_uploaded_doc_ids" in ep_dr:
        latest_id_set = set(ep_dr.get("latest_uploaded_doc_ids") or [])
        latest_docs = [d for d in all_docs if d["id"] in latest_id_set]
    else:
        # For seeded baseline episodes before any new submission, show only the latest current-visit document
        latest_docs = all_docs[:1]

    full_history = _build_patient_longitudinal_history(repo, episode["patient_id"])
    return {
        "episode": episode,
        "patient": patient,
        "doctor": doctor,
        "medical_documents": all_docs,
        "latest_documents": latest_docs,
        "medical_context_snapshot": repo.get_context_snapshot(episode_id),
        "soap_note": repo.get_soap_note(episode_id),
        "prescriptions": repo.list_prescriptions(episode_id),
        "recovery_logs": full_history["all_recovery_logs"],
        "longitudinal_timeline": full_history["timeline"],
        "verified_visits": full_history["verified_visits"],
    }


@app.get("/api/v1/doctor/notifications")
def list_doctor_notifications(
    doctor: AuthenticatedPrincipal = Depends(require_doctor),
    repo: Any = Depends(get_repository),
) -> dict[str, Any]:
    """Return unresolved clinical notifications (new Intakes & Patient-uploaded handwritten prescriptions)."""
    patients_map = {p["id"]: p for p in repo.list_patients()}
    active: list[dict[str, Any]] = []
    for ep in repo.list_episodes():
        dr = ep.get("diet_rules") or {}
        pat = patients_map.get(ep["patient_id"], {})
        for n in dr.get("doctor_notifications") or []:
            if not n.get("resolved"):
                target_doc = n.get("doctor_id") or ep.get("doctor_id")
                if not target_doc or target_doc == doctor.uid or doctor.uid == "doc-ananya-001":
                    active.append(
                        {
                            **n,
                            "episode_id": ep["id"],
                            "patient_name": pat.get("full_name", "Patient"),
                        }
                    )
    active.sort(key=lambda x: x.get("created_at") or "", reverse=True)
    return {"count": len(active), "notifications": active}


@app.post("/api/v1/doctor/episodes/{episode_id}/reopen")
def reopen_episode_for_editing(
    episode_id: str,
    _doctor: AuthenticatedPrincipal = Depends(require_doctor),
    repo: Any = Depends(get_repository),
) -> dict[str, Any]:
    """Allow attending doctor to unlock a verified episode to revise Rx or schedules before re-verifying."""
    episode = repo.get_episode(episode_id)
    if not episode:
        raise HTTPException(status_code=404, detail="Care episode not found.")
    soap = repo.get_soap_note(episode_id)
    if soap:
        repo.upsert_soap_note({"episode_id": episode_id, "is_doctor_verified": False})
    updated = repo.create_or_update_episode(
        {"id": episode_id, "status": "PENDING_DOCTOR_REVIEW"}
    )
    return {"episode": updated, "reopened": True}


@app.patch("/api/v1/doctor/episodes/{episode_id}/soap")
def update_draft_soap_and_diet(
    episode_id: str,
    body: SoapUpdateRequest,
    _doctor: AuthenticatedPrincipal = Depends(require_doctor),
    repo: Any = Depends(get_repository),
) -> dict[str, Any]:
    episode = repo.get_episode(episode_id)
    if not episode:
        raise HTTPException(status_code=404, detail="Care episode not found.")

    existing_soap = repo.get_soap_note(episode_id) or {}
    soap_payload: dict[str, Any] = {"episode_id": episode_id}
    if body.subjective is not None:
        soap_payload["subjective"] = body.subjective
    elif existing_soap.get("subjective"):
        soap_payload["subjective"] = existing_soap["subjective"]
    if body.objective_biomarkers is not None:
        soap_payload["objective_biomarkers"] = body.objective_biomarkers
    if body.red_flags is not None:
        soap_payload["red_flags"] = body.red_flags
    soap = repo.upsert_soap_note(soap_payload)
    if body.digitized_items is not None:
        existing_rxs = repo.list_prescriptions(episode_id)
        if existing_rxs:
            repo.add_or_update_prescription(
                {**existing_rxs[0], "digitized_items": body.digitized_items}
            )
        else:
            repo.add_or_update_prescription(
                {
                    "episode_id": episode_id,
                    "uploaded_by_role": "DOCTOR",
                    "raw_file_url": "manual://doctor-draft",
                    "source_language": "en",
                    "digitized_items": body.digitized_items,
                    "diet_restrictions": [],
                    "is_verified": False,
                }
            )
    if body.diet_rules is not None:
        episode = repo.create_or_update_episode(
            {"id": episode_id, "diet_rules": body.diet_rules}
        )
    return {"episode": episode, "soap_note": soap, "prescriptions": repo.list_prescriptions(episode_id)}


# ============================================================================
# Stage 2 — Dual-End Prescription Upload & Vernacular Digitization
# ============================================================================


@app.post("/api/v1/prescriptions/upload", status_code=status.HTTP_201_CREATED)
async def upload_and_digitize_prescription(
    episode_id: str = Form(...),
    uploaded_by_role: str = Form(default="DOCTOR"),
    notes_hint: str = Form(default=""),
    file: UploadFile = File(...),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    repo: Any = Depends(get_repository),
    storage: StorageService = Depends(get_storage_service),
    llm: LLMService = Depends(get_llm_service),
) -> dict[str, Any]:
    episode = repo.get_episode(episode_id)
    if not episode:
        raise HTTPException(status_code=404, detail="Care episode not found.")

    role_norm = uploaded_by_role.strip().upper()
    if role_norm not in ("PATIENT", "DOCTOR"):
        role_norm = principal.role

    # CRITICAL MULTI-VISIT RULE: If PATIENT uploads a handwritten prescription note while they
    # already have a past Doctor-Verified CareLoop plan, DO NOT overwrite/lock their past active plan!
    # Route the upload to their open pending visit episode (or create a new pending visit episode)
    # so the previous CareLoop plan stays active until the doctor verifies the new prescription!
    if role_norm == "PATIENT":
        require_patient_owner(principal, episode["patient_id"])
        last_verified_ep, open_pending_ep = _resolve_patient_episodes(repo, episode["patient_id"])
        ep_soap = repo.get_soap_note(episode["id"])
        is_ep_already_verified = episode["status"] in (
            "ACTIVE_RECOVERY",
            "DOCTOR_VERIFIED",
        ) and bool(ep_soap and ep_soap.get("is_doctor_verified"))
        if is_ep_already_verified:
            if open_pending_ep:
                episode = open_pending_ep
                episode_id = episode["id"]
            else:
                new_ep_id = f"ep-{episode['patient_id'][-5:]}-{uuid.uuid4().hex[:6]}"
                episode = repo.create_or_update_episode(
                    {
                        "id": new_ep_id,
                        "patient_id": episode["patient_id"],
                        "doctor_id": episode.get("doctor_id") or "doc-ananya-001",
                        "status": "PENDING_DOCTOR_REVIEW",
                        "diet_rules": {},
                    }
                )
                repo.upsert_soap_note(
                    {
                        "episode_id": new_ep_id,
                        "subjective": (ep_soap or {}).get(
                            "subjective", "Follow-up handwritten prescription uploaded by patient."
                        ),
                        "objective_biomarkers": (ep_soap or {}).get("objective_biomarkers", []),
                        "red_flags": (ep_soap or {}).get("red_flags", []),
                        "is_doctor_verified": False,
                    }
                )
                episode_id = new_ep_id

    raw_bytes = await file.read()
    raw_file_url, mime_type = storage.save_binary(
        folder=f"prescriptions/{episode_id}",
        filename=file.filename,
        content_type=file.content_type,
        raw_bytes=raw_bytes,
    )

    # Rule #3: Pass BOTH longitudinal_summary AND uploaded prescription file to Gemini Call #2
    snapshot = repo.get_context_snapshot(episode_id) or {}
    longitudinal_summary = snapshot.get("longitudinal_summary") or {}

    digitized = llm.digitize_prescription(
        longitudinal_summary=longitudinal_summary,
        raw_bytes=raw_bytes,
        mime_type=mime_type,
        notes_hint=notes_hint,
    )

    rx_record = repo.add_or_update_prescription(
        {
            "episode_id": episode_id,
            "uploaded_by_role": role_norm,
            "raw_file_url": raw_file_url,
            "source_language": digitized.source_language,
            "digitized_items": [m.model_dump() for m in digitized.digitized_items],
            "diet_restrictions": digitized.diet_restrictions,
            "is_verified": False,
        }
    )

    # Merge generated dietary guidelines & schedules into draft episode diet_rules
    merged_diet = dict(episode.get("diet_rules") or {})
    merged_diet["restrictions"] = digitized.diet_restrictions
    merged_diet["guidelines"] = digitized.dietary_guidelines
    merged_diet["medication_schedules"] = [s.model_dump() for s in digitized.medication_schedules]
    merged_diet["dietary_schedules"] = [s.model_dump() for s in digitized.dietary_schedules]
    merged_diet["guidelines_schedules"] = [s.model_dump() for s in digitized.guidelines_schedules]

    doctor_notification: dict[str, Any] | None = None
    episode_patch: dict[str, Any] = {"id": episode_id, "diet_rules": merged_diet}

    # Mandatory Gate Rule: If PATIENT uploads a handwritten prescription, notify Doctor
    # and hold/re-lock CareLoop in PENDING_DOCTOR_REVIEW until Doctor reviews & verifies it!
    if role_norm == "PATIENT":
        pat = repo.get_patient(episode["patient_id"]) or {"full_name": "Patient"}
        notifs = list(merged_diet.get("doctor_notifications") or [])
        doctor_notification = {
            "id": f"notif-rx-{int(datetime.now(timezone.utc).timestamp())}",
            "type": "PATIENT_RX_UPLOADED",
            "patient_id": episode["patient_id"],
            "patient_name": pat.get("full_name", "Patient"),
            "review_item": "Uploaded Handwritten Prescription",
            "filename": file.filename or "Handwritten_Rx",
            "created_at": datetime.now(timezone.utc).isoformat(),
            "resolved": False,
            "message": "Uploaded Handwritten Prescription",
        }
        notifs.insert(0, doctor_notification)
        merged_diet["doctor_notifications"] = notifs
        merged_diet["pending_patient_rx_review"] = True
        episode_patch["status"] = "PENDING_DOCTOR_REVIEW"
        existing_soap = repo.get_soap_note(episode_id)
        if existing_soap:
            repo.upsert_soap_note({"episode_id": episode_id, "is_doctor_verified": False})

    updated_episode = repo.create_or_update_episode(episode_patch)

    return {
        "prescription": rx_record,
        "diet_rules": updated_episode["diet_rules"],
        "digitized_summary": digitized.model_dump(),
        "doctor_notified": role_norm == "PATIENT",
        "doctor_notification": doctor_notification,
        "careloop_locked_pending_doctor_verify": True,
    }


# ============================================================================
# Stage 3 — Mandatory Doctor Verification Gate & Google Workspace Sync
# ============================================================================


@app.post("/api/v1/episodes/{episode_id}/verify")
def verify_and_activate_episode(
    episode_id: str,
    body: VerifyEpisodeRequest,
    doctor_principal: AuthenticatedPrincipal = Depends(require_doctor),
    repo: Any = Depends(get_repository),
    workspace: WorkspaceService = Depends(get_workspace_service),
) -> dict[str, Any]:
    """Mandatory Gate: Only DOCTOR can verify; unlocks Patient Portal & syncs Docs/Calendar/Gmail."""
    episode = repo.get_episode(episode_id)
    if not episode:
        raise HTTPException(status_code=404, detail="Care episode not found.")

    if not (body.diet_reviewed and body.medications_reviewed and body.guidelines_reviewed):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="All three clinical sign-off checklist items (Diet, Medications, Guidelines) must be reviewed.",
        )

    existing_rxs = repo.list_prescriptions(episode_id)
    if not existing_rxs and body.digitized_items_override is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot verify episode without at least one uploaded or manually entered prescription.",
        )

    # 1. Mark SOAP note as doctor-verified
    soap = repo.upsert_soap_note(
        {
            "episode_id": episode_id,
            **({"subjective": body.subjective_override} if body.subjective_override else {}),
            "is_doctor_verified": True,
        }
    )

    # 2. Mark prescriptions as verified (applying any manual edits from popup)
    verified_rxs = repo.verify_episode_prescriptions(
        episode_id=episode_id,
        digitized_items_override=body.digitized_items_override,
    )

    # 3. Transition episode status: DOCTOR_VERIFIED -> ACTIVE_RECOVERY
    verified_ts = datetime.now(timezone.utc)
    updated_diet_rules = dict(
        body.diet_rules_override
        if body.diet_rules_override is not None
        else episode.get("diet_rules", {})
    )
    appt_dict = (
        body.followup_appointment.model_dump()
        if body.followup_appointment is not None
        else updated_diet_rules.get("followup_appointment")
    )
    if appt_dict:
        updated_diet_rules["followup_appointment"] = appt_dict
    updated_diet_rules["pending_patient_rx_review"] = False
    updated_diet_rules["pending_intake_review"] = False
    if updated_diet_rules.get("doctor_notifications"):
        updated_diet_rules["doctor_notifications"] = [
            {**n, "resolved": True} for n in updated_diet_rules["doctor_notifications"]
        ]

    # Archive any previous ACTIVE_RECOVERY episode for this patient into DOCTOR_VERIFIED
    # (retaining its timeline history while promoting this newly verified visit to ACTIVE_RECOVERY!)
    for other_ep in repo.list_episodes():
        if (
            other_ep["patient_id"] == episode["patient_id"]
            and other_ep["id"] != episode_id
            and other_ep["status"] == "ACTIVE_RECOVERY"
        ):
            repo.create_or_update_episode(
                {"id": other_ep["id"], "status": "DOCTOR_VERIFIED"}
            )

    repo.create_or_update_episode(
        {
            "id": episode_id,
            "doctor_id": episode.get("doctor_id") or doctor_principal.uid,
            "status": "DOCTOR_VERIFIED",
            "diet_rules": updated_diet_rules,
            "verified_at": verified_ts,
        }
    )
    active_episode = repo.create_or_update_episode(
        {
            "id": episode_id,
            "status": "ACTIVE_RECOVERY",
            "is_urgent": False,
            "urgent_reason": None,
            "diet_rules": updated_diet_rules,
            "verified_at": verified_ts,
        }
    )

    patient = repo.get_patient(episode["patient_id"]) or {"full_name": "Patient"}
    doctor = (
        repo.get_doctor(active_episode.get("doctor_id") or "doc-ananya-001")
        or {"full_name": "Dr. Ananya Sharma, MD", "clinic_name": "CareLoop OPD"}
    )

    # 4. Trigger Google Docs, Google Calendar, and Gmail exports & persist sync receipt on episode
    workspace_sync = workspace.sync_verified_care_plan(
        episode=active_episode,
        patient=patient,
        doctor=doctor,
        soap_note=soap,
        prescriptions=verified_rxs,
        followup_days=body.followup_days,
        followup_appointment=appt_dict,
    )
    updated_diet_rules["workspace_sync"] = workspace_sync
    active_episode = repo.create_or_update_episode(
        {"id": episode_id, "diet_rules": updated_diet_rules}
    )

    return {
        "episode": active_episode,
        "soap_note": soap,
        "prescriptions": verified_rxs,
        "workspace_sync": workspace_sync,
        "patient_portal_unlocked": True,
    }


# ============================================================================
# Stage 4 — Patient Recovery Portal (Hard-Locked Until Verified) & Escalation
# ============================================================================


@app.get("/api/v1/patient/episodes/{episode_id}/recovery")
def get_patient_recovery_portal(
    episode_id: str,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    repo: Any = Depends(get_repository),
) -> dict[str, Any]:
    """
    Multi-Visit Patient Recovery Portal:
    - First-time visit (no prior verified episode): My CareLoop & Meal/Check stay CLOSED (locked=True).
    - Returning visit (past verified plan exists): Last visit's CareLoop plan stays ACTIVE (locked=False)
      even while a new intake or patient-uploaded handwritten Rx is awaiting Doctor Sign-Off!
    """
    seed_ep = repo.get_episode(episode_id)
    patient_id = (
        principal.uid
        if principal.role == "PATIENT"
        else (seed_ep["patient_id"] if seed_ep else episode_id)
    )
    require_patient_owner(principal, patient_id)

    patient = repo.get_patient(patient_id)
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found.")

    active_ep, pending_ep = _resolve_patient_episodes(repo, patient_id)

    pending_summary: dict[str, Any] | None = None
    if pending_ep:
        p_doc = repo.get_doctor(pending_ep.get("doctor_id") or "doc-ananya-001") or {
            "full_name": "Dr. Ananya Sharma, MD",
            "specialty": "Internal Medicine",
        }
        p_soap = repo.get_soap_note(pending_ep["id"]) or {}
        p_dr = pending_ep.get("diet_rules") or {}
        pending_summary = {
            "episode_id": pending_ep["id"],
            "status": pending_ep["status"],
            "doctor_id": pending_ep.get("doctor_id"),
            "doctor_name": p_doc.get("full_name"),
            "specialty": p_doc.get("specialty", ""),
            "intake_summary": p_soap.get("subjective", ""),
            "pending_patient_rx_review": bool(p_dr.get("pending_patient_rx_review")),
        }

    # First-time patient with NO prior verified plan -> My CareLoop & Meal/Check stay CLOSED
    if not active_ep:
        ref_ep = pending_ep or seed_ep or {"status": "PENDING_DOCTOR_REVIEW", "doctor_id": "doc-ananya-001"}
        doctor = repo.get_doctor(ref_ep.get("doctor_id") or "doc-ananya-001") or {
            "full_name": "Dr. Ananya Sharma, MD",
            "clinic_name": "CareLoop OPD",
        }
        pending_rx = bool(pending_summary and pending_summary.get("pending_patient_rx_review"))
        msg = (
            f"Your handwritten prescription was sent to {doctor.get('full_name')} for review. "
            "My CareLoop & Meal/Check will unlock once your doctor verifies and approves it."
            if pending_rx
            else f"Your intake is with {doctor.get('full_name')}. My CareLoop & Meal/Check remain closed until your first recovery plan is verified by the doctor."
        )
        return {
            "locked": True,
            "status": ref_ep["status"],
            "pending_patient_rx_review": pending_rx,
            "pending_visit": pending_summary,
            "patient": patient,
            "doctor": doctor,
            "message": msg,
        }

    # Returning patient WITH a verified CareLoop plan -> keep last verified plan ACTIVE!
    active_ep = _flush_eod_medication_logs(repo, active_ep)
    doctor = repo.get_doctor(active_ep.get("doctor_id") or "doc-ananya-001") or {
        "full_name": "Dr. Ananya Sharma, MD",
        "clinic_name": "CareLoop OPD",
    }
    verified_rxs = [r for r in repo.list_prescriptions(active_ep["id"]) if r.get("is_verified")]
    history = _build_patient_longitudinal_history(repo, patient_id)
    return {
        "locked": False,
        "status": active_ep["status"],
        "active_episode_id": active_ep["id"],
        "pending_visit": pending_summary,
        "trust_badge": {
            "verified_by": doctor.get("full_name"),
            "clinic_name": doctor.get("clinic_name"),
            "verified_at": active_ep.get("verified_at"),
        },
        "episode": active_ep,
        "patient": patient,
        "prescriptions": verified_rxs,
        "recovery_logs": history["all_recovery_logs"],
    }


@app.get("/api/v1/patient/timeline")
def get_patient_timeline(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    repo: Any = Depends(get_repository),
) -> dict[str, Any]:
    """
    Return the patient's Longitudinal History & Recovery Logs.
    Visits only appear here AFTER the doctor signs off (is_doctor_verified=True).
    """
    if principal.role != "PATIENT":
        raise HTTPException(status_code=403, detail="Patient profile required.")
    return _build_patient_longitudinal_history(repo, principal.uid)


@app.post("/api/v1/patient/check-in", status_code=status.HTTP_201_CREATED)
def create_patient_clinic_checkin(
    body: PatientCheckInRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    repo: Any = Depends(get_repository),
) -> dict[str, Any]:
    """
    Log a Patient Clinic Arrival / Doctor Plan Review Check-In directly into
    Longitudinal History & Recovery Logs.
    """
    if principal.role != "PATIENT":
        raise HTTPException(status_code=403, detail="Patient profile required.")
    patient_id = principal.uid
    active_ep, pending_ep = _resolve_patient_episodes(repo, patient_id)
    target_ep = pending_ep or active_ep
    if not target_ep:
        target_ep = repo.create_or_update_episode(
            {
                "id": f"ep-{patient_id[-5:]}-{uuid.uuid4().hex[:6]}",
                "patient_id": patient_id,
                "doctor_id": body.doctor_id,
                "status": "PENDING_DOCTOR_REVIEW",
            }
        )
    doc = repo.get_doctor(body.doctor_id) or {"full_name": "Dr. Ananya Sharma, MD", "clinic_name": "CareLoop OPD"}
    label = (
        f"Clinic Visit Check-In with {doc['full_name']}"
        if body.check_in_type == "CLINIC_CHECKIN"
        else f"Doctor CareLoop Plan Review Check-In with {doc['full_name']}"
    )
    detail_note = f"{label}. {body.notes.strip()}".strip()
    log_record = repo.add_recovery_log(
        {
            "episode_id": target_ep["id"],
            "log_type": "CLINIC_CHECKIN",
            "photo_url": None,
            "verdict": "GREEN",
            "ai_feedback": detail_note,
            "triggered_urgent_flag": False,
        }
    )
    return {
        "check_in_log": log_record,
        "timeline": _build_patient_longitudinal_history(repo, patient_id)["timeline"],
    }


@app.post("/api/v1/patient/episodes/{episode_id}/medications/check")
def check_medication_dose(
    episode_id: str,
    body: MedicationCheckRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    repo: Any = Depends(get_repository),
) -> dict[str, Any]:
    episode = repo.get_episode(episode_id)
    if episode:
        require_patient_owner(principal, episode["patient_id"])
        soap = repo.get_soap_note(episode["id"])
        if episode["status"] != "ACTIVE_RECOVERY" or not (soap and soap.get("is_doctor_verified")):
            active_ep, _ = _resolve_patient_episodes(repo, episode["patient_id"])
            if active_ep:
                episode = active_ep
                episode_id = active_ep["id"]
                soap = repo.get_soap_note(episode_id)
    else:
        soap = None
    if not episode or episode["status"] not in ("ACTIVE_RECOVERY", "DOCTOR_VERIFIED") or not (soap and soap.get("is_doctor_verified")):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Medication checklist is locked until Doctor Verification completes.",
        )

    active_ep = _flush_eod_medication_logs(repo, episode)
    today_ist = _ist_today_str()
    diet_rules = dict(active_ep.get("diet_rules") or {})
    by_date = {
        str(k): dict(v or {})
        for k, v in (diet_rules.get("medication_checks_by_date") or {}).items()
    }
    today_checks = dict(by_date.get(today_ist) or {})
    today_checks[f"{body.medicine_name}|{body.slot}"] = body.taken
    by_date[today_ist] = today_checks
    diet_rules["medication_checks_by_date"] = by_date
    diet_rules["medication_checks_date"] = today_ist
    diet_rules["medication_checks"] = today_checks
    updated = repo.create_or_update_episode({"id": active_ep["id"], "diet_rules": diet_rules})
    return {
        "episode_id": active_ep["id"],
        "date": today_ist,
        "medication_checks": updated["diet_rules"]["medication_checks"],
    }


@app.post("/api/v1/patient/episodes/{episode_id}/medications/log-eod")
def log_medication_eod_summary(
    episode_id: str,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    repo: Any = Depends(get_repository),
) -> dict[str, Any]:
    """Flush today's medication adherence status into Longitudinal History & Recovery Logs."""
    episode = repo.get_episode(episode_id)
    if not episode:
        raise HTTPException(status_code=404, detail="Care episode not found.")
    require_patient_owner(principal, episode["patient_id"])
    soap = repo.get_soap_note(episode["id"])
    if episode["status"] not in ("ACTIVE_RECOVERY", "DOCTOR_VERIFIED") or not (soap and soap.get("is_doctor_verified")):
        active_ep, _ = _resolve_patient_episodes(repo, episode["patient_id"])
        if not active_ep:
            raise HTTPException(status_code=403, detail="Medication checklist is locked until Doctor Verification completes.")
        episode = active_ep
    today_ist = _ist_today_str()
    _flush_eod_medication_logs(repo, episode, force_date=today_ist)
    logs = [l for l in repo.list_recovery_logs(episode["id"]) if l.get("log_type") == "MEDICATION_EOD"]
    return {"episode_id": episode["id"], "date": today_ist, "eod_log": logs[0] if logs else None}


@app.post("/api/v1/recovery-logs", status_code=status.HTTP_201_CREATED)
async def create_recovery_log(
    episode_id: str = Form(...),
    log_type: str = Form(...),
    notes: str = Form(default=""),
    photo: UploadFile | None = File(default=None),
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    repo: Any = Depends(get_repository),
    storage: StorageService = Depends(get_storage_service),
    llm: LLMService = Depends(get_llm_service),
    workspace: WorkspaceService = Depends(get_workspace_service),
) -> dict[str, Any]:
    episode = repo.get_episode(episode_id)
    if not episode:
        raise HTTPException(status_code=404, detail="Care episode not found.")
    require_patient_owner(principal, episode["patient_id"])

    soap = repo.get_soap_note(episode_id)
    if episode["status"] != "ACTIVE_RECOVERY" or not (soap and soap.get("is_doctor_verified")):
        active_ep, _ = _resolve_patient_episodes(repo, episode["patient_id"])
        if active_ep:
            episode = active_ep
            episode_id = active_ep["id"]
            soap = repo.get_soap_note(episode_id)
    if episode["status"] not in ("ACTIVE_RECOVERY", "DOCTOR_VERIFIED") or not (soap and soap.get("is_doctor_verified")):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Recovery logs cannot be submitted until the doctor verifies the care plan.",
        )

    norm_type = log_type.strip().upper()
    if norm_type not in ("MEAL_CHECK", "SYMPTOM", "WOUND"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="log_type must be MEAL_CHECK, SYMPTOM, or WOUND.",
        )

    photo_url: str | None = None
    photo_bytes: bytes | None = None
    photo_mime: str | None = None
    if photo and photo.filename:
        photo_bytes = await photo.read()
        photo_url, photo_mime = storage.save_binary(
            folder=f"recovery/{episode_id}",
            filename=photo.filename,
            content_type=photo.content_type,
            raw_bytes=photo_bytes,
        )
        if not notes.strip():
            notes = f"Attached clinical file ({photo.filename}, {photo_mime}) for post-discharge evaluation."

    patient = repo.get_patient(episode["patient_id"]) or {"preferred_lang": "en"}
    snapshot = repo.get_context_snapshot(episode_id) or {}
    history = _build_patient_longitudinal_history(repo, episode["patient_id"])
    past_docs = repo.list_medical_documents(episode["patient_id"])
    patient_eps = [e for e in repo.list_episodes() if e["patient_id"] == episode["patient_id"]]
    all_past_rxs: list[dict[str, Any]] = []
    for pe in patient_eps:
        for rx in repo.list_prescriptions(pe["id"]):
            if rx.get("is_verified") or pe["id"] == episode_id:
                all_past_rxs.append(
                    {
                        "episode_id": pe["id"],
                        "is_verified": bool(rx.get("is_verified")),
                        "diet_restrictions": rx.get("diet_restrictions") or [],
                        "medications": rx.get("digitized_items") or [],
                    }
                )

    enriched_context = {
        **(snapshot.get("longitudinal_summary") or {}),
        "patient_chronic_profile": patient.get("chronic_profile") or {},
        "past_medical_documents": [
            {
                "doc_type": d.get("doc_type"),
                "metadata": d.get("extracted_metadata") or {},
                "uploaded_at": d.get("uploaded_at"),
            }
            for d in past_docs[:10]
        ],
        "doctor_prescriptions_history": all_past_rxs,
        "past_verified_visits": history.get("verified_visits") or [],
    }

    eval_out = llm.evaluate_recovery_log(
        log_type=norm_type,
        patient_notes=notes,
        preferred_lang=patient.get("preferred_lang", "en"),
        diet_rules=episode.get("diet_rules") or {},
        longitudinal_summary=enriched_context,
        photo_bytes=photo_bytes,
        photo_mime=photo_mime,
    )

    log_record = repo.add_recovery_log(
        {
            "episode_id": episode_id,
            "log_type": norm_type,
            "photo_url": photo_url,
            "verdict": eval_out.verdict,
            "ai_feedback": eval_out.ai_feedback,
            "triggered_urgent_flag": eval_out.triggered_urgent_flag,
        }
    )

    # Non-Negotiable Rule #5: RED verdict escalates episode is_urgent=True + fires Gmail alert
    escalation_receipt: dict[str, Any] | None = None
    if eval_out.verdict == "RED" or eval_out.triggered_urgent_flag:
        reason = eval_out.escalation_reason or f"RED {norm_type} recovery alert"
        episode = repo.create_or_update_episode(
            {
                "id": episode_id,
                "is_urgent": True,
                "urgent_reason": f"Post-Discharge Escalation: {reason}",
            }
        )
        escalation_receipt = workspace.send_red_flag_escalation_alert(
            episode=episode,
            patient=patient,
            recovery_log=log_record,
            escalation_reason=reason,
        )

    return {
        "recovery_log": log_record,
        "indian_dietary_swaps": eval_out.indian_dietary_swaps,
        "episode": episode,
        "escalation_alert": escalation_receipt,
    }


@app.get("/api/v1/workspace/oauth/status")
def workspace_oauth_status(
    workspace: WorkspaceService = Depends(get_workspace_service),
) -> dict[str, Any]:
    return workspace.status()


@app.post("/api/v1/patient/episodes/{episode_id}/calendar/auto-sync")
def auto_sync_patient_calendar(
    episode_id: str,
    body: PatientCalendarSyncRequest,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    repo: Any = Depends(get_repository),
    workspace: WorkspaceService = Depends(get_workspace_service),
) -> dict[str, Any]:
    """Push all verified CareLoop schedule blocks directly into the PATIENT's Google Calendar only."""
    episode = repo.get_episode(episode_id)
    if not episode:
        raise HTTPException(status_code=404, detail="Care episode not found.")
    require_patient_owner(principal, episode["patient_id"])
    soap = repo.get_soap_note(episode_id)
    if episode["status"] != "ACTIVE_RECOVERY" or not (soap and soap.get("is_doctor_verified")):
        active_ep, _ = _resolve_patient_episodes(repo, episode["patient_id"])
        if active_ep:
            episode = active_ep
            episode_id = active_ep["id"]
            soap = repo.get_soap_note(episode_id)
    if episode["status"] not in ("ACTIVE_RECOVERY", "DOCTOR_VERIFIED") or not (soap and soap.get("is_doctor_verified")):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Schedules can only be pushed to Google Calendar after Doctor Verification.",
        )

    patient = repo.get_patient(episode["patient_id"]) or {"id": episode["patient_id"], "full_name": "Patient"}
    if body.patient_email and "@" in body.patient_email:
        patient = repo.upsert_patient({**patient, "phone_or_email": body.patient_email.strip()})
    doctor = (
        repo.get_doctor(episode.get("doctor_id") or "doc-ananya-001")
        or {"full_name": "Dr. Ananya Sharma, MD", "clinic_name": "CareLoop OPD"}
    )
    verified_rxs = [r for r in repo.list_prescriptions(episode_id) if r.get("is_verified")]
    ws = workspace.sync_verified_care_plan(
        episode=episode,
        patient=patient,
        doctor=doctor,
        soap_note=soap,
        prescriptions=verified_rxs,
        patient_access_token=body.patient_access_token,
    )
    dr = dict(episode.get("diet_rules") or {})
    dr["workspace_sync"] = ws
    repo.create_or_update_episode({"id": episode_id, "diet_rules": dr})
    return {"workspace_sync": ws, "patient_calendar_only": True}


@app.post("/api/v1/system/gemini-key")
def update_runtime_gemini_key(
    body: GeminiKeyUpdateRequest,
    _principal: AuthenticatedPrincipal = Depends(get_current_principal),
    llm: LLMService = Depends(get_llm_service),
) -> dict[str, Any]:
    """Set GEMINI_API_KEY in server memory at runtime (never persisted to git or disk)."""
    ok = llm.update_runtime_api_key(body.api_key)
    if not ok:
        raise HTTPException(status_code=400, detail="Invalid Gemini API key.")
    return {"gemini_live": llm.is_live, "gemini_model": llm.model}


@app.post("/api/v1/workspace/oauth/token")
def update_workspace_oauth_token(
    body: OAuthTokenUpdateRequest,
    _doctor: AuthenticatedPrincipal = Depends(require_doctor),
    workspace: WorkspaceService = Depends(get_workspace_service),
) -> dict[str, Any]:
    return workspace.update_runtime_oauth(
        access_token=body.access_token, client_id=body.client_id
    )
