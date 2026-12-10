from __future__ import annotations

import os
import subprocess
from typing import Any

import httpx

DEFAULT_INFER_URL = os.getenv("KSERVE_INFER_URL", "http://127.0.0.1:8080")
DEFAULT_MODEL_NAME = os.getenv("KSERVE_MODEL_NAME", "unified-portal-iris-classifier")
NAMESPACE = os.getenv("KSERVE_NAMESPACE", "default")


async def check_kserve_ready(
    base_url: str = DEFAULT_INFER_URL,
    model_name: str = DEFAULT_MODEL_NAME,
) -> dict[str, Any]:
    url = f"{base_url.rstrip('/')}/v2/models/{model_name}/ready"
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            resp = await client.get(url)
            return {
                "reachable": True,
                "ready": resp.status_code == 200,
                "status_code": resp.status_code,
                "url": url,
            }
    except httpx.HTTPError as exc:
        return {
            "reachable": False,
            "ready": False,
            "status_code": None,
            "url": url,
            "error": str(exc),
        }


async def run_kserve_v2_infer(
    vector: list[float],
    base_url: str = DEFAULT_INFER_URL,
    model_name: str = DEFAULT_MODEL_NAME,
    input_name: str = "input-0",
    datatype: str = "FP32",
) -> dict[str, Any]:
    payload = {
        "inputs": [
            {
                "name": input_name,
                "shape": [1, len(vector)],
                "datatype": datatype,
                "data": [vector],
            }
        ]
    }
    url = f"{base_url.rstrip('/')}/v2/models/{model_name}/infer"
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.post(url, json=payload)
        resp.raise_for_status()
        return resp.json()


def get_kserve_pod_logs(model_name: str = DEFAULT_MODEL_NAME, tail: int = 50) -> str:
    try:
        proc = subprocess.run(
            ["kubectl", "logs", "-n", NAMESPACE, "-l", f"app={model_name}", "--tail", str(tail)],
            capture_output=True,
            text=True,
            timeout=6,
            check=False,
        )
        if proc.returncode == 0 and proc.stdout.strip():
            return proc.stdout
        return proc.stderr.strip() or "No KServe pod logs returned."
    except FileNotFoundError:
        return "kubectl not found in PATH; showing portal inference event log."
    except subprocess.TimeoutExpired:
        return "Timed out reading KServe pod logs."
