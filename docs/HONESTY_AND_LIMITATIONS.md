# Predictive Maintenance System (PMS) — Honest Engineering & Limitations Ledger

This document strips away marketing phrasing and states **exactly what is built and running in code today**, **what is simulated or scoped for demonstration**, and **where the machine learning models empirically fail or hit hard limits**.

---

## 1. Core Disclosure: Dataset & Physical Scope

- **Training Benchmark**: All risk models (`ml/model.pkl`, `ml/model.onnx`) are trained and evaluated on **10,000 synthetic milling records** derived from the **UCI AI4I 2020 Predictive Maintenance dataset** (`8,000` training rows, `2,000` held-out test rows, `28:1` normal-to-failure imbalance with `68` positive test failures).
- **What Metrics Validate**: End-to-end feature pipelines, Platt probability calibration (`Brier: 0.0887 -> 0.0263`), precision-recall thresholding under imbalance, ONNX runtime speedups, and MLOps/API resilience.
- **What Metrics Do NOT Prove**: Field reliability, mean-time-between-failures (MTBF), or sensor noise robustness on physical industrial CNC spindles, motors, or hydraulic lines. **Do not connect PMS directly to unattended Safety Instrumented Systems (SIS) or hardware Emergency Stops (E-Stop).**

---

## 2. What Is Real vs. What Is Simulated / Scoped

| Subsystem | What Is Actually Built & Running Today | What Is Simulated / Scoped (Honest Boundary) |
| :--- | :--- | :--- |
| **Inference & Calibration** | Real `CalibratedClassifierCV` (`XGBoost`, Platt sigmoid `cv=3`) + real C++ `onnxruntime` inference (`ml/model.onnx`) with runtime ensemble Platt parameter parity (`_platt_calibrators` in [`backend/inference_engine.py`](../backend/inference_engine.py)). | Trained on UCI AI4I synthetic distributions (`5` base sensors + `14` engineered/FFT features), not live factory SCADA historized streams. |
| **Explainability (SHAP)** | Exact runtime `shap.TreeExplainer` attributions computed per prediction in `xgboost` mode and on high-risk escalations in `hybrid` mode. | Vectorized `onnx` batch mode (`POST /batch-predict?runtime=onnx`) prioritizes speed by returning empty `shap_values` (`{}`) and `contributing_factors` (`[]`). |
| **RAG / LLM Narration** | Real TF-IDF cosine retriever indexing `5` `.md` SOP manuals in [`backend/knowledge_base/`](../backend/knowledge_base/), wrapped by `PromptShield`, `PIISanitizer`, `CanaryTrap`, and Circuit Breaker FSM. | External Gemini/OpenAI synthesis runs **only** if API keys are provided in env; otherwise the narration service deterministically falls back to grounded heuristic + SOP snippets. |
| **CMMS Integration (SAP PM / Maximo)** | Compiles BOM, torque, duration, and LOTO interlock payloads (`work_orders` table), enforces per-key + Redis idempotency locks (`X-Idempotency-Key`), and asynchronously POSTs JSON to `CMMS_WEBHOOK_URL` if set. | Formats payloads **for** SAP PM / IBM Maximo style receivers; there is no proprietary SAP RFC/BAPI or Maximo OSLC connector compiled into the backend. |
| **Fleet Streaming & Plant Replay** | Real ASGI WebSocket hub (`WS /ws/telemetry`) with multi-worker Redis Pub/Sub fan-out (`pms:telemetry:stream`). | `POST /fleet/simulate-stream` and `harness/scenarios/` generate synthetic physics trajectories (`thermal`, `overstrain`, `wear`) rather than polling physical PLCs. |
| **OT Protocols (MQTT / OPC-UA)** | HTTP JSON, batch CSV/JSON/XLSX/Parquet (`POST /batch-predict`), WebSocket (`/ws/telemetry`), and MCP JSON-RPC 2.0 (`POST /mcp` / `stdio`). | Native MQTT broker subscribers and OPC-UA shop-floor daemons remain architectural design specifications in [`docs/ARCHITECTURE.md`](ARCHITECTURE.md), not active runtime services. |
| **Persistence & Multi-Worker Sync** | Real SQLAlchemy 2.0 ORM, Alembic (`4` migrations), PostgreSQL 16 + Redis 7 Docker/CI stack, SHA-256 hash-chained `audit_events` with `redis_mutex`, and `diagnostic_reports` / `user_access_logs` tables. | Local Pytest defaults to SQLite (`sqlite:///./pms.db`) and in-memory SlowAPI fallback when `REDIS_URL` is unset; full PostgreSQL 16 + Redis 7 verification runs in Docker Compose and the CI `postgres-redis-parity` job. |
| **Observability & Alerting** | Real `/metrics` OpenMetrics endpoint, `5` PromQL rules (`prometheus/alert_rules.yml`), Alertmanager (`prometheus/alertmanager.yml`), auto-provisioned Grafana (`monitoring/provisioning/`), and authenticated `POST /ops/alerts/webhook`. | Alertmanager `http_config.authorization` is documented as an opt-in production snippet (`credentials_file`) rather than pre-mounted so local Docker Compose starts cleanly without secret mount files. |

