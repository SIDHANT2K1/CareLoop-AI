"""Automated API, Security, Role-Isolation, and Clinical Workflow Tests for CareLoop AI."""

from __future__ import annotations

import os
import secrets
from pathlib import Path
from typing import Iterator

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    """Spin up CareLoop FastAPI against an isolated temporary SQLite DB and storage directory."""
    db_file = tmp_path / "test_careloop.db"
    storage_dir = tmp_path / "test_storage"
    storage_dir.mkdir(parents=True, exist_ok=True)

    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("DATA_BACKEND", "sqlite")
    monkeypatch.setenv("SQLITE_URL", f"sqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("STORAGE_BACKEND", "local")
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(storage_dir))
    monkeypatch.setenv("ALLOW_DEMO_AUTH", "false")
    monkeypatch.setenv("SESSION_SECRET", secrets.token_hex(32))

    from app.config import get_settings
    from app.repository import get_repository
    from app.services.llm_service import get_llm_service
    from app.services.storage_service import get_storage_service
    from app.services.workspace_service import get_workspace_service

    get_settings.cache_clear()
    get_repository.cache_clear()
    get_storage_service.cache_clear()
    get_llm_service.cache_clear()
    get_workspace_service.cache_clear()

    import app.main as main_mod

    main_mod._settings = get_settings()
    main_mod._runtime_google_client_id = ""

    with TestClient(main_mod.app) as test_client:
        yield test_client

    get_settings.cache_clear()
    get_repository.cache_clear()
    get_storage_service.cache_clear()
    get_llm_service.cache_clear()
    get_workspace_service.cache_clear()


def _login_seeded(client: TestClient, role: str, profile_id: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"role": role, "profile_id": profile_id})
    assert res.status_code == 200, res.text
    token = res.json()["token"]
    client.cookies.clear()
    return {"Authorization": f"Bearer {token}"}


def test_01_health_and_system_status(client: TestClient) -> None:
    h = client.get("/healthz")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"
    assert h.headers.get("cross-origin-opener-policy") == "same-origin-allow-popups"

    st = client.get("/api/v1/system/status")
    assert st.status_code == 200
    data = st.json()
    assert data["data_backend"] == "sqlite"
    assert data["gemini_model"] == "gemini-4-hydrogen"
    assert data["workspace"]["calendar_target"] == "PATIENT_CALENDAR_ONLY"


def test_02_password_register_and_login_doctor_and_patient(client: TestClient) -> None:
    dyn_pw = f"Cl!nical_{secrets.token_hex(6)}"

    # Doctor registration
    doc_reg = client.post(
        "/api/v1/auth/register",
        json={
            "role": "DOCTOR",
            "identifier": "dr.kapoor@careloop.clinic",
            "password": dyn_pw,
            "full_name": "Dr. Vikram Kapoor, MD",
            "specialty": "Pulmonology",
            "clinic_name": "CareLoop Chest Clinic",
        },
    )
    assert doc_reg.status_code == 201
    assert "careloop_session" in doc_reg.cookies
    assert doc_reg.json()["user"]["role"] == "DOCTOR"
    client.cookies.clear()

    # Doctor password login
    doc_login = client.post(
        "/api/v1/auth/password-login",
        json={"role": "DOCTOR", "identifier": "dr.kapoor@careloop.clinic", "password": dyn_pw},
    )
    assert doc_login.status_code == 200
    assert doc_login.json()["user"]["full_name"] == "Dr. Vikram Kapoor, MD"
    client.cookies.clear()

    # Patient registration
    pt_reg = client.post(
        "/api/v1/auth/register",
        json={
            "role": "PATIENT",
            "identifier": "neha.joshi@example.com",
            "password": dyn_pw,
            "full_name": "Neha Joshi",
            "preferred_lang": "mr",
            "age_sex": "31F",
        },
    )
    assert pt_reg.status_code == 201
    assert pt_reg.json()["user"]["role"] == "PATIENT"


