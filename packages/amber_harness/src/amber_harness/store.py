"""harness.db: the single-owner store (one ``SqliteActor`` thread + an OS-level owner lock).

Only one process may own a harness.db (``amberd`` is the only writer, blueprint 4). The owner
lock is an ``flock`` on ``<db>.owner.lock``; the kernel drops it when the owner dies (including
``kill -9``), so a restarted process can always take over immediately.
"""
from __future__ import annotations

import fcntl
import os
from pathlib import Path

from amber_connectors_sdk.sqlite_actor import SqliteActor
from amber_schemas.validate import contract_text


class StoreLocked(RuntimeError):
    pass


class BlobStore:
    """Content-addressed bytes at ``<root>/<hex[:2]>/<hex>`` (artifact_id = 'sha256:<hex>')."""

    def __init__(self, root: str | Path) -> None:
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)

    def path_for(self, artifact_id: str) -> Path:
        hx = artifact_id.removeprefix("sha256:")
        return self.root / hx[:2] / hx

    def put(self, artifact_id: str, data: bytes) -> Path:
        p = self.path_for(artifact_id)
        if p.exists():
            return p
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_suffix(f".tmp{os.getpid()}")
        with open(tmp, "wb") as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, p)
        return p

    def get(self, artifact_id: str) -> bytes:
        return self.path_for(artifact_id).read_bytes()


class HarnessStore(SqliteActor):
    def __init__(self, path: str | Path, *, blob_dir: str | Path | None = None, take_lock: bool = True) -> None:
        self._lock_fd: int | None = None
        if take_lock and str(path) != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
            fd = os.open(f"{path}.owner.lock", os.O_CREAT | os.O_RDWR, 0o644)
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                os.close(fd)
                raise StoreLocked(f"{path} is owned by another live process") from None
            os.ftruncate(fd, 0)
            os.write(fd, str(os.getpid()).encode())
            self._lock_fd = fd
        super().__init__(path, init_sql=contract_text("harness.sql"), name="harness")
        base = Path(path).parent if str(path) != ":memory:" else Path(".")
        self.blobs = BlobStore(blob_dir or base / "blobs")

    def close(self) -> None:
        try:
            super().close()
        finally:
            if self._lock_fd is not None:
                fcntl.flock(self._lock_fd, fcntl.LOCK_UN)
                os.close(self._lock_fd)
                self._lock_fd = None
