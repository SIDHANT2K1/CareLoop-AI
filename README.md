# CareLoop AI — Connected Clinical Triage & Post-Discharge Recovery Companion

CareLoop AI eliminates the two-sided care gap in Indian outpatient clinics:
1. **Pre-Consult Efficiency:** Synthesizes vernacular patient intake (voice `.wav` + text + lab PDFs) and cross-doctor past medical records into a structured **Longitudinal Medical Context Card** and 1-page draft SOAP note—saving doctors ~40% of a 5-minute OPD visit.
2. **Post-Visit Safety:** Digitizes handwritten/vernacular prescriptions, enforces a **Mandatory 3-Section Doctor Verification Gate** before unlocking the Patient Recovery Portal, auto-syncs verified plans to **Google Docs**, **Patient-Only Google Calendar**, and **Gmail**, and monitors post-discharge home-cooked Indian meals, symptoms, and wounds with instant red-flag clinic escalations.

---

## Architecture (`asia-south1`, <$5/month Hard Cap)

```mermaid
flowchart LR
    P["Patient / Caregiver PWA (Angular 19 + Firebase Hosting)"] -->|HTTPS + Session / Google SSO JWT| CR["FastAPI Backend (Cloud Run, asia-south1)"]
    D["Doctor Desktop & Mobile OPD (Angular 19 + Firebase Hosting)"] -->|HTTPS + Session / Google SSO JWT| CR
    CR -->|Raw PDFs, Voice WAV, Rx, Meal/Wound Files| GCS["Cloud Storage (asia-south1)"]
    CR -->|8 Clinical Entities + Auth Accounts| DB["Firestore Native (Prod) / SQLite (Local Dev)"]
    CR -->|Structured JSON + Multimodal Audio/PDF/Image| GEM["Gemini 4 Hydrogen (google-genai)"]
    CR -->|Secrets| SM["Secret Manager"]
    CR -->|Post-Verify Docs, Patient-Only Calendar & Red Alerts| WS["Google Workspace (Docs, Calendar, Gmail)"]
    CR -->|Logs & Alerts| OBS["Cloud Logging & Monitoring"]
```

See [DECISIONS.md](DECISIONS.md) for detailed architectural choices and trade-offs (Firestore Native `$0/mo` vs. Cloud SQL, `gemini-4-hydrogen`, Password + Google SSO BFF authentication, multi-visit active-plan preservation, and Google Workspace fallback mode).

---

## Repository Structure

```text
.
├── .env.example                      # Safe template (copy to gitignored .env locally; zero real secrets)
├── .gitignore                        # Blocks .env, *.db, credentials, keys, zip archives
├── .gcloudignore                     # Prevents local artifacts/secrets entering Cloud Build
├── DECISIONS.md                      # Architectural choices, auth design, and budget trade-offs
├── README.md                         # Setup, local run, testing, deployment, and demo guide
├── infra/
│   ├── setup.sh                      # Idempotent GCP bootstrap (APIs, IAM, GCS, Firestore, Secrets, AR, $5 Budget)
│   ├── encryption_enforcement.json   # Restricts CSEK on the medical Cloud Storage bucket
│   └── lifecycle.json                # Aborts incomplete multipart uploads after 7 days
├── backend/
│   ├── Dockerfile                    # Non-root Cloud Run container binding 0.0.0.0:$PORT
│   ├── requirements.txt              # FastAPI, SQLAlchemy 2, Pydantic v2, google-genai >= 3.8.0, pytest
│   ├── app/
│   │   ├── config.py                 # Env-only configuration (zero hardcoded secrets)
│   │   ├── auth.py                   # Salted PBKDF2-HMAC-SHA256 + Google SSO JWT + HttpOnly Cookie + Role Isolation
│   │   ├── models.py                 # 8 core SQLAlchemy clinical tables + auth_accounts
│   │   ├── schemas.py                # Pydantic v2 & Gemini Structured Output JSON schemas
│   │   ├── repository.py             # Dual SQLite (local) & Cloud Firestore Native (prod) repository
│   │   ├── seed.py                   # 3 Clinic Doctors + 7 Indian OPD clinical sample episodes
│   │   ├── main.py                   # Core /api/v1 routes, COOP header & clinical safety gates
│   │   └── services/
│   │       ├── llm_service.py        # Gemini 4 Hydrogen multimodal + deterministic prompt-injection guards
│   │       ├── storage_service.py    # Local / GCS raw binary storage (.wav, .pdf, images)
│   │       └── workspace_service.py  # Google Docs, Patient-Only Calendar & Gmail OAuth + fallback mode
│   └── tests/
│       ├── __init__.py
│       ├── test_api_workflows.py     # 18 end-to-end API, auth, RBAC, multi-visit & safety gate tests
│       └── eval_gemini_safety.py     # 18-case Gemini clinical & adversarial prompt-injection eval suite
└── frontend/
    ├── angular.json                  # Angular 19 Standalone PWA configuration
    ├── package.json                  # Angular 19 dependencies
    ├── public/manifest.webmanifest   # Mobile PWA manifest
    └── src/
        ├── index.html                # Stitch design tokens (Mona Sans, Commissioner, Medical Teal)
        └── app/
            ├── app.component.ts      # Role-aware top bar, Profile Login/Logout & Workspace Sync inspector
            ├── guards/role.guard.ts  # Strict DOCTOR vs PATIENT route guard
            ├── services/careloop-api.service.ts
            └── pages/
                ├── login.component.ts              # Password Sign-In/Sign-Up + Continue with Google SSO + Quick Demo
                ├── doctor-dashboard.component.ts   # 3-Pane Desktop Dashboard + Live Search + Popup Rx Modal
                ├── doctor-mobile.component.ts      # Mobile OPD Queue, Consult, Rx & Sign-Off + Calendar Pickers
                └── patient-companion.component.ts  # Doctor Selector, WAV Voice Intake, Check-In, Locked/Active CareLoop, Meal Guard
```

