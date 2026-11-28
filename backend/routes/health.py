from functools import lru_cache
from fastapi import APIRouter

router = APIRouter(tags=["health"])


@lru_cache(maxsize=1)
def get_device_info() -> dict:
    try:
        import torch
        cuda_available = bool(torch.cuda.is_available())
        device_name = torch.cuda.get_device_name(0) if cuda_available else None
        return {"cuda_available": cuda_available, "device_name": device_name}
    except Exception:
        return {"cuda_available": False, "device_name": None}


@router.get("/health")
async def health():
    return {
        "status": "ok",
        "service": "OSS Python sidecar",
        **get_device_info(),
    }