def test_03_auth_wrong_password_and_duplicate_register_rejected(client: TestClient) -> None:
    dyn_pw = f"Secur3_{secrets.token_hex(6)}"
    r1 = client.post(
        "/api/v1/auth/register",
        json={
            "role": "PATIENT",
            "identifier": "dup.user@example.com",
            "password": dyn_pw,
            "full_name": "Dup User",
        },
    )
    assert r1.status_code == 201
    client.cookies.clear()

    # Duplicate registration -> 409
    r_dup = client.post(
        "/api/v1/auth/register",
        json={
            "role": "PATIENT",
            "identifier": "dup.user@example.com",
            "password": dyn_pw,
            "full_name": "Dup User",
        },
    )
    assert r_dup.status_code == 409

    # Wrong password -> 401
    r_bad_pw = client.post(
        "/api/v1/auth/password-login",
        json={
            "role": "PATIENT",
            "identifier": "dup.user@example.com",
            "password": "WrongPassword123!",
        },
    )
    assert r_bad_pw.status_code == 401


def test_04_strict_role_isolation_doctor_vs_patient(client: TestClient) -> None:
    dyn_pw = f"RoleIso_{secrets.token_hex(6)}"
    client.post(
        "/api/v1/auth/register",
        json={
            "role": "DOCTOR",
            "identifier": "dr.strict@careloop.clinic",
            "password": dyn_pw,
            "full_name": "Dr. Strict",
        },
    )
    client.cookies.clear()

    # Doctor credentials used on PATIENT tab -> 403
    cross_login = client.post(
        "/api/v1/auth/password-login",
        json={"role": "PATIENT", "identifier": "dr.strict@careloop.clinic", "password": dyn_pw},
    )
    assert cross_login.status_code == 403

    doc_h = _login_seeded(client, "DOCTOR", "doc-ananya-001")
    pt_h = _login_seeded(client, "PATIENT", "pat-rohan-001")

    # Patient hitting Doctor roster or Verify endpoint -> 403
    assert client.get("/api/v1/doctor/episodes", headers=pt_h).status_code == 403
    assert (
        client.post(
            "/api/v1/episodes/ep-rohan-001/verify",
            json={"diet_reviewed": True, "medications_reviewed": True, "guidelines_reviewed": True},
            headers=pt_h,
        ).status_code
        == 403
    )

    # Doctor hitting Patient recovery portal or Patient timeline -> 403
    assert client.get("/api/v1/patient/episodes/ep-suresh-005/recovery", headers=doc_h).status_code == 403
    assert client.get("/api/v1/patient/timeline", headers=doc_h).status_code == 403


def test_05_cross_patient_isolation_blocked(client: TestClient) -> None:
    rohan_h = _login_seeded(client, "PATIENT", "pat-rohan-001")
    # Rohan attempting to view Suresh's verified recovery portal or check off Suresh's meds -> 403
    r_med = client.post(
        "/api/v1/patient/episodes/ep-suresh-005/medications/check",
        json={"medicine_name": "Metformin SR", "slot": "MORNING", "taken": True},
        headers=rohan_h,
    )
    assert r_med.status_code == 403

    r_log = client.post(
        "/api/v1/recovery-logs",
        data={"episode_id": "ep-suresh-005", "log_type": "MEAL_CHECK", "notes": "Dal chawal"},
        headers=rohan_h,
    )
    assert r_log.status_code == 403


def test_06_unauthenticated_tampered_token_and_forged_google_jwt_rejected(client: TestClient) -> None:
    client.cookies.clear()
    # Unauthenticated request with ALLOW_DEMO_AUTH=false -> 401
    assert client.get("/api/v1/doctor/episodes").status_code == 401

    # Tampered session token signature -> 401
    bad_h = {"Authorization": "Bearer clsession.eyJ1aWQiOiJkb2MtYW5hbnlhLTAwMSJ9.tampered000"}
    assert client.get("/api/v1/doctor/episodes", headers=bad_h).status_code == 401

    # Forged Google SSO JWT -> 401
    client.post(
        "/api/v1/auth/google-config",
        json={"client_id": "99999999-testclient.apps.googleusercontent.com"},
    )
    forged = client.post(
        "/api/v1/auth/google",
        json={
            "role": "DOCTOR",
            "credential": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJlbWFpbCI6ImF0dGFja2VyQGdtYWlsLmNvbSJ9.forged",
        },
    )
    assert forged.status_code == 401


