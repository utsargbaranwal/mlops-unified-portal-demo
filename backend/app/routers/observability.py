from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException, Query

from app.db import ensure_state
from app.services.kserve_client import get_kserve_pod_logs
from app.services.telemetry_client import build_observability_snapshot

router = APIRouter(prefix="/api/observability", tags=["observability"])


@router.get("/{deployment_id}")
async def get_observability(
    deployment_id: str,
    tail: int = Query(default=40, ge=5, le=200),
) -> dict[str, Any]:
    state = ensure_state()
    dep = next((d for d in state["deployments"] if d["deployment_id"] == deployment_id), None)
    if not dep:
        raise HTTPException(status_code=404, detail=f"Deployment '{deployment_id}' not found.")

    events = [e for e in state["inference_events"] if e["deployment_id"] == deployment_id][:tail]
    model_obj = next((m for m in state.get("models", []) if m.get("model_id") == dep["model_id"]), None)
    snapshot = await build_observability_snapshot(
        deployment_id=dep["deployment_id"],
        model_id=dep["model_id"],
        recent_events=events,
        model_features=(model_obj or {}).get("features"),
    )

    pod_logs = get_kserve_pod_logs(dep["kserve_model_name"], tail=tail)
    event_lines = [
        f"[{e['timestamp']}] [{e['source']}] model={e['model_id']} pred={e['prediction']} latency={e['latency_ms']}ms"
        for e in events
    ]

    return {
        **snapshot,
        "recent_events": events,
        "logs": {
            "loki_stream_label": f'{{app="{dep["kserve_model_name"]}", deployment_id="{dep["deployment_id"]}"}}',
            "inference_events_log": "\n".join(event_lines),
            "kserve_runtime_log": pod_logs,
        },
    }
