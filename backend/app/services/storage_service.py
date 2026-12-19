"""Binary file storage service supporting local filesystem (dev) and Cloud Storage (prod)."""

from __future__ import annotations

import os
import re
import uuid
from functools import lru_cache
from pathlib import Path
from fastapi import HTTPException, status

from ..config import Settings, get_settings

ALLOWED_MIME_TYPES = {
    "application/pdf": ".pdf",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/heic": ".heic",
    "audio/webm": ".webm",
    "audio/ogg": ".ogg",
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/mp3": ".mp3",
    "audio/mpeg": ".mp3",
    "audio/mp4": ".m4a",
    "audio/m4a": ".m4a",
    "audio/aac": ".aac",
    "audio/opus": ".opus",
}
MAX_UPLOAD_BYTES = 15 * 1024 * 1024  # 15 MiB cap per uploaded file


def sanitize_filename(filename: str | None, fallback_ext: str = ".bin") -> str:
    if not filename:
        return f"upload-{uuid.uuid4().hex[:8]}{fallback_ext}"
    base = os.path.basename(filename)
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)[:96]
    return cleaned or f"upload-{uuid.uuid4().hex[:8]}{fallback_ext}"


class StorageService:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.mode = settings.storage_backend

    def save_binary(
        self,
        folder: str,
        filename: str | None,
        content_type: str | None,
        raw_bytes: bytes,
    ) -> tuple[str, str]:
        """Validate and store raw binary file; returns (storage_url, normalized_mime_type)."""
        if not raw_bytes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty.",
            )
        if len(raw_bytes) > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=413,
                detail="Uploaded file exceeds 15 MB limit.",
            )

        mime = (content_type or "application/octet-stream").lower().split(";")[0].strip()
        if mime == "image/jpg":
            mime = "image/jpeg"
        if mime not in ALLOWED_MIME_TYPES:
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail=f"Unsupported file type '{mime}'. Allowed: PDF, JPEG, PNG, WEBP, HEIC.",
            )

        safe_name = sanitize_filename(filename, ALLOWED_MIME_TYPES[mime])
        object_key = f"{folder.strip('/')}/{uuid.uuid4().hex[:10]}_{safe_name}"

        if self.mode == "gcs":
            from google.cloud import storage

            client = storage.Client(project=self.settings.gcp_project_id)
            bucket = client.bucket(self.settings.gcs_bucket_name)
            blob = bucket.blob(object_key)
            blob.upload_from_string(raw_bytes, content_type=mime)
            return f"gs://{self.settings.gcs_bucket_name}/{object_key}", mime

        base_dir = Path(self.settings.local_storage_dir)
        dest = base_dir / object_key
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(raw_bytes)
        return f"local://{object_key}", mime


@lru_cache(maxsize=1)
def get_storage_service() -> StorageService:
    return StorageService(get_settings())
