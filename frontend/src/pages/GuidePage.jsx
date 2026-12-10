import React, { useState, useEffect, useCallback } from 'react';
import {
  Terminal, ArrowLeft, ArrowRight, ShieldAlert, CheckCircle2, AlertTriangle,
  Cpu, Activity, Database, Layers, Radio, Wrench, BookOpen, RefreshCw, Server, Lock
} from 'lucide-react';
import { getHealth, getModelInfo, API_BASE_URL } from '../api';
import { isLoggedIn, getSession } from '../auth';

const TABS = [
  { id: 'overview', label: 'What It Actually Is', icon: BookOpen },
  { id: 'honesty', label: 'Real vs. Simulated', icon: ShieldAlert },
  { id: 'metrics', label: 'Model Honesty & Limits', icon: Activity },
  { id: 'pipeline', label: 'How a Request Flows', icon: Layers },
  { id: 'runtime', label: 'Live Probe & Code Map', icon: Server },
];

const REAL_COMPONENTS = [
  {
    title: 'Calibrated XGBoost + ONNX Parity',
    detail: 'Trained 3-fold Platt-calibrated XGBoost (model.pkl) and C++ ONNX Runtime (model.onnx) with runtime ensemble Platt parameter parity (_platt_calibrators) plus exact SHAP TreeExplainer attributions.',
  },
  {
    title: 'Physics & FFT Feature Extraction',
    detail: 'Computes 6 kinematic/thermal interaction features and 4 scipy.fft spectral features (dominant frequency, low/high band energy, spectral centroid) per inference and in 5,000-row vectorized batches.',
  },
  {
    title: 'Multi-Worker Persistence & Locks',
    detail: 'SQLAlchemy 2.0 ORM + Alembic migrations targeting PostgreSQL 16 (psycopg v3 / psycopg2 / SQLite fallback), Redis 7 distributed locks/mutexes, bounded X-Idempotency-Key locking, and SHA-256 audit hash chaining.',
  },
  {
    title: 'Alertmanager + Grafana + CI Parity',
    detail: '5 PromQL alert rules routed via Alertmanager (:9093) to authenticated POST /ops/alerts/webhook, auto-dispatching deduplicated critical CMMS work orders, alongside GitHub Actions PostgreSQL 16 + Redis 7 & Vitest/Oxlint gates.',
  },
];

const SIMULATED_OR_SCOPED = [
  {
    title: 'UCI AI4I 2020 Synthetic Benchmark',
    detail: 'Models are trained on 10,000 synthetic milling records (8,000 train / 2,000 test, 28:1 imbalance). Benchmarks validate pipelines and calibration — NOT physical factory reliability.',
  },
  {
    title: 'Synthetic Fleet Replay & Harness Faults',
    detail: 'POST /fleet/simulate-stream and harness/scenarios/ inject mathematical degradation curves (Thermal, Overstrain, Tool Wear) rather than reading live physical PLCs.',
  },
  {
    title: 'CMMS & LLM Optional External Connectors',
    detail: 'CMMS dispatch produces SAP PM / IBM Maximo-formatted BOM & LOTO payloads (persisted in work_orders) and forwards to CMMS_WEBHOOK_URL if set; no proprietary SAP RFC/OSLC SDK is bundled. LLM narration uses Gemini/OpenAI only when API keys are set, otherwise falling back deterministically to TF-IDF SOP retrieval.',
  },
  {
    title: 'OT Protocols (MQTT / OPC-UA)',
    detail: 'MQTT and OPC-UA shop-floor connectors are documented as future architecture specs in docs/ARCHITECTURE.md; active ingestion runs via HTTP JSON, Batch uploads, WebSocket, and MCP JSON-RPC 2.0.',
  },
];

