"""Role-isolated authentication (Firebase JWT + HMAC session tokens, zero hardcoded secrets)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import secrets
import time
from dataclasses import dataclass
from typing import Any
from fastapi import Cookie, Depends, Header, HTTPException, status

from .config import Settings, get_settings

logger = logging.getLogger(__name__)

_firebase_initialized = False
# Ephemeral per-process fallback secret if SESSION_SECRET env var is not set (never hardcoded!)
_EPHEMERAL_SECRET = secrets.token_hex(32)


_PBKDF2_ITERATIONS = 210_000


def hash_password(password: str) -> str:
    """Hash password with PBKDF2-HMAC-SHA256 (210k iterations) + 16-byte random salt."""
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), _PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${_PBKDF2_ITERATIONS}${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str | None) -> bool:
    """Verify password in constant time against a PBKDF2-HMAC-SHA256 hash."""
    if not stored_hash or not stored_hash.startswith("pbkdf2_sha256$"):
        return False
    try:
        _, iter_str, salt, expected_hex = stored_hash.split("$", 3)
        dk = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), salt.encode("utf-8"), int(iter_str)
        )
        return hmac.compare_digest(dk.hex(), expected_hex)
    except Exception:
        return False


def verify_google_id_token(
    id_token_str: str,
    expected_client_id: str,
    expected_nonce: str | None = None,
) -> dict[str, Any]:
    """
    Cryptographically verify a Google Identity Services (GIS) ID Token against Google's
    public JWKs per IETF OAuth 2.0 BFF architecture.
    """
    if not expected_client_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="GOOGLE_OAUTH_CLIENT_ID is not configured yet. Set it in .env, Secret Manager, or the Google Client ID setup box.",
        )
    try:
        from google.auth.transport import requests as google_requests
        from google.oauth2 import id_token as google_id_token

        claims = google_id_token.verify_oauth2_token(
            id_token_str,
            google_requests.Request(),
            audience=expected_client_id,
        )
        if claims.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
            raise ValueError("Invalid token issuer.")
        if not claims.get("email_verified", False):
            raise ValueError("Google account email is not verified.")
        if expected_nonce and claims.get("nonce") and claims.get("nonce") != expected_nonce:
            raise ValueError("Cryptographic nonce mismatch.")
        return claims
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Google SSO token verification failed: {exc}",
        ) from exc


def _signing_key() -> bytes:
    env_secret = os.getenv("SESSION_SECRET", "").strip()
    return (env_secret or _EPHEMERAL_SECRET).encode("utf-8")


def issue_session_token(*, uid: str, role: str, email: str, display_name: str) -> str:
    payload = {
        "uid": uid,
        "role": role.upper(),
        "email": email,
        "name": display_name,
        "exp": int(time.time()) + 86400,
    }
    raw = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(_signing_key(), raw, hashlib.sha256).hexdigest().encode("utf-8")
    return f"clsession.{raw.decode('utf-8')}.{sig.decode('utf-8')}"


def _verify_session_token(token: str) -> AuthenticatedPrincipal | None:
    if not token.startswith("clsession."):
        return None
    parts = token.split(".")
    if len(parts) != 3:
        return None
    _, raw_b64, sig_hex = parts
    expected = hmac.new(_signing_key(), raw_b64.encode("utf-8"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, sig_hex):
        return None
    try:
        data = json.loads(base64.urlsafe_b64decode(raw_b64.encode("utf-8")).decode("utf-8"))
        if int(data.get("exp", 0)) < int(time.time()):
            return None
        role = str(data.get("role", "")).upper()
        if role not in ("DOCTOR", "PATIENT"):
            return None
        return AuthenticatedPrincipal(
            uid=str(data["uid"]),
            role=role,
            email=str(data.get("email", "")),
            display_name=str(data.get("name", "")),
            auth_source="session_token",
        )
    except Exception:
        return None


def _ensure_firebase_app(project_id: str) -> bool:
    global _firebase_initialized
    if _firebase_initialized:
        return True
    try:
        import firebase_admin

        if not firebase_admin._apps:
            firebase_admin.initialize_app(options={"projectId": project_id})
        _firebase_initialized = True
        return True
    except Exception as exc:  # pragma: no cover
        logger.warning("Firebase Admin init deferred (%s)", exc)
        return False


@dataclass(frozen=True)
class AuthenticatedPrincipal:
    uid: str
    role: str  # Strictly "PATIENT" or "DOCTOR"
    email: str
    auth_source: str
    display_name: str = ""


def get_current_principal(
    authorization: str | None = Header(default=None),
    careloop_session: str | None = Cookie(default=None),
    x_demo_role: str | None = Header(default=None),
    x_demo_user_id: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
) -> AuthenticatedPrincipal:
    """Verify HttpOnly session cookie, Bearer session token, or Firebase JWT."""
    token = ""
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
    elif careloop_session:
        token = careloop_session.strip()

    if token:
        session_principal = _verify_session_token(token)
        if session_principal is not None:
            return session_principal

        if _ensure_firebase_app(settings.firebase_project_id):
            try:
                from firebase_admin import auth as fb_auth

                decoded = fb_auth.verify_id_token(token)
                role = str(decoded.get("role") or "PATIENT").upper()
                if role not in ("PATIENT", "DOCTOR"):
                    role = "PATIENT"
                return AuthenticatedPrincipal(
                    uid=str(decoded.get("uid", "unknown")),
                    role=role,
                    email=str(decoded.get("email", "")),
                    display_name=str(decoded.get("name", "")),
                    auth_source="firebase_jwt",
                )
            except Exception as exc:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid or expired authentication token.",
                ) from exc

    if settings.allow_demo_auth and (x_demo_role or x_demo_user_id):
        role = (x_demo_role or "DOCTOR").strip().upper()
        if role not in ("PATIENT", "DOCTOR"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid role header; must be PATIENT or DOCTOR.",
            )
        default_uid = "doc-ananya-001" if role == "DOCTOR" else "pat-rohan-001"
        default_email = (
            "dr.ananya@careloop.clinic" if role == "DOCTOR" else "rohan.deshmukh@example.com"
        )
        return AuthenticatedPrincipal(
            uid=(x_demo_user_id or default_uid).strip(),
            role=role,
            email=default_email,
            display_name="Dr. Ananya Sharma, MD" if role == "DOCTOR" else "Rohan Deshmukh",
            auth_source="demo_header",
        )

    if settings.allow_demo_auth and not authorization:
        # Default automated test / unauthenticated fallback when ALLOW_DEMO_AUTH=true
        return AuthenticatedPrincipal(
            uid="doc-ananya-001",
            role="DOCTOR",
            email="dr.ananya@careloop.clinic",
            display_name="Dr. Ananya Sharma, MD",
            auth_source="demo_default",
        )

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required. Please log in to your Doctor or Patient profile.",
    )


def require_doctor(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
) -> AuthenticatedPrincipal:
    if principal.role != "DOCTOR":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Only DOCTOR profiles can access clinical dashboard & verification.",
        )
    return principal


def require_patient_owner(
    principal: AuthenticatedPrincipal, episode_patient_id: str
) -> None:
    """Enforce strict profile isolation: Doctors cannot log in as Patients, and Patients only see their own profile."""
    if principal.auth_source in ("session_token", "firebase_jwt") and principal.role != "PATIENT":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Doctor accounts cannot access Patient profiles; log out and sign in with a Patient profile.",
        )
    if principal.role == "PATIENT" and principal.uid != episode_patient_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Patients can only view and log data for their own profile.",
        )
