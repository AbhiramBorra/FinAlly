"""Run FinAlly's Next.js frontend and FastAPI backend locally."""

from __future__ import annotations

import os
import shutil
import signal
import socket
import subprocess
import sys
import time
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen


PROJECT_ROOT = Path(__file__).resolve().parent.parent
PYTHON = PROJECT_ROOT / ".venv" / "bin" / "python"


def _require_executable(path: str | Path, setup_hint: str) -> str:
    resolved = shutil.which(str(path))
    if resolved is None:
        print(setup_hint, file=sys.stderr)
        raise SystemExit(1)
    return resolved


def _stop(process: subprocess.Popen[bytes]) -> None:
    if process.poll() is not None:
        return
    try:
        os.killpg(process.pid, signal.SIGTERM)
        process.wait(timeout=5)
    except (KeyboardInterrupt, ProcessLookupError, subprocess.TimeoutExpired):
        if process.poll() is None:
            os.killpg(process.pid, signal.SIGKILL)


def _backend_api_is_running() -> bool:
    try:
        with urlopen("http://127.0.0.1:8001/health", timeout=0.75) as response:
            return response.status == 200
    except (OSError, URLError):
        return False


def _frontend_is_running() -> bool:
    try:
        with urlopen("http://127.0.0.1:3000", timeout=0.75) as response:
            body = response.read(16_384).decode("utf-8", errors="ignore")
            return response.status == 200 and "FinAlly" in body
    except (OSError, URLError):
        return False


def _port_is_in_use(port: int) -> bool:
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=0.5):
            return True
    except OSError:
        return False


def main() -> int:
    """Start both services and stop both when either one exits."""

    python = _require_executable(
        PYTHON,
        "Python environment missing. Run: python3 -m venv .venv && "
        ".venv/bin/python -m pip install -r backend/requirements.txt",
    )
    npm = _require_executable("npm", "npm was not found on your PATH.")

    commands: list[list[str]] = []
    if _backend_api_is_running():
        print(
            "FinAlly API is already running at http://127.0.0.1:8001.",
            flush=True,
        )
    else:
        commands.insert(
            0,
            [
                python,
                "-m",
                "uvicorn",
                "backend.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                "8001",
                "--reload",
                "--reload-dir",
                "backend",
            ],
        )
    if _frontend_is_running():
        print(
            "FinAlly is already running at http://localhost:3000.",
            flush=True,
        )
    elif _port_is_in_use(3000):
        print(
            "Port 3000 is already occupied by another process, but it is "
            "not serving FinAlly. Stop that process, then run "
            "`npm run dev:all` again.",
            file=sys.stderr,
        )
        return 1
    else:
        commands.append([npm, "run", "dev"])

    if not commands:
        print("Both services are ready. Open http://localhost:3000.")
        return 0

    processes = [
        subprocess.Popen(
            command,
            cwd=PROJECT_ROOT,
            start_new_session=True,
        )
        for command in commands
    ]

    try:
        while all(process.poll() is None for process in processes):
            time.sleep(0.25)
    except KeyboardInterrupt:
        pass
    finally:
        for process in processes:
            _stop(process)

    failures = [
        process.returncode
        for process in processes
        if process.returncode not in (None, 0, -signal.SIGTERM)
    ]
    return failures[0] if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
