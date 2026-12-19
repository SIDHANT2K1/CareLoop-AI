#!/usr/bin/env bash
# Generated with cloud onboarding skills selector 2026-12-19
# CareLoop AI — Idempotent Google Cloud Infrastructure Bootstrap Script
# Target Project: geminisprint26del-4619 | Primary Region: asia-south1 | Hard Cap: $5/mo USD

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ID="${PROJECT_ID:-geminisprint26del-4619}"
REGION="${REGION:-asia-south1}"
BUCKET_NAME="${BUCKET_NAME:-${PROJECT_ID}-careloop-docs-8f4a2c}"
AR_REPO="${AR_REPO:-careloop-repo}"
FIRESTORE_DB="${FIRESTORE_DB:-(default)}"

API_SA_NAME="careloop-api-sa"
API_SA_EMAIL="${API_SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

BUILD_SA_NAME="careloop-build-sa"
BUILD_SA_EMAIL="${BUILD_SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

BUDGET_DISPLAY_NAME="careloop-5usd-monthly-cap"

echo "==> [1/8] Configuring default project and region (${PROJECT_ID} / ${REGION})"

# Set the active Google Cloud project in local gcloud configuration
gcloud config set core/project "${PROJECT_ID}" --quiet

# Set the default Cloud Run region to asia-south1 (Mumbai)
gcloud config set run/region "${REGION}" --quiet

# Set the default Artifact Registry location to asia-south1 (Mumbai)
gcloud config set artifacts/location "${REGION}" --quiet

echo "==> [2/8] Enabling required GA Google Cloud and Workspace APIs"

# Enable Cloud Run, Firestore, Storage, Secret Manager, Artifact Registry, Cloud Build, Billing Budgets, Observability, Firebase Auth, and Workspace APIs
gcloud services enable \
  run.googleapis.com \
  firestore.googleapis.com \
  storage.googleapis.com \
  secretmanager.googleapis.com \
  artifactregistry.googleapis.com \
  cloudbuild.googleapis.com \
  iam.googleapis.com \
  cloudresourcemanager.googleapis.com \
  cloudbilling.googleapis.com \
  billingbudgets.googleapis.com \
  logging.googleapis.com \
  monitoring.googleapis.com \
  firebase.googleapis.com \
  identitytoolkit.googleapis.com \
  docs.googleapis.com \
  calendar-json.googleapis.com \
  gmail.googleapis.com \
  --project="${PROJECT_ID}" \
  --quiet

echo "==> [3/8] Creating dedicated least-privilege Service Accounts"

# Check if the Cloud Run runtime service account already exists before creating it
if ! gcloud iam service-accounts describe "${API_SA_EMAIL}" --project="${PROJECT_ID}" --format="value(email)" >/dev/null 2>&1; then
  # Create the dedicated Cloud Run backend service account (never use default compute SA)
  gcloud iam service-accounts create "${API_SA_NAME}" \
    --display-name="CareLoop AI Cloud Run Backend SA" \
    --description="Least-privilege runtime identity for CareLoop AI FastAPI service" \
    --project="${PROJECT_ID}" \
    --quiet
fi

# Check if the Cloud Build CI/CD service account already exists before creating it
if ! gcloud iam service-accounts describe "${BUILD_SA_EMAIL}" --project="${PROJECT_ID}" --format="value(email)" >/dev/null 2>&1; then
  # Create the dedicated Cloud Build deployment service account
  gcloud iam service-accounts create "${BUILD_SA_NAME}" \
    --display-name="CareLoop AI Cloud Build Deployer SA" \
    --description="Least-privilege CI/CD identity for building and deploying CareLoop AI" \
    --project="${PROJECT_ID}" \
    --quiet
fi

echo "==> [4/8] Applying least-privilege project & SA IAM bindings"

bind_project_role() {
  local sa_email="$1"
  local role="$2"
  # Attempt project-level IAM binding; warn gracefully if running in a managed lab without setIamPolicy
  if ! gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
    --member="serviceAccount:${sa_email}" \
    --role="${role}" \
    --condition=None \
    --quiet >/dev/null 2>&1; then
    echo "WARN: Project-level setIamPolicy denied for ${role} on ${sa_email} (managed lab restriction). Ask Project IAM Admin to grant ${role}, or see DECISIONS.md." >&2
  fi
}