def test_07_unified_doctor_roster_single_list_and_sorting(client: TestClient) -> None:
    doc_h = _login_seeded(client, "DOCTOR", "doc-ananya-001")
    for sort_mode in ("triage_urgency", "wait_time", "visit_date", "intake_pending", "name_az"):
        r = client.get(f"/api/v1/doctor/episodes?sort_by={sort_mode}", headers=doc_h)
        assert r.status_code == 200
        body = r.json()
        assert body["unified_roster"] is True
        assert body["count"] >= 7

    # In triage_urgency sort, urgent unverified episodes come first
    urgent_sorted = client.get("/api/v1/doctor/episodes?sort_by=triage_urgency", headers=doc_h).json()
    assert urgent_sorted["episodes"][0]["is_urgent"] is True


def test_08_intake_text_and_longitudinal_context_synthesis(client: TestClient) -> None:
    rohan_h = _login_seeded(client, "PATIENT", "pat-rohan-001")
    res = client.post(
        "/api/v1/intake",
        data={
            "patient_id": "pat-rohan-001",
            "full_name": "Rohan Deshmukh",
            "phone_or_email": "rohan.deshmukh@example.com",
            "preferred_lang": "mr",
            "doctor_id": "doc-ananya-001",
            "symptoms_text": "Severe chest heaviness while climbing stairs and BP 168/100 mmHg",
        },
        headers=rohan_h,
    )
    assert res.status_code == 201
    payload = res.json()
    assert payload["episode"]["status"] == "PENDING_DOCTOR_REVIEW"
    assert payload["episode"]["is_urgent"] is True
    # Rule #1: Must synthesize ALL prior stored medical documents for Rohan (2 seeded docs)
    assert len(payload["medical_context_snapshot"]["source_document_ids"]) >= 2
    assert "chest heaviness" in payload["intake_summary"].lower()


def test_09_intake_direct_voice_audio_wav_and_latest_docs_only(client: TestClient) -> None:
    rohan_h = _login_seeded(client, "PATIENT", "pat-rohan-001")
    doc_h = _login_seeded(client, "DOCTOR", "doc-ananya-001")

    wav_bytes = b"RIFF$\x00\x00\x00WAVEfmt \x10\x00\x00\x00\x01\x00\x01\x00@\x1f\x00\x00\x80>\x00\x00\x02\x00\x10\x00data\x00\x00\x00\x00"
    res = client.post(
        "/api/v1/intake",
        data={
            "patient_id": "pat-rohan-001",
            "full_name": "Rohan Deshmukh",
            "phone_or_email": "rohan.deshmukh@example.com",
            "preferred_lang": "hi",
            "doctor_id": "doc-ananya-001",
            "symptoms_text": "",
            "voice_transcript_hint": "Mild fever since last night and dry cough",
        },
        files={"voice_audio": ("patient_voice_note.wav", wav_bytes, "audio/wav")},
        headers=rohan_h,
    )
    assert res.status_code == 201
    ep_id = res.json()["episode"]["id"]
    summary = res.json()["intake_summary"]
    assert "mild fever" in summary.lower()
    assert "submitted to gemini multimodal triage" not in summary.lower()

    # Doctor view latest_documents must contain ONLY the newly uploaded voice file (not historical files)
    det = client.get(f"/api/v1/doctor/episodes/{ep_id}", headers=doc_h).json()
    assert len(det["latest_documents"]) == 1
    assert det["latest_documents"][0]["extracted_metadata"]["filename"] == "patient_voice_note.wav"
    assert len(det["medical_documents"]) >= 3  # Historical docs still preserved for longitudinal context


