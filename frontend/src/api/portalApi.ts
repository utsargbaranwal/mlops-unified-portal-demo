export const API_BASE = "http://127.0.0.1:8100";

export interface ModelFeature {
  name: string;
  default: number;
  selected: boolean;
}

export interface PortalModel {
  model_id: string;
  name: string;
  version: string;
  environment: string;
  runtime: string;
  status: string;
  artifact_uri: string;
  features: ModelFeature[];
  class_labels?: Record<string, string>;
}

export interface DeploymentRecord {
  deployment_id: string;
  model_id: string;
  model_name: string;
  environment: string;
  target_runtime: string;
  endpoint_url: string;
  kserve_model_name: string;
  status: string;
  replicas: number;
  updated_at: string;
  health?: {
    reachable: boolean;
    ready: boolean;
    status_code: number | null;
    url: string;
    error?: string;
  };
}

export interface InferenceEvent {
  event_id: string;
  deployment_id: string;
  model_id: string;
  source: string;
  features_used: string[];
  values: number[];
  prediction: unknown[];
  mapped_labels: string[];
  latency_ms: number;
  timestamp: string;
}

export interface ObservabilityResponse {
  deployment_id: string;
  model_id: string;
  sources: {
    prometheus_url: string;
    grafana_url: string;
    loki_url: string;
    drift_engine: string;
  };
  metrics: {
    rps: number;
    avg_latency_ms: number;
    p95_latency_ms: number;
    error_rate_pct: number;
    active_replicas: number;
  };
  drift: {
    status: string;
    dataset_drift_score: number;
    threshold: number;
    features: { feature: string; psi: number; drifted: boolean }[];
  };
  grafana_panels: { title: string; url: string; description: string }[];
  recent_events: InferenceEvent[];
  logs: {
    loki_stream_label: string;
    inference_events_log: string;
    kserve_runtime_log: string;
  };
}

export async function fetchModels(): Promise<PortalModel[]> {
  const res = await fetch(`${API_BASE}/api/models`);
  if (!res.ok) throw new Error(`Failed to fetch models (${res.status})`);
  const data = await res.json();
  return data.models || [];
}

export async function fetchDeployments(): Promise<DeploymentRecord[]> {
  const res = await fetch(`${API_BASE}/api/deployments`);
  if (!res.ok) throw new Error(`Failed to fetch deployments (${res.status})`);
  const data = await res.json();
  return data.deployments || [];
}

export async function createDeployment(payload: {
  model_id: string;
  environment: string;
  target_runtime: string;
  endpoint_url: string;
  replicas: number;
}): Promise<{ deployment: DeploymentRecord }> {
  const res = await fetch(`${API_BASE}/api/deployments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || `Deployment failed (${res.status})`);
  return data;
}

export async function runInference(payload: {
  deployment_id: string;
  features: Record<string, number>;
  selected_features: string[];
}): Promise<{ event: InferenceEvent; kserve_response: unknown }> {
  const res = await fetch(`${API_BASE}/api/inference`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || `Inference failed (${res.status})`);
  return data;
}

export async function fetchObservability(deploymentId: string): Promise<ObservabilityResponse> {
  const res = await fetch(`${API_BASE}/api/observability/${encodeURIComponent(deploymentId)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || `Observability load failed (${res.status})`);
  return data;
}

export async function uploadModel(payload: {
  name: string;
  version?: string;
  environment?: string;
  runtime?: string;
  featuresJson: string;
  classLabelsJson?: string;
  file: File;
}): Promise<{ model: PortalModel }> {
  const form = new FormData();
  form.append("name", payload.name);
  form.append("version", payload.version ?? "v1");
  form.append("environment", payload.environment ?? "Staging");
  form.append("runtime", payload.runtime ?? "sklearn-pickle");
  form.append("features_json", payload.featuresJson);
  form.append("class_labels_json", payload.classLabelsJson ?? "{}");
  form.append("file", payload.file);

  const res = await fetch(`${API_BASE}/api/models/upload`, {
    method: "POST",
    body: form,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || `Upload failed (${res.status})`);
  return data;
}
