# Predictive Maintenance System (PMS) — Plain-English System Guide

Welcome! If you are new to this repository and want to understand **what PMS actually is, how every piece connects, and where to look in code**, start here.

---

## 1. What PMS Is in 30 Seconds

PMS is a full-stack **industrial machine learning and MLOps platform**. You feed it 5 machinery telemetry signals (`temperature`, `rpm`, `pressure`, `vibration`, `operating_hours`)—either one reading at a time, as a batch file (`CSV/JSON/XLSX/Parquet`), or via live replay—and it:
1. Engineers **14 physics & FFT spectral features** on the fly.
2. Computes a **Platt-calibrated failure probability** using either **C++ ONNX Runtime (~21 µs)** or **XGBoost + SHAP (~1.9 ms)**.
3. Explains **which sensors drove the risk** (SHAP attributions + minimal counterfactual fix + TF-IDF SOP procedures).
4. Streams updates over **WebSockets**, tracks **per-asset RUL & PSI data drift**, dispatches **idempotent CMMS work orders**, closes the **Active Learning feedback loop** when technicians resolve repairs, and routes **Prometheus Alertmanager alerts** into a tamper-evident **SHA-256 audit log**.

> For a frank breakdown of synthetic dataset scope, model weaknesses (`TWF`, `HDF`), and simulated vs. production integrations, read **[Honesty & Limitations Ledger](HONESTY_AND_LIMITATIONS.md)** or visit the live in-app **`#guide`** page (`System Guide & Honesty`).

---

## 2. User Surfaces & Entry Points

| Surface | URL / Hash / Entry | Audience | What You Can Do There |
| :--- | :--- | :--- | :--- |
| **Landing Page** | `/` | Visitors & Reviewers | Live backend cold-start status ping, benchmark summary, pipeline animation |
| **Interactive System Guide** | `/#guide` (`GuidePage.jsx`) | Evaluators & New Engineers | Transparent "What it actually is" breakdown, Real vs. Simulated ledger, live `/health` + `/model-info` probe |
| **Operator Dashboard** | `/#dashboard` (`DashboardPage.jsx`) | Plant Operators & Analysts | Single telemetry scoring (`xgboost`/`onnx`/`hybrid`), Digital Twin de-rating, Batch CSV/Parquet uploads, Fleet matrix, RUL, Drift radar, saved PDF/JSON Reports |
| **Admin Control Panel** | `/#admin` (`AdminPage.jsx`) | Platform Admins | RBAC user management, MLOps canary/retrain/benchmark controls, Active Learning precision/export, SHA-256 audit verification |
| **Swagger / ReDoc API** | `/docs`, `/redoc` | Developers | Interactive OpenAPI schema with `X-API-Key` and JWT `BearerAuth` testing |
| **Observability Stack** | `:9090` (Prometheus), `:9093` (Alertmanager), `:3001` (Grafana) | SRE / MLOps | Real-time RPS, inference P95 latency, PSI drift gauges, 5 PromQL alert rules & pre-provisioned dashboard |
| **MCP Server** | `POST /mcp` or `python -m backend.mcp_server` | AI Agents | JSON-RPC 2.0 tools (`predict_equipment_risk`, `simulate_derate_intervention`, `dispatch_work_order`, etc.) |

---

## 3. Step-by-Step: How a Prediction Actually Flows

```
1. Client / Sensor / Batch File
      │  POST /predict?runtime=hybrid
      ▼
2. Gateway & Security Layer (backend/security/gateway.py, backend/limiter.py)
      │  • Enforces payload size <= 10 MB, CSP / HSTS headers, W3C traceparent ID
      │  • Applies SlowAPI rate limit (60 req/min, Redis-backed when REDIS_URL is set)
      ▼
3. Context & Feature Engine (backend/predictor.py, backend/inference_engine.py)
      │  • Derives 6 physical interaction features (temp_pressure_index, overstrain_index, etc.)
      │  • Generates synthetic vibration waveform -> scipy.fft.rfft -> 4 spectral features
      │  • Appends optional Context Envelope (regime, ΔT vs ambient, dT/dt, crest factor)
      ▼
4. Multi-Runtime Inference Router
      │  • onnx:   C++ ONNX Runtime + ensemble Platt sigmoid parity (~21 µs)
      │  • xgboost: CalibratedClassifierCV + SHAP TreeExplainer (~1.9 ms)
      │  • hybrid: ONNX score first; runs SHAP only if calibrated prob >= 0.2849
      ▼
5. Persistence, Real-Time Broadcast & Safety Checks
      │  • Saves PredictionRecord to PostgreSQL (psycopg v3/psycopg2) or SQLite fallback
      │  • Publishes event to Redis Pub/Sub -> WS /ws/telemetry -> Dashboard & Fleet Matrix
      │  • Updates Prometheus metrics (/metrics) -> scraped every 15s
      ▼
6. Closed-Loop Maintenance & Active Learning
         • Technician dispatches idempotent WorkOrderRecord (X-Idempotency-Key)
         • Resolving work order with actual_failure_confirmed feeds GET /mlops/feedback-metrics
           and POST /mlops/export-feedback for candidate model retraining
```

---

## 4. Repository Map (Where Everything Lives)

| Directory / File | Exact Responsibility |
| :--- | :--- |
| `backend/main.py` | FastAPI application, lifecycle/DDL lock, prediction, fleet, CMMS, Alertmanager webhook, MLOps & security routes |
| `backend/predictor.py` & `backend/inference_engine.py` | Feature engineering, FFT spectral extraction, ONNX + Platt calibration parity, SHAP TreeExplainer, counterfactual `find_minimal_fix` |
| `backend/batch.py` | Multi-format ingestion (`.csv`, `.json`, `.xlsx`, `.parquet`), column alias matching, vectorized ONNX batch scoring |
| `backend/narration_service.py` & `backend/knowledge_base/` | TF-IDF RAG retrieval over 5 SOP markdown manuals + LLM narration with deterministic fallback |
| `backend/security/` | `gateway.py` (CSP/CORS), `audit.py` (SHA-256 hash chain + `redis_mutex`), `idempotency.py` (bounded cache + lock), `guardrails.py` (`PromptShield`, `PIISanitizer`, `CanaryTrap`), `circuit_breaker.py`, `model_integrity.py` |
| `backend/redis_client.py`, `backend/realtime.py`, `backend/canary.py`, `backend/scheduler.py` | Multi-worker Redis Pub/Sub, canary state freshness (`updated_at`), APScheduler drift checks, distributed locks/mutexes |
| `backend/auth.py`, `backend/reports.py`, `backend/models.py`, `backend/database.py` | JWT/bcrypt RBAC auth, PostgreSQL-backed reports & access logs, SQLAlchemy ORM, dual driver adapter |
| `ml/` | Model training (`train.py`), active-learning retrain (`retrain_candidate.py`), serialized artifacts (`model.pkl`, `model.onnx`, `scaler.pkl`, `rul_model.pkl`, `model_info.json`, `MODEL_CARD.md`) |
| `harness/` | Physical degradation simulators (`harness/scenarios/`), RAG & prompt-injection benchmark (`harness/eval/`), circuit-breaker & DB-outage chaos (`harness/chaos/`) |
| `prometheus/` & `monitoring/` | Scrape config, 5 PromQL alert rules, Alertmanager webhook routing, Grafana auto-provisioned datasource & dashboard JSON |
| `frontend/src/` | React 19 + Vite 6 dashboard (`LandingPage`, `GuidePage`, `LoginPage`, `DashboardPage`, `AdminPage`), `oxlint --deny-warnings`, `node:test` + `Vitest` |
