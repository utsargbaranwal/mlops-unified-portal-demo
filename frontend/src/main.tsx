import { createDeployment, fetchDeployments, fetchModels, fetchObservability, runInference, uploadModel, type DeploymentRecord, type ObservabilityResponse, type PortalModel } from './api/portalApi';
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity, AlertTriangle, Box, CheckCircle2, ClipboardCheck, ExternalLink, Gauge,
  GitBranch, Home, ShieldCheck, Database, Filter, BarChart2, Server, Zap, RefreshCw,
  Bell, Share2, Table, Info, History, Play, RotateCcw, ArrowLeftRight, Check, X,
  LayoutGrid, List, Layers, Cpu, Cloud, FileText, Terminal, Code, Search, Plus, Eye, Monitor, ChevronDown, Upload, Download
} from 'lucide-react';
import './styles.css';
import ModelRegistryGovernance from './ModelRegistryGovernance';

// --- Centralized Mock Data ---

const MOCK_DATA = {
  models: [
    { id: 'risk-v3', name: 'risk-model-v3', version: 'v3', status: 'Qualified', accuracy: 0.924, precision: 0.89, recall: 0.94, f1: 0.91, type: 'Tabular', date: '2026-10-12', p99: '142ms', drift: '+0.30', retrain: 'Mar 25' },
    { id: 'risk-v2', name: 'risk-model-v2', version: 'v2', status: 'Production', accuracy: 0.881, precision: 0.85, recall: 0.90, f1: 0.87, type: 'Tabular', date: '2026-10-01', p99: '158ms', drift: '+0.00', retrain: 'Mar 20' },
    { id: 'fraud-v3', name: 'fraud-detector-v3', version: 'v3', status: 'Alerting', accuracy: 0.912, drift: '+2.40', type: 'Classification', date: '2026-10-10', p99: '847ms', retrain: 'Mar 22' }
  ],
  datasets: [
    { id: 'ds-1.4', name: 'customer-risk-dataset-v1.4', version: 'v1.4', rows: '1.2M', status: 'Validated' },
    { id: 'ds-1.5', name: 'risk-v1.5-auto', version: 'v1.5', rows: '50K', status: 'Warning' }
  ],
  alerts: [
    { id: 'DRIFT-017', severity: 'Critical', source: 'Drift', model: 'risk-model-v3', msg: 'High drift in feature "score"', time: '10m ago' }
  ]
};

// --- Shared Components ---

function CapabilityBadge({ type }: { type: 'existing' | 'proposed' | 'validation' }) {
  const config = {
    existing: { class: 'badge-existing', text: 'Existing Tool' },
    proposed: { class: 'badge-proposed', text: 'Proposed Portal UI' },
    validation: { class: 'badge-validation', text: 'Needs Validation' }
  };
  const c = config[type];
  return <div className={`capability-badge ${c.class}`}>{c.text}</div>;
}

function PageHeader({ title, description, badgeType }: { title: string, description: string, badgeType: 'existing' | 'proposed' | 'validation' }) {
  return (
    <div className="pageTitle" style={{ marginBottom: '1.5rem' }}>
      <div>
        <div className="breadcrumbs"><NavLink to="/">Home</NavLink> / <span>{title}</span></div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <CapabilityBadge type={badgeType} />
    </div>
  );
}

function InfoPanel({ questions }: { questions: { q: string; a: string }[] }) {
  return (
    <div className="info-box">
      <h4><Info size={16} style={{verticalAlign:'middle', marginRight:'4px'}}/> Architecture & Implementation Notes</h4>
      <ul>{questions.map((item, i) => (<li key={i}><strong>{item.q}</strong> {item.a}</li>))}</ul>
    </div>
  );
}

// Icon Mapping
const IconMap: Record<string, any> = {
  Home, Activity, AlertTriangle, Box, ClipboardCheck, Database, Filter, BarChart2, Server, Zap, RefreshCw, Bell, Share2, Table, Layers, Monitor, GitBranch
};

const lifecycleSteps = [
  { path: '/data-ingestion', label: 'Data Ingestion', x: 50, y: 50 },
  { path: '/data-validation', label: 'Validation & Preprocessing', x: 250, y: 50 },
  { path: '/feature-store', label: 'Feature Store', x: 450, y: 50 },
  { path: '/experiments', label: 'Experiment Tracking', x: 650, y: 50 },
  { path: '/training', label: 'Training & Tuning', x: 650, y: 200 },
  { path: '/evaluation', label: 'Model Evaluation', x: 450, y: 200 },
  { path: '/registry', label: 'Model Registry', x: 250, y: 200 },
  { path: '/approvals', label: 'Promotion & Approval', x: 50, y: 200 },
  { path: '/deployment', label: 'Model Deployment', x: 50, y: 350 },
  { path: '/monitoring', label: 'Model Monitoring', x: 250, y: 350 },
  { path: '/drift', label: 'Drift Detection', x: 450, y: 350 },
  { path: '/retraining', label: 'Retraining Loop', x: 650, y: 350 }
];

function LifecycleStepper() {
  const location = useLocation();
  return (
    <div className="lifecycle-stepper">
      {lifecycleSteps.map((s, i) => {
        const isActive = location.pathname === s.path;
        return (
          <NavLink key={i} to={s.path} className={`step-item ${isActive ? 'active' : ''}`}>
            <div className="step-num">{i + 1}</div>
            <div className="step-label">{s.label}</div>
          </NavLink>
        );
      })}
    </div>
  );
}

const PERSONA_PROFILES: Record<string, {focus: string; capabilities: string[]; boundary: string; routes: string[]}> = {
  'Data Scientist': {focus:'Data & model development',capabilities:['Register datasets and features','Configure experiments and training runs','Review MLflow metrics, artifacts, Kubeflow runs and lineage','Compare models and inspect evaluation/drift evidence','Request retraining and submit eligible waiver requests','Prepare model candidates for release'],boundary:'Cannot approve own waiver or bypass mandatory quality/security gates.',routes:['/','/walkthrough','/map','/data-ingestion','/data-validation','/feature-store','/experiments','/training','/evaluation','/registry','/monitoring','/drift','/retraining','/approvals']},
  'SRE Engineer': {focus:'Runtime reliability & operations',capabilities:['Monitor health, latency, errors, capacity, logs and alerts','Inspect deployment readiness and smoke tests','Manage authorized operational deployments and rollbacks','Review monitoring and drift alerts','Maintain operational thresholds and runbooks'],boundary:'Cannot independently override model-quality or governance decisions.',routes:['/','/walkthrough','/deployment','/inference','/performance','/monitoring','/drift','/alerts','/ops-readiness','/audit']},
  'Platform Architect': {focus:'Architecture & integration standards',capabilities:['Define API contracts and approved integration patterns','Configure approved MLflow/Kubeflow and Feature Store integrations','Define packaging/runtime patterns and environment templates','Review security, lineage and architecture compliance','Review eligible model-quality waivers and platform exceptions'],boundary:'Architecture authority alone does not grant model approval or production-release permissions.',routes:['/','/walkthrough','/map','/feasibility','/feature-store','/registry','/deployment','/approvals','/governance','/ops-readiness','/audit']},
  'Platform Admin': {focus:'Portal administration & platform controls',capabilities:['Manage users, groups and role mappings','Manage environment configuration, service-connection metadata and feature flags','Maintain reference data and delegated policy settings','Review platform-wide audit and integration health','Support troubleshooting without bypassing mandatory gates'],boundary:'Admin access is audited and does not automatically grant business approval or gate-override rights.',routes:['/','/walkthrough','/feasibility','/alerts','/approvals','/governance','/audit','/ops-readiness']}
};

const navGroups = [
  { title: 'Overview', items: [['/', 'Home', 'Home'], ['/walkthrough', 'Lifecycle Walkthrough', 'List'], ['/map', 'Lifecycle Map', 'Share2'], ['/feasibility', 'Feasibility Matrix', 'Table'], ['/alerts', 'Alerts', 'Bell']] },
  { title: 'Data Preparation', items: [['/data-ingestion', 'Data Ingestion', 'Database'], ['/data-validation', 'Validation', 'Filter'], ['/feature-store', 'Feature Store', 'Layers']] },
  { title: 'Experimentation', items: [['/experiments', 'Experiment Tracking & Tuning', 'Activity'], ['/evaluation', 'Model Evaluation', 'BarChart2']] },
  { title: 'Serving & Operations', items: [['/registry', 'Model Registry', 'Layers'], ['/deployment', 'Deployment', 'Server'], ['/inference', 'Inference Runtime', 'Zap']] },
  { title: 'Monitoring & Feedback', items: [['/monitoring', 'Model Monitoring', 'Monitor'], ['/drift', 'Drift Detection', 'AlertTriangle'], ['/retraining', 'Retraining Loop', 'RefreshCw']] },
  { title: 'Cross-Cutting', items: [['/approvals', 'Approvals', 'ClipboardCheck'], ['/governance', 'Governance', 'ShieldCheck'], ['/audit', 'Audit', 'Box'], ['/ops-readiness', 'Ops Readiness & API Inventory', 'FileText']] }
] as const;

function PersonaRoute({ persona, route, children }: { persona: string; route: string; children: React.ReactNode }) {
  const profile = PERSONA_PROFILES[persona];
  if (profile.routes.includes(route)) return <>{children}</>;
  return (
    <div className="pageTitle">
      <div className="access-restricted panel">
        <div className="access-restricted-icon"><ShieldCheck size={26} /></div>
        <h1>Access restricted for {persona}</h1>
        <p>This feature is outside the active persona's permitted workspace in this mock UI. The lifecycle stage remains available to its authorized persona.</p>
        <div className="access-feature-box">
          <h2>Current persona capabilities</h2>
          <ul>{profile.capabilities.map((cap: string) => <li key={cap}>{cap}</li>)}</ul>
        </div>
        <div className="persona-boundary access-boundary"><b>Access restriction</b><span>{profile.boundary}</span></div>
        <p className="muted">Switch the Current Persona selector to a role authorized for this feature. This is a demonstration-only UI control, not production RBAC.</p>
      </div>
    </div>
  );
}

function Layout() {
  const [headerPersona, setHeaderPersona] = useState('Data Scientist');
  const headerPersonas = ['Data Scientist','SRE Engineer','Platform Architect','Platform Admin'];
  return (
    <div className="shell">
      <aside>
        <div className="brand"><div className="logo">M</div><div><b>Medha MLOps</b><small>Unified Portal</small></div></div>
        <div className="persona-workspace">
          <div className="persona-workspace-kicker">ACTIVE PERSONA WORKSPACE</div>
          <strong>{headerPersona}</strong>
          <small>{PERSONA_PROFILES[headerPersona].focus}</small>
          <ul>{PERSONA_PROFILES[headerPersona].capabilities.map(item=><li key={item}>{item}</li>)}</ul>
          <div className="persona-boundary"><b>Access boundary</b><span>{PERSONA_PROFILES[headerPersona].boundary}</span></div>
          <small className="persona-stage-note">Role-focused shortcuts; the complete lifecycle navigation remains available below, including Deployment.</small>
        </div>
        <nav>{navGroups.map((group, i) => (
          <React.Fragment key={i}><div className="nav-group">{group.title}</div>
            {group.items.map(([to, label, iconName]) => {
              const Icon = IconMap[iconName as string] || Activity;
              const focused = PERSONA_PROFILES[headerPersona].routes.includes(to as string);
              return (
                <NavLink key={to as string} to={to as string} end={to === '/'} className={focused ? 'persona-nav-focus' : undefined}>
                  <Icon size={18} />
                  {label}
                  {focused && <span className="persona-nav-dot" title="Relevant to active persona">●</span>}
                </NavLink>
              );
            })}
          </React.Fragment>
        ))}</nav>
        <div className="user"><div className="avatar">AK</div><div><b>Platform User</b><small>mlops-platform</small></div></div>
      </aside>
      <main>
        <header><div><b>Medha MLOps Portal</b><small>Local mock demonstration</small></div><label style={{display:"flex",alignItems:"center",gap:8,fontSize:12,marginLeft:"auto",marginRight:16}}>Current Persona <select aria-label="Current Persona" value={headerPersona} onChange={e=>{setHeaderPersona(e.target.value);window.dispatchEvent(new CustomEvent("medha-persona-change",{detail:e.target.value}));}} style={{maxWidth:260,padding:"6px 8px",border:"1px solid #cbd5e1",borderRadius:6}}>{headerPersonas.map(p=><option key={p}>{p}</option>)}</select></label><span className="healthy"><CheckCircle2 size={14} />Mock UI ready</span></header>
        <section className="content">
          <Breadcrumbs />
          <div style={{ flex: 1 }}>
            <Routes>
              <Route path="/" element={<PersonaRoute persona={headerPersona} route="/"><Dashboard /></PersonaRoute>} />
              <Route path="/map" element={<PersonaRoute persona={headerPersona} route="/map"><LifecycleMap /></PersonaRoute>} />
              <Route path="/walkthrough" element={<PersonaRoute persona={headerPersona} route="/walkthrough"><LifecycleWalkthrough /></PersonaRoute>} />
              <Route path="/monitoring" element={<PersonaRoute persona={headerPersona} route="/monitoring"><ModelMonitoring /></PersonaRoute>} />
              <Route path="/feature-store" element={<PersonaRoute persona={headerPersona} route="/feature-store"><FeatureStore /></PersonaRoute>} />
              <Route path="/data-ingestion" element={<PersonaRoute persona={headerPersona} route="/data-ingestion"><DataIngestion /></PersonaRoute>} />
              <Route path="/data-validation" element={<PersonaRoute persona={headerPersona} route="/data-validation"><DataValidation /></PersonaRoute>} />
              <Route path="/experiments" element={<PersonaRoute persona={headerPersona} route="/experiments"><ExperimentTracking /></PersonaRoute>} />
              <Route path="/training" element={<PersonaRoute persona={headerPersona} route="/training"><TrainingTuning /></PersonaRoute>} />
              <Route path="/evaluation" element={<PersonaRoute persona={headerPersona} route="/evaluation"><ModelEvaluation /></PersonaRoute>} />
              <Route path="/registry" element={<PersonaRoute persona={headerPersona} route="/registry"><ModelRegistryGovernance /></PersonaRoute>} />
              <Route path="/approvals" element={<PersonaRoute persona={headerPersona} route="/approvals"><Approvals /></PersonaRoute>} />
              <Route path="/deployment" element={<PersonaRoute persona={headerPersona} route="/deployment"><ModelDeployment /></PersonaRoute>} />
              <Route path="/inference" element={<PersonaRoute persona={headerPersona} route="/inference"><ModelInference /></PersonaRoute>} />
              <Route path="/performance" element={<PersonaRoute persona={headerPersona} route="/performance"><RuntimePerformance /></PersonaRoute>} />
              <Route path="/drift" element={<PersonaRoute persona={headerPersona} route="/drift"><DriftDetection /></PersonaRoute>} />
              <Route path="/retraining" element={<PersonaRoute persona={headerPersona} route="/retraining"><RetrainingLoop /></PersonaRoute>} />
              <Route path="/governance" element={<PersonaRoute persona={headerPersona} route="/governance"><Governance /></PersonaRoute>} />
              <Route path="/audit" element={<PersonaRoute persona={headerPersona} route="/audit"><AuditPage /></PersonaRoute>} />
              <Route path="/feasibility" element={<PersonaRoute persona={headerPersona} route="/feasibility"><FeasibilityMatrix /></PersonaRoute>} />
              <Route path="/alerts" element={<PersonaRoute persona={headerPersona} route="/alerts"><AlertsPage /></PersonaRoute>} />
              <Route path="/ops-readiness" element={<PersonaRoute persona={headerPersona} route="/ops-readiness"><OpsReadiness /></PersonaRoute>} />
            </Routes>
          </div>
          <div className="illustrative-tag">Illustrative Data Only</div>
        </section>
      </main>
    </div>
  );
}

function Breadcrumbs() {
  const location = useLocation();
  const path = location.pathname.split('/').filter(Boolean);
  return (
    <div className="breadcrumbs">
      <NavLink to="/">Home</NavLink>
      {path.map((p, i) => (
        <React.Fragment key={i}>
          <span>/</span>
          <span style={{ textTransform: 'capitalize' }}>{p.replace(/-/g, ' ')}</span>
        </React.Fragment>
      ))}
    </div>
  );
}

function Dashboard() {
  const cards = [['Datasets', '2', 'Registered sample datasets'], ['Ingestion pipelines', '2', 'Simulated definitions'], ['Feature sets', '3', 'Versioned mock definitions'], ['Experiment runs', '2', 'Sample run history'], ['Model versions', '4', 'Illustrative registry'], ['Open review items', '2', 'Mock governance queue']];
  return (
    <>
      <div className="pageTitle"><div><h1>Platform overview</h1><p>Walk through the complete ML lifecycle using simulated sample data. No external services are connected.</p><div className="actions"><NavLink to="/walkthrough" className="primary">Start end-to-end walkthrough →</NavLink></div></div></div>
      <LifecycleStepper />
      <div className="cards">{cards.map((x) => (<div className="card" key={x[0]}><small>{x[0]}</small><strong>{x[1] ?? '—'}</strong><span>{x[2]}</span></div>))}</div>
      <div className="grid2">
        <div className="panel"><h2>Start a guided lifecycle</h2><p>Use the local mock screens to walk through registration, validation, features, experiments, training, evaluation, deployment and inference.</p><div className="actions"><NavLink to="/data-ingestion" className="primary">Register a dataset</NavLink><NavLink to="/feature-store" className="secondary">Define features</NavLink><NavLink to="/inference" className="secondary">Try inference</NavLink></div></div>
        <div className="panel"><h2>Custom capability layer</h2><ul><li>Cross-platform approvals and promotion gates</li><li>Model governance and model cards</li><li>Drift and operational monitoring aggregation</li><li>Unified audit evidence</li></ul></div>
      </div>
    </>
  );
}


function LifecycleWalkthrough() {
  const [phase, setPhase] = useState(0);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [scenario, setScenario] = useState<'healthy'|'drift'>('drift');
  const [events, setEvents] = useState<string[]>(['Walkthrough loaded. All values are illustrative; no external services are called.']);
  const phases = [
    {title:'1. Define use case & ownership',route:'/data-ingestion',owner:'Data scientist + platform team',goal:'Capture why the dataset/model is needed, who owns it, what decisions it supports and what risk controls apply.',checks:[['uc','Business use case and target outcome documented'],['owner','Dataset owner, steward and support group assigned'],['class','Data classification, privacy and permitted use reviewed'],['retention','Retention, access and deletion expectations recorded']],evidence:'Use case: Customer credit-risk scoring · Owner: risk-team · Classification: Confidential · Refresh: daily · Consumer: risk-model training',gate:'Do not register a production-bound dataset without an owner, business purpose, classification and permitted-use review.'},
    {title:'2. Register dataset metadata',route:'/data-ingestion',owner:'Data owner / data steward',goal:'Create a catalog entry first. Registration describes the intended dataset; it does not ingest or publish data.',checks:[['name','Unique dataset name, domain and description provided'],['version','Versioning and immutable source snapshot strategy defined'],['source','Source system and source-of-truth owner identified'],['quality','Expected volume, freshness, keys and quality SLOs documented']],evidence:'Dataset: customer-risk · Candidate version: v1.5 · Expected volume: 50,000 rows/day · Key: customer_id · Freshness SLO: 24h',gate:'Reject duplicate names without a versioning strategy; keep catalog registration separate from pipeline creation.'},
    {title:'3. Define source & access profile',route:'/data-ingestion',owner:'Platform / data engineering',goal:'Select a source connector and a pre-approved connection profile. Only metadata is entered in this prototype; never enter secrets here.',checks:[['profile','Connection profile and least-privilege scope selected'],['path','Bucket/object, table or file path validated'],['format','Format, encoding, delimiter/compression and partition strategy checked'],['sample','Sample records inspected for PII, malformed rows and obvious source defects']],evidence:'Source: Amazon S3 · Profile: sandbox-readonly · Object: s3://risk-stage/customer-risk/ · Format: CSV · Sample rows inspected: 3',gate:'A simulated connection test is not proof of real connectivity. Production needs secret management, IAM and connector health checks.'},
    {title:'4. Define schema contract',route:'/data-ingestion',owner:'Data engineer + data scientist',goal:'Define required fields, types, nullability, ranges, accepted categories, keys and backward-compatibility policy.',checks:[['fields','Required fields and types are declared'],['keys','Primary/unique key and duplicate threshold defined'],['ranges','Numeric ranges, categories, timestamp/time-zone rules configured'],['compat','Schema evolution policy (strict, compatible or permissive) selected']],evidence:'customer_id:string required · gender:category · income:float nullable · credit_score:int 300–850 · transaction_timestamp:UTC timestamp',gate:'Missing required columns or incompatible types should block the batch. Unknown columns follow the declared evolution policy.'},
    {title:'5. Register & govern ingestion pipeline',route:'/data-ingestion',owner:'Platform / data engineering',goal:'Bind source, dataset, schema, transformation code/version, quality rules, schedule, retries and destination into a versioned pipeline.',checks:[['dataset','Pipeline references a registered dataset/version contract'],['transform','Transformations are deterministic and versioned'],['schedule','Schedule, watermark, backfill and idempotency rules defined'],['failure','Retry, dead-letter/quarantine, alert owner and replay policy configured']],evidence:'ING-022 · Daily/manual candidate run · Strict schema · Normalize timestamps · Deduplicate customer_id · Quality gate: nulls ≤5%, duplicates ≤0.1%',gate:'Before update/delete, inspect active runs and downstream models. Prefer deprecate/disable; hard delete requires no dependencies and retained audit lineage.'},
    {title:'6. Dry run, validate & publish',route:'/data-validation',owner:'Data engineering + data steward',goal:'Run a non-publishing simulation, then validate schema, quality, freshness and batch distribution. Publish only after policy gates pass.',checks:[['dryrun','Dry-run row counts and representative logs reviewed'],['schemaPass','Schema and required-field checks pass'],['qualityPass','Nulls, duplicates, ranges and freshness meet thresholds'],['publish','Rejected rows quarantined and publish decision recorded']],evidence:scenario==='healthy'?'ING-021 · Read 50,000 · Written 49,990 · Rejected 10 · Schema 6/6 pass · Quality 5/5 pass · PSI 0.04':'ING-022 · Read 50,000 · Written 0 · Quarantined 50,000 · credit_score nulls 8.7% > 5% · gender PSI 0.31 > 0.20 · Publish blocked',gate:'A drift alert does not automatically mean reject; apply agreed thresholds and risk policy. The example drift batch is blocked due to both a quality breach and high distribution shift.'},
    {title:'7. Investigate data, prediction & concept drift',route:'/drift',owner:'Data scientist + data owner + model owner',goal:'Drill from alert to feature-level evidence, compare reference/current windows, identify root cause and document the decision.',checks:[['window','Reference/current windows and sample sizes are comparable'],['root','Source, sampling, population and upstream changes investigated'],['decision','Approve, quarantine, reject or monitor decision has rationale'],['notify','Owner assigned, alert acknowledged and evidence/audit captured']],evidence:scenario==='healthy'?'Data drift: stable · Gender 30%/70% → 31%/69% · PSI 0.04 · No action beyond monitoring':'Data drift: high · Gender male 30%→60%, female 70%→40% · PSI 0.31 · Investigate source mix; quarantine candidate until reviewed',gate:'Data drift is feature-distribution change. Prediction drift is output-distribution change. Concept drift requires outcome labels to show that feature/label relationships or model quality changed.'},
    {title:'8. Curate features & prepare training data',route:'/feature-store',owner:'Feature owner + data scientist',goal:'Transform validated data into reproducible training features with freshness, point-in-time correctness, lineage and offline/online consistency.',checks:[['lineage','Feature definitions link to source dataset version and transformation version'],['point','Point-in-time joins prevent target leakage'],['freshness','Offline/online freshness and availability expectations documented'],['split','Train/validation/test split strategy and leakage checks defined']],evidence:'Feature group: customer_risk_features v2 · Offline store: curated warehouse · Online: optional serving store · Lineage: DS-104 → FE-17 → RUN-9821',gate:'Only approved/published data versions should feed a training run; feature store integration is proposed unless a configured provider is confirmed.'},
    {title:'9. Train & track reproducibly',route:'/training',owner:'Data scientist / ML engineer',goal:'Launch a versioned training pipeline using an approved dataset/feature snapshot and log code, parameters, metrics and artifacts.',checks:[['repro','Code/image, dependency and pipeline versions pinned'],['dataLink','Dataset and feature versions linked to the run'],['metrics','Baseline and candidate metrics logged to experiment tracking'],['artifacts','Model artifact, environment and run logs retained']],evidence:'Kubeflow run KFP-2408 → MLflow run RUN-9821 · Dataset customer-risk v1.4 · AUC 0.924 · F1 0.910',gate:'Kubeflow orchestrates pipeline execution; MLflow tracks experiment/run metadata. Cross-system lineage linking is a portal/backend responsibility.'},
    {title:'10. Evaluate, register & approve',route:'/evaluation',owner:'Model owner + independent reviewer',goal:'Compare candidate against the production baseline and apply quality, fairness, robustness and governance gates before registering/promoting.',checks:[['baseline','Candidate compared against current production baseline'],['quality','Required metric thresholds and segment checks pass'],['risk','Model card, limitations and risk review are current'],['approval','Reviewer decision, rationale and evidence are auditable']],evidence:'risk-model v3 vs v2 · AUC 0.924 (+0.043) · F1 0.910 (+0.040) · Approval required before production promotion',gate:'A better aggregate metric alone is not sufficient. Drift should prompt investigation/retraining consideration, not automatic model promotion.'},
    {title:'11. Deploy, serve & monitor',route:'/deployment',owner:'Platform SRE + model owner',goal:'Deploy an approved version, verify endpoint readiness and monitor operational health separately from predictive quality.',checks:[['strategy','Serving runtime and rollback strategy selected'],['health','Readiness, smoke test and inference schema verified'],['ops','Latency, throughput, errors and resource metrics monitored'],['quality','Prediction distribution and delayed-label quality monitored']],evidence:'Deployment DEP-439 · Candidate risk-model v3 · Staging/canary first · P95 target <200ms · Rollback to v2 available',gate:'Operational health (latency/errors) is not the same as model quality. Production serving requires configured runtime, endpoint auth, metrics and rollback.'},
    {title:'12. Retrain, compare & close the loop',route:'/retraining',owner:'Model owner + platform team',goal:'Use confirmed evidence or schedule to create a retraining request, train a candidate, repeat evaluation/approval and roll out safely.',checks:[['trigger','Trigger reason and policy threshold recorded'],['dataWindow','Approved data window and label availability confirmed'],['candidate','New candidate evaluated against current production model'],['rollout','Promotion, canary, rollback and post-release monitoring plan recorded']],evidence:'RTR-081 triggered by confirmed distribution change · New training run · Candidate v4 · Evaluation and approval gates required',gate:'Concept drift requires labels. Never retrain solely because a dashboard changed without investigating source quality and business context.'}
  ];
  const current=phases[phase];
  const goTo=(route:string)=>window.history.pushState({},'',route);
  const checked=current.checks.filter(([id])=>checks[id]).length;
  const log=(message:string)=>setEvents(prev=>[`${new Date().toLocaleTimeString()} · ${message}`,...prev].slice(0,6));
  return <>
    <PageHeader title="End-to-End MLOps Lifecycle Walkthrough" description="A guided, review-ready story from use-case onboarding and data gates through drift investigation, retraining, approval and safe deployment." badgeType="proposed" />
    <div className="notice"><b>Demo mode:</b> all records and actions are illustrative local UI state. No cloud connector, MLflow, Kubeflow, Kubernetes, notification service or real ingestion job is called.</div>
    <div className="panel"><div className="section-toolbar"><div><h2>Walkthrough scenario</h2><p>Use one consistent customer-risk use case to explain each lifecycle hand-off and its release gate.</p></div><div className="inline-actions"><button className={scenario==='healthy'?'primary':'secondary'} onClick={()=>{setScenario('healthy');log('Switched to healthy data-batch scenario.')}}>Healthy batch</button><button className={scenario==='drift'?'primary':'secondary'} onClick={()=>{setScenario('drift');log('Switched to drifted data-batch scenario.')}}>Drift detected</button></div></div>
      <div className="cards compact-cards"><div className="card"><small>Use case</small><strong>Customer risk</strong><span>Credit risk scoring</span></div><div className="card"><small>Reference dataset</small><strong>DS-104 · v1.4</strong><span>Validated baseline</span></div><div className="card"><small>Incoming batch</small><strong>DS-105 · v1.5</strong><span>{scenario==='healthy'?'Within policy':'Quality + drift issue'}</span></div><div className="card"><small>Current gate</small><strong>{scenario==='healthy'?'Eligible to publish':'Blocked for review'}</strong><span>{scenario==='healthy'?'Continue downstream':'Quarantine pending investigation'}</span></div></div>
    </div>
    <div className="walkthrough-layout">
      <div className="panel walkthrough-rail"><h3>Lifecycle stages</h3>{phases.map((p,i)=><button key={p.title} className={`walkthrough-phase ${phase===i?'active':''} ${p.checks.every(([id])=>checks[id])?'complete':''}`} onClick={()=>setPhase(i)}><span className="walkthrough-number">{i+1}</span><span>{p.title.replace(/^\d+\. /,'')}<small>{p.owner}</small></span></button>)}</div>
      <div className="panel walkthrough-detail"><div className="section-toolbar"><div><span className="eyebrow">PHASE {phase+1} OF {phases.length}</span><h2>{current.title}</h2><p>{current.goal}</p></div><span className={`pill ${checked===current.checks.length?'approved':'pending'}`}>{checked}/{current.checks.length} checks reviewed</span></div>
        <div className="workflow-strip">{['Inputs','Pre-flight checks','Execution','Evidence','Gate / hand-off'].map((label,i)=><span className={`workflow-node ${i===0?'complete':i===1&&checked>0?'active':''}`} key={label}>{label}</span>)}</div>
        <h3>Pre-flight checklist</h3><div className="walkthrough-checks">{current.checks.map(([id,label])=><label key={id} className="walkthrough-check"><input type="checkbox" checked={!!checks[id]} onChange={e=>{setChecks(prev=>({...prev,[id]:e.target.checked}));log(`${e.target.checked?'Reviewed':'Reopened'} check: ${label}`)}}/><span>{label}</span><small>{checks[id]?'Reviewed':'Pending review'}</small></label>)}</div>
        <div className="panel evidence-panel"><h3>Illustrative evidence / records</h3><p>{current.evidence}</p><h4>Decision gate</h4><p>{current.gate}</p></div>
        <div className="actions" style={{justifyContent:'space-between'}}><button className="secondary" disabled={phase===0} onClick={()=>setPhase(p=>Math.max(0,p-1))}>← Previous phase</button><div className="inline-actions"><NavLink to={current.route} className="secondary">Open detailed module ↗</NavLink><button className="primary" onClick={()=>{if(checked<current.checks.length){log(`Review reminder: ${current.checks.length-checked} checks remain in ${current.title}.`);}else{log(`Phase reviewed: ${current.title}.`);setPhase(p=>Math.min(phases.length-1,p+1));}}}>{checked===current.checks.length?'Mark complete & continue':'Record review reminder →'}</button></div></div>
      </div>
    </div>
    <div className="panel"><div className="section-toolbar"><div><h3>Walkthrough activity / hand-off log</h3><p>Shows the decisions made during this demo session.</p></div><button className="secondary" onClick={()=>setEvents(['Activity log cleared locally.'])}>Clear log</button></div><ul className="check-list">{events.map((event,i)=><li key={i}>{event}</li>)}</ul></div>
    <InfoPanel questions={[{q:'What is native versus custom?',a:'MLflow can provide experiment/model metadata; Kubeflow Pipelines can orchestrate pipeline runs; Kubernetes/KServe can provide serving primitives when installed. Dataset catalog, pre-flight approvals, schema contracts, dependency-aware deletion, unified drift case management, notifications, cross-tool lineage and audit workflows need custom backend/persistence or additional components.'},{q:'Where does drift fit?',a:'Data drift is checked on each incoming batch during validation and investigated centrally here. Prediction drift is measured on served outputs. Concept drift requires outcome labels and evidence of changed predictive relationships. The three are related but not interchangeable.'},{q:'What is the demo story?',a:'Start at use case and data ownership, register dataset metadata, configure source, define schema, register ingestion, dry-run and validate, investigate drift if present, curate features, train/track, evaluate/register/approve, deploy/monitor, then retrain through the same gates.'},{q:'Dependency safety:',a:'Before changing or deleting datasets/pipelines, show active runs, downstream feature groups, training runs, registered models and deployments. Block destructive deletion when dependencies exist; prefer deprecation and preserve lineage/audit history.'}]} />
  </>;
}