const FAILURE_SLICES = [
  {
    code: 'OSF',
    name: 'Overstrain Failure',
    cvF1: '0.4137 ± 0.0984',
    cvAuc: '0.9715 ± 0.0136',
    status: 'STRONGEST SIGNAL',
    tone: '#10b981',
    note: 'Clean mechanical torque × speed boundary; recall still varies across CV folds (0.26–0.75).',
  },
  {
    code: 'PWF',
    name: 'Power Failure',
    cvF1: '0.2956 ± 0.0671',
    cvAuc: '0.9394 ± 0.0119',
    status: 'MODERATE SIGNAL',
    tone: '#38bdf8',
    note: 'Sensitive to mechanical power spikes; fold recall variance remains broad (0.28–0.56).',
  },
  {
    code: 'HDF',
    name: 'Thermal Dissipation',
    cvF1: '0.1212 ± 0.0384',
    cvAuc: '0.9330 ± 0.0032',
    status: 'KNOWN CREEP LIMIT',
    tone: '#f59e0b',
    note: 'Catches sudden thermal spikes well, but misses gradual heat-dissipation creep (~11% mean CV recall).',
  },
  {
    code: 'TWF',
    name: 'Tool Wear Failure',
    cvF1: '0.0285 ± 0.0353',
    cvAuc: '0.9144 ± 0.0124',
    status: 'DATA-STARVED',
    tone: '#f43f5e',
    note: 'Only 43 total failures (~8.6/fold). Collapses to F1 = 0.0000 in 3 of 5 folds; requires direct wear sensors.',
  },
];

const PIPELINE_STAGES = [
  {
    step: '01',
    title: 'Edge Gateway & Security Guards',
    file: 'backend/security/gateway.py · backend/limiter.py',
    what: 'Checks 10 MB body limit, injects CSP/HSTS/X-Frame headers, attaches W3C traceparent ID, and enforces SlowAPI rate limits (backed by Redis when REDIS_URL is configured).',
  },
  {
    step: '02',
    title: 'Context Envelope & Feature Engineering',
    file: 'backend/predictor.py · backend/inference_engine.py',
    what: 'Combines 5 base sensors with 6 physical indices (thermal excess, overstrain, mechanical power) and 4 FFT spectral features, plus optional regime, ambient ΔT, dT/dt, and crest factor.',
  },
  {
    step: '03',
    title: 'Multi-Runtime Inference Router',
    file: 'POST /predict?runtime=onnx|xgboost|hybrid',
    what: 'ONNX executes in ~21 µs CPU with ensemble Platt sigmoid calibration; XGBoost executes calibrated trees + SHAP TreeExplainer (~1.9 ms); Hybrid triages via ONNX and triggers SHAP on risk >= 0.2849.',
  },
  {
    step: '04',
    title: 'RAG SOP Grounding & Guardrails',
    file: 'backend/narration_service.py · backend/security/guardrails.py',
    what: 'PromptShield blocks injection attacks, PIISanitizer redacts internal IPs/serials, TF-IDF retrieves top chunks from 5 SOP manuals, and CanaryTrap checks outputs before client return.',
  },
  {
    step: '05',
    title: 'Persistence, WebSocket Fan-Out & Audit Chain',
    file: 'backend/models.py · backend/realtime.py · backend/security/audit.py',
    what: 'Persists PredictionRecord to PostgreSQL/SQLite, publishes live frames to WS /ws/telemetry (via Redis Pub/Sub across workers), and appends SHA-256 chained audit records under redis_mutex.',
  },
  {
    step: '06',
    title: 'Alertmanager, CMMS & Active Learning',
    file: 'prometheus/alert_rules.yml · backend/active_learning.py',
    what: 'PromQL alerts flow via Alertmanager to /ops/alerts/webhook for auto-deduplicated work orders. Technician resolutions with actual_failure_confirmed feed precision metrics and candidate retraining.',
  },
];

const REPO_GUIDE = [
  { path: 'backend/', desc: 'FastAPI gateway, inference engines, CMMS, active learning, MCP server, security guards & 119 Pytest specs' },
  { path: 'ml/', desc: 'Training (train.py), active-learning retrain, calibrated model.pkl, model.onnx, RUL regressor & MODEL_CARD.md' },
  { path: 'harness/', desc: 'Zero-hardware failure curve scenarios, AI/RAG groundedness evals & circuit-breaker/DB-outage chaos tests' },
  { path: 'prometheus/ & monitoring/', desc: 'Scrape config, 5 alert rules, Alertmanager webhook routing & auto-provisioned Grafana dashboard' },
  { path: 'frontend/src/', desc: 'React 19 + Vite 6 dashboard, #guide transparency hub, oxlint --deny-warnings & Vitest/node:test suite' },
  { path: 'docs/', desc: 'HONESTY_AND_LIMITATIONS.md, SYSTEM_GUIDE.md, OPERATIONS_AND_API_REFERENCE.md, ARCHITECTURE.md & security manual' },
];