def test_10_intake_bad_inputs_empty_unsupported_mime_and_oversized(client: TestClient) -> None:
    rohan_h = _login_seeded(client, "PATIENT", "pat-rohan-001")

    # 1. Empty text and no audio -> 422
    r_empty = client.post(
        "/api/v1/intake",
        data={"patient_id": "pat-rohan-001", "symptoms_text": "  "},
        headers=rohan_h,
    )
    assert r_empty.status_code == 422

    # 2. Unsupported executable MIME -> 415
    r_exe = client.post(
        "/api/v1/intake",
        data={"patient_id": "pat-rohan-001", "symptoms_text": "Cough and cold"},
        files=[("files", ("malware.exe", b"MZ\x90\x00", "application/x-msdownload"))],
        headers=rohan_h,
    )
    assert r_exe.status_code == 415

    # 3. 0-byte file -> 400
    r_zero = client.post(
        "/api/v1/intake",
        data={"patient_id": "pat-rohan-001", "symptoms_text": "Cough and cold"},
        files=[("files", ("empty.pdf", b"", "application/pdf"))],
        headers=rohan_h,
    )
    assert r_zero.status_code == 400

    # 4. Oversized >15 MiB file -> 413
    oversized = b"%PDF-" + (b"0" * (15 * 1024 * 1024 + 64))
    r_big = client.post(
        "/api/v1/intake",
        data={"patient_id": "pat-rohan-001", "symptoms_text": "Cough and cold"},
        files=[("files", ("huge_lab.pdf", oversized, "application/pdf"))],
        headers=rohan_h,
    )
    assert r_big.status_code == 413


def test_11_first_time_patient_locked_until_doctor_signoff(client: TestClient) -> None:
    rohan_h = _login_seeded(client, "PATIENT", "pat-rohan-001")
    portal = client.get("/api/v1/patient/episodes/ep-rohan-001/recovery", headers=rohan_h).json()
    assert portal["locked"] is True

    # Medication check and recovery logs blocked before doctor verification
    assert (
        client.post(
            "/api/v1/patient/episodes/ep-rohan-001/medications/check",
            json={"medicine_name": "Telmisartan", "slot": "MORNING", "taken": True},
            headers=rohan_h,
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/recovery-logs",
            data={"episode_id": "ep-rohan-001", "log_type": "MEAL_CHECK", "notes": "Phulka dal"},
            headers=rohan_h,
        ).status_code
        == 403
    )


def test_12_mandatory_doctor_verification_section_checklist_gate(client: TestClient) -> None:
    doc_h = _login_seeded(client, "DOCTOR", "doc-ananya-001")

    # Fails if any section review flag is False -> 400
    for payload in (
        {"diet_reviewed": False, "medications_reviewed": True, "guidelines_reviewed": True},
        {"diet_reviewed": True, "medications_reviewed": False, "guidelines_reviewed": True},
        {"diet_reviewed": True, "medications_reviewed": True, "guidelines_reviewed": False},
    ):
        r = client.post("/api/v1/episodes/ep-rohan-001/verify", json=payload, headers=doc_h)
        assert r.status_code == 400

    # Fails if episode has zero prescriptions and no override -> 400
    r_no_rx = client.post(
        "/api/v1/episodes/ep-vikram-004/verify",
        json={"diet_reviewed": True, "medications_reviewed": True, "guidelines_reviewed": True},
        headers=doc_h,
    )
    assert r_no_rx.status_code == 400


def test_13_patient_handwritten_rx_upload_notifies_doctor_cleanly(client: TestClient) -> None:
    rohan_h = _login_seeded(client, "PATIENT", "pat-rohan-001")
    doc_h = _login_seeded(client, "DOCTOR", "doc-ananya-001")

    rx_res = client.post(
        "/api/v1/prescriptions/upload",
        data={"episode_id": "ep-rohan-001", "uploaded_by_role": "PATIENT"},
        files={"file": ("handwritten_rx.jpg", b"\xff\xd8\xff\xe0mockjpeg", "image/jpeg")},
        headers=rohan_h,
    )
    assert rx_res.status_code == 201
    assert rx_res.json()["doctor_notified"] is True
    assert rx_res.json()["prescription"]["is_verified"] is False

    notifs = client.get("/api/v1/doctor/notifications", headers=doc_h).json()
    assert notifs["count"] >= 1
    top = notifs["notifications"][0]
    assert top["patient_name"] == "Rohan Deshmukh"
    assert top["review_item"] == "Uploaded Handwritten Prescription"