function LifecycleMap() {
  const navigate = useNavigate();
  const nodeWidth = 160; const nodeHeight = 80;
  return (
    <>
      <PageHeader title="Interactive Lifecycle Map" description="Graphical representation of the ML lifecycle. Click any node to navigate." badgeType="proposed" />
      <div className="map-container" style={{ background: '#f8fafc', padding: '2rem', borderRadius: '12px' }}>
        <svg viewBox="0 0 900 500" className="map-svg" style={{ background: 'white', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
          <defs><marker id="arrowhead" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" fill="#94a3b8" /></marker></defs>
          {lifecycleSteps.map((s, i) => i < lifecycleSteps.length - 1 && <line key={i} x1={s.x + 80} y1={s.y + 40} x2={lifecycleSteps[i+1].x + 80} y2={lifecycleSteps[i+1].y + 40} stroke="#cbd5e1" strokeWidth="2" markerEnd="url(#arrowhead)" />)}
          <path d="M 730 390 C 850 390, 850 50, 130 50" fill="none" stroke="#94a3b8" strokeWidth="2" strokeDasharray="5,5" markerEnd="url(#arrowhead)" />
          {lifecycleSteps.map((s, i) => (
            <g key={i} className="map-node" onClick={() => navigate(s.path)} style={{ cursor: 'pointer' }}>
              <rect x={s.x} y={s.y} width={160} height={80} rx="10" fill="#fff" stroke="#2563eb" strokeWidth="2" />
              <circle cx={s.x + 20} cy={s.y + 20} r="12" fill="#eff6ff" stroke="#2563eb" strokeWidth="1" />
              <text x={s.x + 20} y={s.y + 24} textAnchor="middle" fontSize="10" fontWeight="bold" fill="#2563eb">{i + 1}</text>
              <text x={s.x + 80} y={s.y + 50} textAnchor="middle" fontSize="11" fontWeight="600" fill="#1e293b">{s.label}</text>
            </g>
          ))}
        </svg>
      </div>
    </>
  );
}

function ModelMonitoring() {
  const [predictionFile,setPredictionFile]=useState(''); const [baselineFile,setBaselineFile]=useState('baseline.csv'); const [feedbackFile,setFeedbackFile]=useState('feedback.csv');
  const [transferMode,setTransferMode]=useState('Approved manual export/import'); const [window,setWindow]=useState('Last 7 days'); const [message,setMessage]=useState('');
  const [imported,setImported]=useState(false); const [source,setSource]=useState('Production-controlled export');
  const models = [{ name: 'fraud-detector-v3', status: 'ALERTING', p99: '847ms', acc: '91.2%', drift: '+2.40' }, { name: 'churn-predictor-v2', status: 'HEALTHY', p99: '112ms', acc: '97.8%', drift: '+0.20' }, { name: 'risk-scorer-v4', status: 'HEALTHY', p99: '145ms', acc: '95.7%', drift: '+0.30' }];
  const onFile=(kind:string,file?:File)=>{if(!file)return; if(!file.name.toLowerCase().endsWith('.csv')){setMessage(`${kind}: choose a CSV file. No file was imported.`);return;} if(kind==='prediction'){setPredictionFile(file.name)} else if(kind==='baseline'){setBaselineFile(file.name)} else {setFeedbackFile(file.name)};setImported(false);setMessage(`${file.name} selected locally. Validate its template before using it; the file has not been transferred to any service.`);};
  const importBatch=()=>{if(!predictionFile){setMessage('Select a production prediction CSV before simulating import.');return;}setImported(true);setMessage(`Mock import recorded: ${predictionFile}, baseline ${baselineFile}, feedback ${feedbackFile}. No data left this browser and no bank environment was contacted.`);};
  return <>
    <PageHeader title="Model Monitoring & Production Data Import" description="Show operational health and the bank-safe path for importing production prediction data into the approved monitoring environment." badgeType="proposed" />
    <div className="notice">Illustrative metrics only. Production-to-development transfer must follow HDOC Bank security, approval, encryption, masking and audit policy; this UI does not connect to production or transfer files.</div>
    <div className="alert-banner"><div><AlertTriangle size={18} style={{verticalAlign:'middle',marginRight:'8px'}}/> <b>1 illustrative active alert</b> — fraud-detector-v3 needs runtime review.</div></div>
    <div className="cards" style={{gridTemplateColumns:'repeat(4, 1fr)'}}><div className="monitoring-card"><small>MODELS MONITORED</small><strong>3</strong><span>Sample models</span></div><div className="monitoring-card"><small>INFERENCES / DAY</small><strong>2.1M</strong><span>Illustrative</span></div><div className="monitoring-card"><small>FLEET P99 LATENCY</small><strong>847ms</strong><span>Operational metric</span></div><div className="monitoring-card"><small>UPTIME</small><strong>99.97%</strong><span>Illustrative window</span></div></div>
    <div className="panel"><h2>Production prediction data — export / import workflow</h2><p className="muted">Recommended sequence: export from the production-controlled location → security/privacy checks → approved transfer to monitoring/lower environment → import and validate → compute health/drift results → retain evidence. Direct cross-environment connectivity is not assumed.</p>
      <div className="form-grid"><label>Approved transfer method<select value={transferMode} onChange={e=>setTransferMode(e.target.value)}>{['Approved manual export/import','Approved secure file-transfer workflow','Scheduled controlled export pipeline','GCS bucket hand-off (requires bank approval)'].map(x=><option key={x}>{x}</option>)}</select></label><label>Production source context<select value={source} onChange={e=>setSource(e.target.value)}>{['Production-controlled export','Production pod / persistent volume','Approved S3/GCS storage location','Monitoring landing zone'].map(x=><option key={x}>{x}</option>)}</select></label><label>Evaluation window<select value={window} onChange={e=>setWindow(e.target.value)}>{['Last 24 hours','Last 7 days','Last 30 days','Custom approved window'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>prediction.csv (required)<input type="file" accept=".csv,text/csv" onChange={e=>onFile('prediction',e.target.files?.[0])}/><small>{predictionFile||'No prediction file selected'}</small></label><label>baseline.csv / reference file<input type="file" accept=".csv,text/csv" onChange={e=>onFile('baseline',e.target.files?.[0])}/><small>{baselineFile||'No baseline file selected'}</small></label><label>feedback.csv / delayed outcomes<input type="file" accept=".csv,text/csv" onChange={e=>onFile('feedback',e.target.files?.[0])}/><small>{feedbackFile||'Optional until labels arrive'}</small></label></div>
      <h3>Import validation checklist</h3><ul className="check-list"><li>File source and export timestamp recorded</li><li>Approved transfer and access permissions confirmed outside this mock UI</li><li>PII / sensitive fields minimized or masked per policy</li><li>CSV headers, model version, timestamps and record IDs validated</li><li>File checksum, row count, owner and audit evidence recorded in production implementation</li></ul>
      <div className="actions"><button className="primary" onClick={importBatch}><Upload size={15}/> Simulate import validation</button><button className="secondary" onClick={()=>{setPredictionFile('');setImported(false);setMessage('Selected prediction file cleared.')}}>Clear prediction selection</button></div>
      {message&&<div className="notice" role="status">{message}</div>}{imported&&<div className="notice"><b>Import state: Validated (simulated)</b><br/>Window: {window} · Method: {transferMode} · Source context: {source}. Drift/health metrics remain illustrative until a real approved processing job is implemented.</div>}
    </div>
    <div className="panel" style={{background:'#1e293b',border:'none'}}><h2 style={{color:'#fff'}}>Model operational health</h2><table className="health-table"><thead><tr><th>MODEL</th><th>STATUS</th><th>P99</th><th>QUALITY*</th><th>DRIFT*</th><th>NEXT ACTION</th></tr></thead><tbody>{models.map(m=><tr key={m.name}><td><b style={{color:'#fff'}}>{m.name}</b></td><td><span className={`pill ${m.status==='ALERTING'?'rejected':'approved'}`}>{m.status}</span></td><td style={{color:'#38bdf8'}}>{m.p99}</td><td>{m.acc}</td><td>{m.drift}</td><td>{m.status==='ALERTING'?'Review latency/errors':'Continue monitoring'}</td></tr>)}</tbody></table><p style={{color:'#cbd5e1'}}>*Quality and drift values are sample values, not calculated from the selected CSV files. Operational health (latency/errors) is separate from predictive quality.</p></div>
    <InfoPanel questions={[{q:'Prediction logging:',a:'Choose either a helper in the inference package that appends prediction records or a separate controlled export pipeline that retrieves prediction.csv from an approved storage location. Record the chosen method, location, schema and retrieval cadence.'},{q:'Bank-compliant transfer:',a:'Do not assume production-to-development connectivity. The actual export, masking, transfer approval, landing zone, checksum and audit mechanism must be confirmed with HDOC Bank/SRE/security.'},{q:'Labels:',a:'Without actual outcomes, the portal can review runtime signals, input drift and prediction drift, but cannot assert model performance degradation.'}]}/>
  </>;
}
function FeatureStore() {
  type FeatureSet = { id: string; dataset: string; group: string; version: string; transforms: string; offline: string; online: string; owner: string; lineage: string };
  const [sets, setSets] = useState<FeatureSet[]>([
    {id:'FS-021',dataset:'customer-risk · v1.4',group:'customer_profile',version:'v1.0',transforms:'age_band = bucket(age); income_log = log1p(income)',offline:'s3://mock-feature-store/offline/customer_profile/',online:'Not enabled',owner:'risk-team',lineage:'DS-104 → FE-021 → FS-021'},
    {id:'FS-022',dataset:'transactions · v2.2',group:'transaction_features',version:'v2.0',transforms:'txn_count_7d = count(7d); avg_amount_30d = mean(30d)',offline:'s3://mock-feature-store/offline/transaction_features/',online:'redis://mock-online:6379/transaction_features',owner:'fraud-ml',lineage:'DS-105 → FE-018 → FS-022'}
  ]);
  const [dataset,setDataset]=useState('customer-risk · v1.4'); const [group,setGroup]=useState('customer_risk_features');
  const [version,setVersion]=useState('v1.0'); const [owner,setOwner]=useState('risk-team');
  const [transform,setTransform]=useState('risk_ratio = debt / max(income, 1)\ntransaction_count_30d = count_transactions(30d)');
  const [offline,setOffline]=useState('s3://mock-feature-store/offline/customer_risk_features/');
  const [online,setOnline]=useState('redis://mock-online:6379/customer_risk_features');
  const [entity,setEntity]=useState('customer_id'); const [message,setMessage]=useState(''); const [selected,setSelected]=useState('FS-021'); const [notebookOpen,setNotebookOpen]=useState(false); const [codeRevision,setCodeRevision]=useState('git:feature/risk-features@fe021 (illustrative)');
  const save=()=>{ if(!group.trim()||!owner.trim()||!entity.trim()){setMessage('Feature group, entity key and owner are required.');return;} const id=`FS-${String(sets.length+21).padStart(3,'0')}`; const item={id,dataset,group,version,transforms:transform,offline,online:online.trim()||'Not enabled',owner,lineage:`${dataset} → FE-${String(sets.length+20).padStart(3,'0')} → ${id}`}; setSets(prev=>[item,...prev]);setSelected(id);setMessage(`${id} created in the local mock catalog. No feature data was written.`); };
  const current=sets.find(x=>x.id===selected)||sets[0];
  return <>
    <PageHeader title="3. Feature Store & Feature Engineering" description="Map registered datasets to reusable feature sets, define transformations, version outputs and inspect lineage. All actions are simulated locally." badgeType="proposed" />
    <div className="cards compact-cards">{[['Feature sets',String(sets.length),'Versioned mock definitions'],['Datasets mapped',String(new Set(sets.map(x=>x.dataset)).size),'Source versions retained'],['Online references',String(sets.filter(x=>x.online!=='Not enabled').length),'Endpoint references only'],['Lineage','100%','Source → transform → feature set']].map(x=><div className="card" key={x[0]}><small>{x[0]}</small><strong>{x[1]}</strong><p className="muted">{x[2]}</p></div>)}</div>
    {message&&<div className="notice">{message}</div>}
    <div className="panel form-panel"><h2>Create dataset-to-feature mapping</h2><p className="muted">Define a transformation between source attributes and registered features. Creating a new version preserves earlier definitions for experiment reproducibility.</p>
      <div className="form-grid"><label>Source dataset version<select value={dataset} onChange={e=>setDataset(e.target.value)}>{['customer-risk · v1.4','customer-risk-candidate · v1.5','transactions · v2.2','customer-profile · v3.0'].map(x=><option key={x}>{x}</option>)}</select></label><label>Feature-set name<input value={group} onChange={e=>setGroup(e.target.value)}/></label><label>Feature-set version<input value={version} onChange={e=>setVersion(e.target.value)}/></label><label>Entity / join key<input value={entity} onChange={e=>setEntity(e.target.value)}/></label><label>Owner / team<input value={owner} onChange={e=>setOwner(e.target.value)}/></label><label>Offline storage reference<input value={offline} onChange={e=>setOffline(e.target.value)}/></label><label>Online storage reference (optional)<input value={online} onChange={e=>setOnline(e.target.value)}/></label><label className="wide-field">Feature engineering definitions<textarea rows={4} value={transform} onChange={e=>setTransform(e.target.value)}/></label></div>
      <div className="actions"><button className="primary" onClick={save}><Plus size={15}/> Save feature-set version</button><button className="secondary" onClick={()=>{setVersion(v=>{const n=Number(v.replace(/^v/,''));return `v${Number.isFinite(n)?(n+1).toFixed(1):'2.0'}`});setMessage('Version incremented. Review transformations before saving.')}}>＋ New version</button></div>
    </div>
    <div className="panel form-panel"><div className="section-toolbar"><div><h2>Feature engineering notebook</h2><p className="muted">Open and edit the transformation script used to produce a feature-store version. This is an editable mock notebook; it does not execute Python or write feature data.</p></div><button className="secondary" onClick={()=>setNotebookOpen(v=>!v)}>{notebookOpen?'Close notebook':'Open notebook'}</button></div>{notebookOpen&&<><div className="form-grid"><label>Notebook / script path<input defaultValue="notebooks/feature_engineering/customer_risk_features.ipynb" /></label><label>Code revision<input value={codeRevision} onChange={e=>setCodeRevision(e.target.value)} /></label><label>Source dataset version<input value={dataset} readOnly /></label><label>Target feature-store version<input value={`${group} ${version}`} readOnly /></label></div><label className="wide-field">Editable transformation cell<textarea rows={8} value={transform} onChange={e=>setTransform(e.target.value)} style={{fontFamily:'monospace'}} /></label><div className="actions"><button className="primary" onClick={()=>setMessage(`Notebook changes staged in mock UI for ${group} ${version}; revision ${codeRevision}. Save a new feature-store version to preserve immutable lineage. No script was executed.`)}><Code size={15}/> Save notebook draft</button><button className="secondary" onClick={()=>{setVersion(v=>{const n=Number(v.replace(/^v/,''));return `v${Number.isFinite(n)?(n+1).toFixed(1):'2.0'}`});setMessage('A new feature-store version was suggested. Review the edited script and save the version to record lineage.')}}>Create next feature version</button></div><p className="muted">Version lineage contract: registered dataset ID/version + notebook/script URI + Git commit + dependency environment + transformation parameters + output feature-store version + validation report. Production should store the source in Git/notebook storage and persist immutable references in the metadata database.</p></>}</div>
    <div className="panel"><h2>Feature sets & lineage</h2><div className="tableWrap"><table><thead><tr><th>ID</th><th>Dataset version</th><th>Feature set</th><th>Version</th><th>Offline reference</th><th>Online reference</th><th>Lineage</th></tr></thead><tbody>{sets.map(x=><tr key={x.id} onClick={()=>setSelected(x.id)} style={{cursor:'pointer',background:selected===x.id?'#eff6ff':undefined}}><td>{x.id}</td><td>{x.dataset}</td><td><b>{x.group}</b></td><td>{x.version}</td><td>{x.offline}</td><td>{x.online}</td><td>{x.lineage}</td></tr>)}</tbody></table></div>
      {current&&<div className="grid2" style={{marginTop:'1rem'}}><div className="panel"><h3>Selected feature set: {current.group}</h3><p><b>Owner:</b> {current.owner}</p><p><b>Entity key:</b> {entity}</p><p><b>Dataset:</b> {current.dataset}</p><p><b>Version:</b> {current.version}</p></div><div className="panel"><h3>Transformation definitions</h3><pre className="run-logs">{current.transforms}</pre><p><b>Lineage:</b> {current.lineage}</p></div></div>}
    </div>
    <InfoPanel questions={[{q:'Versioning:',a:'Feature definitions, entity keys, source dataset version and transformation code should be versioned together; a training run must pin an exact feature-set version.'},{q:'Storage references:',a:'Offline and online references are descriptive mock values only. This UI does not create tables, write feature values or connect to a feature-store service.'},{q:'Schema evolution:',a:'New columns should be validated, mapped to typed features and reviewed for backward compatibility before creating a new feature-set version.'}]}/>
  </>;
}
function DataIngestion() {
  const preflightItems = [
    { id: 'source-owner', label: 'Source system and data owner are identified', detail: 'Named owner, source path/table and support contact are recorded.' },
    { id: 'access-approved', label: 'Read access and security approval are confirmed', detail: 'Least-privilege access; no secrets pasted into the portal.' },
    { id: 'classification', label: 'Data classification and permitted use are reviewed', detail: 'PII/sensitive fields, purpose, residency and retention are considered.' },
    { id: 'storage-ready', label: 'Landing storage and retention are selected', detail: 'Object storage / lake / warehouse for payloads; PostgreSQL for portal metadata.' },
    { id: 'incremental-plan', label: 'Initial load and incremental change strategy are defined', detail: 'CDC/LSN/change token or reliable watermark, late-arrival and replay policy.' },
    { id: 'schema-owner', label: 'Schema contract and quality owner are identified', detail: 'Required fields, types, null/duplicate thresholds and failure handling.' },
    { id: 'volume-capacity', label: 'Expected volume and capacity have been reviewed', detail: 'Estimated size, throughput, partitioning, cost and recovery requirements.' }
  ];
  const [preflightChecks, setPreflightChecks] = useState<Record<string, boolean>>({});
  const [preflightSaved, setPreflightSaved] = useState(false);
  const [preflightPassed, setPreflightPassed] = useState(false);
  const [preflightRecord, setPreflightRecord] = useState<{id:string;status:string;checked:number;total:number;time:string}|null>(null);
  const [preflightOwner, setPreflightOwner] = useState('data-platform');
  const [preflightNotes, setPreflightNotes] = useState('');
  type Field = { name: string; type: string; nullable: boolean; description: string; sample: string; status: string };
  type Dataset = { id: string; name: string; version: string; source: string; format: string; rows: string; status: string; owner: string; updated: string; classification: string; description: string; useCase: string; schema: Field[] };
  type Pipeline = { id: string; name: string; description: string; datasetId: string; source: string; destination: string; schedule: string; status: string; lastRun: string; schemaMode: string; dependentModels: string[]; records: number; duration: string; logs: string[] };
  const starterSchema: Field[] = [
    {name:'customer_id',type:'string',nullable:false,description:'Unique customer key',sample:'C-10482',status:'Pass'},
    {name:'gender',type:'string',nullable:false,description:'Customer demographic category',sample:'Female',status:'Pass'},
    {name:'income',type:'float',nullable:true,description:'Annual income in USD',sample:'84500.00',status:'Pass'},
    {name:'credit_score',type:'integer',nullable:true,description:'Credit score from 300 to 850',sample:'712',status:'Warning'},
    {name:'transaction_amount',type:'float',nullable:false,description:'Transaction amount in USD',sample:'129.95',status:'Pass'},
    {name:'transaction_timestamp',type:'timestamp',nullable:false,description:'UTC transaction event time',sample:'2026-10-14T09:30:00Z',status:'Pass'}
  ];
  const [datasets,setDatasets] = useState<Dataset[]>([
    {id:'DS-104',name:'customer-risk',version:'v1.4',source:'s3://risk-prod/customer-risk/',format:'Parquet',rows:'1,200,000',status:'Validated',owner:'risk-team',updated:'2026-10-14 02:04 UTC',classification:'Confidential',description:'Curated customer risk attributes',useCase:'Credit risk scoring',schema:starterSchema},
    {id:'DS-105',name:'customer-risk-candidate',version:'v1.5',source:'s3://risk-stage/customer-risk/',format:'CSV',rows:'50,000',status:'Attention',owner:'data-platform',updated:'2026-10-14 11:42 UTC',classification:'Confidential',description:'Candidate batch for risk model refresh',useCase:'Credit risk scoring',schema:starterSchema.map(f=>({...f,status:f.name==='gender'||f.name==='credit_score'?'Warning':'Pass'}))}
  ]);
  const [pipelines,setPipelines] = useState<Pipeline[]>([
    {id:'ING-021',name:'customer-risk-daily-ingestion',description:'Daily curated risk data load',datasetId:'DS-104',source:'Amazon S3',destination:'DS-104 · curated',schedule:'Daily 02:00 UTC',status:'Succeeded',lastRun:'Today, 02:04 UTC',schemaMode:'Strict',dependentModels:['risk-model-v3'],records:1200000,duration:'2m 14s',logs:['02:04:01 INFO Source manifest discovered','02:04:09 INFO Schema contract passed (6 fields)','02:05:22 INFO 1,200,000 records written','02:06:15 INFO Quality checks passed']},
    {id:'ING-022',name:'customer-risk-stage-ingestion',description:'Candidate risk batch with drift checks',datasetId:'DS-105',source:'Amazon S3',destination:'DS-105 · staging',schedule:'Manual',status:'Warning',lastRun:'Today, 11:42 UTC',schemaMode:'Strict',dependentModels:[],records:50000,duration:'48s',logs:['11:42:01 INFO Read 50,000 records','11:42:12 WARN credit_score null rate 8.7% (limit 5%)','11:42:19 WARN gender distribution shift detected','11:42:49 WARN Batch quarantined for review']}
  ]);
  const [tab,setTab]=useState<'datasets'|'pipelines'>('datasets');
  const [stage,setStage]=useState(1); const [completed,setCompleted]=useState<number[]>([]);
  const [notice,setNotice]=useState(''); const [search,setSearch]=useState(''); const [statusFilter,setStatusFilter]=useState('All');
  const [detail,setDetail]=useState<{kind:string;id:string}|null>(null); const [showDatasetForm,setShowDatasetForm]=useState(false); const [showPipelineForm,setShowPipelineForm]=useState(false); const [confirmDelete,setConfirmDelete]=useState<string|null>(null);
  const [datasetName,setDatasetName]=useState('transactions'); const [datasetDesc,setDatasetDesc]=useState('Daily transaction records for risk analysis'); const [useCase,setUseCase]=useState('Fraud and credit risk analytics'); const [owner,setOwner]=useState('data-platform'); const [classification,setClassification]=useState('Confidential'); const [format,setFormat]=useState('CSV'); const [tags,setTags]=useState('risk, transactions, daily');
  const [sourceType,setSourceType]=useState('Amazon S3'); const [connectionProfile,setConnectionProfile]=useState('sandbox-readonly'); const [connectionResult,setConnectionResult]=useState('Not tested'); const [samplePath,setSamplePath]=useState('s3://demo-bucket/transactions/2026-10-14/');
  const [schema,setSchema]=useState<Field[]>(starterSchema); const [schemaResult,setSchemaResult]=useState(false);
  const [pipelineName,setPipelineName]=useState('transactions-daily-ingestion'); const [pipelineDescription,setPipelineDescription]=useState('Validate, standardize and publish daily transactions'); const [pipelineDataset,setPipelineDataset]=useState('DS-104'); const [destination,setDestination]=useState('curated/transactions'); const [schedule,setSchedule]=useState('Daily 02:00 UTC'); const [schemaMode,setSchemaMode]=useState('Strict'); const [retry,setRetry]=useState('3 retries · exponential backoff'); const [runState,setRunState]=useState('Not run'); const [runLogs,setRunLogs]=useState<string[]>([]); const [runMetrics,setRunMetrics]=useState({read:0,written:0,rejected:0,skipped:0,duration:'—'});
  const [storageTarget,setStorageTarget]=useState('Amazon S3 / object storage'); const [metadataStore,setMetadataStore]=useState('PostgreSQL metadata database'); const [retention,setRetention]=useState('365 days'); const [incrementalMode,setIncrementalMode]=useState('Watermark column'); const [watermarkColumn,setWatermarkColumn]=useState('transaction_timestamp'); const [initialLoad,setInitialLoad]=useState('Full initial load, then incremental'); const [validationNullLimit,setValidationNullLimit]=useState('5'); const [validationDuplicateLimit,setValidationDuplicateLimit]=useState('0.1'); const [validationFreshness,setValidationFreshness]=useState('24'); const [validationPsi,setValidationPsi]=useState('0.20'); const [validationRules,setValidationRules]=useState('Required keys; non-negative transaction_amount; credit_score between 300 and 850'); const [overridePolicy,setOverridePolicy]=useState('Approval required'); const [changeMarkerStore,setChangeMarkerStore]=useState('Pipeline metadata store');
  const datasetFor=(id:string)=>datasets.find(d=>d.id===id);
  const selectedPipeline=pipelines.find(p=>p.id===(detail?.kind==='pipeline'?detail.id:'ING-022'))||pipelines[0];
  const stages=['Register Dataset','Define Source','Define Schema','Register Pipeline','Dry Run, Validate & Monitor'];
  const next=()=>{ if(stage===1 && !datasetName.trim()){setNotice('Enter a dataset name before continuing.');return;} if(stage===2 && connectionResult!=='Passed'){setNotice('Run the simulated connection test before continuing.');return;} if(stage===3){const invalid=schema.filter(f=>!f.name.trim()||!f.type);if(invalid.length){setNotice('Every schema field needs a name and data type.');return;}setSchemaResult(true);} if(stage===4&&!pipelineName.trim()){setNotice('Enter a pipeline name before continuing.');return;} setCompleted(p=>p.includes(stage)?p:[...p,stage]);setStage(s=>Math.min(5,s+1));setNotice('');};
  const registerDataset=()=>{if(!preflightPassed){setNotice('Dataset registration is blocked. Save and pass the pre-flight checklist first.');return;}if(!datasetName.trim()||!owner.trim()){setNotice('Dataset name and owner/team are required.');return;}const id=`DS-${106+datasets.length}`;const src=sourceType==='Amazon S3'?samplePath:sourceType==='Google Cloud Storage'?'gs://demo-bucket/transactions/':sourceType==='BigQuery'?'demo-project.analytics.transactions':sourceType==='PostgreSQL'?'demo-db.public.transactions':'samples/transactions.csv';const d:Dataset={id,name:datasetName,version:'v1.0',source:src,format,rows:'Not ingested',status:'Registered',owner,updated:'Just now',classification,description:datasetDesc,useCase,schema};setDatasets(p=>[...p,d]);setPipelineDataset(id);setNotice(`${id} registered in the local prototype. Continue to define source and schema.`);setShowDatasetForm(false);setCompleted(p=>p.includes(1)?p:[...p,1]);setStage(2);};
  const registerPipeline=()=>{if(!pipelineName.trim()||!pipelineDataset){setNotice('Pipeline name and destination dataset are required.');return;}const id=`ING-${String(23+pipelines.length).padStart(3,'0')}`;const p:Pipeline={id,name:pipelineName,description:pipelineDescription,datasetId:pipelineDataset,source:sourceType,destination,schedule,status:'Draft',lastRun:'Never',schemaMode,dependentModels:[],records:0,duration:'—',logs:['Pipeline registered as draft. No job was submitted.']};setPipelines(prev=>[p,...prev]);setDetail({kind:'pipeline',id});setTab('pipelines');setNotice(`${id} saved as a draft. Run a simulated dry run to inspect checks.`);setCompleted(prev=>prev.includes(4)?prev:[...prev,4]);setStage(5);};
  const runDryRun=(fail=false)=>{setRunState('Running');setRunLogs(['Queue accepted · simulated run ID DRY-'+Date.now().toString().slice(-6),'Source profile resolved using illustrative configuration','Reading sample batch…']);setTimeout(()=>{const logs=fail?['Queue accepted · simulated run','Read 50,000 sample records','ERROR credit_score null rate 8.7% exceeds 5% threshold','WARN gender distribution changed from 30/70 to 60/40','Batch quarantined; destination not published']:['Queue accepted · simulated run','Read 12,500 sample records','Schema contract passed: 6 of 6 fields','Data quality passed against configured null, duplicate and freshness thresholds','Distribution check stable against configured PSI threshold','Dry run completed; no data was published'];setRunLogs(logs);setRunState(fail?'Failed':'Succeeded');setRunMetrics({read:fail?50000:12500,written:fail?0:12462,rejected:fail?435:28,skipped:fail?65:10,duration:fail?'48s':'18s'});setNotice(fail?'Simulated dry run failed: quality and distribution thresholds were exceeded.':'Simulated dry run succeeded: validation passed. No data was published.');setPipelines(prev=>prev.map(p=>p.name===pipelineName?{...p,status:fail?'Failed':'Succeeded',lastRun:'Just now',records:fail?50000:12500,duration:fail?'48s':'18s',logs}:p));},500);};
  const deletePipeline=(id:string)=>{const p=pipelines.find(x=>x.id===id);if(!p)return;if(p.dependentModels.length){setNotice(`Deletion blocked: ${p.dependentModels.join(', ')} depend on ${p.name}. Deprecate or migrate dependencies first; run history and lineage must be retained.`);setConfirmDelete(null);return;}setPipelines(prev=>prev.filter(x=>x.id!==id));setNotice(`${p.name} removed from the mock catalog. Audit history would be retained by a real backend.`);setConfirmDelete(null);};
  const filteredDatasets=datasets.filter(d=>(`${d.id} ${d.name} ${d.owner} ${d.source}`.toLowerCase().includes(search.toLowerCase()))&&(statusFilter==='All'||d.status===statusFilter));
  const filteredPipelines=pipelines.filter(p=>(`${p.id} ${p.name} ${p.datasetId}`.toLowerCase().includes(search.toLowerCase()))&&(statusFilter==='All'||p.status===statusFilter));
  return <>
    <PageHeader title="Data Ingestion & Dataset Catalog" description="Onboard datasets, define source and schema contracts, register ingestion pipelines, and inspect simulated validation and drift outcomes." badgeType="proposed" />
    <div className="panel"><div className="section-toolbar"><div><h2>Incremental data processing & CDC</h2><p className="muted">Current ingestion strategy and persisted change-marker settings. Update these in Stage 4 — Register Pipeline.</p></div><span className="pill pending">Mock configuration</span></div><div className="cards compact-cards">{[['Load strategy',initialLoad,'Initial load and recurring refresh behavior'],['Change detection',incrementalMode,'How new and changed records are identified'],['Watermark / marker',watermarkColumn || 'Not configured','Source column, sequence, LSN or change token'],['Marker store',changeMarkerStore,'Where the last successful marker is tracked']].map(x=><div className="card" key={x[0]}><small>{x[0]}</small><strong>{x[1]}</strong><p className="muted">{x[2]}</p></div>)}</div><div className="grid2"><div className="subpanel"><h3>Incremental run lifecycle</h3><div className="workflow-strip">{['Read last committed marker','Fetch changes','Validate & deduplicate','Commit destination','Advance marker'].map((x,i)=><React.Fragment key={x}><span className="workflow-node">{x}</span>{i<4&&<span>→</span>}</React.Fragment>)}</div><p className="muted">Advance the watermark/change marker only after the destination commit succeeds. Use idempotent writes so retries do not duplicate records.</p></div><div className="subpanel"><h3>Change handling rules</h3><ul className="check-list"><li>Prefer native CDC feed, LSN or source change sequence when available.</li><li>Otherwise use a reliable updated-at timestamp or file/partition manifest.</li><li>Handle late-arriving records, replay, deletes and duplicate events explicitly.</li><li>Quarantine invalid batches; do not advance the marker after a failed commit.</li><li>Persist marker history, run status and dataset version in metadata/audit storage.</li></ul></div></div><p className="muted">Illustrative only: this UI does not connect to a source system or persist a real watermark. Raw data belongs in object storage, a lake or warehouse; PostgreSQL should store configuration, markers, lineage and audit metadata—not the full data payload.</p></div>
    <div className="notice"><strong>Prototype only:</strong> all source tests, records, runs and drift results are simulated locally. No cloud services, credentials or ingestion jobs are contacted.</div>
    <div className="panel form-panel">
      <div className="section-toolbar"><div><h2>Stage 0 — Data onboarding pre-flight</h2><p>Save the source-readiness checklist and validate it before enabling dataset registration.</p></div><span className={`pill ${preflightPassed?'approved':preflightSaved?'rejected':'pending'}`}>{preflightPassed?'Passed':preflightSaved?'Saved · pending validation':'Not validated'}</span></div>
      <div className="form-grid"><label>Checklist owner / reviewer *<input value={preflightOwner} onChange={e=>{setPreflightOwner(e.target.value);setPreflightSaved(false);setPreflightPassed(false);}} placeholder="team or reviewer"/></label><label className="wide-field">Notes / evidence references<textarea rows={2} value={preflightNotes} onChange={e=>{setPreflightNotes(e.target.value);setPreflightSaved(false);setPreflightPassed(false);}} placeholder="Ticket, source owner, approval reference, storage path (no secrets)"/></label></div>
      <div className="walkthrough-checks">{preflightItems.map(item=><label key={item.id} className="walkthrough-check"><input type="checkbox" checked={!!preflightChecks[item.id]} onChange={e=>{setPreflightChecks(prev=>({...prev,[item.id]:e.target.checked}));setPreflightSaved(false);setPreflightPassed(false);}}/><span><b>{item.label}</b><small>{item.detail}</small></span><small>{preflightChecks[item.id]?'Confirmed':'Pending'}</small></label>)}</div>
      <div className="actions"><button className="secondary" onClick={()=>{const checked=preflightItems.filter(i=>preflightChecks[i.id]).length;setPreflightSaved(true);setPreflightPassed(false);setPreflightRecord({id:`PFL-${String(Date.now()).slice(-6)}`,status:'Saved · awaiting validation',checked,total:preflightItems.length,time:new Date().toLocaleString()});setNotice(`Pre-flight checklist saved with ${checked}/${preflightItems.length} checks confirmed. Run validation to unlock dataset registration.`);}}>Save pre-flight checklist</button><button className="primary" onClick={()=>{if(!preflightSaved){setNotice('Save the pre-flight checklist first, then run validation.');return;}const checked=preflightItems.filter(i=>preflightChecks[i.id]).length;const pass=!!preflightOwner.trim()&&checked===preflightItems.length;setPreflightSaved(true);setPreflightPassed(pass);setPreflightRecord({id:`PFL-${String(Date.now()).slice(-6)}`,status:pass?'Passed':'Failed · incomplete checks',checked,total:preflightItems.length,time:new Date().toLocaleString()});setNotice(pass?'Pre-flight validation passed. Dataset registration is now enabled.':'Pre-flight validation failed: complete every required check and provide an owner before registering a dataset.');}}>Validate checklist</button><button className="secondary" onClick={()=>{setPreflightChecks({});setPreflightSaved(false);setPreflightPassed(false);setPreflightRecord(null);setNotice('Pre-flight checklist reset.');}}>Reset</button></div>
      {preflightRecord&&<div className="notice" role="status"><b>{preflightRecord.id}</b> · {preflightRecord.status} · {preflightRecord.checked}/{preflightRecord.total} checks · {preflightRecord.time}<br/><span className="muted">Reviewer: {preflightOwner || 'Not supplied'}{preflightNotes?` · Notes: ${preflightNotes}`:''}</span></div>}
      {!preflightPassed&&<p className="muted">Dataset registration is locked until all required checks pass. This mock saves the checklist in the current UI session only; a production backend should persist the checklist, evidence references, reviewer, timestamp and validation result in PostgreSQL/audit storage.</p>}
    </div>
    <div className="cards compact-cards">{[['Registered datasets',datasets.length],['Ingestion pipelines',pipelines.length],['Successful runs',pipelines.filter(p=>p.status==='Succeeded').length],['Failed / warning runs',pipelines.filter(p=>p.status==='Failed'||p.status==='Warning').length],['Needs attention',datasets.filter(d=>d.status==='Attention'||d.status==='Warning').length]] .map(([label,value])=><div className="card" key={String(label)}><small>{label}</small><strong>{value}</strong><span>Illustrative catalog</span></div>)}</div>
    <div className="workflow-strip">{stages.map((s,i)=><React.Fragment key={s}><button className={`workflow-node ${stage===i+1?'active':''} ${completed.includes(i+1)?'complete':''}`} onClick={()=>setStage(i+1)}>{completed.includes(i+1)?'✓ ':''}{i+1}. {s}</button>{i<stages.length-1&&<span>→</span>}</React.Fragment>)}</div>
    {notice&&<div className="notice" role="status">{notice}<button className="secondary" style={{float:'right'}} onClick={()=>setNotice('')}>Dismiss</button></div>}
    <div className="tabs"><button className={tab==='datasets'?'tab active':'tab'} onClick={()=>setTab('datasets')}>Datasets ({datasets.length})</button><button className={tab==='pipelines'?'tab active':'tab'} onClick={()=>setTab('pipelines')}>Ingestion pipelines ({pipelines.length})</button><button className={tab==='datasets'&&stage===1?'tab':'tab'} onClick={()=>{setTab('datasets');setStage(1);}}>Guided onboarding</button></div>
    {tab==='datasets'?<>
      <div className="section-toolbar"><div><h2>Dataset catalog</h2><p>Register metadata first; pipeline creation is a separate action.</p></div><button className="primary" onClick={()=>{setStage(1);setShowDatasetForm(true);}}>＋ Register dataset</button></div>
      <div className="section-toolbar"><input aria-label="Search datasets" placeholder="Search dataset, owner, source…" value={search} onChange={e=>setSearch(e.target.value)} /><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option>All</option>{['Validated','Attention','Warning','Registered'].map(s=><option key={s}>{s}</option>)}</select></div>
      <div className="panel tableWrap"><table><thead><tr><th>Dataset ID</th><th>Name / version</th><th>Source</th><th>Format</th><th>Rows</th><th>Schema</th><th>Status</th><th>Owner</th><th>Updated</th><th>Actions</th></tr></thead><tbody>{filteredDatasets.map(d=><tr key={d.id}><td><b>{d.id}</b></td><td>{d.name}<small className="subline">{d.version}</small></td><td>{d.source}</td><td>{d.format}</td><td>{d.rows}</td><td>{d.schema.length} fields</td><td><span className={`pill ${d.status==='Validated'?'approved':d.status==='Attention'||d.status==='Warning'?'rejected':'pending'}`}>{d.status}</span></td><td>{d.owner}</td><td>{d.updated}</td><td><div className="inline-actions"><button className="secondary" onClick={()=>setDetail({kind:'dataset',id:d.id})}>View</button><button className="secondary" onClick={()=>{setDatasetName(d.name);setDatasetDesc(d.description);setOwner(d.owner);setClassification(d.classification);setSchema(d.schema);setDetail({kind:'edit-dataset',id:d.id});}}>Edit</button><button className="secondary" onClick={()=>{setDetail({kind:'validate',id:d.id});setNotice(`${d.id}: validation summary opened. Review schema and distribution checks below.`);}}>Validate</button><button className="secondary" onClick={()=>setDetail({kind:'lineage',id:d.id})}>Lineage</button></div></td></tr>)}</tbody></table></div>
      {showDatasetForm&&<div className="panel form-panel"><h3>Stage 1 — Register dataset</h3><p className="muted">Capture ownership, intended use and classification before configuring the source.</p><div className="form-grid"><label>Dataset name *<input value={datasetName} onChange={e=>setDatasetName(e.target.value)} /></label><label>Owner / team *<input value={owner} onChange={e=>setOwner(e.target.value)} /></label><label>Description<textarea value={datasetDesc} onChange={e=>setDatasetDesc(e.target.value)} /></label><label>Business use case<input value={useCase} onChange={e=>setUseCase(e.target.value)} /></label><label>Data classification<select value={classification} onChange={e=>setClassification(e.target.value)}>{['Public','Internal','Confidential','Restricted'].map(x=><option key={x}>{x}</option>)}</select></label><label>Format<select value={format} onChange={e=>setFormat(e.target.value)}>{['CSV','Parquet','JSON','BigQuery table','Database table'].map(x=><option key={x}>{x}</option>)}</select></label><label>Tags<input value={tags} onChange={e=>setTags(e.target.value)} /></label></div><h4>Storage and governance</h4><div className="form-grid"><label>Raw / landed data storage<select value={storageTarget} onChange={e=>setStorageTarget(e.target.value)}>{['Amazon S3 / object storage','Azure Data Lake Storage','Google Cloud Storage','Snowflake / warehouse','PostgreSQL (small structured data only)'].map(x=><option key={x}>{x}</option>)}</select></label><label>Portal metadata store<select value={metadataStore} onChange={e=>setMetadataStore(e.target.value)}>{['PostgreSQL metadata database','Managed relational database','Catalog service'].map(x=><option key={x}>{x}</option>)}</select></label><label>Retention policy<select value={retention} onChange={e=>setRetention(e.target.value)}>{['30 days','90 days','365 days','7 years','Policy-defined'].map(x=><option key={x}>{x}</option>)}</select></label></div><p className="muted">Architecture guidance: store large raw datasets in object storage or a warehouse; keep UI metadata, schema versions, ownership, validation policies and lineage in a metadata database/catalog. A 1 TB dataset should not be stored inside the UI database.</p><div className="actions"><button className="primary" disabled={!preflightPassed} onClick={registerDataset}>Save draft & continue</button><button className="secondary" onClick={()=>setShowDatasetForm(false)}>Cancel</button><button className="secondary" onClick={()=>{setShowDatasetForm(false);setNotice('Dataset draft discarded from this form; no catalog record was created.');}}>Discard draft</button></div></div>}
    </>:<>
      <div className="section-toolbar"><div><h2>Ingestion pipeline registry</h2><p>Inspect run state, records, duration, logs and downstream model dependencies.</p></div><button className="primary" onClick={()=>{setStage(4);setShowPipelineForm(true);}}>＋ Register pipeline</button></div>
      <div className="section-toolbar"><input aria-label="Search pipelines" placeholder="Search pipeline or dataset…" value={search} onChange={e=>setSearch(e.target.value)} /><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option>All</option>{['Draft','Succeeded','Failed','Warning'].map(s=><option key={s}>{s}</option>)}</select></div>
      <div className="panel tableWrap"><table><thead><tr><th>Pipeline ID / name</th><th>Source</th><th>Destination dataset</th><th>Schedule</th><th>Last execution</th><th>Status</th><th>Records</th><th>Duration</th><th>Actions</th></tr></thead><tbody>{filteredPipelines.map(p=><tr key={p.id}><td><b>{p.id}</b><small className="subline">{p.name}</small></td><td>{p.source}</td><td>{datasetFor(p.datasetId)?.name||p.datasetId}</td><td>{p.schedule}</td><td>{p.lastRun}</td><td><span className={`pill ${p.status==='Succeeded'?'approved':p.status==='Failed'?'rejected':'pending'}`}>{p.status}</span></td><td>{p.records.toLocaleString()}</td><td>{p.duration}</td><td><div className="inline-actions"><button className="secondary" onClick={()=>setDetail({kind:'pipeline',id:p.id})}>View</button><button className="secondary" onClick={()=>{setPipelineName(p.name);setPipelineDescription(p.description);setPipelineDataset(p.datasetId);setSchedule(p.schedule);setSchemaMode(p.schemaMode);setDetail({kind:'manage',id:p.id});}}>Manage</button><button className="secondary" onClick={()=>{setDetail({kind:'pipeline',id:p.id});setRunState('Queued');setRunLogs(p.logs);setNotice(`${p.id}: simulated run queued. Use Run Dry Run in stage 5 to execute the local scenario.`);}}>Run</button><button className="secondary" onClick={()=>setDetail({kind:'logs',id:p.id})}>Logs</button><button className="secondary" onClick={()=>setConfirmDelete(p.id)}>Delete</button></div></td></tr>)}</tbody></table></div>
    </>}
    {detail&&<div className="panel form-panel"><div className="section-toolbar"><h3>{detail.kind==='dataset'?'Dataset details':detail.kind==='lineage'?'Dataset lineage':detail.kind==='validate'?'Validation results':detail.kind==='logs'?'Execution logs':detail.kind==='manage'?'Manage pipeline':detail.kind==='edit-dataset'?'Edit dataset':'Pipeline details'} — {detail.id}</h3><button className="secondary" onClick={()=>setDetail(null)}>Close</button></div>
      {detail.kind==='dataset'&&(()=>{const d=datasetFor(detail.id);return d?<><p>{d.description}</p><div className="detail-list"><dt>Version / owner</dt><dd>{d.version} · {d.owner}</dd><dt>Source</dt><dd>{d.source}</dd><dt>Classification</dt><dd>{d.classification}</dd><dt>Business use case</dt><dd>{d.useCase}</dd><dt>Schema</dt><dd>{d.schema.map(f=>`${f.name}: ${f.type}${f.nullable?' (nullable)':''}`).join(' · ')}</dd></div></>:null})()}
      {detail.kind==='lineage'&&<><p className="muted">Illustrative lineage for {detail.id}</p><div className="workflow-strip"><span className="workflow-node">Source profile</span> → <span className="workflow-node">{datasetFor(detail.id)?.name||detail.id}</span> → <span className="workflow-node">Validation report</span> → <span className="workflow-node">Feature Store</span> → <span className="workflow-node">risk-model-v3</span></div><p>Downstream models must be identified before changing or deleting upstream assets.</p></>}
      {detail.kind==='validate'&&<><div className="compact-cards cards">{[['Schema checks','5/6 passed'],['Quality warnings','1'],['Distribution drift','Detected'],['Disposition','Quarantine review']].map(x=><div className="card" key={x[0]}><small>{x[0]}</small><strong>{x[1]}</strong></div>)}</div><p>Example: gender share moved from 30% to 60% male; credit_score null rate increased from 1.1% to 8.7%. These are simulated results.</p><button className="primary" onClick={()=>{setDetail(null);setStage(5);}}>Investigate in Dry Run & Monitor</button></>}
      {detail.kind==='pipeline'&&(()=>{const p=pipelines.find(x=>x.id===detail.id);return p?<><p>{p.description}</p><div className="detail-list"><dt>Source → destination</dt><dd>{p.source} → {p.destination}</dd><dt>Schedule / schema</dt><dd>{p.schedule} · {p.schemaMode}</dd><dt>Dependencies</dt><dd>{p.dependentModels.join(', ')||'No registered model dependencies'}</dd><dt>Latest execution</dt><dd>{p.lastRun} · {p.status} · {p.records.toLocaleString()} records · {p.duration}</dd></div><div className="actions"><button className="primary" onClick={()=>{setDetail(null);setStage(5);runDryRun(false);}}>Run simulated dry run</button><button className="secondary" onClick={()=>setDetail({kind:'logs',id:p.id})}>View logs</button></div></>:null})()}
      {detail.kind==='logs'&&<pre className="run-logs">{(pipelines.find(p=>p.id===detail.id)?.logs||[]).join('\n')||'No runs yet. Run a simulated dry run to create logs.'}</pre>}
      {(detail.kind==='manage'||detail.kind==='edit-dataset')&&<><p>Update the local prototype configuration. Changes are illustrative and do not update external systems.</p><div className="form-grid">{detail.kind==='manage'?<><label>Pipeline name<input value={pipelineName} onChange={e=>setPipelineName(e.target.value)}/></label><label>Dataset<select value={pipelineDataset} onChange={e=>setPipelineDataset(e.target.value)}>{datasets.map(d=><option key={d.id} value={d.id}>{d.id} · {d.name}</option>)}</select></label><label>Schedule<select value={schedule} onChange={e=>setSchedule(e.target.value)}>{['Manual','Hourly','Daily 02:00 UTC','Weekly Sunday'].map(s=><option key={s}>{s}</option>)}</select></label><label>Schema policy<select value={schemaMode} onChange={e=>setSchemaMode(e.target.value)}>{['Strict','Compatible','Permissive'].map(s=><option key={s}>{s}</option>)}</select></label></>:<><label>Name<input value={datasetName} onChange={e=>setDatasetName(e.target.value)}/></label><label>Owner<input value={owner} onChange={e=>setOwner(e.target.value)}/></label></>}</div><button className="primary" onClick={()=>{if(detail.kind==='manage')setPipelines(prev=>prev.map(p=>p.id===detail.id?{...p,name:pipelineName,datasetId:pipelineDataset,schedule,schemaMode}:p));else setDatasets(prev=>prev.map(d=>d.id===detail.id?{...d,name:datasetName,owner}:d));setNotice('Local configuration updated.');setDetail(null);}}>Save changes</button></>}
    </div>}
    {showPipelineForm&&<div className="panel form-panel"><h3>Stage 4 — Register pipeline</h3><div className="form-grid"><label>Pipeline name *<input value={pipelineName} onChange={e=>setPipelineName(e.target.value)}/></label><label>Description<input value={pipelineDescription} onChange={e=>setPipelineDescription(e.target.value)}/></label><label>Registered dataset<select value={pipelineDataset} onChange={e=>setPipelineDataset(e.target.value)}>{datasets.map(d=><option key={d.id} value={d.id}>{d.id} · {d.name} {d.version}</option>)}</select></label><label>Destination<input value={destination} onChange={e=>setDestination(e.target.value)}/></label><label>Schedule<select value={schedule} onChange={e=>setSchedule(e.target.value)}>{['Manual','Hourly','Daily 02:00 UTC','Weekly Sunday'].map(s=><option key={s}>{s}</option>)}</select></label><label>Schema policy<select value={schemaMode} onChange={e=>setSchemaMode(e.target.value)}>{['Strict','Compatible','Permissive'].map(s=><option key={s}>{s}</option>)}</select></label><label>Retry policy<select value={retry} onChange={e=>setRetry(e.target.value)}>{['0 retries','3 retries · exponential backoff','5 retries · exponential backoff'].map(s=><option key={s}>{s}</option>)}</select></label></div><h4>Incremental processing and CDC</h4><div className="form-grid"><label>Load strategy<select value={initialLoad} onChange={e=>setInitialLoad(e.target.value)}>{['Full initial load, then incremental','Full refresh every run','Incremental only'].map(x=><option key={x}>{x}</option>)}</select></label><label>Incremental detection<select value={incrementalMode} onChange={e=>setIncrementalMode(e.target.value)}>{['Watermark column','Change Data Capture (CDC)','Updated-at timestamp','Source change sequence / LSN','Full refresh'].map(x=><option key={x}>{x}</option>)}</select></label><label>Watermark / change column<input value={watermarkColumn} onChange={e=>setWatermarkColumn(e.target.value)} placeholder="updated_at / event_timestamp"/></label><label>Persist watermark in<select value={changeMarkerStore} onChange={e=>setChangeMarkerStore(e.target.value)}>{['Pipeline metadata store','Source control table','Orchestrator state store'].map(x=><option key={x}>{x}</option>)}</select></label></div><p className="muted">Determine CDC from the source capability and configured connector: use native change feed / LSN / sequence when available; otherwise use a reliable updated_at watermark or source change token. If none exists, explicitly fall back to a full refresh (or request source-owner approval)—do not silently assume CDC. Persist the last successful marker only after commit; use idempotent writes, late-arrival handling, replay and quarantine. A successful recurring ingestion publishes a new dataset version and updates the mapped offline feature set; online refresh is only shown if that target is configured.</p><h4>Transformation and quality steps</h4><div className="workflow-strip">{['Source','Schema Validation','Transformation','Data Quality Checks','Destination Dataset'].map((s,i)=><React.Fragment key={s}><span className="workflow-node">{s}</span>{i<4&&<span>→</span>}</React.Fragment>)}</div><p className="muted">Example transforms: standardize timestamps to UTC, trim categorical values, reject negative transaction amounts. Rules are configurable below in Guided onboarding Stage 5; update thresholds without recreating the pipeline.</p><div className="actions"><button className="primary" onClick={()=>{registerPipeline();setShowPipelineForm(false);}}>Save / Register pipeline</button><button className="secondary" onClick={()=>setShowPipelineForm(false)}>Cancel</button></div></div>}
    {confirmDelete&&<div className="confirm-box"><h3>Delete pipeline {confirmDelete}?</h3><p>Dependency check: a pipeline with registered model consumers cannot be hard-deleted. Deprecate or migrate dependencies first; preserve lineage, run logs and audit history.</p><div className="actions"><button className="primary" onClick={()=>deletePipeline(confirmDelete)}>Confirm delete</button><button className="secondary" onClick={()=>setConfirmDelete(null)}>Cancel</button></div></div>}
    <div className="panel form-panel"><h3>Guided onboarding · Stage {stage} of 5</h3><div className="workflow-strip">{stages.map((s,i)=><span key={s} className={`workflow-node ${stage===i+1?'active':''} ${completed.includes(i+1)?'complete':''}`}>{i+1}. {s}</span>)}</div>
      {stage===1&&<><h4>Stage 1 — Register Dataset</h4><div className="form-grid"><label>Dataset name *<input value={datasetName} onChange={e=>setDatasetName(e.target.value)}/></label><label>Owner / team *<input value={owner} onChange={e=>setOwner(e.target.value)}/></label><label>Description<input value={datasetDesc} onChange={e=>setDatasetDesc(e.target.value)}/></label><label>Business use case<input value={useCase} onChange={e=>setUseCase(e.target.value)}/></label><label>Classification<select value={classification} onChange={e=>setClassification(e.target.value)}>{['Public','Internal','Confidential','Restricted'].map(s=><option key={s}>{s}</option>)}</select></label><label>Format<select value={format} onChange={e=>setFormat(e.target.value)}>{['CSV','Parquet','JSON','BigQuery table','Database table'].map(s=><option key={s}>{s}</option>)}</select></label><label>Tags<input value={tags} onChange={e=>setTags(e.target.value)}/></label></div><p className="muted">Required: dataset name and owner. Registration creates a catalog record; it does not ingest data.</p><button className="primary" disabled={!preflightPassed} onClick={registerDataset}>Save dataset & continue</button></>}
      {stage===2&&<><h4>Stage 2 — Define Source</h4><div className="form-grid"><label>Source type<select value={sourceType} onChange={e=>{setSourceType(e.target.value);setConnectionResult('Not tested');}}>{['Google Cloud Storage','Amazon S3','BigQuery','PostgreSQL','Sample CSV/Parquet file'].map(s=><option key={s}>{s}</option>)}</select></label><label>Mock connection profile<select value={connectionProfile} onChange={e=>{setConnectionProfile(e.target.value);setConnectionResult('Not tested');}}>{['sandbox-readonly','analytics-dev-profile','sample-file-profile'].map(s=><option key={s}>{s}</option>)}</select></label><label className="wide-field">Source path / table<input value={samplePath} onChange={e=>{setSamplePath(e.target.value);setConnectionResult('Not tested');}}/></label></div><p className="muted">{sourceType==='BigQuery'?'Example: project.dataset.table':sourceType==='PostgreSQL'?'Example: host profile → database.schema.table':sourceType==='Google Cloud Storage'?'Example: gs://bucket/path/*.parquet':sourceType==='Amazon S3'?'Example: s3://bucket/prefix/*.parquet':'Example: samples/transactions.csv'}</p><div className="actions"><button className="primary" onClick={()=>{setConnectionResult('Passed');setNotice(`Simulated connection to ${sourceType} via ${connectionProfile}: passed. No real connection was attempted.`);}}>Test Connection (simulate)</button><span className={`pill ${connectionResult==='Passed'?'approved':'pending'}`}>Connection: {connectionResult}</span></div><h4>Sample records · illustrative</h4><div className="panel tableWrap"><table><thead><tr>{['customer_id','gender','income','credit_score','transaction_amount','transaction_timestamp'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{[['C-10482','Female','84500','712','129.95','2026-10-14T09:30Z'],['C-10483','Male','62000','681','48.20','2026-10-14T09:31Z'],['C-10484','Male','91000','null','1250.00','2026-10-14T09:33Z']].map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div></>}
      {stage===3&&<><h4>Stage 3 — Define Schema</h4><div className="actions"><button className="secondary" onClick={()=>{setSchema(starterSchema.map(f=>({...f})));setSchemaResult(false);setNotice('Schema inference simulated from three sample records.');}}>Infer schema (simulate)</button><button className="primary" onClick={()=>{setSchemaResult(true);setNotice('Schema validation completed locally. One warning: credit_score is nullable and has a sample null.');}}>Validate Schema</button></div><div className="panel tableWrap"><table><thead><tr><th>Field</th><th>Data type</th><th>Required?</th><th>Description</th><th>Sample</th><th>Status</th></tr></thead><tbody>{schema.map((f,i)=><tr key={f.name+i}><td><b>{f.name}</b></td><td><select value={f.type} onChange={e=>setSchema(prev=>prev.map((x,j)=>i===j?{...x,type:e.target.value}:x))}>{['string','integer','float','boolean','timestamp','date'].map(t=><option key={t}>{t}</option>)}</select></td><td><input type="checkbox" checked={!f.nullable} onChange={e=>setSchema(prev=>prev.map((x,j)=>i===j?{...x,nullable:!e.target.checked}:x))}/>{f.nullable?' Nullable':' Required'}</td><td>{f.description}</td><td>{f.sample}</td><td><span className={`pill ${f.status==='Pass'?'approved':'pending'}`}>{f.status}</span></td></tr>)}</tbody></table></div>{schemaResult&&<div className="notice">Schema results: 5 checks passed · 1 warning · 0 errors. `credit_score` contains a nullable sample value; confirm business policy before production.</div>}</>}
      {stage===4&&<><h4>Stage 4 — Register Pipeline</h4><div className="form-grid"><label>Pipeline name *<input value={pipelineName} onChange={e=>setPipelineName(e.target.value)}/></label><label>Description<input value={pipelineDescription} onChange={e=>setPipelineDescription(e.target.value)}/></label><label>Dataset<select value={pipelineDataset} onChange={e=>setPipelineDataset(e.target.value)}>{datasets.map(d=><option key={d.id} value={d.id}>{d.id} · {d.name} {d.version}</option>)}</select></label><label>Destination<input value={destination} onChange={e=>setDestination(e.target.value)}/></label><label>Schedule<select value={schedule} onChange={e=>setSchedule(e.target.value)}>{['Manual','Hourly','Daily 02:00 UTC','Weekly Sunday'].map(s=><option key={s}>{s}</option>)}</select></label><label>Schema policy<select value={schemaMode} onChange={e=>setSchemaMode(e.target.value)}>{['Strict','Compatible','Permissive'].map(s=><option key={s}>{s}</option>)}</select></label><label>Retry policy<select value={retry} onChange={e=>setRetry(e.target.value)}>{['0 retries','3 retries · exponential backoff','5 retries · exponential backoff'].map(s=><option key={s}>{s}</option>)}</select></label><label>Load strategy<select value={initialLoad} onChange={e=>setInitialLoad(e.target.value)}>{['Full load every run','Full initial load, then incremental','Incremental only'].map(s=><option key={s}>{s}</option>)}</select></label><label>Change detection / CDC<select value={incrementalMode} onChange={e=>setIncrementalMode(e.target.value)}>{['Watermark column','CDC operation log','Updated-at timestamp','File manifest / partition marker','Full snapshot comparison'].map(s=><option key={s}>{s}</option>)}</select></label><label>Watermark / change marker<input value={watermarkColumn} onChange={e=>setWatermarkColumn(e.target.value)}/></label><label>Change-marker metadata store<select value={changeMarkerStore} onChange={e=>setChangeMarkerStore(e.target.value)}>{['Pipeline metadata store','Source control table','Object manifest'].map(s=><option key={s}>{s}</option>)}</select></label><label>Batch size (records)<input type="number" min="1" defaultValue="50000"/></label><label>Retention policy<select value={retention} onChange={e=>setRetention(e.target.value)}>{['30 days','90 days','365 days','7 years','Policy-defined'].map(s=><option key={s}>{s}</option>)}</select></label></div><div className="workflow-strip">{['Source','Schema Validation','Transformation','Data Quality Checks','Destination Dataset'].map((s,i)=><React.Fragment key={s}><span className="workflow-node">{s}</span>{i<4&&<span>→</span>}</React.Fragment>)}</div><p className="muted">Transforms: UTC timestamp normalization and category trimming. Rules: required keys, null rate ≤ 5%, duplicate rate ≤ 0.1%, freshness ≤ 24h, PSI ≤ 0.20.</p><button className="primary" onClick={registerPipeline}>Register pipeline & continue</button></>}
      {stage===5&&<><h4>Stage 5 — Validation policy, dry run & monitor</h4><div className="panel"><h4>Editable validation rules</h4><p className="muted">Tune policy thresholds without rebuilding the pipeline. A production implementation should version these rules and record who changed them.</p><div className="form-grid"><label>Maximum null rate (%)<input type="number" min="0" max="100" step="0.1" value={validationNullLimit} onChange={e=>setValidationNullLimit(e.target.value)}/></label><label>Maximum duplicate rate (%)<input type="number" min="0" max="100" step="0.01" value={validationDuplicateLimit} onChange={e=>setValidationDuplicateLimit(e.target.value)}/></label><label>Maximum data freshness (hours)<input type="number" min="1" value={validationFreshness} onChange={e=>setValidationFreshness(e.target.value)}/></label><label>PSI drift threshold<input type="number" min="0" step="0.01" value={validationPsi} onChange={e=>setValidationPsi(e.target.value)}/></label><label className="wide-field">Use-case-specific validation rules<textarea value={validationRules} onChange={e=>setValidationRules(e.target.value)}/></label><label>When validation fails<select value={overridePolicy} onChange={e=>setOverridePolicy(e.target.value)}>{['Block publish (recommended)','Approval required','Allow override with reason and audit trail'].map(x=><option key={x}>{x}</option>)}</select></label></div><p className="muted">Active policy: null rate ≤ {validationNullLimit || '—'}%; duplicates ≤ {validationDuplicateLimit || '—'}%; freshness ≤ {validationFreshness || '—'} hours; PSI ≤ {validationPsi || '—'}. Failure policy: {overridePolicy}.</p></div><div className="actions"><button className="primary" onClick={()=>runDryRun(false)}><Play size={15}/> Run Dry Run (pass scenario)</button><button className="secondary" onClick={()=>runDryRun(true)}>Run Failed Scenario</button><span className={`pill ${runState==='Succeeded'?'approved':runState==='Failed'?'rejected':'pending'}`}>{runState}</span></div><div className="compact-cards cards">{[['Execution ID',runState==='Not run'?'—':'DRY-'+runState.slice(0,3).toUpperCase()],['Records read',runMetrics.read.toLocaleString()],['Written',runMetrics.written.toLocaleString()],['Rejected / skipped',`${runMetrics.rejected} / ${runMetrics.skipped}`],['Duration',runMetrics.duration]].map(x=><div className="card" key={x[0]}><small>{x[0]}</small><strong>{x[1]}</strong></div>)}</div><h4>Execution timeline</h4><div className="workflow-strip">{['Queued','Running',runState==='Failed'?'Failed':'Succeeded'].map(s=><span key={s} className={`workflow-node ${runState===s?'active':''}`}>{s}</span>)}</div><div className="grid2"><div className="panel"><h4>Validation & drift checks</h4><ul className="check-list"><li>Schema compatibility: {runState==='Failed'?'Review required':'Pass'}</li><li>Required fields and null rate: {runState==='Failed'?'Fail':'Pass'}</li><li>Duplicate and freshness: {runState==='Failed'?'Warning':'Pass'}</li><li>Distribution drift: {runState==='Failed'?'Detected — investigate gender mix':'Stable against reference'}</li></ul></div><div className="panel"><h4>Sample execution logs</h4><pre className="run-logs">{runLogs.length?runLogs.join('\n'):'Run a simulation to populate the execution timeline and logs.'}</pre></div></div><p className="muted">Dry-run results are simulated. Dry run does not publish a dataset or trigger model training.</p></>}
      <div className="actions" style={{justifyContent:'space-between',marginTop:'1.2rem'}}><button className="secondary" disabled={stage===1} onClick={()=>setStage(s=>Math.max(1,s-1))}>← Back</button><span className="muted">Stage {stage} of 5 · {completed.length} completed</span><button className="primary" disabled={stage===5} onClick={next}>Next →</button></div>
    </div>
    <InfoPanel questions={[{q:'Source registration and orchestration:',a:'Source profiles and schedules are configuration metadata. A future backend can use Airflow, Kubeflow Pipelines or another orchestrator; this prototype simulates connection checks only.'},{q:'Data storage and metadata:',a:'Raw data belongs in object storage, a data lake or warehouse according to volume and access patterns. The portal metadata database stores dataset IDs, owners, schema and policy versions, pipeline configuration, watermarks, lineage and audit metadata; it should not store a multi-terabyte payload.'},{q:'Schema and data quality:',a:'Schema contracts define types, nullability and required fields. Quality checks evaluate nulls, duplicates, freshness, accepted ranges and drift before a batch is published. Validation policies should be editable and versioned independently of pipeline code.'},{q:'Where does drift detection fit?',a:'Run data drift checks during ingestion/validation against an approved reference distribution; show feature-level evidence and alerts here. Prediction drift and concept drift belong to downstream model monitoring and feedback workflows.'},{q:'Downstream flow:',a:'Validated dataset versions can feed preprocessing, a Feature Store and model training. Lineage and dependency checks should block destructive changes to upstream datasets.'},{q:'Capability feasibility:',a:'MLflow provides model/experiment metadata; Kubeflow Pipelines provides orchestration. Dataset catalog, source profiles, schema contracts, data-quality rules, drift reports, notifications and dependency APIs require custom backend services or additional tools. No proposed integration is active in this mock.'}]} />
  </>;
}


function DataValidation() {
  const [selected,setSelected]=useState('DS-105');
  const [showOnlyIssues,setShowOnlyIssues]=useState(false);
  const checks=[
    {id:'SC-01',name:'Required fields present',dataset:'DS-104',result:'Pass',detail:'All 4 required fields are present.'},
    {id:'SC-02',name:'Type compatibility',dataset:'DS-104',result:'Pass',detail:'Source and contract types match.'},
    {id:'DQ-03',name:'Null rate: credit_score',dataset:'DS-105',result:'Warning',detail:'Null rate increased from 1.1% to 8.7%; configured limit is 5%.'},
    {id:'DR-04',name:'Gender distribution drift',dataset:'DS-105',result:'Fail',detail:'Male share moved from 30% to 60%; female share moved from 70% to 40%. Investigate source mix before approval.'},
    {id:'DQ-05',name:'Duplicate customer_id',dataset:'DS-105',result:'Pass',detail:'Duplicate rate 0.02%, within 0.1% limit.'}
  ];
  const visible=checks.filter(c=>c.dataset===selected && (!showOnlyIssues || c.result!=='Pass'));
  return <>
    <PageHeader title="2. Data Validation & Preprocessing" description="Inspect schema checks, quality rules, transformations and batch-level distribution drift before publishing a dataset version." badgeType="proposed" />
    <div className="notice">Data drift belongs at ingestion/validation for each incoming batch and can also be surfaced centrally in Drift Detection. Input drift is a signal to investigate, not proof of model accuracy loss.</div>
    <div className="panel"><div className="section-toolbar"><div><h2>Validation run</h2><p>Run ID: VAL-2026-1042 · Source pipeline: ING-022 · Reference: customer-risk v1.4</p></div><span className="pill rejected">Failed — not publishable</span></div><div className="form-grid"><label>Dataset version<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="DS-104">customer-risk v1.4 (baseline / valid)</option><option value="DS-105">customer-risk v1.5-candidate (incoming / drift detected)</option></select></label><label className="check-label"><input type="checkbox" checked={showOnlyIssues} onChange={e=>setShowOnlyIssues(e.target.checked)} /> Show warnings and failures only</label></div><div className="cards compact-cards"><div className="card"><small>Schema checks</small><strong>{selected==='DS-104'?'2/2':'1/2'}</strong><span>Contract validation</span></div><div className="card"><small>Quality checks</small><strong>{selected==='DS-104'?'2/2':'1/2'}</strong><span>Nulls / duplicates</span></div><div className="card"><small>Data drift</small><strong>{selected==='DS-104'?'0.04':'0.31'}</strong><span>{selected==='DS-104'?'Stable':'Above threshold 0.20'}</span></div><div className="card"><small>Publish decision</small><strong>{selected==='DS-104'?'Approved':'Blocked'}</strong><span>Policy outcome</span></div></div></div>
    <div className="panel tableWrap"><h3>Rule results</h3><table><thead><tr><th>Rule</th><th>Check</th><th>Result</th><th>Evidence / details</th><th>Next action</th></tr></thead><tbody>{visible.map(c=><tr key={c.id}><td>{c.id}</td><td>{c.name}</td><td><span className={`pill ${c.result==='Pass'?'approved':c.result==='Warning'?'pending':'rejected'}`}>{selected==='DS-104'?'Pass':c.result}</span></td><td>{selected==='DS-104'?'Within baseline threshold.':c.detail}</td><td>{selected==='DS-104'?'No action':c.result==='Fail'?'Investigate source mix; review drift drill-down':'Review upstream null handling'}</td></tr>)}</tbody></table></div>
    <div className="grid2 detail-grid"><div className="panel"><h3>Preprocessing summary</h3><ul className="check-list"><li>Type normalization and timestamp parsing</li><li>Configured null handling (no silent imputation)</li><li>Duplicate key check</li><li>Transformation version and code reference recorded</li><li>Output dataset version created only after required checks pass</li></ul></div><div className="panel"><h3>Recommended next step</h3><p>{selected==='DS-104'?'Baseline dataset passes the sample checks. Keep it as the reference distribution for future incoming batches.':'Do not promote this batch yet. Open Drift Detection → Data Drift → Gender distribution to inspect reference/current proportions, sample sizes, threshold and affected pipeline run.'}</p><div className="actions"><NavLink to="/drift" className="primary">Open Drift Detection</NavLink><button className="secondary" onClick={()=>setShowOnlyIssues(true)}>Show issues only</button></div></div></div>
    <InfoPanel questions={[{q:'When do we detect drift?',a:'At ingestion/validation compare the incoming dataset to a versioned reference. Central Drift Detection stores history, visualizes feature-level evidence and links to the dataset, pipeline run and downstream models.'},{q:'What makes a batch invalid?',a:'Hard schema violations, critical quality failures or policy-defined drift thresholds can block publishing. Warnings may require review rather than automatic rejection.'}]} />
  </>;
}

type ColumnDef = { key: string; label: string };
function RichLifecyclePage({title,description,badgeType,metrics,columns,rows,notes,actions=['View details','Inspect']}: {title:string;description:string;badgeType:'existing'|'proposed'|'validation';metrics:[string,string,string][];columns:ColumnDef[];rows:Record<string,string>[];notes:{q:string;a:string}[];actions?:string[]}) {
  const [query,setQuery]=useState(''); const [filter,setFilter]=useState('All'); const [selected,setSelected]=useState<Record<string,string>|null>(null); const [message,setMessage]=useState('');
  const filtered=rows.filter(r=>Object.values(r).some(v=>v.toLowerCase().includes(query.toLowerCase())) && (filter==='All'||Object.values(r).some(v=>v.toLowerCase()===filter.toLowerCase())));
  return <>
    <PageHeader title={title} description={description} badgeType={badgeType}/>
    <div className="cards compact-cards">{metrics.map(([label,value,sub])=><div className="card" key={label}><small>{label}</small><strong>{value}</strong><span>{sub}</span></div>)}</div>
    <div className="panel"><div className="section-toolbar"><div><h2>{title} workspace</h2><p>Illustrative records for walkthrough and requirements review. No live service is being called.</p></div><div className="inline-actions"><input aria-label="Search records" placeholder="Search records…" value={query} onChange={e=>setQuery(e.target.value)} style={{padding:'.55rem',border:'1px solid #cbd5e1',borderRadius:6}}/><select aria-label="Filter records" value={filter} onChange={e=>setFilter(e.target.value)} style={{padding:'.55rem',border:'1px solid #cbd5e1',borderRadius:6}}><option>All</option>{Array.from(new Set(rows.flatMap(r=>Object.values(r)))).filter(v=>['Healthy','Running','Succeeded','Failed','Warning','Pending','Approved','Rejected','Production','Qualified','Ready','Blocked','Open','Resolved','Active'].includes(v)).map(v=><option key={v}>{v}</option>)}</select><button className="primary" onClick={()=>setMessage(`Create action opened for ${title}. In this prototype, no backend operation is submitted.`)}>+ Create</button></div></div>
      <div className="tableWrap"><table><thead><tr>{columns.map(c=><th key={c.key}>{c.label}</th>)}<th>Actions</th></tr></thead><tbody>{filtered.map((r,i)=><tr key={i}>{columns.map(c=><td key={c.key}>{['status','state','result','decision','health'].includes(c.key.toLowerCase())?<span className={`pill ${['Failed','Rejected','Blocked','Open','Warning'].includes(r[c.key])?'rejected':['Pending','Running'].includes(r[c.key])?'pending':'approved'}`}>{r[c.key]}</span>:r[c.key]}</td>)}<td><div className="inline-actions"><button className="secondary" onClick={()=>{setSelected(r);setMessage('')}}>View</button><button className="secondary" onClick={()=>setMessage(`${actions[1]} selected for ${r[columns[0].key]}. This is a local mock action.`)}>{actions[1]}</button></div></td></tr>)}{filtered.length===0&&<tr><td colSpan={columns.length+1}>No records match this search/filter.</td></tr>}</tbody></table></div>
    </div>
    {selected&&<div className="panel"><div className="section-toolbar"><h3>Record details · {selected[columns[0].key]}</h3><button className="secondary" onClick={()=>setSelected(null)}>Close details</button></div><dl className="detail-list">{columns.map(c=><React.Fragment key={c.key}><dt>{c.label}</dt><dd>{selected[c.key]}</dd></React.Fragment>)}</dl><div className="actions">{actions.map(a=><button key={a} className="secondary" onClick={()=>setMessage(`${a} selected for ${selected[columns[0].key]}. Mock action only.`)}>{a}</button>)}</div></div>}
    {message&&<div className="notice" role="status">{message}</div>}
    <InfoPanel questions={notes}/>
  </>;
}
function ExperimentTracking() {
  type Run={id:string;experiment:string;featureSet:string;model:string;status:string;auc:string;f1:string;duration:string;artifact:string;params:string;created:string};
  const [runs,setRuns]=useState<Run[]>([
    {id:'RUN-MOCK-004',experiment:'customer-risk-v3',featureSet:'customer_risk_features v2.0',model:'risk-model-v3',status:'Succeeded',auc:'0.924',f1:'0.910',duration:'4m 12s',artifact:'mock-artifacts/RUN-MOCK-004/model.pkl',params:'depth=8 · learning_rate=0.05',created:'Today 10:24'},
    {id:'RUN-MOCK-003',experiment:'customer-risk-v3',featureSet:'customer_profile v1.0',model:'risk-model-v2',status:'Succeeded',auc:'0.881',f1:'0.870',duration:'3m 51s',artifact:'mock-artifacts/RUN-MOCK-003/model.pkl',params:'depth=6 · learning_rate=0.08',created:'Yesterday 16:10'}
  ]);
  const [experiment,setExperiment]=useState('customer-risk-refresh'); const [featureSet,setFeatureSet]=useState('customer_risk_features v2.0'); const [model,setModel]=useState('XGBoost classifier'); const [split,setSplit]=useState('80 / 20'); const [metric,setMetric]=useState('ROC AUC'); const [depth,setDepth]=useState('8'); const [lr,setLr]=useState('0.05'); const [selected,setSelected]=useState('RUN-MOCK-004'); const [message,setMessage]=useState(''); const [tuningEnabled,setTuningEnabled]=useState(true); const [tuningStrategy,setTuningStrategy]=useState('Random Search'); const [maxTrials,setMaxTrials]=useState('12'); const [tuneDepth,setTuneDepth]=useState(true); const [tuneLearningRate,setTuneLearningRate]=useState(true); const [tuneEstimators,setTuneEstimators]=useState(false); const [depthValues,setDepthValues]=useState('4, 6, 8, 10'); const [lrValues,setLrValues]=useState('0.01, 0.05, 0.1'); const [estimatorValues,setEstimatorValues]=useState('100, 200, 300');
  const createRun=()=>{if(!experiment.trim()){setMessage('Enter an experiment name before creating a run.');return;}const n=runs.length+1;const id=`RUN-MOCK-${String(n+2).padStart(3,'0')}`;const auc=(0.86+Math.random()*0.07).toFixed(3);const f1=(Number(auc)-0.014).toFixed(3);const r:Run={id,experiment,featureSet,model,status:'Succeeded (simulated)',auc,f1,duration:'3m 24s (simulated)',artifact:`mock-artifacts/${id}/model.pkl`,params:`depth=${depth} · learning_rate=${lr} · split=${split}`,created:'Just now'};setRuns(prev=>[r,...prev]);setSelected(id);setMessage(`${id} created with simulated metrics and an illustrative artifact reference. No model was trained and no MLflow service was contacted.`);};
  const current=runs.find(r=>r.id===selected)||runs[0];
  return <>
    <PageHeader title="4. Experiment Tracking" description="Create a simulated experiment run, pin a feature-set version and inspect parameters, metrics, lineage and artifact references." badgeType="proposed" />
    <div className="notice">Mock mode only — runs and metrics are generated in browser state. No MLflow, Kubeflow or model-training service is connected.</div>
    {message&&<div className="notice">{message}</div>}
    <div className="panel form-panel"><h2>Create experiment run</h2><div className="form-grid"><label>Experiment name<input value={experiment} onChange={e=>setExperiment(e.target.value)}/></label><label>Feature-set version<select value={featureSet} onChange={e=>setFeatureSet(e.target.value)}>{['customer_risk_features v2.0','customer_profile v1.0','transaction_features v2.0','customer_risk_features v1.0'].map(x=><option key={x}>{x}</option>)}</select></label><label>Model family<select value={model} onChange={e=>setModel(e.target.value)}>{['XGBoost classifier','Random Forest','Logistic Regression','LightGBM'].map(x=><option key={x}>{x}</option>)}</select></label><label>Train / validation split<select value={split} onChange={e=>setSplit(e.target.value)}>{['70 / 30','80 / 20','85 / 15','90 / 10'].map(x=><option key={x}>{x}</option>)}</select></label><label>Primary metric<select value={metric} onChange={e=>setMetric(e.target.value)}>{['ROC AUC','F1 score','Accuracy','MAE'].map(x=><option key={x}>{x}</option>)}</select></label><label>Max depth<input type="number" min="1" max="20" value={depth} onChange={e=>setDepth(e.target.value)}/></label><label>Learning rate<input type="number" min="0.001" max="1" step="0.01" value={lr} onChange={e=>setLr(e.target.value)}/></label></div><h3>Reproducible code references</h3><div className="form-grid"><label>Notebook / source path<input defaultValue="notebooks/customer_risk_experiment.ipynb" /></label><label>Training script reference<input defaultValue="src/train.py" /></label><label>Test / evaluation script<input defaultValue="tests/test_model.py" /></label><label>Code revision / commit<input defaultValue="git:feature/risk-refresh@a81f2c9 (illustrative)" /></label><label>Dataset version<input defaultValue="DS-104 · customer-risk v1.4" /></label><label>Environment / requirements<input defaultValue="requirements-lock.txt · Python 3.12 (example)" /></label></div><p className="muted">Notebook conversion design: parameterize notebook cells or extract reusable functions into train.py and test_model.py; store the notebook, exported scripts, dependency lockfile, code revision, dataset version and run parameters together. This UI records references only; it does not execute or convert notebooks.</p><div className="actions"><button className="primary" onClick={createRun}><Play size={15}/> Create simulated run</button><button className="secondary" onClick={()=>setMessage('Notebook-to-experiment package simulated: notebook + train script + test script + dependency lock + code revision linked to the next run. No files were executed.')}>Simulate notebook-to-run packaging</button></div></div>
    <div className="panel form-panel"><h2>Experiment execution environment</h2><p className="muted">MLflow records the run and its metadata; a VM, Kubernetes/Kubeflow job, Spark cluster or cloud training service executes the script. This form captures where the run executes, separately from MLflow tracking.</p><div className="form-grid"><label>Execution engine<select defaultValue="Kubeflow Pipelines on Kubernetes">{['Local / developer VM','Cloud VM / batch job','Kubeflow Pipelines on Kubernetes','Spark ML on a cluster','Managed cloud ML service'].map(x=><option key={x}>{x}</option>)}</select></label><label>Environment / cluster ID<input defaultValue="kfp-cluster-dev · namespace ml-training" /></label><label>Job / pipeline run ID<input defaultValue="KFP-RUN-MOCK-021" /></label><label>MLflow tracking URI<input defaultValue="http://mlflow.example.invalid" /></label><label>MLflow experiment ID<input defaultValue="12" /></label><label>MLflow run ID<input defaultValue="RUN-MOCK-004" /></label><label>Compute profile<input defaultValue="4 vCPU · 16 GiB RAM · Python 3.12" /></label><label>Execution status<select defaultValue="Running (simulated)">{['Queued','Running (simulated)','Succeeded','Failed','Cancelled'].map(x=><option key={x}>{x}</option>)}</select></label></div><div className="actions"><button className="secondary" onClick={()=>setMessage('Execution metadata preview: job/pipeline ID, engine, cluster, namespace, compute profile and MLflow run ID would be linked through the orchestration adapter. No API was called.')}>Preview tracking fields</button></div><p className="muted">Integration design: orchestration API provides job state, timestamps and resource details; MLflow APIs provide experiment/run metadata, parameters, metrics and artifact references. Persist both identifiers and join them in portal metadata for end-to-end traceability.</p></div>
    <div className="panel form-panel"><div className="section-toolbar"><div><h2>Training & hyperparameter tuning</h2><p className="muted">Tuning is configured inside the experiment. Select only the parameters you want to search, then rerun the experiment to create a new candidate run.</p></div><label className="check-row"><input type="checkbox" checked={tuningEnabled} onChange={e=>setTuningEnabled(e.target.checked)}/> Enable tuning</label></div>
      {tuningEnabled&&<><div className="form-grid"><label>Tuning strategy<select value={tuningStrategy} onChange={e=>setTuningStrategy(e.target.value)}>{['Grid Search','Random Search','Bayesian Optimization'].map(x=><option key={x}>{x}</option>)}</select></label><label>Maximum trials<input type="number" min="1" max="1000" value={maxTrials} onChange={e=>setMaxTrials(e.target.value)}/></label></div><h3>Select parameters to tune</h3><div className="form-grid"><div className="card"><label className="check-row"><input type="checkbox" checked={tuneDepth} onChange={e=>setTuneDepth(e.target.checked)}/> max_depth</label><label>Candidate values<input value={depthValues} onChange={e=>setDepthValues(e.target.value)} disabled={!tuneDepth}/></label></div><div className="card"><label className="check-row"><input type="checkbox" checked={tuneLearningRate} onChange={e=>setTuneLearningRate(e.target.checked)}/> learning_rate</label><label>Candidate values<input value={lrValues} onChange={e=>setLrValues(e.target.value)} disabled={!tuneLearningRate}/></label></div><div className="card"><label className="check-row"><input type="checkbox" checked={tuneEstimators} onChange={e=>setTuneEstimators(e.target.checked)}/> n_estimators</label><label>Candidate values<input value={estimatorValues} onChange={e=>setEstimatorValues(e.target.value)} disabled={!tuneEstimators}/></label></div></div><div className="actions"><button className="secondary" onClick={()=>setMessage(`Tuning configuration saved (simulated): ${tuningStrategy}, max ${maxTrials} trials; selected parameters: ${[tuneDepth?'max_depth':'',tuneLearningRate?'learning_rate':'',tuneEstimators?'n_estimators':''].filter(Boolean).join(', ')||'none'}.`)}>Save tuning configuration</button><button className="primary" onClick={()=>{if(![tuneDepth,tuneLearningRate,tuneEstimators].some(Boolean)){setMessage('Select at least one hyperparameter before rerunning the experiment.');return;}createRun();setMessage(`Experiment rerun simulated with ${tuningStrategy}, up to ${maxTrials} trials. Selected parameters: ${[tuneDepth?'max_depth='+depthValues:'',tuneLearningRate?'learning_rate='+lrValues:'',tuneEstimators?'n_estimators='+estimatorValues:''].filter(Boolean).join(' · ')}. New candidate run created; no training was executed.`);}}>Rerun experiment with tuning</button></div></>}
    </div>
    <div className="panel"><h2>Training lifecycle · pipeline graph preview</h2><p className="muted">Illustrative Kubeflow-style graph. Each node represents a stage; status is mock data only.</p><div className="lifecycle-graph">{[['1','Register dataset','Completed'],['2','Validate data','Completed'],['3','Build features','Completed'],['4','Train model','Completed'],['5','Tune parameters','Completed'],['6','Evaluate & quality gates','Running'],['7','Register candidate','Pending']].map((n,i)=><React.Fragment key={n[0]}><div className={`lifecycle-node ${n[2]==='Completed'?'done':n[2]==='Running'?'running':''}`}><small>STEP {n[0]}</small><b>{n[1]}</b><span>{n[2]} · simulated</span></div>{i<6&&<div className="lifecycle-arrow">→</div>}</React.Fragment>)}</div><p className="muted">Lineage example: DS-104 v1.4 → customer_risk_features v2.0 → experiment customer-risk-v3 → RUN-MOCK-004 → risk-model-v3. A production Kubeflow adapter would replace this illustrative graph with actual pipeline/run details.</p></div>
    <div className="panel"><h2>Experiment runs</h2><div className="tableWrap"><table><thead><tr><th>Run ID</th><th>Experiment</th><th>Feature set</th><th>Model</th><th>ROC AUC</th><th>F1</th><th>Status</th></tr></thead><tbody>{runs.map(r=><tr key={r.id} onClick={()=>setSelected(r.id)} style={{cursor:'pointer',background:selected===r.id?'#eff6ff':undefined}}><td><b>{r.id}</b></td><td>{r.experiment}</td><td>{r.featureSet}</td><td>{r.model}</td><td>{r.auc}</td><td>{r.f1}</td><td><span className="pill approved">{r.status}</span></td></tr>)}</tbody></table></div>
    {current&&<div className="grid2" style={{marginTop:'1rem'}}><div className="panel"><h3>{current.id} · Run details</h3><p><b>Parameters:</b> {current.params}</p><p><b>Primary metric:</b> {metric}</p><p><b>Duration:</b> {current.duration}</p><p><b>Created:</b> {current.created}</p><p><b>Feature lineage:</b> dataset → {current.featureSet} → {current.id}</p></div><div className="panel"><h3>Model artifact reference</h3><pre className="run-logs">{current.artifact}</pre><p className="muted">Reference only; no file is created by this mock UI.</p><button className="secondary" onClick={()=>setMessage(`Copied reference shown for ${current.id}: ${current.artifact}`)}>Inspect artifact reference</button></div></div>}</div>
    <InfoPanel questions={[{q:'Experiment vs run:',a:'An experiment groups related trials; each run records one feature-set version, parameter configuration, metrics, status and artifact reference.'},{q:'Reproducibility:',a:'Production records should pin dataset version, validation report, feature-set version, code revision, environment and random seed.'},{q:'MLflow access:',a:'MLflow integration is intentionally excluded in this mock-only build. The artifact and run references are illustrative and do not open a service.'}]}/>
  </>;
}
function TrainingTuning() {
  const [algorithm,setAlgorithm]=useState('XGBoost'); const [featureSet,setFeatureSet]=useState('customer_risk_features v2.0'); const [tuning,setTuning]=useState('Small grid search'); const [runs,setRuns]=useState([{id:'TRAIN-MOCK-003',algorithm:'LightGBM',featureSet:'transaction_features v2.0',mode:'Training',status:'Succeeded (simulated)',duration:'3m 40s',output:'mock-artifacts/TRAIN-MOCK-003/model.pkl'}]); const [message,setMessage]=useState('');
  const start=()=>{const id=`TRAIN-MOCK-${String(runs.length+3).padStart(3,'0')}`;setRuns(p=>[{id,algorithm,featureSet,mode:tuning,status:'Succeeded (simulated)',duration:'2m 58s',output:`mock-artifacts/${id}/model.pkl`},...p]);setMessage(`${id} added to mock history. No training code or pipeline was executed.`);};
  return <><PageHeader title="5. Training & Tuning" description="Configure a simulated training trial, choose the exact feature-set version and inspect run outputs." badgeType="proposed"/><div className="notice">Mock-only workflow. No Kubeflow, MLflow or compute cluster is connected.</div>{message&&<div className="notice">{message}</div>}<div className="panel form-panel"><h2>Configure training trial</h2><div className="form-grid"><label>Algorithm<select value={algorithm} onChange={e=>setAlgorithm(e.target.value)}>{['XGBoost','LightGBM','Random Forest','Logistic Regression'].map(x=><option key={x}>{x}</option>)}</select></label><label>Feature-set version<select value={featureSet} onChange={e=>setFeatureSet(e.target.value)}>{['customer_risk_features v2.0','customer_profile v1.0','transaction_features v2.0'].map(x=><option key={x}>{x}</option>)}</select></label><label>Training mode<select value={tuning} onChange={e=>setTuning(e.target.value)}>{['Single training run','Small grid search','Random search (5 trials)'].map(x=><option key={x}>{x}</option>)}</select></label><label>Validation approach<select defaultValue="Stratified 5-fold cross-validation">{['Stratified 5-fold cross-validation','Holdout validation','Time-based split'].map(x=><option key={x}>{x}</option>)}</select></label></div><button className="primary" onClick={start}><Play size={15}/> Run simulated training</button></div><div className="panel"><h2>Training run history</h2><div className="tableWrap"><table><thead><tr><th>Run ID</th><th>Algorithm</th><th>Feature version</th><th>Mode</th><th>Status</th><th>Duration</th><th>Artifact reference</th></tr></thead><tbody>{runs.map(r=><tr key={r.id}><td>{r.id}</td><td>{r.algorithm}</td><td>{r.featureSet}</td><td>{r.mode}</td><td><span className="pill approved">{r.status}</span></td><td>{r.duration}</td><td>{r.output}</td></tr>)}</tbody></table></div></div><InfoPanel questions={[{q:'Training:',a:'Consumes a pinned feature-set version and configuration to produce a candidate model artifact.'},{q:'Tuning:',a:'Tuning is a collection of related trials used to compare parameter configurations. This demo records a simulated status only; it does not execute trials.'},{q:'Reproducibility:',a:'Keep training data, feature-set version, code revision, parameters, environment and random seed linked to every run.'}]}/></>;
}
function ModelEvaluation() { return <RichLifecyclePage title="6. Model Evaluation" description="Compare a candidate model with the current baseline and apply explicit release criteria." badgeType="proposed" metrics={[["Candidates evaluated","8","Last 7 days"],["Passed gates","5","All required checks passed"],["Blocked","2","Quality or fairness gate"],["Awaiting review","1","Needs model owner"]]} columns={[{key:'candidate',label:'Candidate'},{key:'baseline',label:'Baseline'},{key:'auc',label:'AUC'},{key:'f1',label:'F1 score'},{key:'fairness',label:'Fairness check'},{key:'decision',label:'Decision'}]} rows={[{candidate:'risk-model-v3',baseline:'risk-model-v2',auc:'0.924 (+0.043)',f1:'0.910 (+0.040)',fairness:'Pass',decision:'Approved'},{candidate:'fraud-detector-v3',baseline:'fraud-detector-v2',auc:'0.912 (+0.012)',f1:'0.881 (-0.006)',fairness:'Warning',decision:'Pending'},{candidate:'churn-model-v6',baseline:'churn-model-v5',auc:'0.941 (-0.004)',f1:'0.902 (-0.009)',fairness:'Fail',decision:'Blocked'}]} notes={[{q:'Evaluation contract:',a:'The evaluation job computes metrics on a defined, versioned test set and logs the evidence. MLflow stores metrics/artifacts but does not automatically decide whether any arbitrary model passes.'},{q:'Release gate:',a:'Use agreed metric thresholds, fairness checks and dataset lineage; do not promote on a single metric without context.'}]}/>; }
function ModelRegistry() {
  type Gate = { id:string; name:string; category:string; required:boolean; waivable:boolean; selected:boolean; result:'Pass'|'Warning'|'Fail'; evidence:string };
  type Waiver = { id:string; gateId:string; gateName:string; reason:string; riskJustification:string; mitigation:string; failedMetric:string; requiredThreshold:string; actualResult:string; experimentLink:string; decisionComment:string; scope:string; details:string; expiry:string; requester:string; approver:string; status:'Pending approval'|'Approved'|'Rejected'; created:string };
  const [selected,setSelected]=useState('risk-model v3');
  const [decision,setDecision]=useState('Pending evaluation');
  const [env,setEnv]=useState('Development');
  const [message,setMessage]=useState('');
  const [requester,setRequester]=useState('risk-ml');
  const [activePersona,setActivePersona]=useState('Data Scientist');
  const [viewMode,setViewMode]=useState('Requester view');
  const [showWaiverWorkflowDialog,setShowWaiverWorkflowDialog]=useState(false);
  const [approver,setApprover]=useState('model-risk-approver');
  const [waiverReason,setWaiverReason]=useState('');
  const [waiverRisk,setWaiverRisk]=useState('');
  const [waiverMitigation,setWaiverMitigation]=useState('');
  const [decisionComment,setDecisionComment]=useState('');
  const [waiverScope,setWaiverScope]=useState('This model version and target environment only');
  const [waiverExpiry,setWaiverExpiry]=useState('2026-11-30');
  const [waiverGate,setWaiverGate]=useState('fairness');
  const [waivers,setWaivers]=useState<Waiver[]>([]);
  const [gatePolicyVersion,setGatePolicyVersion]=useState('QG-POLICY-v1.2');
  const [items,setItems]=useState([{model:'risk-model',version:'v3',run:'RUN-MOCK-004',dataset:'DS-104 v1.4',metric:'AUC 0.924 / F1 0.910',comparison:'Improved vs v2',status:'Candidate · awaiting approval',environment:'Development'},{model:'risk-model',version:'v2',run:'RUN-MOCK-003',dataset:'DS-103 v1.3',metric:'AUC 0.881 / F1 0.870',comparison:'Champion baseline',status:'Production champion',environment:'Production'},{model:'fraud-detector',version:'v3',run:'RUN-MOCK-002',dataset:'DS-088 v2.2',metric:'AUC 0.912 / F1 0.881',comparison:'F1 lower than baseline',status:'Evaluation warning',environment:'SIT'}]);
  const [gates,setGates]=useState<Gate[]>([
    {id:'performance',name:'Model performance threshold',category:'Model quality',required:true,waivable:false,selected:true,result:'Pass',evidence:'AUC 0.924 ≥ 0.900; F1 0.910 ≥ 0.890'},
    {id:'schema',name:'Input / output schema compatibility',category:'Compatibility',required:true,waivable:false,selected:true,result:'Pass',evidence:'Required fields and response contract match'},
    {id:'security',name:'Artifact and image security scan',category:'Security',required:true,waivable:false,selected:true,result:'Pass',evidence:'No blocking findings in illustrative scan report'},
    {id:'fairness',name:'Fairness / subgroup parity',category:'Responsible AI',required:false,waivable:true,selected:true,result:'Warning',evidence:'Subgroup metric difference exceeds preferred threshold'},
    {id:'robustness',name:'Robustness / stress test',category:'Reliability',required:false,waivable:true,selected:true,result:'Warning',evidence:'One stress scenario exceeds preferred degradation'},
    {id:'explainability',name:'Explainability evidence attached',category:'Governance',required:false,waivable:true,selected:false,result:'Pass',evidence:'SHAP report not required by current use-case policy'},
    {id:'data-lineage',name:'Dataset and feature lineage complete',category:'Lineage',required:false,waivable:false,selected:true,result:'Pass',evidence:'Dataset DS-104 v1.4 and feature-set FS-22 v3 linked'}
  ]);
  const activeGates=gates.filter(g=>g.selected);
  const gateState=(g:Gate)=>{
    const w=waivers.filter(x=>x.gateId===g.id && x.status==='Approved' && x.scope===`Model ${selected} · ${env}` && x.expiry>=new Date().toISOString().slice(0,10));
    if(w.length) return 'Waived (approved)';
    return g.result;
  };
  const unresolved=activeGates.filter(g=>{
    const status=gateState(g);
    return status!=='Pass';
  });
  const blockedNonWaivable=unresolved.filter(g=>!g.waivable);
  const pendingWaiver=unresolved.filter(g=>g.waivable && !waivers.some(w=>w.gateId===g.id&&w.status==='Approved'&&w.scope===`Model ${selected} · ${env}`&&w.expiry>=new Date().toISOString().slice(0,10)));
  const promote=()=>{
    if(decision!=='Approved'){setMessage('Promotion blocked: set the evaluation outcome to Approved and attach evaluation evidence.');return;}
    if(blockedNonWaivable.length){setMessage(`Promotion blocked by non-waivable gates: ${blockedNonWaivable.map(g=>g.name).join(', ')}. These gates cannot be disabled or waived.`);return;}
    if(pendingWaiver.length){setMessage(`Promotion blocked: resolve selected gate(s) first: ${pendingWaiver.map(g=>g.name).join(', ')}. Pass the gate or obtain an approved, unexpired waiver.`);return;}
    if(!activeGates.length){setMessage('Promotion blocked: at least one quality gate must be active.');return;}
    setItems(prev=>prev.map(x=>x.model+' '+x.version===selected?{...x,status:`Approved for ${env}`,environment:env}:x));
    setMessage(`${selected} marked approved for ${env} in mock state. Active gates passed or have valid approved waivers. No real artifact was published or deployed.`);
  };
  const requestWaiver=()=>{
    const g=gates.find(x=>x.id===waiverGate);
    if(!g||!g.selected||!g.waivable){setMessage('Select an active, explicitly waivable gate. Mandatory/non-waivable gates cannot be waived.');return;}
    if(!waiverReason.trim()||!waiverRisk.trim()||!waiverMitigation.trim()||!requester.trim()||!approver.trim()||!waiverExpiry||!waiverScope.trim()){setMessage('Waiver request needs justification, risk assessment, mitigation, requester, approver, scope and expiry.');return;}if(requester.trim().toLowerCase()===approver.trim().toLowerCase()){setMessage('Requester and approver must be different identities.');return;}
    if(waiverExpiry<new Date().toISOString().slice(0,10)){setMessage('Waiver expiry must be today or a future date.');return;}
    const id=`WVR-${String(Date.now()).slice(-6)}`;
    setWaivers(prev=>[{id,gateId:g.id,gateName:g.name,reason:waiverReason,riskJustification:waiverRisk,mitigation:waiverMitigation,failedMetric:g.evidence,requiredThreshold:'See gate policy',actualResult:g.result,experimentLink:'MLflow run: RUN-MOCK-004',decisionComment:'',scope:`Model ${selected} · ${env}`,details:waiverScope,expiry:waiverExpiry,requester,approver,status:'Pending approval',created:new Date().toLocaleString()},...prev]);
    setMessage(`${id} saved as Pending approval. The gate remains blocking until an authorized approver approves the waiver.`);
  };
  const updateGate=(id:string,patch:Partial<Gate>)=>setGates(prev=>prev.map(g=>g.id===id?{...g,...patch}:g));
  return <><PageHeader title="7. Model Registry & Promotion Lifecycle" description="Configure active quality gates, preserve mandatory controls, request scoped waivers and track model promotion decisions." badgeType="proposed"/><div className="notice">Mock-only registry. Gate policy edits and waiver decisions remain in this page's session; production must enforce permissions and persist policy versions, evidence and audit records in the backend.</div>
    <div className="cards compact-cards">{[['Candidate registration','Model, run, artifact and lineage','1'],['Active quality gates',`${activeGates.length} active · ${gates.filter(g=>g.required).length} mandatory`,'Configurable'],['Waivers',`${waivers.filter(w=>w.status==='Pending approval').length} pending approval`,'Controlled'],['Promotion path','Development → SIT → UAT → Production','Approval required']].map(x=><div className="card" key={x[0]}><small>{x[0]}</small><strong>{x[2]}</strong><span>{x[1]}</span></div>)}</div>
    <div className="panel"><div className="section-toolbar"><div><h2>Candidate and release decision</h2><p>Promotion is blocked until all active gates pass or an explicitly waivable gate has an approved, in-scope, unexpired waiver.</p></div><span className="pill pending">{gatePolicyVersion}</span></div>
      <div className="form-grid"><label>Candidate model<select value={selected} onChange={e=>{setSelected(e.target.value);setMessage('');}}>{items.map(x=><option key={x.model+x.version}>{x.model} {x.version}</option>)}</select></label><label>Evaluation outcome<select value={decision} onChange={e=>setDecision(e.target.value)}>{['Pending evaluation','Failed','Equivalent to champion','Improved','Approved'].map(x=><option key={x}>{x}</option>)}</select></label><label>Promotion target environment<select value={env} onChange={e=>setEnv(e.target.value)}>{['Development','SIT','UAT','Production'].map(x=><option key={x}>{x}</option>)}</select></label><label>Quality policy version<input value={gatePolicyVersion} onChange={e=>setGatePolicyVersion(e.target.value)}/></label></div>
      <h3>Quality-gate policy configuration</h3><p className="muted">Choose optional gates to enforce for this review. Mandatory gates are always active and cannot be waived. Turning off an optional gate excludes it from this review policy; it does not count as a waiver and should be audited in production.</p>
      <div className="panel tableWrap"><table><thead><tr><th>Active</th><th>Gate / category</th><th>Policy</th><th>Result / evidence</th><th>Waiver</th></tr></thead><tbody>{gates.map(g=><tr key={g.id}><td><input aria-label={`Enable ${g.name}`} type="checkbox" checked={g.selected} disabled={g.required} onChange={e=>{updateGate(g.id,{selected:e.target.checked});setMessage('Gate selection updated in mock policy.');}}/></td><td><b>{g.name}</b><small className="subline">{g.category}</small></td><td><span className={`pill ${g.required?'rejected':g.waivable?'pending':'approved'}`}>{g.required?'Mandatory · non-waivable':g.waivable?'Optional · waiver-eligible':'Optional · non-waivable'}</span></td><td><span className={`pill ${gateState(g)==='Pass'?'approved':gateState(g)==='Waived (approved)'?'approved':g.result==='Fail'?'rejected':'pending'}`}>{gateState(g)}</span><small className="subline">{g.evidence}</small></td><td>{g.waivable&&g.selected?<button className="secondary" onClick={()=>{setWaiverGate(g.id);setMessage('Selected '+g.name+' for waiver request.');}}>Request waiver</button>:<span className="muted">{g.required?'Never waive':'Not enabled'}</span>}</td></tr>)}</tbody></table></div>
      <div className="grid2"><div className="panel"><h3>Waiver request</h3><div className="form-grid"><label>Gate<select value={waiverGate} onChange={e=>setWaiverGate(e.target.value)}>{gates.filter(g=>g.selected&&g.waivable).map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label><label>Requester<input value={requester} onChange={e=>setRequester(e.target.value)}/></label><label>Approver role / user<input value={approver} onChange={e=>setApprover(e.target.value)}/></label><label>Expiry date<input type="date" value={waiverExpiry} onChange={e=>setWaiverExpiry(e.target.value)}/></label><label className="wide-field">Waiver justification<textarea rows={3} value={waiverReason} onChange={e=>setWaiverReason(e.target.value)} placeholder="Why is this gate not met? Include supporting evidence…"/></label><label className="wide-field">Risk justification<textarea rows={2} value={waiverRisk} onChange={e=>setWaiverRisk(e.target.value)} placeholder="Potential impact and risk acceptance rationale…"/></label><label className="wide-field">Mitigation plan<textarea rows={2} value={waiverMitigation} onChange={e=>setWaiverMitigation(e.target.value)} placeholder="Monitoring, restricted rollout, rollback trigger…"/></label><label className="wide-field">Scope<input value={waiverScope} onChange={e=>setWaiverScope(e.target.value)} placeholder="Model version / environment"/></label></div><div className="subpanel"><b>Evidence included with request</b><p>Failed gate: {gates.find(g=>g.id===waiverGate)?.name||waiverGate} · Actual result: {gates.find(g=>g.id===waiverGate)?.result||"Not available"} · Required threshold: see configured quality-gate policy.</p><p>Experiment link: MLflow run RUN-MOCK-004 (illustrative). Requester, justification, mitigation, scope and expiry are recorded with the request.</p></div><p className="muted">Waivers are scoped to the selected model version and environment, have an expiry, and require a separate approver decision. Security, schema compatibility and performance minimums cannot be waived in this example policy.</p>{(activePersona==='Data Scientist'||activePersona==='SRE Engineer')?<button className="primary" onClick={requestWaiver}><ClipboardCheck size={15}/> Submit waiver request</button>:<p className="muted">The {activePersona} persona does not submit waiver requests in the default policy. Switch to Data Scientist or SRE Engineer to preview the requester workflow.</p>}</div>
        <div className="panel"><h3>Promotion readiness</h3><div className="cards compact-cards">{[['Selected gates',activeGates.length],['Passed',activeGates.filter(g=>gateState(g)==='Pass').length],['Approved waivers',activeGates.filter(g=>gateState(g)==='Waived (approved)').length],['Blocking gates',unresolved.length]].map(x=><div className="card" key={x[0]}><small>{x[0]}</small><strong>{x[1]}</strong></div>)}</div><ul className="check-list"><li>Evaluation outcome must be Approved</li><li>Mandatory gates remain active and non-waivable</li><li>Every active gate must pass or have a valid approved waiver</li><li>Promotion approval is separate from deployment approval</li></ul><button className="primary" onClick={promote}><Check size={15}/> Record approved promotion</button>{message&&<div className="notice" role="status">{message}</div>}</div></div>
    </div>
    <div className="panel"><div className="section-toolbar"><div><h2>Waiver requests and decisions</h2><p className="muted">Role-specific waiver workflow and evidence.</p></div><button className="secondary" onClick={()=>setShowWaiverWorkflowDialog(true)}><Info size={15}/> View workflow details</button></div>
      {showWaiverWorkflowDialog&&<div className="modal-backdrop" role="presentation" onClick={()=>setShowWaiverWorkflowDialog(false)}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="waiver-workflow-title" onClick={e=>e.stopPropagation()}><div className="section-toolbar"><h2 id="waiver-workflow-title">Quality-gate waiver workflow and persona permissions</h2><button className="secondary" onClick={()=>setShowWaiverWorkflowDialog(false)}><X size={15}/> Close</button></div><p>Use the persona and workflow selectors to preview each role. These client-side views are illustrative; enforce all permissions and self-approval restrictions in the backend.</p>
      <div className="tableWrap"><table><thead><tr><th>Persona</th><th>Responsibilities and UI visibility</th><th>Allowed actions</th></tr></thead><tbody><tr><td>Data Scientist</td><td>Datasets/features, experiments/training, evaluation/drift evidence, lineage, retraining and own waiver history.</td><td>Submit eligible waiver with evidence; cannot approve own request.</td></tr><tr><td>SRE Engineer</td><td>Operational health, alerts, deployment readiness, smoke tests and rollback context.</td><td>Execute authorized operational actions; cannot override model-quality/governance decisions.</td></tr><tr><td>Platform Architect</td><td>Architecture/integration standards, API/runtime patterns, security/lineage compliance and assigned waiver/exception queue.</td><td>Review eligible model-quality waivers and platform/architecture exceptions under policy; independent approver required.</td></tr><tr><td>Platform Admin</td><td>Users, groups, role mappings, environment configuration, service metadata, feature flags, reference data and platform-wide audit.</td><td>Manage delegated access/configuration; no default business approval or mandatory-gate override rights.</td></tr></tbody></table></div>
      <h3>Required waiver evidence</h3><ul><li>Failed metric and gate name</li><li>Required threshold and actual result</li><li>MLflow experiment/run link</li><li>Risk justification and mitigation plan</li><li>Requester, assigned approver, model/environment scope and expiry</li><li>Approver decision, mandatory comment, timestamp and audit history</li></ul>
      <div className="notice">Workflow: Requester submits → portal assigns an authorized independent approver → approver reviews evidence → approves/rejects with a comment → decision and expiry are audited. Mandatory security and schema controls remain non-waivable by default.</div></div></div>}

      <p className="muted">Persona-aware mock view. Select a persona to preview the actions and information visible to that role. Production authorization must be enforced by backend RBAC, not this client-side selector.</p>
      <div className="form-grid"><label>Preview UI as persona<select value={activePersona} onChange={e=>{setActivePersona(e.target.value);setViewMode(e.target.value==='Platform Architect'||e.target.value==='Platform Architect'?'Approver view':'Requester view');}}>{['Data Scientist','SRE Engineer','Platform Architect','Platform Admin'].map(x=><option key={x}>{x}</option>)}</select></label><label>Workflow view<select value={viewMode} onChange={e=>setViewMode(e.target.value)}><option>Requester view</option><option>Approver view</option><option>All requests (audit)</option></select></label><div className="subpanel"><b>Current view: {activePersona} · {viewMode}</b><p className="muted">{activePersona==='Platform Architect'?'Can review assigned requests, inspect evidence and approve or reject eligible waivers. Cannot approve a request they submitted.':activePersona==='Data Scientist'||activePersona==='SRE Engineer'?'Can inspect gate evidence and submit a waiver request; pending requests are read-only to the requester.':activePersona==='Data Scientist'?'Can review experiment metrics and provide a recommendation; final waiver decision remains with the authorized Platform Architect.':activePersona==='Platform Architect'?'Can review assigned risk/compliance exceptions, risk justification, mitigation and supporting evidence; decision authority is limited to assigned policy scopes.':activePersona==='Platform Architect'?'Can review architecture, runtime, security and policy context; waiver decision is not granted by default.':'Can manage platform access and role assignments; waiver approval is not granted by default.'}</p></div></div>
      <h3>Persona responsibilities and UI visibility</h3><div className="tableWrap"><table><thead><tr><th>Persona</th><th>Responsibilities</th><th>Submit waiver</th><th>Approve / deny</th><th>What this persona sees here</th></tr></thead><tbody><tr><td>Data Scientist</td><td>Datasets/features, experiments/training, metrics/artifacts, evaluation/drift, lineage, retraining and release candidates</td><td>Yes, if eligible</td><td>No; cannot approve own request</td><td>Development lifecycle, gate evidence, own requests and decision status</td></tr><tr><td>SRE Engineer</td><td>Service health, alerts, deployment readiness, smoke tests, operational deployment/rollback</td><td>No</td><td>Operational actions only, when authorized</td><td>Runtime health, endpoint status, operational alerts and runbooks</td></tr><tr><td>Platform Architect</td><td>Architecture, integration standards, packaging/runtime, security and lineage compliance</td><td>No standard requester</td><td>Eligible model-quality waivers and architecture exceptions; no automatic production-release authority</td><td>Architecture evidence, assigned waiver/exception queue and audit context</td></tr><tr><td>Platform Admin</td><td>User/role provisioning, environment configuration, connection metadata and delegated policy settings</td><td>No</td><td>Access/configuration requests within delegated policy only</td><td>Platform-wide audit, integration health and configuration records</td></tr></tbody></table></div>
      <div className="subpanel"><b>{viewMode} contents</b><p>{viewMode==='Requester view'?'Shows requests submitted by the current requester identity, including failed metric, threshold, actual result, MLflow run link, risk justification, mitigation, decision status and expiry.':viewMode==='Approver view'?'Shows requests assigned to the configured approver identity. Platform Architect can approve or reject with a mandatory comment; Platform Architect sees assigned risk evidence, while final decision actions remain policy-scoped.':'Audit view shows all requests and their recorded decisions, comments, requester, approver and expiry.'}</p><p className="muted">This is a client-side mock preview. Production must verify the authenticated identity and enforce request assignment, role permissions and self-approval prevention on the backend.</p></div><h3>Decision workflow</h3><ol><li>Data Scientist submits a scoped request with the failed gate, actual versus required metric, reason, risk assessment, compensating controls and expiry.</li><li>The portal routes the request to the authorized Platform Architect queue; requester and approver must be different identities.</li><li>The approver reviews the evidence and selects approve or reject. Requests can be returned for more information in a production workflow.</li><li>The decision records approver, rationale, timestamp, scope and expiry. An approved waiver does not change the original gate result and cannot bypass mandatory security, schema or minimum-performance controls.</li></ol>
      {activePersona==='Platform Architect'&&waivers.some(w=>w.status==='Pending approval'&&w.requester.toLowerCase()!==requester.toLowerCase())&&<label className="wide-field">Approver decision comment<textarea rows={2} value={decisionComment} onChange={e=>setDecisionComment(e.target.value)} placeholder="Record evidence reviewed, rationale, conditions and expiry confirmation…"/></label>}{waivers.length===0?<p className="muted">No waiver requests in this mock session yet.</p>:<div className="tableWrap"><table><thead><tr><th>ID / gate</th><th>Model scope</th><th>Failed metric / experiment</th><th>Justification / mitigation</th><th>Requester / approver</th><th>Expiry</th><th>Status / action</th></tr></thead><tbody>{waivers.filter(w=>viewMode==='All requests (audit)'||(viewMode==='Requester view'?w.requester.trim().toLowerCase()===requester.trim().toLowerCase():w.approver.trim().toLowerCase()===approver.trim().toLowerCase())).map(w=><tr key={w.id}><td><b>{w.id}</b><small className="subline">{w.gateName}</small></td><td>{w.scope}<small className="subline">Requested scope: {w.details}</small></td><td>{w.failedMetric}<small className="subline">Required: {w.requiredThreshold} · Actual: {w.actualResult}</small><small className="subline">{w.experimentLink}</small></td><td>{w.reason}<small className="subline">Risk: {w.riskJustification}</small><small className="subline">Mitigation: {w.mitigation}</small></td><td>{w.requester}<small className="subline">Approver: {w.approver}</small></td><td>{w.expiry}</td><td><>{w.status==='Pending approval'?(activePersona==='Platform Architect'&&w.requester.toLowerCase()!==requester.toLowerCase()?<div className="inline-actions"><button className="secondary" onClick={()=>{if(!decisionComment.trim()){setMessage('Enter an approver decision comment before approving.');return;}setWaivers(prev=>prev.map(x=>x.id===w.id?{...x,status:'Approved',decisionComment}:x));setMessage(`${w.id} approved in mock state; decision comment recorded and original gate result remains visible.`);setDecisionComment('');}}>Approve (mock)</button><button className="secondary" onClick={()=>{if(!decisionComment.trim()){setMessage('Enter an approver decision comment before rejecting.');return;}setWaivers(prev=>prev.map(x=>x.id===w.id?{...x,status:'Rejected',decisionComment}:x));setMessage(`${w.id} rejected in mock state; decision comment recorded.`);setDecisionComment('');}}>Reject</button></div>:<span className="muted">Pending authorized Platform Architect review</span>):<span className={`pill ${w.status==='Approved'?'approved':'rejected'}`}>{w.status}</span>}{w.decisionComment&&<small className="subline">Decision: {w.decisionComment}</small>}</></td></tr>)}</tbody></table></div>}
      {message&&<div className="notice" role="status">{message}</div>}
    </div>
    <div className="panel"><h2>Model versions and environment state</h2><div className="tableWrap"><table><thead><tr><th>Model</th><th>Version</th><th>Source run</th><th>Dataset</th><th>Evaluation</th><th>Registry / release status</th><th>Environment</th></tr></thead><tbody>{items.map(x=><tr key={x.model+x.version}><td>{x.model}</td><td>{x.version}</td><td>{x.run}</td><td>{x.dataset}</td><td>{x.metric}<br/><small>{x.comparison}</small></td><td>{x.status}</td><td>{x.environment}</td></tr>)}</tbody></table></div></div>
    <InfoPanel questions={[{q:'Policy governance:',a:'In production, version the gate policy, record who enabled/disabled optional gates, capture evidence for every result, and prevent policy changes from retroactively altering past decisions.'},{q:'Waiver governance:',a:'A waiver needs reason, compensating controls, requester, independent approver, exact model/environment scope, expiry and audit history. A waiver is not a way to bypass mandatory security, schema or minimum-performance controls.'},{q:'Registry vs deployment:',a:'Model registration and promotion record lineage and release approval. Deployment is a separate operation with image digest, KServe resource, endpoint, health checks and rollback metadata.'}]}/>
  </>;
}
function Approvals() { return <RichLifecyclePage title="8. Promotion & Approval" description="Review model promotion requests with evidence, policy checks, owner comments and auditable decisions." badgeType="proposed" metrics={[["Pending decisions","2","Require reviewer action"],["Approved this month","14","Recorded decisions"],["Rejected","3","Policy or quality failure"],["Median review","4.2h","Illustrative"]]} columns={[{key:'request',label:'Request'},{key:'model',label:'Model version'},{key:'environment',label:'Target'},{key:'requester',label:'Requester'},{key:'evidence',label:'Evidence'},{key:'status',label:'Status'}]} rows={[{request:'APR-1042',model:'risk-model v3',environment:'Production',requester:'risk-ml',evidence:'AUC +0.043 · drift reviewed',status:'Pending'},{request:'APR-1040',model:'fraud-detector v3',environment:'Staging',requester:'fraud-ml',evidence:'F1 regression warning',status:'Pending'},{request:'APR-1034',model:'churn-predictor v5',environment:'Production',requester:'growth-ml',evidence:'All gates passed',status:'Approved'}]} actions={['Review evidence','Approve / reject'] } notes={[{q:'Approval workflow:',a:'The portal should store reviewer, timestamp, reason, evidence references and prior/new state. This requires custom backend and authorization, not just MLflow or Kubeflow.'},{q:'Safe promotion:',a:'Approval must be explicit and should not automatically deploy a model merely because evaluation completed.'}]}/>; }

function ModelPackaging() {
  const [modelVersion, setModelVersion] = useState('risk-model v3');

  const [liveBackendBanner, setLiveBackendBanner] = React.useState<string>('');
  const [liveBackendDeployments, setLiveBackendDeployments] = React.useState<DeploymentRecord[]>([]);
  const [liveBackendObs, setLiveBackendObs] = React.useState<ObservabilityResponse | null>(null);
  const [runId, setRunId] = useState('RUN-MOCK-004');
  const [strategy, setStrategy] = useState('Runtime retrieval — model artifact stored separately');
  const [format, setFormat] = useState('Scikit-learn pickle (.pkl)');
  const [runtime, setRuntime] = useState('KServe scikit-learn runtime');
  const [dependencies, setDependencies] = useState('requirements.lock · scikit-learn==1.5.2 · numpy==2.0.2');
  const [envVars, setEnvVars] = useState('MODEL_URI=/models/model.pkl\nMODEL_NAME=risk-model\nMODEL_VERSION=v3\nPORT=8080\nLOG_LEVEL=INFO');
  const [dockerfile, setDockerfile] = useState('python:3.11-slim');
  const [startupCommand, setStartupCommand] = useState('uvicorn app:app --host 0.0.0.0 --port 8080');
  const [containerPort, setContainerPort] = useState('8080');
  const [healthPath, setHealthPath] = useState('/health');
  const [artifactRef, setArtifactRef] = useState('jfrog://ml-models/risk-model/v3/model.pkl');
  const [imageUri, setImageUri] = useState('quay.io/medha-mlops/risk-serving:v3');
  const [digest, setDigest] = useState('sha256:mock-image-digest-v3');
  const [status, setStatus] = useState('Not started');
  const [logs, setLogs] = useState<string[]>(['Packaging job has not been started.']);
  const [scan, setScan] = useState('Not scanned');
  const [approval, setApproval] = useState('Pending');
  const [rollback, setRollback] = useState('risk-model v2 · sha256:mock-image-digest-v2');
  const [dialog, setDialog] = useState('');
  const [validation, setValidation] = useState('Not run');
  const [jobId, setJobId] = useState('PKG-MOCK-000');
  const [activeStage, setActiveStage] = useState('Select source model');
  const stages = ['Select source model', 'Choose strategy', 'Configure framework & env', 'Build Docker image', 'Test image', 'Scan image', 'Publish to Quay'];
  const addLog = (line: string) => setLogs(p => [`${new Date().toLocaleTimeString()} · ${line}`, ...p]);
  const runValidation = () => {
    const ok = Boolean(modelVersion.trim() && runId.trim() && format && dependencies.trim() && runtime && artifactRef.trim() && envVars.trim() && dockerfile.trim() && startupCommand.trim() && containerPort.trim() && healthPath.trim());
    setValidation(ok ? 'Passed · illustrative checks' : 'Failed · required fields missing');
    addLog(ok ? 'Dependency and model-format validation passed in mock mode.' : 'Validation blocked: complete the model, run, format, runtime and dependency fields.');
    setDialog(ok ? 'Validation passed: required fields are present. Framework/runtime compatibility is illustrative and must be verified in a real pipeline.' : 'Validation failed: complete all required fields before continuing.');
  };
  
  const triggerLiveBackendFlow = async (selectedLabel: string) => {
    try {
      const isIris = selectedLabel.toLowerCase().includes("iris");
      const backendModelId = isIris ? "unified-portal-iris-classifier" : "risk-model-v3";
      const created = await createDeployment({
        model_id: backendModelId,
        environment: "Production",
        target_runtime: "KServe (Kubernetes)",
        endpoint_url: "http://127.0.0.1:8080",
        replicas: 1,
      });
      const depId = created.deployment.deployment_id;
      localStorage.setItem("mlops_active_deployment_id", depId);
      const deps = await fetchDeployments();
      setLiveBackendDeployments(deps);

      const inf = await runInference({
        deployment_id: depId,
        features: isIris
          ? { sepal_length: 5.1, sepal_width: 3.5, petal_length: 1.4, petal_width: 0.2 }
          : { credit_score: 710, debt_to_income: 0.28, tenure_months: 36 },
        selected_features: isIris
          ? ["sepal_length", "sepal_width", "petal_length", "petal_width"]
          : ["credit_score", "debt_to_income", "tenure_months"],
      });
      const obs = await fetchObservability(depId);
      setLiveBackendObs(obs);
      setLiveBackendBanner(
        "Deployment " +
          depId +
          " (" +
          created.deployment.status +
          ") | Inference: " +
          JSON.stringify(inf.event?.prediction ?? inf.event) +
          " | Drift: " +
          obs.drift.status +
          " (" +
          obs.drift.dataset_drift_score +
          ")"
      );
    } catch (err) {
      setLiveBackendBanner(
        err instanceof Error ? err.message : "Failed to reach FastAPI control plane on 8100"
      );
    }
  };

  const runJob = () => {
    if (!modelVersion.trim() || !runId.trim() || !dependencies.trim() || !artifactRef.trim() || !envVars.trim() || !dockerfile.trim() || !startupCommand.trim() || !containerPort.trim() || !healthPath.trim()) {
      setStatus('Blocked'); addLog('Packaging blocked: required model, run, dependency and artifact fields are missing.'); setDialog('Complete the required source model and artifact fields first.'); return;
    }
    const id = `PKG-MOCK-${String(Date.now()).slice(-6)}`;
    setJobId(id); setStatus('Completed · simulated'); setValidation('Passed · illustrative checks'); setScan('Passed · simulated'); setApproval('Pending platform approval');
    setActiveStage('Publish to Quay');
    const imageDigestValue = `sha256:mock-${String(Date.now()).slice(-8)}-immutable`;
    setDigest(imageDigestValue);
    addLog(`${id}: source model ${modelVersion} (${format}) from ${artifactRef}; MLflow run ${runId}.`);
    addLog(`Packaging strategy: ${strategy}. Framework/runtime: ${runtime}.`);
    addLog(`Docker build simulated using base image ${dockerfile}; startup: ${startupCommand}; port ${containerPort}; health ${healthPath}.`);
    addLog(`Environment variable names validated in mock mode (${envVars.split('\n').filter(x=>x.trim()).length} entries); secrets must be injected at runtime, never baked into the image.`);
    addLog('Container build, dependency checks, contract tests and health-check test simulated.');
    addLog('Image vulnerability scan/signature verification simulated; immutable digest recorded.');
    addLog(`Publish preview prepared for Quay: ${imageUri} @ ${`sha256:mock-${String(Date.now()).slice(-8)}-immutable`}. No image was built or pushed.`);
    setDialog('Packaging workflow simulated: source model → framework/runtime validation → environment configuration → Docker build → tests/health check → security scan → Quay publish preview. No real service operation was performed.');
    void triggerLiveBackendFlow(modelVersion);
  };
  return <>
    <PageHeader title="Deployment preparation — Model packaging" description="Lifecycle stage after approved model and artifact registration, before Helm, GKE and KServe deployment: select strategy, validate dependencies, build, test, scan and publish an immutable serving image." badgeType="proposed"/>
    <div className="notice"><b>Mock workflow only.</b> This page does not access MLflow, JFrog, Quay, a build service, vulnerability scanner or production credentials. Statuses, logs and digests are illustrative.</div>
    <div className="panel">
      <h2>Packaging lifecycle</h2><p className="muted">Source model → choose package strategy → configure a compatible TensorFlow/scikit-learn/other runtime → define environment variables → create Docker image → test and scan → publish immutable image to Red Hat Quay. Deployment then pulls that approved image from Quay.</p>
      <div className="cards compact-cards">{stages.map((stage, i) => <div className="card" key={stage}><small>STEP {i + 1}</small><strong>{stage}</strong><span>{stage === activeStage ? 'Current simulated stage' : i < stages.indexOf(activeStage) ? 'Simulated complete' : 'Waiting'}</span></div>)}</div>
      <div className="actions">
        <button className="secondary" onClick={runValidation}><CheckCircle2 size={15}/> Validate dependencies</button>
        <button onClick={runJob}><Play size={15}/> Run packaging demo</button>
        {liveBackendBanner && <div className="notice" style={{ marginTop: 12 }}><b>Live Backend (8100):</b> {liveBackendBanner}{liveBackendDeployments.length > 0 ? " · Total deployments: " + liveBackendDeployments.length : ""}{liveBackendObs ? " · RPS: " + liveBackendObs.metrics.rps : ""}</div>}
        <button className="secondary" onClick={() => setDialog('Publish requires a reviewed package, passed security scan, approved release and an immutable image digest. In production, publish through CI with least-privilege credentials; no real publish occurred here.')}><Upload size={15}/> Preview publish</button>
        <button className="secondary" onClick={() => setDialog('Rollback preview: select a previously approved immutable image digest, confirm its matching model version and deployment compatibility, then request a separately authorized deployment rollback. No rollback was executed.')}><RotateCcw size={15}/> Rollback details</button>
      </div>
    </div>
    <div className="panel form-panel">
      <h2>1. Source model and registry lineage</h2>
      <div className="form-grid">
        <label>Source model version<select value={modelVersion} onChange={e=>setModelVersion(e.target.value)}>{['iris-classifier v1 (KServe V2)','risk-model v3','risk-model v2','fraud-detector v3','churn-model v5'].map(x=><option key={x}>{x}</option>)}</select></label>
        <label>MLflow run ID<input value={runId} onChange={e=>setRunId(e.target.value)}/></label>
        <label>Model format<select value={format} onChange={e=>setFormat(e.target.value)}>{['Scikit-learn pickle (.pkl)','Scikit-learn joblib','XGBoost / LightGBM','TensorFlow SavedModel','PyTorch package','ONNX'].map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Serving runtime<select value={runtime} onChange={e=>setRuntime(e.target.value)}>{['KServe scikit-learn runtime','KServe XGBoost runtime','TensorFlow Serving runtime','Triton Inference Server','Custom serving runtime'].map(x=><option key={x}>{x}</option>)}</select></label>
        <label className="span-2">Pinned dependencies / lock file<input value={dependencies} onChange={e=>setDependencies(e.target.value)}/></label>
      </div>
      <p className="muted">Traceability: retain the registered model version, MLflow run ID, source artifact checksum, dependency lock-file revision, packaging job ID and final image digest together.</p>
    </div>
    <div className="panel form-panel">
      <h2>2. Choose packaging strategy</h2>
      <div className="form-grid">
        <label>Packaging strategy<select value={strategy} onChange={e=>setStrategy(e.target.value)}><option>Runtime retrieval — model artifact stored separately</option><option>Static packaging — model bundled inside serving image</option></select></label>
        <label>JFrog artifact reference<input value={artifactRef} onChange={e=>setArtifactRef(e.target.value)}/></label>
      </div>
      <div className="tableWrap"><table><thead><tr><th>Decision area</th><th>Static image packaging</th><th>Runtime artifact retrieval</th></tr></thead><tbody>
        <tr><td>Release model</td><td>Model and serving code are promoted as one image; rebuild and rescan for model changes.</td><td>Promote model artifact and serving image independently when runtime compatibility permits.</td></tr>
        <tr><td>Production access</td><td>Runtime needs permission to pull the image from Quay; artifact is part of the image layers.</td><td>Serving workload needs scoped, read-only access to the specific artifact in JFrog/object storage.</td></tr>
        <tr><td>Security</td><td>Scan/sign image, pin digest, verify provenance, restrict registry access.</td><td>Use workload identity or secret-manager integration, TLS, artifact ACLs, checksum/signature validation and audit logs.</td></tr>
        <tr><td>Operational trade-off</td><td>Larger images and rebuilds; simpler startup once image is present.</td><td>Smaller image and independent model versioning; startup depends on storage availability and download.</td></tr>
      </tbody></table></div>
      <div className="subpanel"><h3>Recommended approach</h3><p>Default to runtime retrieval from a governed artifact store using an immutable, versioned artifact URI and checksum when the selected KServe runtime supports the model format. Use static packaging when a self-contained release is required or runtime access cannot be safely provided. Never embed long-lived credentials in images; use least-privilege workload identity and separately managed secrets.</p></div>
    </div>
    <div className="panel form-panel">
      <h2>3. Framework, Docker and environment configuration</h2>
      <div className="form-grid">
        <label>Docker base image<input value={dockerfile} onChange={e=>setDockerfile(e.target.value)} /></label>
        <label>Container port<input value={containerPort} onChange={e=>setContainerPort(e.target.value)} /></label>
        <label>Startup command<input value={startupCommand} onChange={e=>setStartupCommand(e.target.value)} /></label>
        <label>Health-check path<input value={healthPath} onChange={e=>setHealthPath(e.target.value)} /></label>
        <label className="span-2">Environment variables (mock configuration only)<textarea rows={5} value={envVars} onChange={e=>setEnvVars(e.target.value)} style={{fontFamily:'monospace'}} /></label>
      </div>
      <div className="notice"><b>Framework compatibility and security:</b> TensorFlow normally uses SavedModel or Keras formats. A .pkl file must use a compatible Python runtime and must not be treated as a TensorFlow model. Use non-secret environment configuration here; inject credentials through a secret manager or workload identity at runtime, never bake secrets into Docker layers.</div>
      <div className="subpanel"><h3>Illustrative Docker build preview</h3><div className="run-logs">{`FROM ${dockerfile}\nWORKDIR /app\nCOPY requirements.lock ./\nRUN pip install --no-cache-dir -r requirements.lock\nCOPY app/ ./app/\nENV PORT=${containerPort}\nEXPOSE ${containerPort}\nHEALTHCHECK CMD curl -f http://localhost:${containerPort}${healthPath} || exit 1\nCMD [${startupCommand.split(' ').map(x=>JSON.stringify(x)).join(', ')}]`}</div><p className="muted">Preview only. The approved build pipeline must generate and validate the real Dockerfile and dependency set.</p></div>
    </div>
    <div className="panel form-panel">
      <h2>4. Build, test, scan and publish to Quay</h2>
      <div className="form-grid">
        <label>Quay image URI<input value={imageUri} onChange={e=>setImageUri(e.target.value)}/></label>
        <label>Immutable image digest<input value={digest} onChange={e=>setDigest(e.target.value)}/></label>
        <label>Packaging job ID<input value={jobId} readOnly /></label>
        <label>Packaging job status<input value={status} readOnly /></label>
        <label>Dependency validation<input value={validation} readOnly /></label>
        <label>Security scan<input value={scan} readOnly /></label>
        <label>Release approval<input value={approval} readOnly /></label>
        <label>Rollback target<input value={rollback} onChange={e=>setRollback(e.target.value)}/></label>
      </div>
      <div className="actions">
        <button className="secondary" onClick={runValidation}><CheckCircle2 size={15}/> Validate</button>
        <button onClick={runJob}><Play size={15}/> Build → Test → Scan → Publish (simulate)</button>
        <button className="secondary" onClick={() => setDialog('Package logs show validation, build, tests, security scan and publish preview. In a real integration, logs and artifacts would be retrieved from the CI/Kubeflow job API with access controls and retention policies.')}><Terminal size={15}/> View job logs</button>
        <button className="secondary" onClick={() => setDialog('Approval is a separate policy decision. The authorized platform approver reviews source model/run, validation results, scan findings, image digest, target environment and rollback target before promotion.')}><ShieldCheck size={15}/> Approval details</button>
      </div>
      <div className="grid2">
        <div className="subpanel"><h3>Packaging logs</h3><div className="log-list">{logs.map((line,i)=><div key={i}>{line}</div>)}</div></div>
        <div className="subpanel"><h3>Validation and release evidence</h3><ul><li>Model format and runtime compatibility check</li><li>Dependency lock-file and reproducibility check</li><li>Unit / smoke test results and artifact checksum</li><li>Vulnerability scan, image signature/provenance and immutable digest</li><li>Approval identity, timestamp, expiry and rollback reference</li></ul></div>
      </div>
    </div>
    <div className="panel"><h2>5. Package output and deployment handoff</h2><div className="cards compact-cards">{[['Source lineage',`${modelVersion} · ${runId}`],['JFrog artifact',artifactRef],['Quay image',imageUri],['Immutable digest',digest],['Packaging job',`${jobId} · ${status}`],['Rollback package',rollback]].map(x=><div className="card" key={x[0]}><small>{x[0]}</small><strong>{x[1]}</strong></div>)}</div><p>After approval, the next numbered stage in this same Deployment page consumes the published image URI and immutable digest, then configures Helm, GKE and KServe. Deployment should not rebuild or silently retag the approved image.</p><div className="actions"><button onClick={()=>setDialog('Handoff preview: deployment input includes source model version, MLflow run ID, JFrog artifact reference, Quay image URI and immutable digest, scan evidence, approval record and rollback target. No navigation or backend handoff is performed in this mock.')}>Preview deployment handoff</button></div></div>
    {dialog && <div className="modal-backdrop" role="presentation" onClick={()=>setDialog('')}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="packaging-dialog-title" onClick={e=>e.stopPropagation()}><div className="modal-head"><h2 id="packaging-dialog-title">Model packaging details</h2><button className="icon-button" onClick={()=>setDialog('')} aria-label="Close dialog"><X size={16}/></button></div><p>{dialog}</p><div className="actions"><button onClick={()=>setDialog('')}>Close</button></div></div></div>}
  </>;
}

function ModelDeployment() {
  const [model,setModel]=useState('risk-model v3 · RUN-MOCK-004');
  const [environment,setEnvironment]=useState('Staging');
  const [framework,setFramework]=useState('Scikit-learn pickle (.pkl)');
  const [artifactUri,setArtifactUri]=useState('https://jfrog.example.invalid/artifactory/ml-models/risk-model/v3/model.pkl');
  const [checksum,setChecksum]=useState('sha256:mock-9f2a7b...');
  const [pythonVersion,setPythonVersion]=useState('Python 3.11');
  const [dependencies,setDependencies]=useState('requirements.lock · scikit-learn==1.5.2 · numpy==2.0.2');
  const [requestSchema,setRequestSchema]=useState('{"income":"number","credit_score":"integer"}');
  const [responseSchema,setResponseSchema]=useState('{"risk_score":"number","model_version":"string"}');
  const [image,setImage]=useState('quay.io/medha-mlops/risk-serving:v3');
  const [imageDigest,setImageDigest]=useState('sha256:mock-image-digest-v3');
  const [imagePullStatus,setImagePullStatus]=useState('Not pulled · simulated');
  const [imagePullLog,setImagePullLog]=useState('Image pull has not been simulated.');
  const [imagePullSecret,setImagePullSecret]=useState('quay-registry-pull-secret');
  const [helmChart,setHelmChart]=useState('ml-model-serving');
  const [helmChartVersion,setHelmChartVersion]=useState('0.3.0');
  const [helmValuesFile,setHelmValuesFile]=useState('values-prod.yaml');
  const [helmRelease,setHelmRelease]=useState('risk-model-v3');
  const [strategy,setStrategy]=useState('Option A — JFrog custom initializer');
  const [runtime,setRuntime]=useState('KServe scikit-learn runtime');
  const [cluster,setCluster]=useState('gke-ml-platform-prod');
  const [namespace,setNamespace]=useState('model-serving');
  const [cpu,setCpu]=useState('2 vCPU');
  const [memory,setMemory]=useState('4Gi');
  const [replicas,setReplicas]=useState('2');
  const [endpoint,setEndpoint]=useState('/risk/score-v3');
  const [approver,setApprover]=useState('platform-approver');
  const [approval,setApproval]=useState(false);
  const [pipelineSteps,setPipelineSteps]=useState<string[]>([]);
  const [liveDeployBanner,setLiveDeployBanner]=useState<string>('');
  const [runMessage,setRunMessage]=useState('');
  const [deployments,setDeployments]=useState([{id:'DEP-MOCK-002',model:'risk-model v2',environment:'Production',runtime:'KServe (illustrative)',endpoint:'/risk/score',status:'Ready · simulated',rollback:'risk-model v1',updated:'Earlier',image:'quay.example.invalid/ml-platform/risk-serving:v2',pipeline:'KFP-RUN-MOCK-018'}]);
  const [selectedHistory,setSelectedHistory]=useState('DEP-MOCK-002');
  const steps=['1. Resolve approved source model and lineage','2. Validate model format, framework and dependencies','3. Configure runtime, environment and serving contract','4. Build Docker image and run contract/health tests','5. Scan/sign image and pin immutable digest','6. Publish approved image to Red Hat Quay','7. Pull the exact image digest from Quay','8. Deploy endpoint with Helm/GKE/KServe','9. Verify endpoint and record lineage/rollback'];
  const [rollback,setRollback]=useState('risk-model v2');
  const runPipeline=()=>{
    if(!artifactUri.trim()||!checksum.trim()||!image.trim()||!imageDigest.trim()||!imagePullSecret.trim()||!endpoint.startsWith('/')||!namespace.trim()){setRunMessage('Blocked: artifact URI, checksum, image, namespace and an endpoint path beginning with / are required.');return;}
    if(imagePullStatus!=='Pulled · simulated'){setRunMessage('Next step required: simulate pulling the approved image from Quay before starting endpoint deployment.');return;}
    if(environment==='Production'&&!approval){setRunMessage('Blocked: production requires the mock release approval checkbox before the pipeline can proceed.');return;}
    try { JSON.parse(requestSchema); JSON.parse(responseSchema); } catch {setRunMessage('Blocked: request and response schemas must both be valid JSON objects.');return;}
    const runId=`KFP-RUN-MOCK-${String(Date.now()).slice(-6)}`;
    setPipelineSteps(steps);
    const id=`DEP-MOCK-${String(deployments.length+2).padStart(3,'0')}`;
    const newDeployment={id,model,environment,runtime:`${runtime} · Helm ${helmChart}-${helmChartVersion} · ${strategy.split(' — ')[0]}`,endpoint,status:'Ready · simulated',rollback,image,pipeline:runId,updated:'Just now'};
    setDeployments(p=>[newDeployment,...p]); setSelectedHistory(id);
    setRunMessage(`${runId} completed in simulation. All configured deployment stages passed illustrative checks; Helm was not executed, no artifact was downloaded, no image was built/pushed, no Kubernetes resource was created, and no endpoint was called.`);
  };
  const rollbackSelected=()=>{const d=deployments.find(x=>x.id===selectedHistory);if(!d){setRunMessage('Select a deployment from history first.');return;}setRunMessage(`Rollback plan prepared for ${d.id}: route back to ${d.rollback}. This is a preview only; no traffic or KServe resource changed.`);};
  return <><PageHeader title="9. End-to-End Model Deployment" description="Plan and simulate source model selection, framework-specific packaging, Docker image build, Quay publish, image pull and KServe endpoint deployment on GKE." badgeType="proposed"/>
    <div className="notice"><b>Prototype only.</b> This screen models the proposed Kubeflow Pipelines + KServe + GKE workflow. It does not connect to MLflow, JFrog, Quay, PostgreSQL, Kubeflow or a live cluster; all outcomes and history are browser-session mock data.</div>
    <div className="panel"><h2>Deployment lifecycle</h2><div className="cards compact-cards">
      <div className="card"><small>STEP 1</small><strong>Model registry</strong><span>Approved model version and MLflow run</span></div>
      <div className="card"><small>STEP 2</small><strong>Model packaging</strong><span>Model + dependencies → Docker image → Test/scan → Push to Quay</span></div>
      <div className="card"><small>STEP 3</small><strong>Pull from Quay</strong><span>Use registry access + pinned digest</span></div><div className="card"><small>STEP 4</small><strong>Endpoint deployment</strong><span>Helm → GKE → KServe → smoke test</span></div>
    </div><p className="muted">The numbered flow makes the handoff explicit: create and scan the Docker image, publish it to Quay, pull the exact approved digest, then deploy that image as an endpoint.</p></div>
    <ModelPackaging />
    {runMessage&&<div className="notice">{runMessage}</div>}
    <div className="panel"><h2>Target architecture</h2><div className="cards compact-cards">{[['MLflow / Model Registry','Model version, run ID, metrics and lineage'],['JFrog Artifactory','Source of truth for .pkl and other model artifacts'],['Kubeflow Pipelines','Reusable validation, build, precheck and release workflow'],['Red Hat Quay','Scanned serving image, pinned by immutable digest'],['KServe on GKE','InferenceService, serving Pods, readiness and endpoint'],['PostgreSQL','Portal deployment metadata, approvals and audit history']].map(x=><div className="card" key={x[0]}><small>{x[0]}</small><strong>{x[1]}</strong></div>)}</div><p className="muted">Katib is optional for hyperparameter tuning; Training Operators are optional for distributed/framework-specific training; Kubeflow Notebooks support interactive development. They are not required for this deployment path. Use one clear system of record for model versions.</p></div>
    <div className="panel form-panel"><h2>1. Confirm approved model and package</h2><div className="form-grid">
      <label>Model version<select value={model} onChange={e=>setModel(e.target.value)}>{['iris-classifier v1 (KServe V2)','risk-model v3 · RUN-MOCK-004','risk-model v2 · RUN-MOCK-003','fraud-detector v3 · RUN-MOCK-002','churn-model v5 · RUN-MOCK-001'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Target environment<select value={environment} onChange={e=>setEnvironment(e.target.value)}>{['Development','Staging','Canary','Production'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Model format<select value={framework} onChange={e=>setFramework(e.target.value)}>{['Scikit-learn pickle (.pkl)','Scikit-learn joblib','XGBoost / LightGBM','TensorFlow SavedModel','PyTorch package'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Artifact URI (JFrog illustrative)<input value={artifactUri} onChange={e=>setArtifactUri(e.target.value)}/></label>
      <label>Artifact checksum<input value={checksum} onChange={e=>setChecksum(e.target.value)}/></label>
      <label>Python version<select value={pythonVersion} onChange={e=>setPythonVersion(e.target.value)}>{['Python 3.10','Python 3.11','Python 3.12'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label className="span-2">Pinned dependencies / lock file<input value={dependencies} onChange={e=>setDependencies(e.target.value)}/></label>
    </div><div className="notice">Security: pickle deserialization can execute arbitrary code. Only load artifacts from trusted, access-controlled sources, and verify checksum, provenance and compatibility before loading.</div></div>
    <div className="panel form-panel"><h2>2. Configure model artifact delivery to KServe</h2><div className="form-grid"><label>Artifact delivery strategy<select value={strategy} onChange={e=>setStrategy(e.target.value)}>{['Option A — JFrog custom initializer','Option B — Copy verified artifact to GCS','Option C — Bundle model into serving image'].map(x=><option key={x}>{x}</option>)}</select></label><label>Serving runtime<select value={runtime} onChange={e=>setRuntime(e.target.value)}>{['KServe scikit-learn runtime','Custom predictor container','Batch inference job (not KServe)'].map(x=><option key={x}>{x}</option>)}</select></label></div>
      <div className="grid2"><div className="subpanel"><h3>Option A · Custom initializer</h3><p>Init container authenticates to JFrog, downloads the pinned artifact into a shared model directory, verifies it and allows the serving runtime to load it.</p><p className="muted">Recommended when JFrog must remain the source of truth; requires secure credentials, a maintained initializer and integration tests.</p></div><div className="subpanel"><h3>Option B · GCS copy</h3><p>Kubeflow validates the JFrog artifact, copies an immutable version to GCS, and KServe reads from a cluster-supported storage location.</p><p className="muted">Useful if GCS is the platform standard; track lineage, retention and access controls across both locations.</p></div><div className="subpanel"><h3>Option C · Image-bundled model</h3><p>Build pipeline downloads the model and packages it with the serving code in the image published to Quay.</p><p className="muted">Simple startup, but normally requires rebuilding, rescanning and publishing an image for each model version.</p></div></div>
      <p className="muted">A JFrog URL is not automatically a valid KServe storageUri. Confirm runtime and storage-initializer support in the target Kubeflow/KServe installation.</p></div>
    <div className="panel form-panel"><h2>3. Define the serving contract</h2><div className="form-grid"><label>Request JSON schema<textarea rows={4} value={requestSchema} onChange={e=>setRequestSchema(e.target.value)} style={{fontFamily:'monospace'}}/></label><label>Response JSON schema<textarea rows={4} value={responseSchema} onChange={e=>setResponseSchema(e.target.value)} style={{fontFamily:'monospace'}}/></label><label>Serving image reference (Quay)<input value={image} onChange={e=>setImage(e.target.value)}/></label><label>Immutable image digest<input value={imageDigest} onChange={e=>setImageDigest(e.target.value)}/></label><label>Quay image-pull secret reference<input value={imagePullSecret} onChange={e=>setImagePullSecret(e.target.value)}/></label></div><p className="muted">Kubernetes/KServe pulls the approved image from Quay using this secret reference or workload identity, then deploys the pinned digest. Credentials themselves are not entered here. The serving contract must preserve training-time preprocessing, input validation, response schema, error behavior and compatible pinned dependencies. The image digest is recorded as illustrative metadata; this UI does not build or scan an image.</p></div>
    <div className="panel form-panel"><h2>4. Pull the approved Docker image from Quay</h2>
      <p>Packaging creates the serving image and publishes it to Red Hat Quay. Deployment does not rebuild that image: it pulls the already-approved image by immutable digest, using a Kubernetes image-pull secret or workload identity.</p>
      <div className="flow-steps"><div className="flow-step"><b>1 · Build</b><span>Docker image created in packaging pipeline</span></div><div className="flow-step"><b>2 · Scan & approve</b><span>Security evidence and release approval</span></div><div className="flow-step"><b>3 · Push to Quay</b><span>Repository, tag and immutable digest recorded</span></div><div className="flow-step"><b>4 · Pull image</b><span>GKE node pulls exact digest with registry access</span></div><div className="flow-step"><b>5 · Start endpoint</b><span>KServe starts predictor pods from the image</span></div></div>
      <div className="form-grid"><label>Image to pull<input value={image} onChange={e=>{setImage(e.target.value);setImagePullStatus('Not pulled · simulated');}} /></label><label>Approved immutable digest<input value={imageDigest} onChange={e=>{setImageDigest(e.target.value);setImagePullStatus('Not pulled · simulated');}} /></label><label>Registry credential reference<input value={imagePullSecret} onChange={e=>{setImagePullSecret(e.target.value);setImagePullStatus('Not pulled · simulated');}} /></label><label>Image pull status<input readOnly value={imagePullStatus}/></label></div>
      <div className="actions"><button onClick={()=>{if(!image.trim()||!imageDigest.trim()||!imagePullSecret.trim()){setImagePullStatus('Blocked · missing fields');setImagePullLog('Pull simulation blocked: image URI, digest and registry access reference are required.');setRunMessage('Complete the Quay image URI, digest and image-pull credential reference first.');return;}setImagePullStatus('Pulled · simulated');setImagePullLog(`Simulated pull successful: ${image}@${imageDigest} using credential reference ${imagePullSecret}. No registry connection or image download occurred.`);setRunMessage('Quay image pull simulation passed. You can now configure Helm and simulate endpoint deployment.');}}><Download size={15}/> Simulate Quay image pull</button><button className="secondary" onClick={()=>{setImagePullStatus('Not pulled · simulated');setImagePullLog('Image pull has been reset.');setRunMessage('Image pull simulation reset.');}}>Reset pull status</button></div>
      <div className="subpanel"><h3>Image pull log</h3><p className="muted">{imagePullLog}</p></div>
      <div className="notice">Real deployment requirement: the image URI and digest must match the approved packaging output; configure namespace-scoped pull permissions. Never enter registry passwords or tokens in this UI.</div>
    </div>
    <div className="panel form-panel"><h2>5. Configure the Helm chart</h2><p>Define the versioned Helm chart and environment values used to install or upgrade the serving release in GKE. Helm manages Kubernetes resource templates; the chart should reference the approved Quay image digest and KServe serving configuration.</p><div className="form-grid"><label>Helm chart name<input value={helmChart} onChange={e=>setHelmChart(e.target.value)}/></label><label>Chart version<input value={helmChartVersion} onChange={e=>setHelmChartVersion(e.target.value)}/></label><label>Release name<input value={helmRelease} onChange={e=>setHelmRelease(e.target.value)}/></label><label>Environment values file<select value={helmValuesFile} onChange={e=>setHelmValuesFile(e.target.value)}>{['values-dev.yaml','values-staging.yaml','values-prod.yaml','values-canary.yaml'].map(x=><option key={x}>{x}</option>)}</select></label></div><div className="grid2"><div className="subpanel"><h3>Chart contents</h3><ul><li>KServe InferenceService template</li><li>Image repository and immutable digest from Red Hat Quay</li><li>CPU, memory, replica and autoscaling values</li><li>Service account, secrets references and environment settings</li><li>Readiness/liveness probes and service routing</li></ul></div><div className="subpanel"><h3>Release controls</h3><ul><li>Pin chart and values-file versions</li><li>Review Helm diff before upgrade</li><li>Capture release revision and rollout status</li><li>Use helm rollback only through authorized release controls</li><li>Record chart version and release revision in PostgreSQL metadata</li></ul></div></div><p className="muted">Illustrative configuration only. This mock UI does not run Helm or connect to GKE. Store chart packages in the approved artifact repository; keep credentials in a secret manager, not in values files.</p></div>
    <div className="panel form-panel"><h2>6. Configure GKE target, resources and release approval</h2><div className="form-grid"><label>GKE cluster<select value={cluster} onChange={e=>setCluster(e.target.value)}>{['gke-ml-platform-dev','gke-ml-platform-staging','gke-ml-platform-prod'].map(x=><option key={x}>{x}</option>)}</select></label><label>Kubernetes namespace<input value={namespace} onChange={e=>setNamespace(e.target.value)}/></label><label>CPU request<select value={cpu} onChange={e=>setCpu(e.target.value)}>{['1','2','4','8'].map(x=><option key={x}>{x} vCPU</option>)}</select></label><label>Memory request<select value={memory} onChange={e=>setMemory(e.target.value)}>{['2Gi','4Gi','8Gi','16Gi'].map(x=><option key={x}>{x}</option>)}</select></label><label>Replica count<select value={replicas} onChange={e=>setReplicas(e.target.value)}>{['1','2','3','4','6'].map(x=><option key={x}>{x}</option>)}</select></label><label>Endpoint path<input value={endpoint} onChange={e=>setEndpoint(e.target.value)}/></label><label>Rollback target version<select value={rollback} onChange={e=>setRollback(e.target.value)}>{['risk-model v2','risk-model v1','fraud-detector v2','No rollback target selected'].map(x=><option key={x}>{x}</option>)}</select></label><label>Release approver<input value={approver} onChange={e=>setApprover(e.target.value)}/></label></div>
      <label className="check-row"><input type="checkbox" checked={approval} onChange={e=>setApproval(e.target.checked)}/> Mock release approval recorded for this deployment request</label><p className="muted">Production requires approval in this simulation. A real system must enforce identity, RBAC, environment policy, image-pull permissions, artifact access, resource quotas and security controls on the backend—not in frontend state.</p><button className="primary" onClick={() => { runPipeline(); void (async () => { try { const modelId = model.toLowerCase().includes("iris") ? "unified-portal-iris-classifier" : "risk-model-v3"; const created = await createDeployment({ model_id: modelId, environment: "Production", target_runtime: "KServe (Kubernetes)", endpoint_url: "http://127.0.0.1:8080", replicas: Number(replicas) || 1 }); localStorage.setItem("mlops_active_deployment_id", created.deployment.deployment_id); const obs = await fetchObservability(created.deployment.deployment_id); setLiveDeployBanner("Backend (8100): " + created.deployment.deployment_id + " (" + created.deployment.status + ") · Drift: " + obs.drift.status + " · RPS: " + obs.metrics.rps); } catch (e) { setLiveDeployBanner(e instanceof Error ? e.message : "Backend call failed"); } })(); }}><Play size={15}/> Run simulated Kubeflow deployment pipeline</button>{liveDeployBanner && <div className="notice" style={{ marginTop: 10 }}><b>Live Backend:</b> {liveDeployBanner}</div>}</div>
    <div className="panel form-panel" id="register-artifact-panel">
      <h2>6b. Register model artifact & feature schema (Backend 8100)</h2>
      <p className="muted">Upload a serialized model artifact (.pkl / .joblib) with its ordered feature schema so it can be deployed and tested dynamically on the Inference Runtime page.</p>
      <div className="form-grid">
        <label>Registered model name<input id="reg-model-name" defaultValue="custom-classifier" /></label>
        <label>Version<input id="reg-model-version" defaultValue="v1" /></label>
        <label>Runtime<select id="reg-model-runtime" defaultValue="sklearn-pickle"><option value="sklearn-pickle">sklearn-pickle</option><option value="python-callable">python-callable</option><option value="kserve-v2">kserve-v2</option></select></label>
        <label>Artifact file (.pkl / .joblib)<input id="reg-model-file" type="file" accept=".pkl,.joblib,.bin,application/octet-stream" /></label>
      </div>
      <div className="grid2">
        <label>Feature schema JSON (list of names or objects)
          <textarea id="reg-features-json" rows={4} style={{ width: "100%", fontFamily: "monospace" }} defaultValue='["sepal_length_cm", "sepal_width_cm", "petal_length_cm", "petal_width_cm"]' />
        </label>
        <label>Class labels JSON (optional map)
          <textarea id="reg-labels-json" rows={4} style={{ width: "100%", fontFamily: "monospace" }} defaultValue='{"0": "Setosa", "1": "Versicolor", "2": "Virginica"}' />
        </label>
      </div>
      <div className="actions">
        <button className="primary" onClick={() => {
          void (async () => {
            try {
              const nameEl = document.getElementById("reg-model-name") as HTMLInputElement | null;
              const verEl = document.getElementById("reg-model-version") as HTMLInputElement | null;
              const rtEl = document.getElementById("reg-model-runtime") as HTMLSelectElement | null;
              const fileEl = document.getElementById("reg-model-file") as HTMLInputElement | null;
              const featEl = document.getElementById("reg-features-json") as HTMLTextAreaElement | null;
              const lblEl = document.getElementById("reg-labels-json") as HTMLTextAreaElement | null;
              const chosenFile = fileEl?.files?.[0];
              if (!chosenFile) {
                setLiveDeployBanner("Select a model artifact file (.pkl / .joblib) before registering.");
                return;
              }
              const uploaded = await uploadModel({
                name: (nameEl?.value || "custom-model").trim(),
                version: (verEl?.value || "v1").trim(),
                environment: "Staging",
                runtime: rtEl?.value || "sklearn-pickle",
                featuresJson: featEl?.value || '["f1", "f2"]',
                classLabelsJson: lblEl?.value || "{}",
                file: chosenFile,
              });
              const created = await createDeployment({
                model_id: uploaded.model.model_id,
                environment: "Staging",
                target_runtime: uploaded.model.runtime,
                endpoint_url: "http://127.0.0.1:8080",
                replicas: Number(replicas) || 1,
              });
              localStorage.setItem("mlops_active_deployment_id", created.deployment.deployment_id);
              localStorage.setItem("mlops_selected_model_id", uploaded.model.model_id);
              setLiveDeployBanner("Registered " + uploaded.model.model_id + " (" + uploaded.model.features.length + " features) -> Deployment " + created.deployment.deployment_id);
            } catch (e) {
              setLiveDeployBanner(e instanceof Error ? e.message : "Model upload failed");
            }
          })();
        }}><Upload size={15}/> Upload & Register Model</button>
      </div>
    </div>
    <div className="panel"><h2>7. Deploy endpoint, then verify readiness and smoke test</h2><p className="muted">Step 6 is configured above. Steps 7–8 are simulated pipeline stages: a production pipeline would run the Helm release in GKE, wait for KServe readiness, then send a safe sample request and verify the response contract.</p><div className="cards compact-cards">{[['Stage 7 · Deploy','Helm upgrade/install → GKE → KServe','Pending until simulated pipeline run'],['Stage 8 · Verify','Readiness · liveness · sample inference · schema','Pending until simulated pipeline run']].map(x=><div className="card" key={x[0]}><small>{x[0]}</small><strong>{x[1]}</strong><span>{pipelineSteps.length?'Passed · simulated':x[2]}</span></div>)}</div></div>
    <div className="panel form-panel"><h2>8. Production prediction, feedback and baseline files</h2><p className="muted">Files are produced/collected during deployed inference and post-inference feedback, not by model promotion. Configure a durable object-storage location; do not rely on the serving pod's local filesystem.</p><div className="form-grid"><label>prediction.csv storage prefix<input defaultValue="gs://ml-platform-prod/predictions/risk-model-v3/" /></label><label>feedback.csv storage prefix<input defaultValue="gs://ml-platform-prod/feedback/risk-model-v3/" /></label><label>baseline.csv versioned prefix<input defaultValue="gs://ml-platform-reference/baselines/risk-model-v3/baseline-v003.csv" /></label><label>Prediction schema version<select defaultValue="prediction-schema-v1.2"><option>prediction-schema-v1.2</option><option>prediction-schema-v1.1</option><option>prediction-schema-v1.0</option></select></label><label>Feedback schema version<select defaultValue="feedback-schema-v1.0"><option>feedback-schema-v1.0</option><option>feedback-schema-v0.9</option></select></label><label>Baseline version<input defaultValue="baseline-v003 · approved reference window" /></label><label>Model version / run ID<input defaultValue="risk-model-v3 · RUN-MOCK-004" /></label><label>Deployment ID<input defaultValue="DEP-MOCK-003 · KFP-RUN-MOCK-019" /></label><label>Prediction retrieval cadence<select defaultValue="Hourly export"><option>Near-real-time append/stream</option><option>Hourly export</option><option>Daily batch export</option></select></label><label>Feedback join key<input defaultValue="prediction_id + request_timestamp" /></label></div><div className="cards compact-cards"><div className="card"><small>prediction.csv</small><strong>Inference-time events</strong><span>request_id, prediction_id, timestamp, model_version, deployment_id, prediction</span></div><div className="card"><small>feedback.csv</small><strong>Delayed outcomes</strong><span>prediction_id, observed_at, actual_label, feedback_source</span></div><div className="card"><small>baseline.csv</small><strong>Immutable reference</strong><span>Versioned dataset, schema, source window and approval metadata</span></div></div><div className="actions"><button className="secondary" onClick={()=>setRunMessage('Mock production export API preview: GET /api/deployments/DEP-MOCK-003/predictions?since=...&schema_version=prediction-schema-v1.2. No network request was made.')}>Preview prediction export API</button><button className="secondary" onClick={()=>setRunMessage('Mock file contract validated: prediction_id/request_id linkage, schema versions, model version and deployment ID are present in the illustrative contract. No files were read or written.')}>Validate file contract</button></div><p className="muted">PostgreSQL should store metadata and pointers (file URI, schema/version, model/run/deployment IDs, timestamps, checksum and retention status); CSV contents live in approved object storage. Example locations are illustrative and require environment/security approval.</p></div>
    <div className="panel"><h2>10. Deployment history and rollback preview</h2><div className="tableWrap"><table><thead><tr><th>ID</th><th>Model</th><th>Environment</th><th>Runtime / strategy</th><th>Endpoint</th><th>Status</th><th>Pipeline run</th><th>Rollback target</th><th>Updated</th></tr></thead><tbody>{deployments.map(d=><tr key={d.id}><td>{d.id}</td><td>{d.model}</td><td>{d.environment}</td><td>{d.runtime}</td><td>{d.endpoint}</td><td><span className="pill approved">{d.status}</span></td><td>{d.pipeline}</td><td>{d.rollback}</td><td>{d.updated}</td></tr>)}</tbody></table></div><div className="form-grid"><label>Deployment to inspect<select value={selectedHistory} onChange={e=>setSelectedHistory(e.target.value)}>{deployments.map(d=><option key={d.id} value={d.id}>{d.id} · {d.model}</option>)}</select></label><div className="field-action"><button className="secondary" onClick={rollbackSelected}><RotateCcw size={15}/> Preview rollback</button></div></div><p className="muted">A rollback preview only records the intended previous version. Real rollback must be an authorized operation, verify the prior endpoint's health, shift traffic safely and append an immutable audit event.</p></div>
    <InfoPanel questions={[{q:'What does Kubeflow do?',a:'Kubeflow Pipelines orchestrates ordered, reusable components for validation, packaging, prechecks, deployment and smoke tests. KServe is the serving layer; GKE provides the infrastructure.'},{q:'What should be stored in PostgreSQL?',a:'Portal deployment IDs, model version, artifact checksum/URI, image digest, KFP run ID, KServe resource, environment, endpoint, approval identity, status, timestamps and rollback reference—not the 1 TB dataset or model binary.'},{q:'What should be monitored?',a:'Operational signals include latency, request volume, errors and resource usage. Model quality requires prediction monitoring and, when labels arrive, performance metrics; runtime health alone does not prove model quality.'}]}/>
  </>;
}

function ModelInference() {
  const [endpoint, setEndpoint] = useState("/api/inference");
  const [models, setModels] = useState<PortalModel[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>("unified-portal-iris-classifier");
  const [model, setModel] = useState<string>("iris-classifier v1 (KServe V2)");
  const [request, setRequest] = useState<string>('{\n  "sepal_length_cm": 5.1,\n  "sepal_width_cm": 3.5,\n  "petal_length_cm": 1.4,\n  "petal_width_cm": 0.2\n}');
  const [result, setResult] = useState<{ok:boolean;status:string;latency:string;response:string;message:string}|null>(null);

  const buildSampleForModel = (m: PortalModel): string => {
    const obj: Record<string, number> = {};
    for (const f of m.features || []) {
      obj[f.name] = typeof f.default === "number" ? f.default : 0;
    }
    if (Object.keys(obj).length === 0) {
      obj["f1"] = 0;
      obj["f2"] = 0;
    }
    return JSON.stringify(obj, null, 2);
  };

  useEffect(() => {
    void (async () => {
      try {
        const list = await fetchModels();
        setModels(list);
        const savedId = localStorage.getItem("mlops_selected_model_id");
        const initial = list.find((x) => x.model_id === savedId) || list[0];
        if (initial) {
          setSelectedModelId(initial.model_id);
          setModel(`${initial.name} (${initial.version})`);
          setRequest(buildSampleForModel(initial));
        }
      } catch {
        // Keep default fallback when backend is unreachable
      }
    })();
  }, []);

  const activePortalModel = models.find((x) => x.model_id === selectedModelId) || null;
  const schemaKeys = (activePortalModel?.features || []).map((f) => f.name);

  const handleModelChange = (nextId: string) => {
    setSelectedModelId(nextId);
    localStorage.setItem("mlops_selected_model_id", nextId);
    const found = models.find((x) => x.model_id === nextId);
    if (found) {
      setModel(`${found.name} (${found.version})`);
      setRequest(buildSampleForModel(found));
      setResult(null);
    }
  };

  const run = () => {
    void (async () => {
      let parsed: Record<string, unknown>;
      try {
        const raw = JSON.parse(request);
        if (!raw || Array.isArray(raw) || typeof raw !== "object") {
          throw new Error("Request body must be a JSON object.");
        }
        parsed = raw as Record<string, unknown>;
      } catch (e) {
        setResult({
          ok: false,
          status: "400 · Invalid JSON",
          latency: "—",
          response: JSON.stringify({ error: "invalid_json", detail: e instanceof Error ? e.message : "Unable to parse request" }, null, 2),
          message: "Fix the JSON syntax before running inference.",
        });
        return;
      }

      const requiredKeys = schemaKeys.length > 0 ? schemaKeys : Object.keys(parsed);
      const missing = requiredKeys.filter((k) => !(k in parsed));
      if (missing.length > 0) {
        setResult({
          ok: false,
          status: "422 · Schema validation failed",
          latency: "—",
          response: JSON.stringify({ error: "missing_schema_features", missing_features: missing, expected_schema: requiredKeys }, null, 2),
          message: `Missing required schema features: ${missing.join(", ")}`,
        });
        return;
      }

      const numericFeatures: Record<string, number> = {};
      const nonNumeric: string[] = [];
      for (const k of requiredKeys) {
        const val = Number(parsed[k]);
        if (Number.isNaN(val)) {
          nonNumeric.push(k);
        } else {
          numericFeatures[k] = val;
        }
      }
      if (nonNumeric.length > 0) {
        setResult({
          ok: false,
          status: "422 · Type validation failed",
          latency: "—",
          response: JSON.stringify({ error: "non_numeric_features", invalid_fields: nonNumeric }, null, 2),
          message: `Feature values must be numeric for: ${nonNumeric.join(", ")}`,
        });
        return;
      }

      try {
        const targetModelId = activePortalModel?.model_id || selectedModelId || "unified-portal-iris-classifier";
        const deps = await fetchDeployments();
        let matchedDep = deps.find((d) => d.model_id === targetModelId);
        if (!matchedDep) {
          const created = await createDeployment({
            model_id: targetModelId,
            environment: activePortalModel?.environment || "Staging",
            target_runtime: activePortalModel?.runtime || "KServe (Kubernetes)",
            endpoint_url: "http://127.0.0.1:8080",
            replicas: 1,
          });
          matchedDep = created.deployment;
        }
        localStorage.setItem("mlops_active_deployment_id", matchedDep.deployment_id);
        const inf = await runInference({
          deployment_id: matchedDep.deployment_id,
          features: numericFeatures,
          selected_features: requiredKeys,
        });
        let obs: ObservabilityResponse | null = null;
        try {
          obs = await fetchObservability(matchedDep.deployment_id);
        } catch {
          obs = null;
        }
        const formatted = JSON.stringify(
          {
            deployment_id: matchedDep.deployment_id,
            model_id: targetModelId,
            event: inf.event,
            kserve_response: inf.kserve_response,
            drift: obs?.drift ?? null,
          },
          null,
          2
        );
        setResult({
          ok: true,
          status: `200 · Live Backend (8100 · ${inf.event?.source || "ok"})`,
          latency: `${inf.event?.latency_ms ?? "live"} ms`,
          response: formatted,
          message: `Inference executed against ${matchedDep.deployment_id} using ${requiredKeys.length} validated features.`,
        });
      } catch (err) {
        setResult({
          ok: false,
          status: "502 · Backend error",
          latency: "—",
          response: JSON.stringify({ error: err instanceof Error ? err.message : "Failed to call 8100" }, null, 2),
          message: "Verify FastAPI is running on http://127.0.0.1:8100 and model/deployment exists.",
        });
      }
    })();
  };

  return (
    <>
      <PageHeader title="10. Inference Runtime" description="Select a registered model, validate input features against its schema, and run live inference on Backend (8100)." badgeType="proposed"/>
      <div className="panel form-panel">
        <div className="form-grid">
          <label>Inference route
            <select value={endpoint} onChange={e => setEndpoint(e.target.value)}>
              {["/api/inference", "/risk/score-canary", "/risk/score"].map(x => <option key={x} value={x}>{x}</option>)}
            </select>
          </label>
          <label>Registered model
            <select value={selectedModelId} onChange={e => handleModelChange(e.target.value)}>
              {models.length > 0 ? (
                models.map((m) => (
                  <option key={m.model_id} value={m.model_id}>
                    {m.name} ({m.version}) · {m.runtime}
                  </option>
                ))
              ) : (
                <option value="unified-portal-iris-classifier">iris-classifier v1 (KServe V2)</option>
              )}
            </select>
          </label>
        </div>
        <div className="grid2">
          <div>
            <h3>JSON request ({schemaKeys.length > 0 ? schemaKeys.join(", ") : "dynamic schema"})</h3>
            <textarea rows={14} style={{ width: "100%", fontFamily: "monospace" }} value={request} onChange={e => setRequest(e.target.value)} />
            <div className="actions">
              <button className="primary" onClick={run}><Zap size={15}/> Validate & run inference</button>
              <button className="secondary" onClick={() => {
                if (activePortalModel) {
                  setRequest(buildSampleForModel(activePortalModel));
                } else {
                  setRequest('{\n  "sepal_length_cm": 5.1,\n  "sepal_width_cm": 3.5,\n  "petal_length_cm": 1.4,\n  "petal_width_cm": 0.2\n}');
                }
                setResult(null);
              }}>Reset sample</button>
            </div>
          </div>
          <div>
            <h3>Response ({model})</h3>
            {result ? (
              <>
                <div className={`notice ${result.ok ? "" : "error"}`}>
                  <b>{result.status}</b><br/>
                  {result.message}<br/>
                  Latency: {result.latency}
                </div>
                <pre className="run-logs" style={{ minHeight: "250px" }}>{result.response}</pre>
              </>
            ) : (
              <pre className="run-logs" style={{ minHeight: "250px" }}>Validate schema and run inference to display live backend output here.</pre>
            )}
          </div>
        </div>
      </div>
      <div className="panel">
        <h2>Schema & runtime checks</h2>
        <ul className="check-list">
          <li>Valid JSON object payload</li>
          <li>Required schema keys: {schemaKeys.length > 0 ? schemaKeys.join(", ") : "Loaded dynamically from /api/models"}</li>
          <li>Numeric feature values coerced and verified before POST /api/inference</li>
          <li>Automatic deployment lookup or creation on http://127.0.0.1:8100</li>
        </ul>
      </div>
      <InfoPanel questions={[
        { q: "Request validation:", a: "Payload keys and numeric types are validated against the selected model's registered feature schema before calling /api/inference." },
        { q: "Traceability:", a: "Each inference event records deployment_id, model_id, features_used, prediction, mapped_labels, and latency_ms." },
      ]}/>
    </>
  );
}

function RuntimePerformance() { return <RichLifecyclePage title="11. Runtime Performance" description="Review operational signals such as traffic, latency, errors and resource utilization." badgeType="proposed" metrics={[["Availability","99.97%","30-day illustrative window"],["P95 latency","118 ms","Target < 200 ms"],["Error rate","0.06%","Target < 0.10%"],["CPU utilization","64%","Average across replicas"]]} columns={[{key:'service',label:'Service'},{key:'requests',label:'Requests/min'},{key:'p50',label:'P50'},{key:'p95',label:'P95'},{key:'errors',label:'Error rate'},{key:'status',label:'Status'}]} rows={[{service:'risk-model-v2',requests:'18,420','p50':'72 ms',p95:'118 ms',errors:'0.03%',status:'Healthy'},{service:'risk-model-v3-canary',requests:'2,140','p50':'81 ms',p95:'126 ms',errors:'0.05%',status:'Healthy'},{service:'fraud-detector-v3',requests:'5,800','p50':'310 ms',p95:'847 ms',errors:'0.42%',status:'Warning'}]} notes={[{q:'Operational metrics:',a:'Prometheus only exposes metrics that are instrumented and scraped. Grafana is optional for dashboards; the portal can query Prometheus for its own charts.'},{q:'Not model quality:',a:'Latency, throughput, uptime and HTTP errors are operational signals. Accuracy and predictive quality require labelled outcomes or a justified proxy.'}]}/>; }
function RetrainingLoop() {
  const [trigger,setTrigger]=useState('Performance degradation'); const [threshold,setThreshold]=useState('MAE > 15 or configured policy breach'); const [featureVersion,setFeatureVersion]=useState('customer_risk_features v2.0'); const [dataset,setDataset]=useState('DS-104 · customer-risk v1.4'); const [labels,setLabels]=useState('Available'); const [message,setMessage]=useState('');
  const [requests,setRequests]=useState([{id:'RTR-081',trigger:'Gender distribution drift 0.31',dataset:'DS-104 v1.4',feature:'customer_risk_features v2.0',run:'TRAIN-MOCK-004',candidate:'risk-model-v4',status:'Awaiting readiness',next:'Confirm labels and approved data window'},{id:'RTR-079',trigger:'Scheduled monthly refresh',dataset:'DS-088 v2.2',feature:'transaction_features v2.0',run:'TRAIN-MOCK-003',candidate:'fraud-detector-v4',status:'Pending review',next:'Review evaluation gate'}]);
  const create=()=>{if(labels!=='Available'){setMessage('Retraining request recorded as blocked/pending: actual labels or required target values are not available. Input/prediction drift alone does not establish performance degradation.');return;}const id=`RTR-${String(82+requests.length-2).padStart(3,'0')}`;setRequests(p=>[{id,trigger:`${trigger} · ${threshold}`,dataset,feature:featureVersion,run:'Not started (mock)',candidate:'Candidate pending',status:'Readiness passed · simulated',next:'Start simulated training and evaluate'},...p]);setMessage(`${id} created in mock state using ${dataset} and ${featureVersion}. No training job was executed.`);};
  return <><PageHeader title="13. Retraining Feedback Loop" description="Configure trigger context, select exact dataset/feature versions, check readiness and track candidate evaluation." badgeType="validation"/><div className="notice">Mock-only workflow. A drift alert creates a request only when the configured policy matches. Current production champion remains in service until candidate gates and deployment checks pass.</div>
    <div className="panel form-panel"><h2>Retraining trigger policy</h2><div className="form-grid"><label>Trigger source<select value={trigger} onChange={e=>setTrigger(e.target.value)}>{['Performance degradation','Data drift policy matched','Prediction drift policy matched','Scheduled retraining','New validated data','Manual request'].map(x=><option key={x}>{x}</option>)}</select></label><label>Policy condition / threshold<input value={threshold} onChange={e=>setThreshold(e.target.value)}/></label><label>Training dataset version<select value={dataset} onChange={e=>setDataset(e.target.value)}>{['DS-104 · customer-risk v1.4','DS-105 · customer-risk-candidate v1.5','DS-088 · transactions v2.2','New validated production snapshot (select after import)'].map(x=><option key={x}>{x}</option>)}</select></label><label>Feature-store version<select value={featureVersion} onChange={e=>setFeatureVersion(e.target.value)}>{['customer_risk_features v2.0','customer_profile v1.0','transaction_features v2.0','customer_risk_features v1.0'].map(x=><option key={x}>{x}</option>)}</select></label><label>Ground-truth / target availability<select value={labels} onChange={e=>setLabels(e.target.value)}>{['Available','Delayed','Unavailable'].map(x=><option key={x}>{x}</option>)}</select></label><label>Retraining route<select defaultValue="Reuse selected feature-store version">{['Reuse selected feature-store version','Run feature engineering then publish new version'].map(x=><option key={x}>{x}</option>)}</select></label></div><p className="muted">Lineage editable: select Feature Store V1 or V2 explicitly. When reusing an existing feature store, do not repeat feature engineering. Use a new feature-engineering run only when transformation definitions or source schema require changes.</p><h3>Readiness gates</h3><ul className="check-list"><li>Trigger policy and monitoring evidence linked</li><li>Dataset version registered and validation status acceptable</li><li>Target labels available when performance metrics are required</li><li>Feature-store version pinned and lineage recorded</li><li>Code / train script / test script and dependency environment reproducible</li><li>No duplicate retraining run already in progress</li></ul><div className="actions"><button className="primary" onClick={create}><RefreshCw size={15}/> Create retraining request</button><button className="secondary" onClick={()=>setMessage('Readiness check simulated: policy, dataset, feature version, label status and code references reviewed. Confirm bank policy before connecting an orchestrator.')}>Simulate readiness check</button></div>{message&&<div className="notice" role="status">{message}</div>}</div>
    <div className="panel"><h2>Retraining request history</h2><div className="tableWrap"><table><thead><tr><th>Request</th><th>Trigger</th><th>Dataset</th><th>Feature version</th><th>Training run</th><th>Candidate</th><th>Status</th><th>Next action</th></tr></thead><tbody>{requests.map(r=><tr key={r.id}><td>{r.id}</td><td>{r.trigger}</td><td>{r.dataset}</td><td>{r.feature}</td><td>{r.run}</td><td>{r.candidate}</td><td>{r.status}</td><td>{r.next}</td></tr>)}</tbody></table></div><p className="muted">After training: evaluate candidate against champion → apply quality gates → approval → register/promote → deploy with health checks → continue monitoring. Failed/equivalent candidates remain traceable; they do not automatically replace the champion.</p></div>
    <InfoPanel questions={[{q:'Trigger vs experiment:',a:'A retraining request records why a new model is needed and the selected data/feature lineage. An experiment/run records one reproducible execution, parameters, metrics, code references and artifacts.'},{q:'Production data:',a:'Use only approved imported snapshots and label joins. Do not assume the lower environment can directly access bank production inference storage.'},{q:'Promotion safety:',a:'Drift can trigger investigation or a retraining request according to policy; promotion requires candidate evaluation, approval and environment-specific deployment checks.'}]}/>
  </>;
}
function Governance() { return <RichLifecyclePage title="Governance & Model Cards" description="Track ownership, intended use, risk tier, approvals, lineage and governance obligations." badgeType="proposed" metrics={[["Models with owners","12/12","Ownership recorded"],["Model cards complete","9/12","3 need updates"],["Risk reviews due","2","This month"],["Policy exceptions","1","Open review"]]} columns={[{key:'model',label:'Model'},{key:'owner',label:'Owner'},{key:'purpose',label:'Intended use'},{key:'risk',label:'Risk tier'},{key:'card',label:'Model card'},{key:'status',label:'Status'}]} rows={[{model:'risk-model v3',owner:'risk-ml',purpose:'Credit risk prioritization',risk:'High',card:'Complete',status:'Pending'},{model:'fraud-detector v3',owner:'fraud-ml',purpose:'Transaction fraud screening',risk:'High',card:'Needs update',status:'Warning'},{model:'churn-predictor v5',owner:'growth-ml',purpose:'Customer retention outreach',risk:'Medium',card:'Complete',status:'Approved'}]} notes={[{q:'Governance metadata:',a:'Ownership, intended use, limitations, risk classification and review evidence are portal-managed records unless a connected platform provides the required fields.'},{q:'Access control:',a:'Production approval and governance edits should require role-based authorization and immutable audit events.'}]}/>; }
function OpsReadiness() {
  const [persona,setPersona]=useState('Data Scientist');
  const [packaging,setPackaging]=useState('Prebuilt serving runtime + model artifact URI');
  const [engine,setEngine]=useState('Kubeflow on Kubernetes');
  const [message,setMessage]=useState('');
  const personas=[
    {role:'Data Scientist',responsibility:'Register datasets and features; configure experiments and training runs; review MLflow metrics/artifacts and Kubeflow runs; compare models; inspect evaluation, drift and lineage; request retraining; submit eligible waiver requests; prepare candidates for release.',can:'Submit eligible waiver requests with evidence and justification; cannot approve own request or bypass mandatory quality/security gates.',view:'Data ingestion, validation, Feature Store, experiments, training runs, evaluation, model registry, monitoring/drift evidence, lineage, retraining and own waiver history.'},
    {role:'SRE Engineer',responsibility:'Monitor service health, latency, errors, capacity, logs and alerts; inspect readiness and smoke tests; manage authorized operational deployments and rollbacks; maintain thresholds and runbooks.',can:'Execute authorized operational deployment/rollback actions; cannot independently override model-quality or governance decisions.',view:'Deployment, image-pull and endpoint readiness status, inference health, monitoring/drift alerts, operational alerts, thresholds, runbooks and audit trail.'},
    {role:'Platform Architect',responsibility:'Own architecture and integration standards; define API contracts, packaging/runtime patterns and environment templates; configure approved MLflow/Kubeflow and Feature Store integrations; review security, lineage and architecture compliance.',can:'Review eligible model-quality waivers and platform/architecture exceptions under policy; architecture authority alone does not grant model approval or production-release permissions.',view:'Architecture/lifecycle map, integration feasibility, Feature Store standards, packaging/runtime patterns, registry evidence, eligible waiver requests, governance and audit.'},
    {role:'Platform Admin',responsibility:'Manage portal users, groups, role mappings, environment configuration, service-connection metadata, feature flags and reference data; support troubleshooting and delegated policy administration.',can:'Approve user access, role mapping or portal configuration requests within delegated permissions; administrative access does not grant business approval or mandatory-gate override rights.',view:'User/role administration, environment and connection metadata, feature flags, reference data, platform-wide audit, integration health, alerts and troubleshooting inventory.'}
  ];  const apis=[
    ['Dataset registration & version metadata','Neither','Custom portal API + metadata DB; object store for data'],
    ['Data validation & rule execution','Neither','Validation service / pipeline component; rule-result API'],
    ['Feature engineering definition / notebook revision','Neither','Git/notebook service + custom feature lineage API'],
    ['Experiment, run, params, metrics, artifacts','MLflow','MLflow Tracking REST API'],
    ['Training pipeline submission and run state','Kubeflow','KFP API adapter; compute environment executes script'],
    ['Execution infrastructure inventory / compute details','Neither','Kubernetes/VM/Spark/cloud provider APIs + portal metadata join'],
    ['Model registry versions and model metadata','MLflow (when MLflow Registry is used)','MLflow Model Registry API; policy metadata may need custom API'],
    ['Quality gates, waiver requests and independent approvals','Neither','Custom policy/approval API, RBAC and audit store'],
    ['Container image build and vulnerability scan','Neither','CI/build service + image scanner; push image to Quay'],
    ['Artifact/package repository','Neither','JFrog Artifactory API and/or GCS object storage per artifact policy'],
    ['Helm release configuration and deployment history','Neither','Helm/Kubernetes/KServe APIs + custom release metadata'],
    ['Model serving and inference readiness','Neither (KServe provides serving capabilities, not MLflow/KFP)','KServe/Kubernetes APIs and readiness/smoke-test adapter'],
    ['Role-based UI views and notifications','Neither','Identity provider/RBAC, notification service and audit API'],
    ['Prediction/feedback/baseline metadata and lineage','Neither','Custom API + PostgreSQL metadata and approved object storage']
  ];
  return <><PageHeader title="Ops Readiness: Persona Access, Packaging & API Inventory" description="Review the action items for the end-to-end demo. This page is a mock design inventory; it does not connect to MLflow, Kubeflow, cloud services, repositories or identity systems." badgeType="proposed" />
    <div className="notice">Design status: illustrative proposal for stakeholder review. Product capability labels distinguish MLflow/Kubeflow features from custom services or other platform integrations.</div>
    <div className="panel"><h2>Persona and responsibility explorer</h2><div className="form-grid"><label>Preview UI as persona<select value={persona} onChange={e=>setPersona(e.target.value)}>{personas.map(p=><option key={p.role}>{p.role}</option>)}</select></label></div>{personas.filter(p=>p.role===persona).map(p=><div className="grid2" key={p.role}><div className="card"><small>Responsibilities</small><p>{p.responsibility}</p></div><div className="card"><small>Approval authority</small><p>{p.can}</p></div><div className="card wide-field"><small>What this persona sees</small><p>{p.view}</p></div></div>)}<p className="muted">Mock role preview only. A real deployment must enforce server-side RBAC; hiding a button in the browser is not an authorization boundary.</p></div>
    <div className="panel"><h2>Quality-gate waiver journey</h2><div className="lifecycle-graph">{[['1','Data Scientist submits','Failed gate + metric evidence'],['2','Portal assigns approver','Independent Platform Architect / policy delegate'],['3','Approver reviews','Risk, mitigation, scope, expiry'],['4','Decision recorded','Approve / reject / more info'],['5','Audit & promotion','Exception remains distinct from gate result']].map((n,i)=><React.Fragment key={n[0]}><div className="lifecycle-node"><small>STEP {n[0]}</small><b>{n[1]}</b><span>{n[2]}</span></div>{i<4&&<div className="lifecycle-arrow">→</div>}</React.Fragment>)}</div><p className="muted">Approvals must be independent, scoped to model version/environment, expire, retain rationale and audit history, and never convert a failed metric into a passed metric. Mandatory security and schema controls remain non-waivable by default.</p></div>
    <div className="panel"><h2>Approval responsibility matrix</h2><div className="tableWrap"><table><thead><tr><th>Request type</th><th>Primary approver</th><th>Alternate approver</th><th>Requester / executor</th></tr></thead><tbody>
      <tr><td>Model-quality waiver</td><td>Platform Architect</td><td>Another independent Platform Architect or independent approver authorized by policy</td><td>Data Scientist submits evidence and justification; requester cannot approve own request</td></tr>
      <tr><td>Platform or architecture exception</td><td>Platform Architect</td><td>Another authorized Platform Architect</td><td>Requesting persona provides rationale, impact and mitigation</td></tr>
      <tr><td>Production deployment or rollback</td><td>Authorized SRE Engineer</td><td>Another authorized SRE Engineer</td><td>Data Scientist prepares candidate; SRE executes approved operational action</td></tr>
      <tr><td>User access, role mapping or portal configuration</td><td>Platform Admin</td><td>Another authorized Platform Admin, with independent review where required</td><td>Platform Admin manages delegated configuration and records audit evidence</td></tr>
    </tbody></table></div><div className="notice">Mandatory quality and security gates cannot be bypassed. If no independent eligible alternate is available, keep the request pending. UI role preview is illustrative; real authorization must be enforced server-side and recorded in an immutable audit trail.</div></div>
    <div className="panel"><h2>Model packaging decision</h2><div className="form-grid"><label>Packaging approach<select value={packaging} onChange={e=>setPackaging(e.target.value)}><option>Prebuilt serving runtime + model artifact URI</option><option>Custom serving image with model bundled</option><option>Custom serving image pulls model at startup</option></select></label><label>Execution engine proposal<select value={engine} onChange={e=>setEngine(e.target.value)}>{['Kubeflow on Kubernetes','Cloud VM / batch job','Spark ML on a cluster','Managed cloud ML service','Local developer VM (development only)'].map(x=><option key={x}>{x}</option>)}</select></label></div><div className="grid2"><div className="card"><small>Recommended default</small><b>Immutable model artifact + prebuilt compatible runtime</b><p>Keep model artifacts in approved artifact/object storage and deploy a versioned runtime image. Pin the model URI and image digest in deployment metadata.</p></div><div className="card"><small>When custom image is justified</small><b>Custom dependencies or serving logic</b><p>Build in CI, scan, sign where supported, publish to Quay, and promote the same immutable image digest across environments.</p></div></div><h3>Selected approach: {packaging}</h3><ul className="check-list"><li>Production runtime retrieves artifacts using workload identity or narrowly scoped credentials; do not bake secrets into images.</li><li>Prefer non-root containers, least privilege, image scanning, pinned dependencies, provenance and immutable digests.</li><li>Runtime model pull supports artifact separation and independent model versions but requires secure storage access and startup-failure handling.</li><li>Bundled model images simplify deployment portability but increase image size and rebuild frequency; do not embed production credentials.</li><li>Helm values hold environment-specific references and resource settings; secrets are managed separately.</li></ul><p className="muted">Recommendation: default to a compatible prebuilt serving runtime with an immutable, versioned model artifact URI. Use a custom image only for runtime/dependency needs. Confirm framework compatibility, production access controls, scanning and artifact-retention policy with platform/security owners.</p><div className="actions"><button className="secondary" onClick={()=>setMessage(`Packaging decision recorded in local mock state: ${packaging}; proposed execution engine: ${engine}. No image was built and no repository was contacted.`)}>Record mock decision</button></div>{message&&<div className="notice">{message}</div>}</div>
    <div className="panel"><h2>Backend service / API inventory</h2><p className="muted">“MLflow” and “Kubeflow” indicate the primary native capability source. “Neither” means an additional API/service or another product integration is required; it does not imply the function cannot be implemented with other tools.</p><div className="tableWrap"><table><thead><tr><th>Capability</th><th>Provided by</th><th>Additional service / API needed</th></tr></thead><tbody>{apis.map((a,i)=><tr key={i}><td>{a[0]}</td><td><span className={`pill ${a[1]==='Neither'?'pending':'approved'}`}>{a[1]}</span></td><td>{a[2]}</td></tr>)}</tbody></table></div></div>
    <div className="panel"><h2>Solution architecture deliverable</h2><div className="notice">Pending stakeholder review — intentionally not represented as a finalized architecture diagram yet.</div><p>Next gate: confirm the UI journeys and persona permissions, validate the packaging decision and execution-environment fields, and review the backend API inventory. After that review, create the architecture diagram showing UI, custom portal API, MLflow, Kubeflow/Kubernetes, feature/data storage, artifact/image repositories, KServe, identity/RBAC, notifications and audit/metadata services.</p><div className="actions"><button className="secondary" onClick={()=>setMessage('Review checklist marked as ready in mock state only. Architecture is still a proposed deliverable and must be reviewed before finalization.')}>Mark inventory ready for review</button></div>{message&&<div className="notice">{message}</div>}</div>
    <InfoPanel questions={[{q:'Feature traceability:',a:'For each feature-store version, retain registered dataset ID/version, notebook/script URI, code revision, dependency environment, transformation parameters, output version and validation evidence.'},{q:'Execution tracking:',a:'MLflow tracks experiment/run metadata; Kubeflow or another engine executes and reports job lifecycle. Join the orchestration run ID with the MLflow run ID.'},{q:'Scope:',a:'All controls on this page are local mock interactions. They do not call backend APIs, build images, start training, approve a real waiver or deploy a model.'}]}/>
  </>;
}

function AuditPage() { return <RichLifecyclePage title="Audit Trail" description="Review who changed dataset, pipeline, model, approval and deployment state and why." badgeType="proposed" metrics={[["Events today","86","Illustrative audit events"],["State changes","24","Dataset/model/pipeline"],["Approval actions","7","Approve or reject"],["Unreviewed events","2","Require follow-up"]]} columns={[{key:'event',label:'Event ID'},{key:'time',label:'Timestamp'},{key:'actor',label:'Actor'},{key:'resource',label:'Resource'},{key:'action',label:'Action'},{key:'status',label:'Result'}]} rows={[{event:'AUD-8042',time:'Oct 14 11:42:19',actor:'data-platform',resource:'DS-105 / ING-022',action:'Batch quarantined',status:'Succeeded'},{event:'AUD-8038',time:'Oct 14 10:20:08',actor:'risk-ml',resource:'risk-model v3',action:'Promotion requested',status:'Pending'},{event:'AUD-8021',time:'Oct 14 09:15:22',actor:'platform-sre',resource:'DEP-439',action:'Deployment readiness check',status:'Failed'}]} notes={[{q:'Audit contract:',a:'Record actor, timestamp, reason, entity ID, prior state and new state for state-changing actions. The demo rows are illustrative and not an actual security audit log.'},{q:'Retention:',a:'Production audit storage, retention and export policy must be agreed with the platform/SRE and security teams.'}]}/>; }
function FeasibilityMatrix() { return <RichLifecyclePage title="Feasibility Matrix" description="Distinguish native capabilities from portal-owned workflows and additional implementation requirements." badgeType="proposed" metrics={[["Capabilities mapped","18","Lifecycle-wide"],["Native API/SDK","9","Depends on deployed version"],["Custom implementation","7","Portal backend/jobs"],["Needs environment validation","6","Access and configuration"]]} columns={[{key:'capability',label:'Capability'},{key:'tool',label:'Candidate tool/API'},{key:'availability',label:'Availability'},{key:'implementation',label:'Implementation approach'},{key:'status',label:'Status'}]} rows={[{capability:'Experiment tracking',tool:'MLflow REST API',availability:'Native API',implementation:'FastAPI adapter and normalized response',status:'Available'},{capability:'Pipeline runs',tool:'Kubeflow Pipelines API/SDK',availability:'Native API',implementation:'Verify version, namespace and auth',status:'Needs validation'},{capability:'Dataset catalog',tool:'Portal-owned API + database',availability:'Custom',implementation:'Dataset/version/schema/dependency tables',status:'Custom work'},{capability:'Data drift',tool:'Evidently SDK or statistical checks',availability:'SDK + custom job',implementation:'Compare reference/current windows; persist metrics',status:'Custom work'},{capability:'Model serving',tool:'KServe/Kubernetes or MLflow serving',availability:'Depends on deployment',implementation:'Backend adapter, health checks and endpoint records',status:'Needs validation'},{capability:'Approval/audit',tool:'FastAPI + relational database',availability:'Custom',implementation:'RBAC, state transitions, comments and audit events',status:'Custom work'},{capability:'Operational monitoring',tool:'Prometheus HTTP API',availability:'Native API if configured',implementation:'Instrument/scrape metrics and query PromQL',status:'Needs validation'}]} notes={[{q:'Interpretation:',a:'An API being documented does not mean it is installed, reachable, authenticated or configured in this environment.'},{q:'Highlighting gaps:',a:'Custom workflows such as dataset registration, schema contracts, dependency-aware deletion, approval gates and unified lineage need portal-owned APIs and persistence.'}]}/>; }
function AlertsPage() { return <RichLifecyclePage title="Alerts & Notifications" description="Triage data-quality, drift, deployment and runtime alerts with severity, owner and recommended next action." badgeType="proposed" metrics={[["Active alerts","4","Across data and serving"],["Critical","1","Immediate review"],["Acknowledged","2","Owner assigned"],["Resolved today","6","Audit retained"]]} columns={[{key:'alert',label:'Alert ID'},{key:'severity',label:'Severity'},{key:'source',label:'Source'},{key:'resource',label:'Affected resource'},{key:'owner',label:'Owner'},{key:'status',label:'Status'},{key:'next',label:'Recommended action'}]} rows={[{alert:'DRIFT-041',severity:'High',source:'Data drift',resource:'DS-105 / gender',owner:'data-platform',status:'Open',next:'Investigate source population shift'},{alert:'DQ-033',severity:'Medium',source:'Validation',resource:'credit_score null rate',owner:'risk-ml',status:'Pending',next:'Review upstream null handling'},{alert:'OPS-018',severity:'High',source:'Runtime',resource:'fraud-detector-v3',owner:'platform-sre',status:'Warning',next:'Inspect p95 latency and errors'},{alert:'APR-1042',severity:'Low',source:'Governance',resource:'risk-model v3',owner:'risk-ml',status:'Open',next:'Review promotion evidence'}]} actions={['View evidence','Acknowledge / resolve'] } notes={[{q:'Alert sources:',a:'Prometheus may supply operational alerts when configured; quality/drift alerts require computed results and portal-owned alert history.'},{q:'Notification delivery:',a:'Email/Slack delivery, routing, suppression and escalation require custom integration and approved credentials; this prototype only simulates local actions.'}]}/>; }

function DriftDetection() {
  const [driftType,setDriftType]=useState<'Data Drift'|'Prediction Drift'|'Concept Drift'>('Data Drift');
  const [example,setExample]=useState<'valid'|'drift'>('drift');
  const [selectedFeature,setSelectedFeature]=useState('gender');
  const [showDetails,setShowDetails]=useState(true);
  const [action,setAction]=useState('');
  const data = example==='valid' ? {status:'Stable',score:'0.04',threshold:'0.20',male:'31%',female:'69%',refMale:'30%',refFemale:'70%',severity:'Low'} : {status:'Drift detected',score:'0.31',threshold:'0.20',male:'60%',female:'40%',refMale:'30%',refFemale:'70%',severity:'High'};
  const featureRows = example==='valid' ? [{feature:'gender',reference:'Male 30% / Female 70%',current:'Male 31% / Female 69%',score:'0.04',status:'Stable'},{feature:'income',reference:'Median 72,000',current:'Median 73,100',score:'0.06',status:'Stable'},{feature:'credit_score',reference:'Median 680',current:'Median 676',score:'0.08',status:'Stable'}] : [{feature:'gender',reference:'Male 30% / Female 70%',current:'Male 60% / Female 40%',score:'0.31',status:'Drift detected'},{feature:'income',reference:'Median 72,000',current:'Median 74,300',score:'0.09',status:'Stable'},{feature:'credit_score',reference:'Median 680',current:'Median 654',score:'0.24',status:'Drift detected'}];
  const active=featureRows.find(r=>r.feature===selectedFeature) || featureRows[0];
  return <>
    <PageHeader title="Drift Detection" description="Investigate changes in incoming data, model predictions and outcome relationships; each finding links to evidence and an action." badgeType="proposed" />
    <div className="notice">Illustrative examples only. Drift metrics must be computed from comparable, schema-aligned reference and current data. The demo does not calculate metrics from uploaded files.</div>
    <div className="panel"><h2>Reference data & current production data contract</h2><p className="muted">Reference data must be an approved, versioned dataset representative of the intended baseline period. Select X features for data drift, prediction column(s) for prediction drift, and actual Y plus Ŷ for model performance / concept-drift assessment.</p><div className="form-grid"><label>Reference dataset / version<select defaultValue="DS-104 · customer-risk v1.4 · approved baseline">{['DS-104 · customer-risk v1.4 · approved baseline','DS-103 · customer-risk v1.3 · approved baseline','Upload new reference CSV (register/version first)'].map(x=><option key={x}>{x}</option>)}</select></label><label>Current production window<select defaultValue="Imported prediction.csv · last 7 days">{['Imported prediction.csv · last 7 days','Imported production snapshot · last 24 hours','Imported production snapshot · last 30 days','Select imported batch'].map(x=><option key={x}>{x}</option>)}</select></label><label>Feature / X columns<input defaultValue="gender, income, credit_score, transaction_amount" /></label><label>Prediction / Ŷ column<input defaultValue="prediction / risk_probability" /></label><label>Actual target / Y column<input defaultValue="actual_outcome (may be delayed)" /></label><label>Reference period<input defaultValue="Approved historical period · versioned" /></label><label>Reference CSV template<input type="file" accept=".csv,text/csv" onChange={e=>{const f=e.target.files?.[0];if(f)setAction(`Reference file selected: ${f.name}. Register source, version, schema, period, owner and approval before using it.`);}}/></label><label>Current prediction CSV<input type="file" accept=".csv,text/csv" onChange={e=>{const f=e.target.files?.[0];if(f)setAction(`Production file selected: ${f.name}. Validate import and bank-approved transfer before analysis.`);}}/></label></div><h3>Minimum CSV templates</h3><div className="grid2"><div><b>Reference / input template</b><pre className="run-logs">record_id,timestamp,feature_1,feature_2,actual_y,prediction
R001,2026-10-01T00:00:00Z,12.4,A,1,0.82</pre></div><div><b>Production prediction template</b><pre className="run-logs">record_id,prediction_timestamp,model_version,feature_1,feature_2,prediction,actual_y
P001,2026-10-15T09:00:00Z,risk-model-v3,13.1,B,0.76,</pre></div></div><p className="muted">Column names are illustrative and must be mapped to the registered model schema. Actual Y can be blank until feedback arrives. Never claim concept/performance drift from predictions alone.</p><button className="secondary" onClick={()=>setAction('Reference-data validation checklist opened: approved source, representative period, schema/type checks, feature/target mapping, row count, version, owner, privacy classification and approval evidence.')}>Review reference-data checklist</button>{action&&<div className="notice" role="status">{action}</div>}</div>
    <div className="panel"><div className="section-toolbar"><div><h2>Choose a scenario</h2><p>Switch between a healthy batch and a batch that requires investigation.</p></div><div className="inline-actions"><button className={example==='valid'?'primary':'secondary'} onClick={()=>{setExample('valid');setAction('')}}>Valid example</button><button className={example==='drift'?'primary':'secondary'} onClick={()=>{setExample('drift');setAction('')}}>Drift detected example</button></div></div><div className="tabs">{(['Data Drift','Prediction Drift','Concept Drift'] as const).map(t=><button key={t} className={driftType===t?'tab active':'tab'} onClick={()=>setDriftType(t)}>{t}</button>)}</div>
      <div className="cards compact-cards"><div className="card"><small>{driftType} status</small><strong>{driftType==='Data Drift'?data.status:driftType==='Prediction Drift'?(example==='valid'?'Stable':'Warning'):(example==='valid'?'No evidence':'Needs labels')}</strong><span>{driftType==='Concept Drift'?'Outcome evidence required':'Current batch vs reference'}</span></div><div className="card"><small>Drift score</small><strong>{driftType==='Data Drift'?data.score:driftType==='Prediction Drift'?(example==='valid'?'0.05':'0.22'):(example==='valid'?'N/A':'Pending')}</strong><span>Threshold {data.threshold}</span></div><div className="card"><small>Severity</small><strong>{driftType==='Concept Drift'?'Unconfirmed':data.severity}</strong><span>Policy-based</span></div><div className="card"><small>Linked ingestion</small><strong>ING-022</strong><span>Dataset DS-105 · Run VAL-2026-1042</span></div></div>
    </div>
    {driftType==='Data Drift' ? <div className="grid2 detail-grid"><div className="panel"><h3>Feature-level distribution comparison</h3><p className="muted">Reference: customer-risk v1.4 · Current: v1.5-candidate</p><div className="tableWrap"><table><thead><tr><th>Feature</th><th>Reference</th><th>Current</th><th>Score</th><th>Status</th></tr></thead><tbody>{featureRows.map(r=><tr key={r.feature} className={selectedFeature===r.feature?'selected-row':''}><td><button className="text-link" onClick={()=>{setSelectedFeature(r.feature);setShowDetails(true)}}>{r.feature}</button></td><td>{r.reference}</td><td>{r.current}</td><td>{r.score}</td><td><span className={`pill ${r.status==='Stable'?'approved':'rejected'}`}>{r.status}</span></td></tr>)}</tbody></table></div><p className="muted">Select a feature name to drill into its evidence and recommended action.</p></div><div className="panel"><h3>Drill-down: {active.feature}</h3><div className="distribution-bars"><div><span>Reference distribution</span><div className="bar-track"><div className="bar-fill" style={{width:active.feature==='gender'?'30%':'72%'}} /></div><small>{active.reference}</small></div><div><span>Current distribution</span><div className="bar-track"><div className="bar-fill current" style={{width:example==='valid'?'31%':active.feature==='gender'?'60%':'84%'}} /></div><small>{active.current}</small></div></div><p><b>Detection rule:</b> {active.feature==='gender'?'Categorical distribution comparison': 'Feature distribution comparison'}; alert when score exceeds {data.threshold}.</p><p><b>Finding:</b> {example==='valid'?'Distribution remains within the configured tolerance. No corrective action is required.':active.feature==='gender'?'Male share increased from 30% to 60%, while female share decreased from 70% to 40%. This may indicate a source-population or sampling change.':'Distribution changed beyond the configured tolerance and needs source/data-quality review.'}</p><h4>Recommended next actions</h4><ol><li>Inspect source filters, sampling logic and upstream changes.</li><li>Compare by region, channel and ingestion window to localize the change.</li><li>Check schema and quality results; contact the dataset owner.</li><li>Approve, quarantine or reject the batch based on policy; retrain only after evaluation and approval.</li></ol><div className="actions"><button className="primary" onClick={()=>setAction('Investigation created for '+active.feature+'. Owner: data-platform; due: next business day.')}>Create investigation</button><button className="secondary" onClick={()=>setAction('Batch '+(example==='valid'?'marked reviewed':'quarantine requested')+'. This is a mock action.')}>{example==='valid'?'Mark reviewed':'Quarantine batch'}</button></div>{action&&<div className="notice" role="status">{action}</div>}</div></div>
      : <div className="panel"><h3>{driftType} evidence and interpretation</h3>{driftType==='Prediction Drift'?<><p>Compare model output distributions (for example, predicted risk bands or positive prediction rate) between reference and current windows. A shift may reflect changed inputs or operational thresholds; it is not automatically model failure.</p><div className="cards compact-cards"><div className="card"><small>Reference high-risk predictions</small><strong>18%</strong></div><div className="card"><small>Current high-risk predictions</small><strong>{example==='valid'?'19%':'34%'}</strong></div><div className="card"><small>Next step</small><strong>{example==='valid'?'Observe':'Investigate'}</strong></div></div></>:<><p>Concept drift means the relationship between input features and outcomes has changed. It cannot be confirmed from input data alone; compare predictions with delayed ground-truth labels over a defined window.</p><div className="cards compact-cards"><div className="card"><small>Labels available</small><strong>{example==='valid'?'Yes':'Partial'}</strong></div><div className="card"><small>Quality trend</small><strong>{example==='valid'?'Stable':'Pending'}</strong></div><div className="card"><small>Next step</small><strong>Join outcomes</strong></div></div></>}<h4>Actions</h4><ol><li>Confirm reference/current windows and sample sizes.</li><li>Check data-quality and source-change evidence.</li><li>For concept drift, wait for labels and calculate comparable quality metrics.</li><li>Open a retraining request only if the policy is met; evaluate and approve the candidate before deployment.</li></ol><NavLink to="/monitoring" className="primary">Open Model Monitoring</NavLink></div>}
    <div className="panel tableWrap"><h3>Drift alerts and audit trail</h3><table><thead><tr><th>Alert</th><th>Type</th><th>Resource</th><th>Severity</th><th>Status</th><th>Next action</th></tr></thead><tbody><tr><td>DRIFT-041</td><td>{driftType}</td><td>customer-risk v1.5-candidate / ING-022</td><td><span className={`pill ${example==='valid'?'approved':'rejected'}`}>{example==='valid'?'Info':'High'}</span></td><td>{example==='valid'?'Resolved':'Open'}</td><td><button className="secondary" onClick={()=>setAction('Alert DRIFT-041 opened. Linked evidence and run IDs are shown above.')}>Open details</button></td></tr></tbody></table>{action&&<p className="muted">{action}</p>}</div>
    <InfoPanel questions={[{q:'Where is monitoring performed?',a:'The ingestion/validation job computes batch-level data drift. Model Monitoring focuses on endpoint health, traffic, latency, errors and outcome quality. The Drift Detection view unifies input drift, prediction drift and label-backed concept drift.'},{q:'What happens after drift is detected?',a:'Create an investigation, assign an owner, inspect evidence, quarantine or approve the batch, notify stakeholders and consider retraining only through a gated evaluation/approval flow.'}]} />
  </>;
}

function Native({ title, src, badge }: { title: string; src: string; badge?: 'existing' | 'proposed' | 'validation'; }) { return (<div className="nativePage"><div className="pageTitle"><div><h1>{title}</h1></div>{badge && <CapabilityBadge type={badge} />}</div><iframe title={title} src={src} /></div>); }

createRoot(document.getElementById('root')!).render(<BrowserRouter><Layout /></BrowserRouter>);