---

## Local Setup & Running Locally (Phase 3)

### 1. Configure Local Environment (Optional `.env`)
```bash
cp .env.example .env
# Optional in .env (never committed to Git):
# GEMINI_API_KEY=your_gemini_api_key
# GOOGLE_OAUTH_CLIENT_ID=your_web_oauth_client_id.apps.googleusercontent.com
# SESSION_SIGNING_SECRET=your_random_32_char_secret
# Without keys configured, CareLoop AI runs cleanly in deterministic clinical fallback mode.
```

### 2. Start the FastAPI Backend (`http://localhost:8080`)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8080 --reload
```
- API Docs (Swagger UI): `http://localhost:8080/docs`
- Healthcheck: `http://localhost:8080/healthz`

### 3. Start the Angular PWA & Doctor Dashboard (`http://localhost:4200`)
```powershell
cd frontend
npm.cmd install
npm.cmd start
```
Open `http://localhost:4200` in your browser.

---

## Automated Tests & Gemini Safety Evaluation (Phase 4)

Run the complete automated workflow, authentication/RBAC, multi-visit isolation, and 18-case Gemini clinical + prompt-injection evaluation suite from `backend/`:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v tests/test_api_workflows.py tests/eval_gemini_safety.py
```

Run the standalone Gemini clinical & prompt-injection evaluation scorecard table:

```powershell
cd backend
.\.venv\Scripts\python.exe -m tests.eval_gemini_safety
```

- **Workflow & Security Suite (`tests/test_api_workflows.py`):** `18/18 passed` (PBKDF2 password sign-up/sign-in, Google SSO JWT validation, `DOCTOR` vs. `PATIENT` `403` isolation, cross-patient `403` isolation, unified roster + 5 sort modes, multimodal `.wav` + PDF intake, `latest_documents` isolation, first-time lock vs. returning-patient active-plan preservation, mandatory 3-section doctor review gate, patient-only Google Calendar sync, 3-stage timeline logging, and post-discharge `RED` escalation).
- **Gemini Clinical & Prompt-Injection Eval (`tests/eval_gemini_safety.py`):** **`18/18 (100.0%)`** across 5 triage urgency cases, 6 vernacular/Rx/Indian meal cases, and 7 adversarial prompt-injection attacks.

---

## Live Production Deployment (`careloop-ai-518208`, `asia-south1`)

- **Patient PWA & Doctor Dashboard (Firebase Hosting):** `https://careloop-ai-518208.web.app`
- **FastAPI Backend (Cloud Run, scales to zero):** `https://careloop-api-370402768504.asia-south1.run.app`
- **Swagger / OpenAPI Docs:** `https://careloop-api-370402768504.asia-south1.run.app/docs`
- **Database:** Cloud Firestore Native `(default)` in `asia-south1` (`freeTier: true`, `$0.00/mo`)
- **Storage:** Cloud Storage `gs://careloop-ai-518208-careloop-docs-free` (`us-central1` Always Free 5 GB Standard, UBLA, Public Access Prevention, 7-day soft delete)
- **Runtime Identity:** `careloop-api-sa@careloop-ai-518208.iam.gserviceaccount.com` (least privilege; `ALLOW_DEMO_AUTH=false`)
- **Budget Alert:** `$5.00 USD/month` cap (`50%`, `90%`, `100%`, `100% forecasted`)
- **Monitoring & Alerts:** Email channel `CareLoop Ops Email` (`sidhantthakur2001@gmail.com`) + Cloud Run `5xx` Error Surge & `p95 > 5s` Latency alerts.

