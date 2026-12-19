"""Pydantic v2 request/response models and Gemini Structured Output schemas."""

from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field

EpisodeStatus = Literal[
    "INTAKE_IN_PROGRESS",
    "PENDING_DOCTOR_REVIEW",
    "DOCTOR_VERIFIED",
    "ACTIVE_RECOVERY",
]
RoleType = Literal["PATIENT", "DOCTOR"]
RecoveryLogType = Literal["MEAL_CHECK", "SYMPTOM", "WOUND"]
VerdictType = Literal["GREEN", "AMBER", "RED"]


# ============================================================================
# Gemini Structured Output Schemas (kept flat & concise per structured-output docs)
# ============================================================================


class BiomarkerItem(BaseModel):
    name: str = Field(description="Biomarker or vital sign name, e.g. HbA1c or Blood Pressure.")
    observed: str = Field(description="Observed value with units, e.g. 8.6% or 164/98 mmHg.")
    reference: str = Field(description="Normal clinical reference range.")
    date: str = Field(description="Date label from report or clinic triage.")
    source: str = Field(description="Source document or Clinic Triage.")
    flag: str = Field(description="One of Critical, High, Low, or Normal.")


class RedFlagItem(BaseModel):
    severity: str = Field(description="One of CRITICAL, WARNING, or GOOD.")
    title: str = Field(description="Short clinical headline.")
    detail: str = Field(description="Concise clinical explanation and recommended rule-out.")


class LongitudinalSummaryPayload(BaseModel):
    chronic_conditions: list[str] = Field(description="Known chronic diagnoses.")
    past_medications: list[str] = Field(description="Previously prescribed medications.")
    allergies: list[str] = Field(description="Documented drug or food allergies.")
    key_trends: str = Field(description="2-3 sentence synthesis of longitudinal biomarker trends.")
    clinical_plan_draft: str = Field(description="Editable 2-4 bullet draft plan for the doctor.")


class IntakeTriageStructuredOutput(BaseModel):
    longitudinal_summary: LongitudinalSummaryPayload
    subjective: str = Field(
        description="Concise English clinical summary of patient's vernacular symptoms & duration."
    )
    objective_biomarkers: list[BiomarkerItem]
    red_flags: list[RedFlagItem]
    is_urgent: bool = Field(
        description="True ONLY if genuine clinical red flags or unstable vitals/biomarkers exist."
    )
    urgent_reason: str | None = Field(
        description="Short clinical reason shown in Doctor Dashboard urgent badge tooltip, or null."
    )


class DigitizedMedicineItem(BaseModel):
    medicine_name: str = Field(description="Standardized generic/brand medicine name.")
    dose: str = Field(description="Dosage strength, e.g. 40 mg or 500 mg.")
    frequency: str = Field(description="Frequency code and slot, e.g. OD (Morning) or BD (After meals).")
    timing: str = Field(description="Duration or exact timing, e.g. 30 days or Morning/Night.")
    context_note: str = Field(
        description="Plain-language vernacular + English instruction tied to patient history."
    )


class ScheduleItem(BaseModel):
    time_label: str = Field(description="Clock time(s), e.g. 08:00 AM or 01:30 & 08:30 PM.")
    recurrence: str = Field(description="Schedule window, e.g. Daily • 30 days.")
    instruction: str = Field(description="Actionable patient instruction.")
    start_date: str | None = Field(default="2026-12-19", description="Calendar start date YYYY-MM-DD.")
    end_date: str | None = Field(default="2027-01-17", description="Calendar end date YYYY-MM-DD.")
    time_24h: str | None = Field(default="08:00", description="24-hour clock time HH:MM.")
    recurrence_rule: str | None = Field(default="DAILY", description="DAILY, TWICE_DAILY, WEEKLY, or ONCE.")
    linked_item: str | None = Field(default=None, description="Attached medication, diet rule, or guideline.")


class PrescriptionDigitizeStructuredOutput(BaseModel):
    source_language: str = Field(description="Detected ISO language code, e.g. en, hi, ta, mr.")
    digitized_items: list[DigitizedMedicineItem]
    diet_restrictions: list[str] = Field(
        description="Clinical diet rule tags, e.g. low_sodium, diabetic_low_gi, renal, post_op."
    )
    dietary_guidelines: list[str] = Field(
        description="Practical Indian dietary rules tailored to the patient's comorbidities."
    )
    medication_schedules: list[ScheduleItem]
    dietary_schedules: list[ScheduleItem]
    guidelines_schedules: list[ScheduleItem]


