"""SQLAlchemy 2.0 relational models implementing all 8 core CareLoop AI tables."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, ForeignKey, JSON, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return str(uuid.uuid4())


class Base(DeclarativeBase):
    pass


class PatientModel(Base):
    __tablename__ = "patients"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    preferred_lang: Mapped[str] = mapped_column(String(32), nullable=False, default="en")
    phone_or_email: Mapped[str] = mapped_column(String(160), unique=True, nullable=False)
    chronic_profile: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)


class DoctorModel(Base):
    __tablename__ = "doctors"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    specialty: Mapped[str] = mapped_column(String(120), nullable=False)
    clinic_name: Mapped[str] = mapped_column(String(200), nullable=False)


class MedicalDocumentModel(Base):
    __tablename__ = "medical_documents"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    patient_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    doc_type: Mapped[str] = mapped_column(String(64), nullable=False)
    storage_url: Mapped[str] = mapped_column(String(512), nullable=False)
    extracted_metadata: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CareEpisodeModel(Base):
    __tablename__ = "care_episodes"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    patient_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    doctor_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("doctors.id", ondelete="SET NULL"), nullable=True, index=True
    )
    status: Mapped[str] = mapped_column(
        String(40), nullable=False, default="INTAKE_IN_PROGRESS", index=True
    )
    is_urgent: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    urgent_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    diet_rules: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class MedicalContextSnapshotModel(Base):
    __tablename__ = "medical_context_snapshots"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    episode_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("care_episodes.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    patient_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    longitudinal_summary: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    source_document_ids: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    generated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SoapNoteModel(Base):
    __tablename__ = "soap_notes"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    episode_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("care_episodes.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    subjective: Mapped[str] = mapped_column(Text, nullable=False, default="")
    objective_biomarkers: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    red_flags: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    is_doctor_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )


class PrescriptionModel(Base):
    __tablename__ = "prescriptions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    episode_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("care_episodes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    uploaded_by_role: Mapped[str] = mapped_column(String(16), nullable=False)
    raw_file_url: Mapped[str] = mapped_column(String(512), nullable=False)
    source_language: Mapped[str] = mapped_column(String(32), nullable=False, default="en")
    digitized_items: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    diet_restrictions: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    is_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class RecoveryLogModel(Base):
    __tablename__ = "recovery_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    episode_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("care_episodes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    log_type: Mapped[str] = mapped_column(String(24), nullable=False)
    photo_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    verdict: Mapped[str] = mapped_column(String(16), nullable=False)
    ai_feedback: Mapped[str] = mapped_column(Text, nullable=False)
    triggered_urgent_flag: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    logged_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AuthAccountModel(Base):
    __tablename__ = "auth_accounts"

    identifier: Mapped[str] = mapped_column(String(160), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    password_hash: Mapped[str | None] = mapped_column(String(256), nullable=True)
    auth_provider: Mapped[str] = mapped_column(String(24), nullable=False, default="PASSWORD")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

