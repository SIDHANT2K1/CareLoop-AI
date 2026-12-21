"""Environment-driven configuration for CareLoop AI (zero hardcoded secrets)."""

from __future__ import annotations

import os
from functools import lru_cache
from pydantic import BaseModel, Field


class Settings(BaseModel):
    app_env: str = Field(default_factory=lambda: os.getenv("APP_ENV", "development"))
    port: int = Field(default_factory=lambda: int(os.getenv("PORT", "8080")))

    # Data & Storage Backends
    data_backend: str = Field(default_factory=lambda: os.getenv("DATA_BACKEND", "sqlite").lower())
    sqlite_url: str = Field(
        default_factory=lambda: os.getenv("SQLITE_URL", "sqlite:///./careloop_local.db")
    )
    gcp_project_id: str = Field(
        default_factory=lambda: os.getenv("GCP_PROJECT_ID", "geminisprint26del-4619")
    )
    gcp_region: str = Field(default_factory=lambda: os.getenv("GCP_REGION", "asia-south1"))
    firestore_database: str = Field(
        default_factory=lambda: os.getenv("FIRESTORE_DATABASE", "(default)")
    )

    storage_backend: str = Field(
        default_factory=lambda: os.getenv("STORAGE_BACKEND", "local").lower()
    )
    local_storage_dir: str = Field(
        default_factory=lambda: os.getenv("LOCAL_STORAGE_DIR", "./local_storage")
    )
    gcs_bucket_name: str = Field(
        default_factory=lambda: os.getenv(
            "GCS_BUCKET_NAME", "geminisprint26del-4619-careloop-docs-8f4a2c"
        )
    )

    # Gemini AI (gemini-4-hydrogen replaces deprecated gemini-2.5-* models)
    gemini_api_key: str = Field(default_factory=lambda: os.getenv("GEMINI_API_KEY", "").strip())
    gemini_model: str = Field(
        default_factory=lambda: os.getenv("GEMINI_MODEL", "gemini-4-hydrogen").strip()
    )

    # Auth
    firebase_project_id: str = Field(
        default_factory=lambda: os.getenv("FIREBASE_PROJECT_ID", "geminisprint26del-4619")
    )
    allow_demo_auth: bool = Field(
        default_factory=lambda: os.getenv("ALLOW_DEMO_AUTH", "true").lower() in ("1", "true", "yes")
    )
    seed_demo_data: bool = Field(
        default_factory=lambda: os.getenv("SEED_DEMO_DATA", "true").lower() in ("1", "true", "yes")
    )

    # Google Workspace OAuth (Docs, Calendar, Gmail)
    google_oauth_client_id: str = Field(
        default_factory=lambda: os.getenv("GOOGLE_OAUTH_CLIENT_ID", "").strip()
    )
    google_oauth_client_secret: str = Field(
        default_factory=lambda: os.getenv("GOOGLE_OAUTH_CLIENT_SECRET", "").strip()
    )
    google_oauth_access_token: str = Field(
        default_factory=lambda: os.getenv("GOOGLE_OAUTH_ACCESS_TOKEN", "").strip()
    )
    clinic_alert_email: str = Field(
        default_factory=lambda: os.getenv(
            "CLINIC_ALERT_EMAIL", "clinic-alerts@careloop.example.org"
        ).strip()
    )

    cors_origins_raw: str = Field(
        default_factory=lambda: os.getenv(
            "CORS_ORIGINS",
            "http://localhost:4200,http://127.0.0.1:4200,"
            "https://geminisprint26del-4619.web.app,https://geminisprint26del-4619.firebaseapp.com",
        )
    )

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.cors_origins_raw.split(",") if o.strip()]


def _load_dotenv_if_present() -> None:
    """Lightweight .env loader so secrets stay out of source code."""
    for candidate in (".env", "../.env"):
        if os.path.isfile(candidate):
            with open(candidate, encoding="utf-8") as fh:
                for raw_line in fh:
                    line = raw_line.strip()
                    if not line or line.startswith("#") or "=" not in line:
                        continue
                    key, val = line.split("=", 1)
                    key = key.strip()
                    val = val.strip().strip('"').strip("'")
                    if key and key not in os.environ:
                        os.environ[key] = val
            break


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    _load_dotenv_if_present()
    return Settings()