def test_14_doctor_verify_unlocks_portal_and_syncs_patient_only_calendar(client: TestClient) -> None:
    doc_h = _login_seeded(client, "DOCTOR", "doc-ananya-001")
    rohan_h = _login_seeded(client, "PATIENT", "pat-rohan-001")

    v = client.post(
        "/api/v1/episodes/ep-rohan-001/verify",
        json={
            "diet_reviewed": True,
            "medications_reviewed": True,
            "guidelines_reviewed": True,
            "followup_appointment": {
                "date": "2026-12-26",
                "time": "11:00",
                "mode": "In-Clinic OPD",
                "notes": "BP & ECG follow-up",
            },
        },
        headers=doc_h,
    )
    assert v.status_code == 200
    v_json = v.json()
    assert v_json["episode"]["status"] == "ACTIVE_RECOVERY"
    assert v_json["soap_note"]["is_doctor_verified"] is True
    ws = v_json["workspace_sync"]
    assert ws["calendar_target"] == "PATIENT_CALENDAR_ONLY"
    assert ws["doctor_calendar_untouched"] is True
    assert len(ws["calendar_events"]) >= 4

    # Portal is now unlocked for Rohan!
    portal = client.get("/api/v1/patient/episodes/ep-rohan-001/recovery", headers=rohan_h).json()
    assert portal["locked"] is False


def test_15_multi_visit_returning_patient_keeps_last_plan_active(client: TestClient) -> None:
    suresh_h = _login_seeded(client, "PATIENT", "pat-suresh-005")
    kulkarni_h = _login_seeded(client, "DOCTOR", "doc-rajesh-002")

    # Suresh (already verified in ep-suresh-005) submits a new intake choosing Dr. Rajesh Kulkarni
    intake = client.post(
        "/api/v1/intake",
        data={
            "patient_id": "pat-suresh-005",
            "full_name": "Suresh Patel",
            "phone_or_email": "suresh.patel@example.com",
            "preferred_lang": "hi",
            "doctor_id": "doc-rajesh-002",
            "symptoms_text": "Mild evening ankle edema; requesting cardiology statin review",
        },
        headers=suresh_h,
    )
    assert intake.status_code == 201
    assert intake.json()["last_verified_plan_kept_active"] is True
    new_ep_id = intake.json()["episode"]["id"]
    assert new_ep_id != "ep-suresh-005"

    # Suresh uploads handwritten Rx onto new visit -> previous CareLoop plan STILL stays active!
    rx = client.post(
        "/api/v1/prescriptions/upload",
        data={"episode_id": new_ep_id, "uploaded_by_role": "PATIENT"},
        files={"file": ("cardio_rx.pdf", b"%PDF-1.4 mockrx", "application/pdf")},
        headers=suresh_h,
    )
    assert rx.status_code == 201

    portal_mid = client.get("/api/v1/patient/episodes/ep-suresh-005/recovery", headers=suresh_h).json()
    assert portal_mid["locked"] is False
    assert portal_mid["active_episode_id"] == "ep-suresh-005"
    assert portal_mid["pending_visit"]["doctor_name"] == "Dr. Rajesh Kulkarni, DM"

    # Cross-doctor history: Dr. Kulkarni (first time seeing Suresh) sees Suresh's prior Dr. Sharma visit
    det = client.get(f"/api/v1/doctor/episodes/{new_ep_id}", headers=kulkarni_h).json()
    assert len(det["verified_visits"]) == 1
    assert "Dr. Ananya Sharma" in det["verified_visits"][0]["doctor_name"]