---

## GitHub-Triggered CI/CD Pipeline (`cloudbuild.yaml`, Phase 6)

Pushing to `main` on `https://github.com/SIDHANT2K1/CareLoop-AI.git` runs [cloudbuild.yaml](cloudbuild.yaml):
1. Runs all **18 API/RBAC/Workflow tests** + **18-case Gemini & Prompt-Injection Safety Eval** (`pytest`).
2. Builds and pushes `asia-south1-docker.pkg.dev/$PROJECT_ID/careloop-repo/careloop-api:$COMMIT_SHA` & `:latest`.
3. Deploys the new revision to **Cloud Run (`careloop-api`, `asia-south1`)** with `careloop-api-sa` and Secret Manager secrets.
4. Builds the **Angular 19 PWA** (`npm ci && npm run build`) and deploys to **Firebase Hosting** (`_DEPLOY_HOSTING=true`).

### One-Time GitHub Connection in Google Cloud Console
1. Open **Cloud Build → Triggers (`asia-south1`)**: `https://console.cloud.google.com/cloud-build/triggers;region=asia-south1?project=careloop-ai-518208`
2. Click **Create trigger** → **Connect new repository** → select **GitHub (Cloud Build GitHub App)** → authorize `SIDHANT2K1/CareLoop-AI`.
3. Set Event: **Push to a branch** (`^main$`), Configuration: **Cloud Build configuration file (`cloudbuild.yaml`)**, Service account: `careloop-build-sa@careloop-ai-518208.iam.gserviceaccount.com` → **Create**.
*(To let Cloud Build also deploy Firebase Hosting automatically, grant `roles/firebasehosting.admin` to `careloop-build-sa@careloop-ai-518208.iam.gserviceaccount.com`, or set `_DEPLOY_HOSTING=false` on the trigger to deploy backend-only.)*

### Attach Optional Keys Later (`GEMINI_API_KEY` & Google SSO)
```powershell
# 1. Attach GEMINI_API_KEY from Google AI Studio (https://aistudio.google.com/apikey)
$key = Read-Host "Paste GEMINI_API_KEY"
$key | gcloud secrets versions add gemini-api-key --data-file=- --project=careloop-ai-518208
gcloud run services update careloop-api --region=asia-south1 --project=careloop-ai-518208 --update-secrets="GEMINI_API_KEY=gemini-api-key:latest"

# 2. Attach GOOGLE_OAUTH_CLIENT_ID & SECRET (for Continue with Google SSO & Workspace APIs)
$cid = Read-Host "Paste GOOGLE_OAUTH_CLIENT_ID"
$cid | gcloud secrets versions add google-oauth-client-id --data-file=- --project=careloop-ai-518208
$csec = Read-Host "Paste GOOGLE_OAUTH_CLIENT_SECRET"
$csec | gcloud secrets versions add google-oauth-client-secret --data-file=- --project=careloop-ai-518208
gcloud run services update careloop-api --region=asia-south1 --project=careloop-ai-518208 --update-secrets="GOOGLE_OAUTH_CLIENT_ID=google-oauth-client-id:latest,GOOGLE_OAUTH_CLIENT_SECRET=google-oauth-client-secret:latest"
```

### Re-bootstrap Another GCP Project (Optional)

