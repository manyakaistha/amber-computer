"""Run exactly one private amberd instance and stop its process group on exit."""
import os
import secrets
import signal
import socket
import subprocess
import sys
import time
from pathlib import Path


port = int(sys.argv[1])
worker = Path(__file__).resolve().parent
probe = Path("var/audit-w1/probe")


def wait_for_listener(server):
    deadline = time.monotonic() + 20
    while time.monotonic() < deadline:
        if server.poll() is not None:
            raise RuntimeError(f"amberd exited with {server.returncode}")
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=0.2):
                return
        except OSError:
            time.sleep(0.1)
    raise TimeoutError(f"amberd did not start on {port}")


def main():
    probe.mkdir(parents=True, exist_ok=True)
    env = {key: value for key, value in os.environ.items() if not key.startswith("AMBER_")}
    env["AMBER_TOKEN"] = secrets.token_urlsafe(24)
    command = [
        "uv", "run", "--all-packages", "amberd", "serve",
        "--db", str(probe / "harness.db"), "--mail-db", str(probe / "mail.db"), "--port", str(port),
    ]
    print(f"start: AMBER_TOKEN=<generated> {' '.join(command)}", flush=True)
    with (worker / "logs/amberd-probe.log").open("w") as log:
        server = subprocess.Popen(command, env=env, stdout=log, stderr=log, start_new_session=True)
        try:
            wait_for_listener(server)
            subprocess.run(
                ["uv", "run", "--all-packages", "python", str(worker / "probe.py"), str(port)],
                env=env, check=True, timeout=45,
            )
        finally:
            if server.poll() is None:
                os.killpg(server.pid, signal.SIGTERM)
                try:
                    server.wait(timeout=15)
                except subprocess.TimeoutExpired:
                    os.killpg(server.pid, signal.SIGKILL)
                    server.wait()
            print(f"stopped owned amberd process group {server.pid}, exit={server.returncode}", flush=True)


if __name__ == "__main__":
    main()