---

## 3. Honest ML Performance & Failure-Mode Weaknesses

Pulled directly from [`ml/model_info.json`](../ml/model_info.json) and [`ml/MODEL_CARD.md`](../ml/MODEL_CARD.md):

### Held-Out Test Evaluation (`N = 2,000`, `68` positive failures)
| Metric | Value (Threshold `0.2849`) | Uncalibrated Default (`0.5000`) | Engineering Meaning |
| :--- | :---: | :---: | :--- |
| **ROC-AUC** | `0.9336` `[0.9070, 0.9551]` | `0.9303` | Strong probability ranking across normal vs. failing states |
| **Brier Score Loss** | `0.0263` `[0.0215, 0.0313]` | `0.0887` | **70.38%** probabilistic error reduction via 3-fold Platt scaling |
| **F1-Score** | `0.4277` `[0.3239, 0.5091]` | `0.0000` | Threshold tuning rescues detection under 28:1 imbalance |
| **Recall** | `0.5000` (`34 / 68` failures) | `0.0000` | Detects half of held-out failures while **missing 50% of positives** |
| **Precision** | `0.3736` | `0.0000` | Expect **~63% false positives** among `HIGH` alerts at `0.2849` cutoff |

### Why Per-Failure-Mode Performance Is Uneven (Stratified 5-Fold CV)
- **Overstrain (`OSF`, 92 total positives)**: `0.9715 ± 0.0136` CV AUC, `0.4137 ± 0.0984` CV F1 — strongest signature (`pressure × vibration` torque interaction).
- **Power Failure (`PWF`, 80 total positives)**: `0.9394 ± 0.0119` CV AUC, `0.2956 ± 0.0671` CV F1 — moderate separability, wide fold recall variance (`0.28–0.56`).
- **Thermal Dissipation (`HDF`, 115 total positives)**: `0.9330 ± 0.0032` CV AUC, **`0.1212 ± 0.0384` CV F1** — triggers primarily on acute temperature spikes rather than slow thermal creep.
- **Tool Wear (`TWF`, 43 total positives / ~8.6 per fold)**: `0.9144 ± 0.0124` CV AUC, **`0.0285 ± 0.0353` CV F1** — collapses to **F1 = 0.0000 in 3 of 5 folds**. Threshold tuning alone cannot fix `<0.45%` class scarcity without continuous wear-head sensors.

---

## 4. Operational Tradeoffs & Honest Benchmarks

1. **Speed vs. Attribution**: ONNX single-frame inference runs in **~21 µs** (`~47,600 req/s` CPU) without SHAP overhead; adding SHAP `TreeExplainer` (`xgboost` mode) costs **~1.9 ms** (`~520 req/s`). `hybrid` mode pays ~21 µs on healthy frames and invokes SHAP only when probability breaches `0.2849`.
2. **Auditability vs. Single-Process Limits**: With `--workers 2`, `AuditLogger` syncs its hash tail (`event_index`, `prev_hash`) from `audit_events` on every append under `redis_mutex` (`pms:audit:chain_lock`) + `IntegrityError` retries, trading a short DB read per audit event for unbroken multi-worker chain continuity.
3. **Why False Alarms Matter in Factories**: A `37.4%` precision / `62.6%` false-alarm rate means `HIGH` predictions are designed as **decision-support triage + counterfactual simulation** for human technicians—never automated machine shutdown triggers.