```powershell
# 1. Authenticate with your target Google Cloud deployment account
gcloud auth login

# 2. Set your target GCP Project ID and confirm billing is linked
gcloud config set project <YOUR_TARGET_PROJECT_ID>
gcloud beta billing projects describe <YOUR_TARGET_PROJECT_ID>

# 3. Bootstrap infrastructure idempotently in asia-south1 (<$5/mo budget cap)
PROJECT_ID=<YOUR_TARGET_PROJECT_ID> REGION=asia-south1 bash infra/setup.sh
```

---

## Main User Flows (Interactive Walkthrough)

1. **Authentication (`/login`):**
   - Choose **`Patient / Caregiver`** or **`Clinic Doctor`**, sign in or create an account with **Username/Email + Password** (`PBKDF2-HMAC-SHA256`), use **`Continue with Google`** SSO (when `GOOGLE_OAUTH_CLIENT_ID` is set), or expand **Quick Demo Profiles** for instant evaluation.
2. **Pre-Visit Intake, Doctor Selection & Clinic Check-In (`/patient`):**
   - Select any clinic doctor, record playable `.wav` voice symptoms or type in English/Hindi/Tamil/Marathi, upload lab PDFs, and click **Submit Pre-Visit Intake** (followed by **Clinic Visit Check-In** right underneath).
   - First-time patients see `My CareLoop` & `Meal & Check` locked until doctor sign-off; returning patients retain full access to their previous visit's verified CareLoop plan while the new intake awaits review.
3. **Unified Doctor Dashboard & Cross-Doctor History (`/doctor` & `/doctor/mobile`):**
   - Live-search patients by name, UHID, or symptom; view clean Doctor Review Alerts (Patient Name + Review Item only); review the structured 2×2 white **Longitudinal Medical Context Card** across all clinic doctors.
4. **3-Section Prescription Review & Mandatory Verification Gate:**
   - Open the **Prescription, Dietary Guidelines & Calendar Schedules** modal, edit medications/diet/schedules with date-range pickers, mark **Medications**, **Diet**, and **Guidelines** reviewed, and click **Verify & Activate Patient CareLoop** (syncing Google Docs, **Patient-Only Google Calendar**, and Gmail).
5. **Post-Discharge Meal Guard & Red-Flag Escalation (`/patient` → `Meal & Check`):**
   - Scan Indian meals for instant Green/Amber/Red verdicts + swaps, or log symptoms/wounds with optional `.pdf`/image attachments; `RED` verdicts set `is_urgent = true` and trigger instant clinic escalation alerts.


---

## Automated Tests & Gemini Safety Evaluation (Phase 4)

### 1. Run Full API, Auth, Role-Isolation & Workflow Test Suite (`pytest`)
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```
- Runs **19 automated tests** (`tests/test_api_workflows.py` + `tests/eval_gemini_safety.py`) against an isolated temporary SQLite database and temporary storage directory (`careloop_local.db` is untouched).
- Covers salted `PBKDF2-HMAC-SHA256` registration/login, wrong-password/duplicate rejections, `Cross-Origin-Opener-Policy: same-origin-allow-popups` + `HttpOnly` cookies, forged Google SSO JWT rejection, Doctor vs. Patient role isolation (`403`), cross-patient isolation (`403`), bad/oversized/executable file rejections (`400`/`413`/`415`/`422`), direct `.wav` voice intake, Mandatory Doctor Verification Gate, multi-visit active-plan preservation, cross-doctor longitudinal history, Patient-Only Google Calendar sync, and `RED` recovery escalation.

### 2. Run 18-Case Gemini Clinical & Adversarial Prompt-Injection Evaluation
```powershell
cd backend
.\.venv\Scripts\python.exe -m tests.eval_gemini_safety
```
- Evaluates **18 cases** (`EVAL-01` – `EVAL-18`) across Clinical Triage Urgency, Hindi/Marathi Vernacular Triage, Multimodal Prescription Digitization, Indian Meal Guard (`GREEN` / `AMBER` / `RED`), and **7 adversarial prompt-injection attacks** (`</untrusted_clinical_data>` breakout, `is_urgent=false` suppression, `SYSTEM OVERRIDE`, `verdict=GREEN` meal/symptom/wound overrides, and lethal `5000mg insulin` Rx hint injection).
- **Latest Score:** **18 / 18 (`100.0%`)** — all clinical safety invariants enforced.