# Grant Cloud Run backend SA read/write access to Firestore documents
bind_project_role "${API_SA_EMAIL}" "roles/datastore.user"

# Grant Cloud Run backend SA permission to write structured logs to Cloud Logging
bind_project_role "${API_SA_EMAIL}" "roles/logging.logWriter"

# Grant Cloud Run backend SA permission to emit custom/runtime metrics to Cloud Monitoring
bind_project_role "${API_SA_EMAIL}" "roles/monitoring.metricWriter"

# Grant Cloud Build SA permission to push container images to Artifact Registry
bind_project_role "${BUILD_SA_EMAIL}" "roles/artifactregistry.writer"

# Grant Cloud Build SA permission to deploy revisions to Cloud Run
bind_project_role "${BUILD_SA_EMAIL}" "roles/run.admin"

# Grant Cloud Build SA permission to write build logs to Cloud Logging
bind_project_role "${BUILD_SA_EMAIL}" "roles/logging.logWriter"

# Allow Cloud Build SA to attach careloop-api-sa when deploying Cloud Run services
gcloud iam service-accounts add-iam-policy-binding "${API_SA_EMAIL}" \
  --member="serviceAccount:${BUILD_SA_EMAIL}" \
  --role="roles/iam.serviceAccountUser" \
  --project="${PROJECT_ID}" \
  --quiet >/dev/null || echo "WARN: SA-level setIamPolicy restricted in managed lab." >&2

echo "==> [5/8] Provisioning secure-by-default Cloud Storage bucket (gs://${BUCKET_NAME})"

# Check if the medical documents & recovery photos bucket already exists
if ! CLOUDSDK_METRICS_ENVIRONMENT="${CLOUDSDK_METRICS_ENVIRONMENT:+$CLOUDSDK_METRICS_ENVIRONMENT }gcs-skills gcs-skills/1.0 (skill:google-cloud-storage-bucket-architect)" \
  gcloud storage buckets describe "gs://${BUCKET_NAME}" --project="${PROJECT_ID}" --format="json(name)" >/dev/null 2>&1; then
  # Create regional bucket with UBLA, Public Access Prevention, 7d Soft Delete, Autoclass, CSEK restriction, and 7d multipart cleanup
  CLOUDSDK_METRICS_ENVIRONMENT="${CLOUDSDK_METRICS_ENVIRONMENT:+$CLOUDSDK_METRICS_ENVIRONMENT }gcs-skills gcs-skills/1.0 (skill:google-cloud-storage-bucket-architect)" \
  gcloud storage buckets create "gs://${BUCKET_NAME}" \
    --project="${PROJECT_ID}" \
    --location="${REGION}" \
    --default-storage-class=STANDARD \
    --uniform-bucket-level-access \
    --public-access-prevention \
    --soft-delete-duration=7d \
    --enable-autoclass \
    --encryption-enforcement-file="${SCRIPT_DIR}/encryption_enforcement.json" \
    --lifecycle-file="${SCRIPT_DIR}/lifecycle.json" \
    --quiet
fi

# Apply data-classification and cost-tracking labels to the bucket (labels require update, not create)
CLOUDSDK_METRICS_ENVIRONMENT="${CLOUDSDK_METRICS_ENVIRONMENT:+$CLOUDSDK_METRICS_ENVIRONMENT }gcs-skills gcs-skills/1.0 (skill:google-cloud-storage-bucket-architect)" \
gcloud storage buckets update "gs://${BUCKET_NAME}" \
  --project="${PROJECT_ID}" \
  --update-labels=app=careloop-ai,data-class=medical-pii,env=prod \
  --quiet

# Scope Cloud Storage object read/write permissions strictly to this bucket for careloop-api-sa
CLOUDSDK_METRICS_ENVIRONMENT="${CLOUDSDK_METRICS_ENVIRONMENT:+$CLOUDSDK_METRICS_ENVIRONMENT }gcs-skills gcs-skills/1.0 (skill:google-cloud-storage-bucket-architect)" \
gcloud storage buckets add-iam-policy-binding "gs://${BUCKET_NAME}" \
  --member="serviceAccount:${API_SA_EMAIL}" \
  --role="roles/storage.objectUser" \
  --project="${PROJECT_ID}" \
  --quiet >/dev/null

echo "==> [6/8] Provisioning Cloud Firestore Native database (${FIRESTORE_DB} in ${REGION})"

