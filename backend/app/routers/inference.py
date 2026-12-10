from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.db import ensure_state, save_state
from app.services.kserve_client import run_kserve_v2_infer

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
            return {"event": event, "kserve_response": kserve_resp}
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=502, detail=f"KServe inference failed: {exc}") from exc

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
    return {"event": event, "kserve_response": None}
