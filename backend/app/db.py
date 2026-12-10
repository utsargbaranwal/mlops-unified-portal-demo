from __future__ import annotations

import json
import os
import threading
from pathlib import Path
from typing import Any

DATA_DIR = Path(os.getenv("PORTAL_DATA_DIR", r"D:\mlops-unified-portal-demo\data"))
STATE_FILE = DATA_DIR / "portal_state.json"
DATABASE_URL = os.getenv("DATABASE_URL", "")
DEV_STORAGE_BUCKET = os.getenv("DEV_STORAGE_BUCKET", "gs://mlops-dev-artifacts")
PROD_STORAGE_BUCKET = os.getenv("PROD_STORAGE_BUCKET", "gs://mlops-prod-artifacts")

_LOCK = threading.Lock()

DEFAULT_STATE: dict[str, Any] = {
    "models": [
        {
            "model_id": "unified-portal-iris-classifier",
            "name": "Iris Classifier (KServe V2)",
            "version": "v1",
            "environment": "Production",
            "runtime": "KServe sklearnserver",
            "status": "Ready for Deployment",
            "artifact_uri": f"{PROD_STORAGE_BUCKET}/iris-classifier/v1/model.pkl",
            "features": [
                {"name": "sepal_length_cm", "default": 5.1, "selected": True},
                {"name": "sepal_width_cm", "default": 3.5, "selected": True},
                {"name": "petal_length_cm", "default": 1.4, "selected": True},
                {"name": "petal_width_cm", "default": 0.2, "selected": True},
            ],
            "class_labels": {"0": "setosa", "1": "versicolor", "2": "virginica"},
        },
        {
            "model_id": "risk-model-v3",
            "name": "risk-model-v3",
            "version": "v3",
            "environment": "Production",
            "runtime": "KServe sklearnserver",
            "status": "Approved Candidate",
            "artifact_uri": f"{PROD_STORAGE_BUCKET}/risk-model/v3/model.pkl",
            "features": [
                {"name": "credit_score", "default": 710.0, "selected": True},
                {"name": "debt_to_income", "default": 0.28, "selected": True},
                {"name": "tenure_months", "default": 36.0, "selected": True},
            ],
            "class_labels": {"0": "Low Risk", "1": "High Risk"},
        },
    ],
    "deployments": [
        {
            "deployment_id": "dep-iris-prod-01",
            "model_id": "unified-portal-iris-classifier",
            "model_name": "Iris Classifier (KServe V2)",
            "environment": "Production",
            "target_runtime": "KServe (Kubernetes)",
            "endpoint_url": os.getenv("KSERVE_INFER_URL", "http://127.0.0.1:8080"),
            "kserve_model_name": os.getenv("KSERVE_MODEL_NAME", "unified-portal-iris-classifier"),
            "status": "Healthy",
            "replicas": 1,
            "updated_at": "2026-12-08T09:00:00Z",
        }
    ],
    "inference_events": [],
}


def ensure_state() -> dict[str, Any]:
    with _LOCK:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        if not STATE_FILE.exists():
            STATE_FILE.write_text(json.dumps(DEFAULT_STATE, indent=2), encoding="utf-8")
            return json.loads(json.dumps(DEFAULT_STATE))
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))


def save_state(state: dict[str, Any]) -> None:
    with _LOCK:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        STATE_FILE.write_text(json.dumps(state, indent=2), encoding="utf-8")
