# Architectural Decisions & Trade-Offs (DECISIONS.md)

This document records the core technical decisions, budget trade-offs, clinical workflow rules, and security guardrails for **CareLoop AI**.

---

## 1. Build Type: Web App with Gemini Structured Outputs vs. Agentic App (ADK)
- **Decision:** Build a **Web Application (Angular 19 Standalone PWA + FastAPI) with bounded Gemini 4 Hydrogen features** (`google-genai` SDK + Pydantic v2 Structured Outputs), rather than an autonomous ADK agent.
- **Why:** Clinical workflows require deterministic state transitions and a strict human-in-the-loop **Mandatory Doctor Verification Gate** (`PENDING_DOCTOR_REVIEW` → `DOCTOR_VERIFIED` → `ACTIVE_RECOVERY`). Autonomous multi-step planning introduces latency, higher token spend, and clinical safety risk. Bounded multimodal extraction + JSON Schema outputs guarantee strict schema compliance, <5s latency, and predictable costs.
- **Trade-off:** Less open-ended conversational autonomy, in exchange for clinical safety, auditability, and cost control.

---

## 2. Production Database: Cloud Firestore Native vs. Cloud SQL for PostgreSQL
- **Decision:** Use **Cloud Firestore (Native mode in `asia-south1`)** in GCP production (**`$0.00/mo`** within free tier), while supporting **SQLAlchemy + SQLite** locally during development and automated `pytest` verification via a unified repository layer (`backend/app/repository.py`).
- **Why:** Even the smallest Cloud SQL PostgreSQL instance (`db-f1-micro`) is billed per hour (~$9–$12/month in `asia-south1`), breaching a strict **$5/month USD cash budget cap**. Firestore Native provides 1 GiB storage, 50,000 reads/day, and 20,000 writes/day for **$0.00/month**, scales to zero, and natively stores nested clinical JSON (`chronic_profile`, `longitudinal_summary`, `objective_biomarkers`, `digitized_items`, `diet_rules`).
- **Trade-off:** No cross-table SQL joins in Firestore; mitigated by CareLoop AI's episode-centric access patterns (`patient_id` and `episode_id` keys). Because SQLAlchemy 2.0 models (`backend/app/models.py`) are already implemented for all 8 core tables + `auth_accounts`, Cloud SQL PostgreSQL remains a zero-rewrite opt-in if deployed on an account with Google Cloud Free Trial / Startup credits.

---

## 3. Primary Region: `asia-south1` (Mumbai)
- **Decision:** Provision regional GCP resources (Cloud Run, Cloud Storage, Firestore, Artifact Registry) in `asia-south1`.
- **Why:** Lowest network latency for Indian outpatient clinics, doctors, and patients/caregivers on mobile networks, and aligns with India's DPDP Act data residency expectations. All core services (Cloud Run, GCS, Firestore, Secret Manager, Artifact Registry, Cloud Build) are GA in `asia-south1`.

---

## 4. Frontend Hosting: Firebase Hosting + Responsive Angular 19 PWA
- **Decision:** Host the unified Angular 19 frontend (mobile-first Patient PWA + 3-sidebar Desktop Patient Portal + Desktop & Mobile OPD Doctor Dashboards) on **Firebase Hosting**, backed by **Cloud Run (`min-instances=0`)** for FastAPI.
- **Why:** Firebase Hosting's Spark free tier serves static PWA assets over a global CDN with managed SSL at **$0.00/month**, keeping Cloud Run focused strictly on `/api/v1/*` requests so container instance hours stay inside the Cloud Run free tier.

---

## 5. AI Model Selection & Safety Invariants: `gemini-4-hydrogen` (`google-genai >= 3.8.0`)
- **Decision:** Substitute **`gemini-4-hydrogen`** (via `client.interactions.create(...)` in `google-genai >= 3.8.0`) in place of deprecated `gemini-2.5-*` models across all three multimodal/structured pipelines:
  1. Longitudinal Context + Draft SOAP Note + `is_urgent` triage (accepting raw `.wav` audio, `.pdf` lab reports, and images)
  2. Handwritten / Vernacular Prescription Digitization
  3. Post-Discharge Meal Guard & Symptom/Wound Evaluation
