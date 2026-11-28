"""
OSS — Osiris Stem Separation
Python FastAPI sidecar — entry point
"""

import argparse
import sys
import uvicorn
from app import create_app


def parse_args():
    parser = argparse.ArgumentParser(description="OSS Python sidecar")
    parser.add_argument("--port", type=int, default=8765, help="Port to listen on")
    parser.add_argument("--host", type=str, default="127.0.0.1", help="Host to bind to")
    return parser.parse_args()


if __name__ == "__main__":
    args = parse_args()
    app = create_app()
    print(f"[OSS Python] Starting on {args.host}:{args.port}", flush=True)
    uvicorn.run(app, host=args.host, port=args.port, log_level="info")