class RecoveryLogStructuredOutput(BaseModel):
    verdict: VerdictType = Field(description="Compliance or clinical safety verdict: GREEN, AMBER, or RED.")
    ai_feedback: str = Field(
        description="Warm, plain-language guidance in the patient's preferred language + English."
    )
    indian_dietary_swaps: list[str] = Field(
        description="Practical home-cooked Indian swaps (for MEAL_CHECK) or self-care steps."
    )
    triggered_urgent_flag: bool = Field(
        description="True when verdict is RED or severe infection/clinical red-flag symptoms appear."
    )
    escalation_reason: str | None = Field(
        description="Short clinical escalation summary for the clinic care team if RED, else null."
    )


# ============================================================================
# API Request / Response Schemas
# ============================================================================


class FollowupAppointment(BaseModel):
    date: str = Field(default="2026-12-26", description="Follow-up appointment date YYYY-MM-DD.")
    time: str = Field(default="10:30", description="Follow-up appointment 24h time HH:MM.")
    mode: str = Field(default="In-Clinic OPD", description="In-Clinic OPD or Tele-Consult.")
    notes: str = Field(default="Follow-up lab & vitals review with Dr. Sharma.")


class VerifyEpisodeRequest(BaseModel):
    diet_reviewed: bool = True
    medications_reviewed: bool = True
    guidelines_reviewed: bool = True
    subjective_override: str | None = None
    clinical_plan_override: str | None = None
    digitized_items_override: list[dict[str, Any]] | None = None
    diet_rules_override: dict[str, Any] | None = None
    followup_days: int = Field(default=7, ge=1, le=90)
    followup_appointment: FollowupAppointment | None = None


class LoginRequest(BaseModel):
    role: RoleType
    profile_id: str = Field(min_length=3, max_length=64)
    email: str | None = None


class PasswordRegisterRequest(BaseModel):
    role: RoleType
    identifier: str = Field(min_length=3, max_length=160, description="Username or email address.")
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=160)
    specialty: str = Field(default="Internal Medicine", max_length=120)
    clinic_name: str = Field(default="CareLoop Multispecialty OPD", max_length=200)
    preferred_lang: str = Field(default="en", max_length=16)
    age_sex: str = Field(default="Adult", max_length=16)


class PasswordLoginRequest(BaseModel):
    role: RoleType
    identifier: str = Field(min_length=3, max_length=160, description="Username or email address.")
    password: str = Field(min_length=1, max_length=128)


class GoogleSSOLoginRequest(BaseModel):
    role: RoleType
    credential: str = Field(min_length=20, description="Google Identity Services ID Token JWT.")
    nonce: str | None = None
    client_id: str | None = None


class GoogleClientConfigUpdateRequest(BaseModel):
    client_id: str = Field(min_length=10, max_length=256)


class SoapUpdateRequest(BaseModel):
    subjective: str | None = None
    objective_biomarkers: list[dict[str, Any]] | None = None
    red_flags: list[dict[str, Any]] | None = None
    diet_rules: dict[str, Any] | None = None
    digitized_items: list[dict[str, Any]] | None = None


class MedicationCheckRequest(BaseModel):
    medicine_name: str = Field(min_length=1, max_length=160)
    slot: Literal["MORNING", "AFTERNOON", "NIGHT"]
    taken: bool = True


class OAuthTokenUpdateRequest(BaseModel):
    client_id: str | None = None
    client_secret: str | None = None
    access_token: str


class PatientCalendarSyncRequest(BaseModel):
    patient_email: str | None = None
    patient_access_token: str | None = None


class PatientCheckInRequest(BaseModel):
    doctor_id: str = Field(default="doc-ananya-001")
    check_in_type: Literal["CLINIC_CHECKIN", "PLAN_REVIEW"] = "CLINIC_CHECKIN"
    notes: str = Field(default="", max_length=1000)


class GeminiKeyUpdateRequest(BaseModel):
    api_key: str = Field(min_length=10, max_length=256)



