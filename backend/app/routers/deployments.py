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