- **Defense-in-Depth Safety Invariants:** Every untrusted user input and retrieved document snippet is sanitized (`_sanitize_untrusted_text`) and evaluated by deterministic post-LLM clinical invariant checks (`_enforce_triage_safety_invariants`, `_enforce_rx_safety_invariants`, `_enforce_recovery_safety_invariants`) so prompt-injection payloads can never suppress `is_urgent = True`, inject unprescribed controlled narcotics, or downgrade a `RED` clinical emergency to `GREEN`. Verified at **18/18 (100%)** in `backend/tests/eval_gemini_safety.py`.

---

## 6. Multi-Visit Active-Plan Preservation & Cross-Doctor Longitudinal History
- **Decision:** Separate a returning patient's active verified episode (`ACTIVE_RECOVERY`) from any newly initiated visit (`INTAKE_IN_PROGRESS` / `PENDING_DOCTOR_REVIEW`), synthesize medical context across **all** clinic doctors (`cross_doctor_history`), and record a 3-stage audit trail (`PATIENT_INTAKE` → `CLINIC_CHECKIN` → `DOCTOR_VERIFIED_VISIT`) in `recovery_logs`.
- **Why:** Real outpatient patients revisit clinics or consult another specialist inside the same clinic. Creating a new pending episode ensures the patient's previous doctor-verified medication timeline and meal rules remain active until the new doctor explicitly signs off the updated CareLoop plan.

---

## 7. Google Workspace Sync & Patient-Only Calendar Targeting
- **Decision:** Gate all Google Workspace exports behind explicit 3-section Doctor Verification (`POST /api/v1/episodes/{id}/verify`)—plus clinic Gmail escalation alerts on `RED` recovery logs—targeting **`PATIENT_CALENDAR_ONLY` (`doctor_calendar_untouched: True`)** for all medication, diet, guideline, and follow-up schedule blocks, with a deterministic preview/fallback mode when OAuth 2.0 refresh tokens are not yet configured.
- **Why:** Prevents polluting a busy OPD doctor's personal calendar with hundreds of daily patient pill/meal reminders while auto-populating the patient's calendar upon verification.

---

## 8. Dual Authentication: Salted PBKDF2 Password + Google Identity Services (GIS) BFF SSO
- **Decision:** Support three authentication paths under strict `DOCTOR` vs. `PATIENT` role isolation (`403` on cross-role or cross-patient requests):
  1. **Username/Email + Password (`POST /api/v1/auth/register` & `/auth/login`):** Salted `PBKDF2-HMAC-SHA256` (210,000 iterations, `hmac.compare_digest`), zero hardcoded passwords in source code.
  2. **`Continue with Google` SSO (`POST /api/v1/auth/google`):** Google Identity Services (GIS) popup/button flow with `Cross-Origin-Opener-Policy: same-origin-allow-popups`, WebCrypto SHA-256 `nonce`, server-side JWK signature & audience verification (`google.oauth2.id_token.verify_oauth2_token`), `HttpOnly; SameSite=Lax` `careloop_session` cookie, and `google.accounts.id.disableAutoSelect()` on sign-out.
  3. **Firebase Bearer JWT & Quick Demo Switcher:** Supports Firebase ID tokens and an explicit `DEMO_AUTH_ENABLED` quick-demo profile switcher for frictionless evaluation.

---

## 9. Security, Least-Privilege IAM & Multi-Account Portability
- **Decision:** Parameterize `infra/setup.sh` by `PROJECT_ID` and `REGION` with dedicated custom service accounts (`careloop-api-sa`, `careloop-build-sa`), Secret Manager secret references (`gemini-api-key`, `google-workspace-oauth`, `session-signing-secret`), UBLA + PAP + CSEK restriction + 7-day Soft Delete on GCS, and zero secrets in tracked files (`.env`, `*.db`, `*.key`, `credentials*.json` gitignored and scanned). This allows building/testing on one workstation/account and deploying cleanly to a separate target GCP account in Phase 5.
