from __future__ import annotations

import pickle
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

import joblib

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.db import ensure_state, save_state
from app.services.kserve_client import run_kserve_v2_infer
from app.services.telemetry_client import record_inference_metrics

router = APIRouter(prefix="/api/inference", tags=["inference"])


class InferenceRequest(BaseModel):
    deployment_id: str
    features: dict[str, float]
    selected_features: list[str] | None = None


@router.post("")
async def execute_inference(req: InferenceRequest) -> dict[str, Any]:
    state = ensure_state()
    dep = next((d for d in state["deployments"] if d["deployment_id"] == req.deployment_id), None)
    if not dep:
        raise HTTPException(status_code=404, detail=f"Deployment '{req.deployment_id}' not found.")

    model = next((m for m in state["models"] if m["model_id"] == dep["model_id"]), None)
    schema_names = [f["name"] for f in (model or {}).get("features", [])]
    active_names = (
        [n for n in req.selected_features if n in req.features]
        if req.selected_features is not None
        else (schema_names or list(req.features.keys()))
    )
    vector = [float(req.features.get(name, 0.0)) for name in active_names]
    if not vector:
        raise HTTPException(status_code=422, detail="Select at least one feature for inference.")

    t0 = time.perf_counter()
    labels = (model or {}).get("class_labels") or {}

    if dep["model_id"] == "unified-portal-iris-classifier":
        if len(vector) != 4:
            raise HTTPException(
                status_code=422,
                detail="Iris KServe classifier requires all 4 features.",
            )
        try:
            kserve_resp = await run_kserve_v2_infer(
                vector=vector,
                base_url=dep["endpoint_url"],
                model_name=dep["kserve_model_name"],
            )
            elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
            outputs = kserve_resp.get("outputs") or []
            raw_preds = outputs[0].get("data", []) if outputs else []
            mapped = [labels.get(str(p), str(p)) for p in raw_preds]
            event = {
                "event_id": f"inf-{uuid4().hex[:8]}",
                "deployment_id": dep["deployment_id"],
                "model_id": dep["model_id"],
                "source": "kserve-v2",
                "features_used": active_names,
                "values": vector,
                "prediction": raw_preds,
                "mapped_labels": mapped,
                "latency_ms": elapsed_ms,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
            state["inference_events"].insert(0, event)
            state["inference_events"] = state["inference_events"][:200]
            save_state(state)
            record_inference_metrics(event["model_id"], event["deployment_id"], event["source"], event["latency_ms"])
            return {"event": event, "kserve_response": kserve_resp}
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=502, detail=f"KServe inference failed: {exc}") from exc

    artifact_uri = (model or {}).get("artifact_uri")
    runtime_name = ((model or {}).get("runtime") or "").lower()
    if artifact_uri and Path(artifact_uri).is_file() and (
        "pickle" in runtime_name
        or "sklearn" in runtime_name
        or Path(artifact_uri).suffix.lower() in {".pkl", ".joblib"}
    ):
        try:
            art_path = Path(artifact_uri)
            if art_path.suffix.lower() == ".joblib":
                estimator = joblib.load(art_path)
            else:
                with art_path.open("rb") as fh:
                    estimator = pickle.load(fh)
            if hasattr(estimator, "predict"):
                raw_out = estimator.predict([vector])
                pred_list = raw_out.tolist() if hasattr(raw_out, "tolist") else list(raw_out)
            else:
                raise AttributeError("Loaded artifact has no predict() method.")

            proba_list: list[Any] | None = None
            if hasattr(estimator, "predict_proba"):
                raw_proba = estimator.predict_proba([vector])
                proba_list = raw_proba.tolist() if hasattr(raw_proba, "tolist") else list(raw_proba)

            elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
            mapped = [labels.get(str(p), str(p)) for p in pred_list]
            event = {
                "event_id": f"inf-{uuid4().hex[:8]}",
                "deployment_id": dep["deployment_id"],
                "model_id": dep["model_id"],
                "source": "sklearn-pickle",
                "features_used": active_names,
                "values": vector,
                "prediction": pred_list,
                "mapped_labels": mapped,
                "probabilities": proba_list,
                "latency_ms": elapsed_ms,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
            state["inference_events"].insert(0, event)
            state["inference_events"] = state["inference_events"][:200]
            save_state(state)
            record_inference_metrics(event["model_id"], event["deployment_id"], event["source"], event["latency_ms"])
            return {"event": event, "kserve_response": None}
        except Exception as exc:
            raise HTTPException(
                status_code=500,
                detail=f"Failed to run pickled model '{artifact_uri}': {exc}",
            ) from exc

    elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
    score = sum(vector) / len(vector)
    pred_class = 1 if score > 50 else 0
    mapped = [labels.get(str(pred_class), str(pred_class))]
    event = {
        "event_id": f"inf-{uuid4().hex[:8]}",
        "deployment_id": dep["deployment_id"],
        "model_id": dep["model_id"],
        "source": "portal-endpoint-sim",
        "features_used": active_names,
        "values": vector,
        "prediction": [pred_class],
        "mapped_labels": mapped,
        "latency_ms": elapsed_ms,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    state["inference_events"].insert(0, event)
    state["inference_events"] = state["inference_events"][:200]
    save_state(state)
    record_inference_metrics(event["model_id"], event["deployment_id"], event["source"], event["latency_ms"])
    return {"event": event, "kserve_response": None}