def test_16_timeline_logs_intake_checkin_and_doctor_signoff(client: TestClient) -> None:
    rohan_h = _login_seeded(client, "PATIENT", "pat-rohan-001")
    doc_h = _login_seeded(client, "DOCTOR", "doc-ananya-001")

    # 1. Patient Clinic Check-In
    ci = client.post(
        "/api/v1/patient/check-in",
        json={
            "doctor_id": "doc-ananya-001",
            "check_in_type": "CLINIC_CHECKIN",
            "notes": "Checked in at OPD reception",
        },
        headers=rohan_h,
    )
    assert ci.status_code == 201

    # 2. Doctor Sign-Off
    v = client.post(
        "/api/v1/episodes/ep-rohan-001/verify",
        json={"diet_reviewed": True, "medications_reviewed": True, "guidelines_reviewed": True},
        headers=doc_h,
    )
    assert v.status_code == 200

    # 3. Patient Timeline contains PATIENT_INTAKE, CLINIC_CHECKIN, and DOCTOR_VERIFIED_VISIT
    tl = client.get("/api/v1/patient/timeline", headers=rohan_h).json()["timeline"]
    types = {item["entry_type"] for item in tl}
    assert {"PATIENT_INTAKE", "CLINIC_CHECKIN", "DOCTOR_VERIFIED_VISIT"}.issubset(types)


def test_17_recovery_logs_meal_swaps_optional_pdf_and_red_escalation(client: TestClient) -> None:
    suresh_h = _login_seeded(client, "PATIENT", "pat-suresh-005")

    # 1. Compliant meal -> GREEN
    g = client.post(
        "/api/v1/recovery-logs",
        data={
            "episode_id": "ep-suresh-005",
            "log_type": "MEAL_CHECK",
            "notes": "2 phulkas, palak moong dal, cucumber salad",
        },
        headers=suresh_h,
    )
    assert g.status_code == 201
    assert g.json()["recovery_log"]["verdict"] == "GREEN"

    # 2. Moderate glycemic meal -> AMBER + Indian swaps
    a = client.post(
        "/api/v1/recovery-logs",
        data={
            "episode_id": "ep-suresh-005",
            "log_type": "MEAL_CHECK",
            "notes": "Bowl of white rice with sweet chai with sugar",
        },
        headers=suresh_h,
    )
    assert a.status_code == 201
    assert a.json()["recovery_log"]["verdict"] == "AMBER"
    assert len(a.json()["indian_dietary_swaps"]) >= 1

    # 3. Symptom logger with optional PDF file attachment -> 201
    sym_pdf = client.post(
        "/api/v1/recovery-logs",
        data={"episode_id": "ep-suresh-005", "log_type": "SYMPTOM", "notes": ""},
        files={"photo": ("home_bp_chart.pdf", b"%PDF-1.4 bp122/78", "application/pdf")},
        headers=suresh_h,
    )
    assert sym_pdf.status_code == 201

    # 4. RED symptom escalation -> sets episode is_urgent=True + triggers Gmail escalation alert
    red = client.post(
        "/api/v1/recovery-logs",
        data={
            "episode_id": "ep-suresh-005",
            "log_type": "SYMPTOM",
            "notes": "Sudden chest pain and shortness of breath at rest",
        },
        headers=suresh_h,
    )
    assert red.status_code == 201
    red_body = red.json()
    assert red_body["recovery_log"]["verdict"] == "RED"
    assert red_body["recovery_log"]["triggered_urgent_flag"] is True
    assert red_body["episode"]["is_urgent"] is True
    assert red_body["escalation_alert"]["alert_sent"] is True


def test_18_invalid_recovery_log_type_rejected(client: TestClient) -> None:
    suresh_h = _login_seeded(client, "PATIENT", "pat-suresh-005")
    bad = client.post(
        "/api/v1/recovery-logs",
        data={"episode_id": "ep-suresh-005", "log_type": "UNKNOWN_TYPE", "notes": "Test"},
        headers=suresh_h,
    )
    assert bad.status_code == 400