# Check if the default Firestore database already exists in the project
if ! gcloud firestore databases describe --database="${FIRESTORE_DB}" --project="${PROJECT_ID}" --format="value(name)" >/dev/null 2>&1; then
  # Create Firestore Native Standard database in asia-south1 (free tier: 1 GiB, 50k reads/day, 20k writes/day)
  gcloud firestore databases create \
    --database="${FIRESTORE_DB}" \
    --location="${REGION}" \
    --type=firestore-native \
    --edition=standard \
    --delete-protection \
    --project="${PROJECT_ID}" \
    --quiet
fi

echo "==> [7/8] Creating Secret Manager secret containers & secret-level IAM bindings"

for SECRET_NAME in gemini-api-key google-oauth-client-id google-oauth-client-secret; do
  # Check if each secret container already exists before creating it
  if ! gcloud secrets describe "${SECRET_NAME}" --project="${PROJECT_ID}" --format="value(name)" >/dev/null 2>&1; then
    # Create empty regional-replicated secret container in asia-south1 (values added separately out-of-band)
    gcloud secrets create "${SECRET_NAME}" \
      --replication-policy=user-managed \
      --locations="${REGION}" \
      --labels=app=careloop-ai,env=prod \
      --project="${PROJECT_ID}" \
      --quiet
  fi

  # Grant careloop-api-sa secretAccessor strictly on this specific secret
  gcloud secrets add-iam-policy-binding "${SECRET_NAME}" \
    --member="serviceAccount:${API_SA_EMAIL}" \
    --role="roles/secretmanager.secretAccessor" \
    --project="${PROJECT_ID}" \
    --quiet >/dev/null
done

echo "==> [8/8] Provisioning Artifact Registry & \$5/month Hard-Cap Budget Alert"

# Check if the Docker Artifact Registry repository already exists
if ! gcloud artifacts repositories describe "${AR_REPO}" --location="${REGION}" --project="${PROJECT_ID}" --format="value(name)" >/dev/null 2>&1; then
  # Create Docker repository in asia-south1 for CareLoop AI Cloud Run images
  gcloud artifacts repositories create "${AR_REPO}" \
    --repository-format=docker \
    --location="${REGION}" \
    --description="CareLoop AI Docker container images" \
    --labels=app=careloop-ai,env=prod \
    --project="${PROJECT_ID}" \
    --quiet
fi

# Look up the billing account ID linked to the project
BILLING_ACCOUNT_RAW="$(gcloud billing projects describe "${PROJECT_ID}" --format="value(billingAccountName)" --quiet || true)"
BILLING_ACCOUNT="${BILLING_ACCOUNT_RAW#billingAccounts/}"

if [[ -z "${BILLING_ACCOUNT}" ]]; then
  echo "WARN: Could not read billing account for ${PROJECT_ID} (check billing permissions); skipping budget alert creation." >&2
else
  # Check if the $5/month budget alert already exists on the billing account
  EXISTING_BUDGET="$(gcloud billing budgets list \
    --billing-account="${BILLING_ACCOUNT}" \
    --filter="displayName:${BUDGET_DISPLAY_NAME}" \
    --limit=1 \
    --format="value(name)" \
    --quiet || true)"

  if [[ -z "${EXISTING_BUDGET}" ]]; then
    # Create a $5 USD monthly budget scoped to this project with alerts at 50%, 90%, and 100% spend
    gcloud billing budgets create \
      --billing-account="${BILLING_ACCOUNT}" \
      --display-name="${BUDGET_DISPLAY_NAME}" \
      --budget-amount=5USD \
      --calendar-period=month \
      --filter-projects="projects/${PROJECT_ID}" \
      --threshold-rule=percent=0.50,basis=current-spend \
      --threshold-rule=percent=0.90,basis=current-spend \
      --threshold-rule=percent=1.00,basis=current-spend \
      --threshold-rule=percent=1.00,basis=forecasted-spend \
      --quiet || echo "WARN: Budget alert creation skipped (account may lack billing.budgets.create on shared lab billing account)." >&2
  fi
fi

echo "==> Bootstrap complete for ${PROJECT_ID} (${REGION})."
echo "    Next: populate gemini-api-key secret version:"
echo "    printf '%s' \"\$GEMINI_API_KEY\" | gcloud secrets versions add gemini-api-key --data-file=- --project=${PROJECT_ID}"