export default function GuidePage({ onBack, onNavigateAuth }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedStage, setSelectedStage] = useState(0);
  const [probeLoading, setProbeLoading] = useState(false);
  const [health, setHealth] = useState(null);
  const [modelInfo, setModelInfo] = useState(null);
  const [probeError, setProbeError] = useState(null);

  const loggedIn = isLoggedIn();
  const session = getSession();

  const runLiveProbe = useCallback(async () => {
    setProbeLoading(true);
    setProbeError(null);
    try {
      const [h, m] = await Promise.all([getHealth(), getModelInfo()]);
      setHealth(h);
      setModelInfo(m);
    } catch {
      setProbeError(`Backend at ${API_BASE_URL} is currently unreachable or waking up.`);
    } finally {
      setProbeLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) runLiveProbe();
    });
    return () => { active = false; };
  }, [runLiveProbe]);

  return (
    <div className="land-root guide-root">
      {/* Top Navigation */}
      <nav className="land-nav land-nav-scrolled">
        <div className="land-nav-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button type="button" className="preset-btn" onClick={onBack} style={{ padding: '6px 12px', gap: 6 }}>
              <ArrowLeft size={14} />
              <span>{loggedIn ? 'Back to Workspace' : 'Home'}</span>
            </button>
            <div className="brand-title-group">
              <span className="brand-title" style={{ fontSize: '0.98rem' }}>pms://guide</span>
              <span className="brand-tagline">Architecture, Scope &amp; Honest Capabilities</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className={`land-nav-server-status ${health?.status === 'healthy' ? 'online' : 'waking'}`}>
              <span className={`land-server-dot ${health?.status === 'healthy' ? 'online' : 'waking'}`} />
              <span className="land-nav-status-text">
                {health?.status === 'healthy'
                  ? `API Live · DB ${health.database}`
                  : probeLoading ? 'Probing API...' : 'Offline / Static View'}
              </span>
            </div>
            <button type="button" className="land-signin-btn" onClick={onNavigateAuth}>
              {loggedIn ? `Open ${session?.role === 'admin' ? 'Admin' : 'Dashboard'}` : 'Sign In'}
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </nav>

      <main className="guide-container">
        {/* Hero / Honest Scope Banner */}
        <section className="glass-panel guide-hero-panel">
          <div className="guide-eyebrow">
            <Terminal size={13} />
            <span>SYSTEM TRANSPARENCY &amp; ARCHITECTURE GUIDE</span>
          </div>
          <h1 className="guide-title">What PMS Actually Is — Without Hype</h1>
          <p className="guide-lead">
            <strong>Predictive Maintenance System (PMS)</strong> is a full-stack ML &amp; MLOps engineering platform built to
            demonstrate calibrated failure-risk scoring, Shapley explainability, C++ ONNX edge inference, WebSocket telemetry
            streaming, security guardrails, and Prometheus/Alertmanager closed-loop operations.
          </p>
          <div className="guide-disclosure-box">
            <AlertTriangle size={16} style={{ color: '#f59e0b', flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Dataset &amp; Safety Boundary:</strong> All ML weights are trained and benchmarked on the{' '}
              <code>UCI AI4I 2020</code> synthetic milling dataset (10,000 records, 28:1 imbalance). Numbers prove
              pipeline calibration and architecture — <strong>never physical plant reliability</strong>, and PMS must
              never trigger unattended hardware emergency stops.
            </div>
          </div>
        </section>

        {/* Interactive Section Tabs */}
        <div className="guide-tab-bar" role="tablist" aria-label="Guide sections">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`nav-tab-btn ${isActive ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: Overview */}
        {activeTab === 'overview' && (
          <section className="guide-grid-3">
            <div className="glass-panel guide-card">
              <div className="guide-card-head">
                <Radio size={17} style={{ color: '#38bdf8' }} />
                <h3>1. Telemetry In</h3>
              </div>
              <p className="guide-card-text">
                Accepts <strong>5 core sensor readings</strong> (<code>temperature</code>, <code>rpm</code>,{' '}
                <code>pressure</code>, <code>vibration</code>, <code>operating_hours</code>) via single JSON,{' '}
                <strong>5,000-row batch uploads</strong> (CSV/JSON/XLSX/Parquet), or MCP tools—optionally enriched with an{' '}
                <strong>operational Context Envelope</strong> (regime, ambient ΔT, thermal velocity dT/dt, vibration crest factor).
              </p>
            </div>

            <div className="glass-panel guide-card">
              <div className="guide-card-head">
                <Cpu size={17} style={{ color: '#10b981' }} />
                <h3>2. Multi-Runtime Scoring</h3>
              </div>
              <p className="guide-card-text">
                Routes between <strong>ONNX Runtime (C++, ~21 µs)</strong> with runtime ensemble Platt sigmoid calibration,{' '}
                <strong>Calibrated XGBoost (~1.9 ms)</strong> with exact <strong>SHAP TreeExplainer</strong> driver attributions,
                or <strong>Hybrid triage</strong> (fast ONNX screening + SHAP only when risk &ge; <code>0.2849</code>).
              </p>
            </div>

            <div className="glass-panel guide-card">
              <div className="guide-card-head">
                <Wrench size={17} style={{ color: '#a78bfa' }} />
                <h3>3. Prescriptive Actions &amp; Loop</h3>
              </div>
              <p className="guide-card-text">
                Computes <strong>minimal counterfactual fixes</strong>, simulates de-rating financial risk (<strong>Digital Twin</strong>),
                estimates rolling <strong>RUL</strong>, compiles idempotent <strong>CMMS work orders</strong>, records technician
                ground-truth outcomes for <strong>Active Learning</strong>, and logs everything into a <strong>SHA-256 audit chain</strong>.
              </p>
            </div>
          </section>
        )}

        {/* Tab 2: Real vs. Simulated */}
        {activeTab === 'honesty' && (
          <section className="guide-grid-2">
            <div className="glass-panel guide-card">
              <div className="guide-card-head">
                <CheckCircle2 size={18} style={{ color: '#10b981' }} />
                <h3>Built &amp; Verified in Code Today</h3>
              </div>
              <div className="guide-list">
                {REAL_COMPONENTS.map((item) => (
                  <div key={item.title} className="guide-list-item">
                    <div className="guide-item-title">{item.title}</div>
                    <p className="guide-item-desc">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-panel guide-card">
              <div className="guide-card-head">
                <AlertTriangle size={18} style={{ color: '#f59e0b' }} />
                <h3>Simulated or Integration-Scoped</h3>
              </div>
              <div className="guide-list">
                {SIMULATED_OR_SCOPED.map((item) => (
                  <div key={item.title} className="guide-list-item">
                    <div className="guide-item-title">{item.title}</div>
                    <p className="guide-item-desc">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Tab 3: Model Honesty & Limits */}
        {activeTab === 'metrics' && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="glass-panel guide-card">
              <div className="guide-card-head">
                <Activity size={17} style={{ color: '#38bdf8' }} />
                <h3>Held-Out Test Benchmark (N = 2,000 · 68 Failure Positives · 28:1 Imbalance)</h3>
              </div>
              <div className="guide-metrics-strip">
                <div className="guide-stat-box">
                  <span className="guide-stat-num">0.9336</span>
                  <span className="guide-stat-lbl">ROC-AUC (95% CI: 0.907–0.955)</span>
                </div>
                <div className="guide-stat-box">
                  <span className="guide-stat-num">0.0263</span>
                  <span className="guide-stat-lbl">Brier Score (-70.4% vs uncalibrated)</span>
                </div>
                <div className="guide-stat-box">
                  <span className="guide-stat-num">0.4277</span>
                  <span className="guide-stat-lbl">F1 at tuned 0.2849 cutoff (vs 0.0 at 0.50)</span>
                </div>
                <div className="guide-stat-box">
                  <span className="guide-stat-num">50% / 37.4%</span>
                  <span className="guide-stat-lbl">Recall / Precision (~63% false positives)</span>
                </div>
              </div>
            </div>

            <div className="guide-grid-2">
              {FAILURE_SLICES.map((slice) => (
                <div key={slice.code} className="glass-panel guide-card">
                  <div className="guide-slice-head">
                    <div>
                      <span className="font-mono" style={{ color: slice.tone, fontWeight: 700, fontSize: '0.85rem' }}>
                        [{slice.code}]
                      </span>{' '}
                      <strong>{slice.name}</strong>
                    </div>
                    <span className="guide-slice-badge" style={{ borderColor: slice.tone, color: slice.tone }}>
                      {slice.status}
                    </span>
                  </div>
                  <div className="font-mono" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: '8px 0' }}>
                    5-Fold CV F1: <strong style={{ color: '#fff' }}>{slice.cvF1}</strong> · CV AUC:{' '}
                    <strong style={{ color: '#fff' }}>{slice.cvAuc}</strong>
                  </div>
                  <p className="guide-item-desc">{slice.note}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Tab 4: Request Lifecycle */}
        {activeTab === 'pipeline' && (
          <section className="guide-grid-2">
            <div className="glass-panel guide-card">
              <div className="guide-card-head">
                <Layers size={17} style={{ color: '#38bdf8' }} />
                <h3>Click Any Stage to Inspect Code Path</h3>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {PIPELINE_STAGES.map((stage, idx) => (
                  <button
                    key={stage.step}
                    type="button"
                    onClick={() => setSelectedStage(idx)}
                    className={`guide-stage-btn ${selectedStage === idx ? 'active' : ''}`}
                  >
                    <span className="font-mono" style={{ color: '#38bdf8', fontWeight: 700 }}>{stage.step}</span>
                    <span>{stage.title}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="glass-panel guide-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <div className="guide-eyebrow" style={{ marginBottom: 10 }}>
                  STAGE {PIPELINE_STAGES[selectedStage].step} DETAILS
                </div>
                <h3 style={{ fontSize: '1.15rem', marginBottom: 8 }}>{PIPELINE_STAGES[selectedStage].title}</h3>
                <div className="font-mono" style={{ fontSize: '0.78rem', color: '#10b981', marginBottom: 14 }}>
                  {PIPELINE_STAGES[selectedStage].file}
                </div>
                <p className="guide-card-text" style={{ fontSize: '0.92rem', lineHeight: 1.65 }}>
                  {PIPELINE_STAGES[selectedStage].what}
                </p>
              </div>
              <div className="guide-disclosure-box" style={{ marginTop: 18 }}>
                <Lock size={15} style={{ color: '#38bdf8', flexShrink: 0, marginTop: 2 }} />
                <span>
                  Graceful degradation: if external LLM providers time out or PostgreSQL disconnects during inference,
                  circuit breakers and fallbacks preserve prediction delivery without dropping telemetry frames.
                </span>
              </div>
            </div>
          </section>
        )}

        {/* Tab 5: Live Probe & Code Map */}
        {activeTab === 'runtime' && (
          <section className="guide-grid-2">
            <div className="glass-panel guide-card">
              <div className="guide-card-head" style={{ justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Database size={17} style={{ color: '#10b981' }} />
                  <h3>Live Backend Truth Probe</h3>
                </div>
                <button
                  type="button"
                  className="preset-btn"
                  onClick={runLiveProbe}
                  disabled={probeLoading}
                  style={{ padding: '4px 10px', fontSize: '0.72rem', gap: 5 }}
                >
                  <RefreshCw size={12} className={probeLoading ? 'batch-spin' : ''} />
                  <span>Re-Probe</span>
                </button>
              </div>
              <div className="font-mono" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 10 }}>
                Target: {API_BASE_URL}
              </div>
              {probeError ? (
                <div className="guide-disclosure-box">{probeError}</div>
              ) : (
                <div className="guide-probe-pre font-mono">
                  <div>status: {health?.status || 'loading...'}</div>
                  <div>database: {health?.database || '—'}</div>
                  <div>model_loaded: {String(health?.model_loaded ?? '—')}</div>
                  <div>model_version: {modelInfo?.version || health?.model_version || '—'}</div>
                  <div>decision_threshold: {modelInfo?.decision_threshold ?? '—'}</div>
                  <div>held_out_roc_auc: {modelInfo?.metrics?.roc_auc ?? '—'}</div>
                  <div>calibrated_brier: {modelInfo?.metrics?.brier_score ?? '—'}</div>
                </div>
              )}
            </div>

            <div className="glass-panel guide-card">
              <div className="guide-card-head">
                <Terminal size={17} style={{ color: '#38bdf8' }} />
                <h3>Repository Folder Map</h3>
              </div>
              <div className="guide-list">
                {REPO_GUIDE.map((entry) => (
                  <div key={entry.path} className="guide-list-item">
                    <div className="font-mono" style={{ fontSize: '0.8rem', color: '#38bdf8', fontWeight: 700 }}>
                      {entry.path}
                    </div>
                    <p className="guide-item-desc">{entry.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
