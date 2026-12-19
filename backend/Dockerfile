# CareLoop AI — Stateless Cloud Run Container (Scales to Zero)
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8080

WORKDIR /app

# Create non-root runtime user for least-privilege container security
RUN groupadd --gid 1001 careloop && \
    useradd --uid 1001 --gid 1001 --create-home --shell /usr/sbin/nologin careloop

COPY requirements.txt ./
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

COPY app ./app
RUN mkdir -p /app/local_storage && chown -R careloop:careloop /app

USER careloop

EXPOSE 8080

# Cloud Run CRITICAL RULE: bind 0.0.0.0 and honor injected $PORT
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080}"]
