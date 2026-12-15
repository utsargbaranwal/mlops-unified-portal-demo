from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.db import ensure_state, save_state
from app.services.kserve_client import check_kserve_ready

router = APIRouter(prefix="/api", tags=["deployments"])


class DeployModelRequest(BaseModel):
    model_id: str
    environment: str = "Production"
    target_runtime: str = "KServe (Kubernetes)"
    endpoint_url: str = "http://127.0.0.1:8080"
    replicas: int = 1


@router.get("/models")
def list_models() -> dict[str, Any]:
    state = ensure_state()
    return {"models": state["models"]}


@router.get("/deployments")
async def list_deployments() -> dict[str, Any]:
    state = ensure_state()
    enriched: list[dict[str, Any]] = []
    for dep in state["deployments"]:
        health = await check_kserve_ready(dep["endpoint_url"], dep["kserve_model_name"])
        enriched.append({**dep, "health": health})
    return {"deployments": enriched}


@router.post("/deployments")
async def deploy_model(req: DeployModelRequest) -> dict[str, Any]:
    state = ensure_state()
    model = next((m for m in state["models"] if m["model_id"] == req.model_id), None)
    if not model:
        raise HTTPException(status_code=404, detail=f"Model '{req.model_id}' not found.")

    kserve_model_name = (
        "unified-portal-iris-classifier"
        if req.model_id == "unified-portal-iris-classifier"
        else req.model_id
    )
    health = await check_kserve_ready(req.endpoint_url, kserve_model_name)

    dep_id = f"dep-{req.model_id[:16]}-{uuid4().hex[:6]}"
    record = {
        "deployment_id": dep_id,
        "model_id": model["model_id"],
        "model_name": model["name"],
        "environment": req.environment,
        "target_runtime": req.target_runtime,
        "endpoint_url": req.endpoint_url,
        "kserve_model_name": kserve_model_name,
        "status": "Healthy" if health.get("ready") else "Deployed (Endpoint Pending)",
        "replicas": req.replicas,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }

    model["status"] = f"Deployed ({req.environment})"
    state["deployments"].insert(0, record)
    save_state(state)
    return {"deployment": record, "health": health}


import hashlib
import json
from pathlib import Path as _StorePath
from fastapi import File as _File, Form as _Form, UploadFile as _UploadFile

UPLOAD_MODEL_STORE_DIR = _StorePath(r"D:\mlops-unified-portal-demo\data\models")


@router.post("/models/upload")
async def upload_model(
    name: str = _Form(...),
    version: str = _Form("v1"),
    environment: str = _Form("Staging"),
    runtime: str = _Form("sklearn-pickle"),
    features_json: str = _Form("[\"f1\", \"f2\"]"),
    class_labels_json: str = _Form("{}"),
    file: _UploadFile = _File(...),
) -> dict[str, Any]:
    state = ensure_state()
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded artifact file is empty.")

    try:
        parsed_features = json.loads(features_json)
        if not isinstance(parsed_features, list) or not parsed_features:
            raise ValueError("features_json must be a non-empty JSON list.")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid features_json: {exc}") from exc

    try:
        parsed_labels = json.loads(class_labels_json) if class_labels_json.strip() else {}
        if not isinstance(parsed_labels, dict):
            raise ValueError("class_labels_json must be a JSON object.")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid class_labels_json: {exc}") from exc

    digest_short = hashlib.sha256(raw_bytes).hexdigest()[:8]
    safe_slug = "".join(c.lower() if c.isalnum() else "-" for c in name).strip("-") or "model"
    model_id = f"{safe_slug}-{digest_short}"

    target_dir = UPLOAD_MODEL_STORE_DIR / model_id
    target_dir.mkdir(parents=True, exist_ok=True)
    artifact_name = _StorePath(file.filename or "model.pkl").name
    artifact_path = target_dir / artifact_name
    artifact_path.write_bytes(raw_bytes)

    normalized_features = [
        item
        if isinstance(item, dict) and "name" in item
        else {"name": str(item), "default": 0.0, "selected": True}
        for item in parsed_features
    ]

    record = {
        "model_id": model_id,
        "name": name,
        "version": version,
        "environment": environment,
        "runtime": runtime,
        "status": "Registered",
        "artifact_uri": str(artifact_path),
        "features": normalized_features,
        "class_labels": {str(k): str(v) for k, v in parsed_labels.items()},
    }

    state["models"] = [m for m in state["models"] if m["model_id"] != model_id]
    state["models"].insert(0, record)
    save_state(state)
    return {"model": record}
