"""Dual-mode repository supporting SQLite (local dev) and Cloud Firestore Native (GCP prod)."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from functools import lru_cache
from typing import Any

from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from .config import Settings, get_settings
from .models import (
    AuthAccountModel,
    Base,
    CareEpisodeModel,
    DoctorModel,
    MedicalContextSnapshotModel,
    MedicalDocumentModel,
    PatientModel,
    PrescriptionModel,
    RecoveryLogModel,
    SoapNoteModel,
)


def _iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _dt_to_iso(val: datetime | str | None) -> str | None:
    if val is None:
        return None
    if isinstance(val, str):
        return val
    if val.tzinfo is None:
        val = val.replace(tzinfo=timezone.utc)
    return val.isoformat()


class SQLiteRepository:
    """SQLAlchemy 2.0 relational implementation of all 8 core CareLoop AI tables."""

    def __init__(self, sqlite_url: str) -> None:
        connect_args = {"check_same_thread": False} if sqlite_url.startswith("sqlite") else {}
        self.engine = create_engine(sqlite_url, connect_args=connect_args, future=True)
        Base.metadata.create_all(self.engine)
        self.SessionLocal = sessionmaker(bind=self.engine, expire_on_commit=False)

    def upsert_doctor(self, data: dict[str, Any]) -> dict[str, Any]:
        doc_id = data.get("id") or str(uuid.uuid4())
        with self.SessionLocal() as db:
            obj = db.get(DoctorModel, doc_id)
            if obj is None:
                obj = DoctorModel(
                    id=doc_id,
                    full_name=data["full_name"],
                    specialty=data["specialty"],
                    clinic_name=data["clinic_name"],
                )
                db.add(obj)
            else:
                obj.full_name = data["full_name"]
                obj.specialty = data["specialty"]
                obj.clinic_name = data["clinic_name"]
            db.commit()
            return {
                "id": obj.id,
                "full_name": obj.full_name,
                "specialty": obj.specialty,
                "clinic_name": obj.clinic_name,
            }

    def get_doctor(self, doctor_id: str) -> dict[str, Any] | None:
        with self.SessionLocal() as db:
            obj = db.get(DoctorModel, doctor_id)
            if not obj:
                return None
            return {
                "id": obj.id,
                "full_name": obj.full_name,
                "specialty": obj.specialty,
                "clinic_name": obj.clinic_name,
            }

    def list_doctors(self) -> list[dict[str, Any]]:
        with self.SessionLocal() as db:
            rows = db.scalars(select(DoctorModel)).all()
            return [
                {
                    "id": r.id,
                    "full_name": r.full_name,
                    "specialty": r.specialty,
                    "clinic_name": r.clinic_name,
                }
                for r in rows
            ]

    def upsert_patient(self, data: dict[str, Any]) -> dict[str, Any]:
        pat_id = data.get("id") or str(uuid.uuid4())
        with self.SessionLocal() as db:
            obj = db.get(PatientModel, pat_id)
            if obj is None:
                existing = db.scalar(
                    select(PatientModel).where(
                        PatientModel.phone_or_email == data["phone_or_email"]
                    )
                )
                obj = existing
            if obj is None:
                obj = PatientModel(
                    id=pat_id,
                    full_name=data["full_name"],
                    preferred_lang=data.get("preferred_lang", "en"),
                    phone_or_email=data["phone_or_email"],
                    chronic_profile=data.get("chronic_profile", {}),
                )
                db.add(obj)
            else:
                obj.full_name = data.get("full_name", obj.full_name)
                obj.preferred_lang = data.get("preferred_lang", obj.preferred_lang)
                if "chronic_profile" in data and data["chronic_profile"]:
                    obj.chronic_profile = data["chronic_profile"]
            db.commit()
            return self._patient_dict(obj)

    def get_patient(self, patient_id: str) -> dict[str, Any] | None:
        with self.SessionLocal() as db:
            obj = db.get(PatientModel, patient_id)
            return self._patient_dict(obj) if obj else None

    def list_patients(self) -> list[dict[str, Any]]:
        with self.SessionLocal() as db:
            return [self._patient_dict(p) for p in db.scalars(select(PatientModel)).all()]

    def add_medical_document(self, data: dict[str, Any]) -> dict[str, Any]:
        doc_id = data.get("id") or str(uuid.uuid4())
        with self.SessionLocal() as db:
            existing = db.get(MedicalDocumentModel, doc_id)
            if existing:
                return self._med_doc_dict(existing)
            obj = MedicalDocumentModel(
                id=doc_id,
                patient_id=data["patient_id"],
                doc_type=data["doc_type"],
                storage_url=data["storage_url"],
                extracted_metadata=data.get("extracted_metadata", {}),
            )
            db.add(obj)
            db.commit()
            return self._med_doc_dict(obj)

    def list_medical_documents(self, patient_id: str) -> list[dict[str, Any]]:
        with self.SessionLocal() as db:
            rows = db.scalars(
                select(MedicalDocumentModel)
                .where(MedicalDocumentModel.patient_id == patient_id)
                .order_by(MedicalDocumentModel.uploaded_at.desc())
            ).all()
            return [self._med_doc_dict(r) for r in rows]

    def create_or_update_episode(self, data: dict[str, Any]) -> dict[str, Any]:
        ep_id = data.get("id") or str(uuid.uuid4())
        with self.SessionLocal() as db:
            obj = db.get(CareEpisodeModel, ep_id)
            if obj is None:
                obj = CareEpisodeModel(
                    id=ep_id,
                    patient_id=data["patient_id"],
                    doctor_id=data.get("doctor_id"),
                    status=data.get("status", "INTAKE_IN_PROGRESS"),
                    is_urgent=bool(data.get("is_urgent", False)),
                    urgent_reason=data.get("urgent_reason"),
                    diet_rules=data.get("diet_rules", {}),
                )
                if data.get("created_at") and isinstance(data["created_at"], datetime):
                    obj.created_at = data["created_at"]
                if data.get("verified_at") and isinstance(data["verified_at"], datetime):
                    obj.verified_at = data["verified_at"]
                db.add(obj)
            else:
                for field in ("doctor_id", "status", "urgent_reason", "diet_rules"):
                    if field in data:
                        setattr(obj, field, data[field])
                if "is_urgent" in data:
                    obj.is_urgent = bool(data["is_urgent"])
                if "verified_at" in data:
                    val = data["verified_at"]
                    if isinstance(val, str):
                        val = datetime.fromisoformat(val)
                    obj.verified_at = val
            db.commit()
            return self._episode_dict(obj)

    def get_episode(self, episode_id: str) -> dict[str, Any] | None:
        with self.SessionLocal() as db:
            obj = db.get(CareEpisodeModel, episode_id)
            return self._episode_dict(obj) if obj else None

    def list_episodes(self) -> list[dict[str, Any]]:
        with self.SessionLocal() as db:
            rows = db.scalars(
                select(CareEpisodeModel).order_by(CareEpisodeModel.created_at.desc())
            ).all()
            return [self._episode_dict(r) for r in rows]

    def upsert_context_snapshot(self, data: dict[str, Any]) -> dict[str, Any]:
        with self.SessionLocal() as db:
            obj = db.scalar(
                select(MedicalContextSnapshotModel).where(
                    MedicalContextSnapshotModel.episode_id == data["episode_id"]
                )
            )
            if obj is None:
                obj = MedicalContextSnapshotModel(
                    id=data.get("id") or str(uuid.uuid4()),
                    episode_id=data["episode_id"],
                    patient_id=data["patient_id"],
                    longitudinal_summary=data.get("longitudinal_summary", {}),
                    source_document_ids=data.get("source_document_ids", []),
                )
                db.add(obj)
            else:
                obj.longitudinal_summary = data.get(
                    "longitudinal_summary", obj.longitudinal_summary
                )
                obj.source_document_ids = data.get(
                    "source_document_ids", obj.source_document_ids
                )
            db.commit()
            return {
                "id": obj.id,
                "episode_id": obj.episode_id,
                "patient_id": obj.patient_id,
                "longitudinal_summary": obj.longitudinal_summary,
                "source_document_ids": obj.source_document_ids,
                "generated_at": _dt_to_iso(obj.generated_at),
            }

    def get_context_snapshot(self, episode_id: str) -> dict[str, Any] | None:
        with self.SessionLocal() as db:
            obj = db.scalar(
                select(MedicalContextSnapshotModel).where(
                    MedicalContextSnapshotModel.episode_id == episode_id
                )
            )
            if not obj:
                return None
            return {
                "id": obj.id,
                "episode_id": obj.episode_id,
                "patient_id": obj.patient_id,
                "longitudinal_summary": obj.longitudinal_summary,
                "source_document_ids": obj.source_document_ids,
                "generated_at": _dt_to_iso(obj.generated_at),
            }

    def upsert_soap_note(self, data: dict[str, Any]) -> dict[str, Any]:
        with self.SessionLocal() as db:
            obj = db.scalar(
                select(SoapNoteModel).where(SoapNoteModel.episode_id == data["episode_id"])
            )
            if obj is None:
                obj = SoapNoteModel(
                    id=data.get("id") or str(uuid.uuid4()),
                    episode_id=data["episode_id"],
                    subjective=data.get("subjective", ""),
                    objective_biomarkers=data.get("objective_biomarkers", []),
                    red_flags=data.get("red_flags", []),
                    is_doctor_verified=bool(data.get("is_doctor_verified", False)),
                )
                db.add(obj)
            else:
                if "subjective" in data and data["subjective"] is not None:
                    obj.subjective = data["subjective"]
                if "objective_biomarkers" in data and data["objective_biomarkers"] is not None:
                    obj.objective_biomarkers = data["objective_biomarkers"]
                if "red_flags" in data and data["red_flags"] is not None:
                    obj.red_flags = data["red_flags"]
                if "is_doctor_verified" in data:
                    obj.is_doctor_verified = bool(data["is_doctor_verified"])
            db.commit()
            return self._soap_dict(obj)

    def get_soap_note(self, episode_id: str) -> dict[str, Any] | None:
        with self.SessionLocal() as db:
            obj = db.scalar(
                select(SoapNoteModel).where(SoapNoteModel.episode_id == episode_id)
            )
            return self._soap_dict(obj) if obj else None

    def add_or_update_prescription(self, data: dict[str, Any]) -> dict[str, Any]:
        rx_id = data.get("id") or str(uuid.uuid4())
        with self.SessionLocal() as db:
            obj = db.get(PrescriptionModel, rx_id)
            if obj is None:
                obj = PrescriptionModel(
                    id=rx_id,
                    episode_id=data["episode_id"],
                    uploaded_by_role=data["uploaded_by_role"],
                    raw_file_url=data["raw_file_url"],
                    source_language=data.get("source_language", "en"),
                    digitized_items=data.get("digitized_items", []),
                    diet_restrictions=data.get("diet_restrictions", []),
                    is_verified=bool(data.get("is_verified", False)),
                )
                db.add(obj)
            else:
                for field in ("digitized_items", "diet_restrictions", "source_language"):
                    if field in data and data[field] is not None:
                        setattr(obj, field, data[field])
                if "is_verified" in data:
                    obj.is_verified = bool(data["is_verified"])
            db.commit()
            return self._rx_dict(obj)

    def list_prescriptions(self, episode_id: str) -> list[dict[str, Any]]:
        with self.SessionLocal() as db:
            rows = db.scalars(
                select(PrescriptionModel)
                .where(PrescriptionModel.episode_id == episode_id)
                .order_by(PrescriptionModel.created_at.desc())
            ).all()
            return [self._rx_dict(r) for r in rows]

    def verify_episode_prescriptions(
        self, episode_id: str, digitized_items_override: list[dict[str, Any]] | None = None
    ) -> list[dict[str, Any]]:
        with self.SessionLocal() as db:
            rows = db.scalars(
                select(PrescriptionModel).where(PrescriptionModel.episode_id == episode_id)
            ).all()
            if not rows and digitized_items_override is not None:
                new_rx = PrescriptionModel(
                    id=str(uuid.uuid4()),
                    episode_id=episode_id,
                    uploaded_by_role="DOCTOR",
                    raw_file_url="manual://doctor-entered",
                    source_language="en",
                    digitized_items=digitized_items_override,
                    diet_restrictions=[],
                    is_verified=True,
                )
                db.add(new_rx)
                rows = [new_rx]
            else:
                for idx, r in enumerate(rows):
                    if idx == 0 and digitized_items_override is not None:
                        r.digitized_items = digitized_items_override
                    r.is_verified = True
            db.commit()
            return [self._rx_dict(r) for r in rows]

    def add_recovery_log(self, data: dict[str, Any]) -> dict[str, Any]:
        log_id = data.get("id") or str(uuid.uuid4())
        with self.SessionLocal() as db:
            existing = db.get(RecoveryLogModel, log_id)
            if existing:
                return self._log_dict(existing)
            obj = RecoveryLogModel(
                id=log_id,
                episode_id=data["episode_id"],
                log_type=data["log_type"],
                photo_url=data.get("photo_url"),
                verdict=data["verdict"],
                ai_feedback=data["ai_feedback"],
                triggered_urgent_flag=bool(data.get("triggered_urgent_flag", False)),
            )
            db.add(obj)
            db.commit()
            return self._log_dict(obj)

    def list_recovery_logs(self, episode_id: str) -> list[dict[str, Any]]:
        with self.SessionLocal() as db:
            rows = db.scalars(
                select(RecoveryLogModel)
                .where(RecoveryLogModel.episode_id == episode_id)
                .order_by(RecoveryLogModel.logged_at.desc())
            ).all()
            return [self._log_dict(r) for r in rows]

    def get_auth_account(self, identifier: str) -> dict[str, Any] | None:
        norm = identifier.strip().lower()
        with self.SessionLocal() as db:
            obj = db.get(AuthAccountModel, norm)
            if not obj:
                return None
            return {
                "identifier": obj.identifier,
                "user_id": obj.user_id,
                "role": obj.role,
                "password_hash": obj.password_hash,
                "auth_provider": obj.auth_provider,
                "created_at": _dt_to_iso(obj.created_at),
            }

    def upsert_auth_account(self, data: dict[str, Any]) -> dict[str, Any]:
        norm = data["identifier"].strip().lower()
        with self.SessionLocal() as db:
            obj = db.get(AuthAccountModel, norm)
            if obj is None:
                obj = AuthAccountModel(
                    identifier=norm,
                    user_id=data["user_id"],
                    role=data["role"].upper(),
                    password_hash=data.get("password_hash"),
                    auth_provider=data.get("auth_provider", "PASSWORD"),
                )
                db.add(obj)
            else:
                obj.user_id = data.get("user_id", obj.user_id)
                obj.role = data.get("role", obj.role).upper()
                if data.get("password_hash") is not None:
                    obj.password_hash = data["password_hash"]
                if data.get("auth_provider"):
                    obj.auth_provider = data["auth_provider"]
            db.commit()
            return {
                "identifier": obj.identifier,
                "user_id": obj.user_id,
                "role": obj.role,
                "password_hash": obj.password_hash,
                "auth_provider": obj.auth_provider,
                "created_at": _dt_to_iso(obj.created_at),
            }

    @staticmethod
    def _patient_dict(obj: PatientModel) -> dict[str, Any]:
        return {
            "id": obj.id,
            "full_name": obj.full_name,
            "preferred_lang": obj.preferred_lang,
            "phone_or_email": obj.phone_or_email,
            "chronic_profile": obj.chronic_profile or {},
        }

    @staticmethod
    def _med_doc_dict(obj: MedicalDocumentModel) -> dict[str, Any]:
        return {
            "id": obj.id,
            "patient_id": obj.patient_id,
            "doc_type": obj.doc_type,
            "storage_url": obj.storage_url,
            "extracted_metadata": obj.extracted_metadata or {},
            "uploaded_at": _dt_to_iso(obj.uploaded_at),
        }

    @staticmethod
    def _episode_dict(obj: CareEpisodeModel) -> dict[str, Any]:
        return {
            "id": obj.id,
            "patient_id": obj.patient_id,
            "doctor_id": obj.doctor_id,
            "status": obj.status,
            "is_urgent": bool(obj.is_urgent),
            "urgent_reason": obj.urgent_reason,
            "diet_rules": obj.diet_rules or {},
            "created_at": _dt_to_iso(obj.created_at),
            "verified_at": _dt_to_iso(obj.verified_at),
        }

    @staticmethod
    def _soap_dict(obj: SoapNoteModel) -> dict[str, Any]:
        return {
            "id": obj.id,
            "episode_id": obj.episode_id,
            "subjective": obj.subjective,
            "objective_biomarkers": obj.objective_biomarkers or [],
            "red_flags": obj.red_flags or [],
            "is_doctor_verified": bool(obj.is_doctor_verified),
            "updated_at": _dt_to_iso(obj.updated_at),
        }

    @staticmethod
    def _rx_dict(obj: PrescriptionModel) -> dict[str, Any]:
        return {
            "id": obj.id,
            "episode_id": obj.episode_id,
            "uploaded_by_role": obj.uploaded_by_role,
            "raw_file_url": obj.raw_file_url,
            "source_language": obj.source_language,
            "digitized_items": obj.digitized_items or [],
            "diet_restrictions": obj.diet_restrictions or [],
            "is_verified": bool(obj.is_verified),
            "created_at": _dt_to_iso(obj.created_at),
        }

    @staticmethod
    def _log_dict(obj: RecoveryLogModel) -> dict[str, Any]:
        return {
            "id": obj.id,
            "episode_id": obj.episode_id,
            "log_type": obj.log_type,
            "photo_url": obj.photo_url,
            "verdict": obj.verdict,
            "ai_feedback": obj.ai_feedback,
            "triggered_urgent_flag": bool(obj.triggered_urgent_flag),
            "logged_at": _dt_to_iso(obj.logged_at),
        }


class FirestoreRepository:
    """Cloud Firestore Native implementation mapping 1:1 to the 8 CareLoop AI entities."""

    def __init__(self, project_id: str, database: str = "(default)") -> None:
        from google.cloud import firestore

        self.db = firestore.Client(project=project_id, database=database)

    def upsert_doctor(self, data: dict[str, Any]) -> dict[str, Any]:
        doc_id = data.get("id") or str(uuid.uuid4())
        payload = {
            "id": doc_id,
            "full_name": data["full_name"],
            "specialty": data["specialty"],
            "clinic_name": data["clinic_name"],
        }
        self.db.collection("doctors").document(doc_id).set(payload, merge=True)
        return payload

    def get_doctor(self, doctor_id: str) -> dict[str, Any] | None:
        snap = self.db.collection("doctors").document(doctor_id).get()
        return snap.to_dict() if snap.exists else None

    def list_doctors(self) -> list[dict[str, Any]]:
        return [d.to_dict() for d in self.db.collection("doctors").stream()]

    def upsert_patient(self, data: dict[str, Any]) -> dict[str, Any]:
        pat_id = data.get("id") or str(uuid.uuid4())
        payload = {
            "id": pat_id,
            "full_name": data["full_name"],
            "preferred_lang": data.get("preferred_lang", "en"),
            "phone_or_email": data["phone_or_email"],
            "chronic_profile": data.get("chronic_profile", {}),
        }
        self.db.collection("patients").document(pat_id).set(payload, merge=True)
        return self.db.collection("patients").document(pat_id).get().to_dict() or payload

    def get_patient(self, patient_id: str) -> dict[str, Any] | None:
        snap = self.db.collection("patients").document(patient_id).get()
        return snap.to_dict() if snap.exists else None

    def list_patients(self) -> list[dict[str, Any]]:
        return [d.to_dict() for d in self.db.collection("patients").stream()]

    def add_medical_document(self, data: dict[str, Any]) -> dict[str, Any]:
        doc_id = data.get("id") or str(uuid.uuid4())
        payload = {
            "id": doc_id,
            "patient_id": data["patient_id"],
            "doc_type": data["doc_type"],
            "storage_url": data["storage_url"],
            "extracted_metadata": data.get("extracted_metadata", {}),
            "uploaded_at": data.get("uploaded_at") or _iso_now(),
        }
        self.db.collection("medical_documents").document(doc_id).set(payload, merge=True)
        return payload

    def list_medical_documents(self, patient_id: str) -> list[dict[str, Any]]:
        snaps = (
            self.db.collection("medical_documents")
            .where("patient_id", "==", patient_id)
            .stream()
        )
        items = [s.to_dict() for s in snaps]
        items.sort(key=lambda x: x.get("uploaded_at") or "", reverse=True)
        return items

    def create_or_update_episode(self, data: dict[str, Any]) -> dict[str, Any]:
        ep_id = data.get("id") or str(uuid.uuid4())
        ref = self.db.collection("care_episodes").document(ep_id)
        snap = ref.get()
        existing = snap.to_dict() if snap.exists else {}
        payload = {
            "id": ep_id,
            "patient_id": data.get("patient_id", existing.get("patient_id")),
            "doctor_id": data.get("doctor_id", existing.get("doctor_id")),
            "status": data.get("status", existing.get("status", "INTAKE_IN_PROGRESS")),
            "is_urgent": bool(data.get("is_urgent", existing.get("is_urgent", False))),
            "urgent_reason": (
                data["urgent_reason"]
                if "urgent_reason" in data
                else existing.get("urgent_reason")
            ),
            "diet_rules": data.get("diet_rules", existing.get("diet_rules", {})),
            "created_at": _dt_to_iso(data.get("created_at"))
            or existing.get("created_at")
            or _iso_now(),
            "verified_at": _dt_to_iso(data.get("verified_at"))
            if "verified_at" in data
            else existing.get("verified_at"),
        }
        ref.set(payload)
        return payload

    def get_episode(self, episode_id: str) -> dict[str, Any] | None:
        snap = self.db.collection("care_episodes").document(episode_id).get()
        return snap.to_dict() if snap.exists else None

    def list_episodes(self) -> list[dict[str, Any]]:
        items = [s.to_dict() for s in self.db.collection("care_episodes").stream()]
        items.sort(key=lambda x: x.get("created_at") or "", reverse=True)
        return items

    def upsert_context_snapshot(self, data: dict[str, Any]) -> dict[str, Any]:
        ep_id = data["episode_id"]
        payload = {
            "id": data.get("id") or f"ctx-{ep_id}",
            "episode_id": ep_id,
            "patient_id": data["patient_id"],
            "longitudinal_summary": data.get("longitudinal_summary", {}),
            "source_document_ids": data.get("source_document_ids", []),
            "generated_at": _iso_now(),
        }
        self.db.collection("medical_context_snapshots").document(ep_id).set(payload)
        return payload

    def get_context_snapshot(self, episode_id: str) -> dict[str, Any] | None:
        snap = self.db.collection("medical_context_snapshots").document(episode_id).get()
        return snap.to_dict() if snap.exists else None

    def upsert_soap_note(self, data: dict[str, Any]) -> dict[str, Any]:
        ep_id = data["episode_id"]
        ref = self.db.collection("soap_notes").document(ep_id)
        snap = ref.get()
        existing = snap.to_dict() if snap.exists else {}
        payload = {
            "id": data.get("id") or existing.get("id") or f"soap-{ep_id}",
            "episode_id": ep_id,
            "subjective": (
                data["subjective"]
                if data.get("subjective") is not None
                else existing.get("subjective", "")
            ),
            "objective_biomarkers": (
                data["objective_biomarkers"]
                if data.get("objective_biomarkers") is not None
                else existing.get("objective_biomarkers", [])
            ),
            "red_flags": (
                data["red_flags"]
                if data.get("red_flags") is not None
                else existing.get("red_flags", [])
            ),
            "is_doctor_verified": bool(
                data["is_doctor_verified"]
                if "is_doctor_verified" in data
                else existing.get("is_doctor_verified", False)
            ),
            "updated_at": _iso_now(),
        }
        ref.set(payload)
        return payload

    def get_soap_note(self, episode_id: str) -> dict[str, Any] | None:
        snap = self.db.collection("soap_notes").document(episode_id).get()
        return snap.to_dict() if snap.exists else None

    def add_or_update_prescription(self, data: dict[str, Any]) -> dict[str, Any]:
        rx_id = data.get("id") or str(uuid.uuid4())
        ref = self.db.collection("prescriptions").document(rx_id)
        snap = ref.get()
        existing = snap.to_dict() if snap.exists else {}
        payload = {
            "id": rx_id,
            "episode_id": data.get("episode_id", existing.get("episode_id")),
            "uploaded_by_role": data.get("uploaded_by_role", existing.get("uploaded_by_role")),
            "raw_file_url": data.get("raw_file_url", existing.get("raw_file_url")),
            "source_language": data.get(
                "source_language", existing.get("source_language", "en")
            ),
            "digitized_items": data.get(
                "digitized_items", existing.get("digitized_items", [])
            ),
            "diet_restrictions": data.get(
                "diet_restrictions", existing.get("diet_restrictions", [])
            ),
            "is_verified": bool(
                data["is_verified"]
                if "is_verified" in data
                else existing.get("is_verified", False)
            ),
            "created_at": existing.get("created_at") or _iso_now(),
        }
        ref.set(payload)
        return payload

    def list_prescriptions(self, episode_id: str) -> list[dict[str, Any]]:
        snaps = (
            self.db.collection("prescriptions").where("episode_id", "==", episode_id).stream()
        )
        items = [s.to_dict() for s in snaps]
        items.sort(key=lambda x: x.get("created_at") or "", reverse=True)
        return items

    def verify_episode_prescriptions(
        self, episode_id: str, digitized_items_override: list[dict[str, Any]] | None = None
    ) -> list[dict[str, Any]]:
        existing = self.list_prescriptions(episode_id)
        if not existing and digitized_items_override is not None:
            return [
                self.add_or_update_prescription(
                    {
                        "episode_id": episode_id,
                        "uploaded_by_role": "DOCTOR",
                        "raw_file_url": "manual://doctor-entered",
                        "source_language": "en",
                        "digitized_items": digitized_items_override,
                        "diet_restrictions": [],
                        "is_verified": True,
                    }
                )
            ]
        out: list[dict[str, Any]] = []
        for idx, item in enumerate(existing):
            upd = dict(item)
            upd["is_verified"] = True
            if idx == 0 and digitized_items_override is not None:
                upd["digitized_items"] = digitized_items_override
            out.append(self.add_or_update_prescription(upd))
        return out

    def add_recovery_log(self, data: dict[str, Any]) -> dict[str, Any]:
        log_id = data.get("id") or str(uuid.uuid4())
        payload = {
            "id": log_id,
            "episode_id": data["episode_id"],
            "log_type": data["log_type"],
            "photo_url": data.get("photo_url"),
            "verdict": data["verdict"],
            "ai_feedback": data["ai_feedback"],
            "triggered_urgent_flag": bool(data.get("triggered_urgent_flag", False)),
            "logged_at": _iso_now(),
        }
        self.db.collection("recovery_logs").document(log_id).set(payload, merge=True)
        return payload

    def list_recovery_logs(self, episode_id: str) -> list[dict[str, Any]]:
        snaps = (
            self.db.collection("recovery_logs").where("episode_id", "==", episode_id).stream()
        )
        items = [s.to_dict() for s in snaps]
        items.sort(key=lambda x: x.get("logged_at") or "", reverse=True)
        return items

    def get_auth_account(self, identifier: str) -> dict[str, Any] | None:
        norm = identifier.strip().lower()
        doc = self.db.collection("auth_accounts").document(norm).get()
        return doc.to_dict() if doc.exists else None

    def upsert_auth_account(self, data: dict[str, Any]) -> dict[str, Any]:
        norm = data["identifier"].strip().lower()
        ref = self.db.collection("auth_accounts").document(norm)
        snap = ref.get()
        existing = (snap.to_dict() or {}) if snap.exists else {}
        payload = {
            **existing,
            "identifier": norm,
            "user_id": data.get("user_id", existing.get("user_id")),
            "role": data.get("role", existing.get("role", "PATIENT")).upper(),
            "auth_provider": data.get("auth_provider", existing.get("auth_provider", "PASSWORD")),
            "created_at": existing.get("created_at") or _iso_now(),
        }
        if data.get("password_hash") is not None:
            payload["password_hash"] = data["password_hash"]
        ref.set(payload, merge=True)
        return payload


@lru_cache(maxsize=1)
def get_repository() -> SQLiteRepository | FirestoreRepository:
    settings: Settings = get_settings()
    if settings.data_backend == "firestore":
        return FirestoreRepository(
            project_id=settings.gcp_project_id,
            database=settings.firestore_database,
        )
    return SQLiteRepository(sqlite_url=settings.sqlite_url)
