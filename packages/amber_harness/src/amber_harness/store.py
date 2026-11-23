"""harness.db: the single-owner store (one ``SqliteActor`` thread + an OS-level owner lock).

Only one process may own a harness.db (``amberd`` is the only writer, blueprint 4). The owner
lock is an ``flock`` on ``<db>.owner.lock``; the kernel drops it when the owner dies (including
``kill -9``), so a restarted process can always take over immediately.
"""
from __future__ import annotations

import fcntl
import os
from pathlib import Path

from amber_connectors_sdk.blobs import BlobStore
from amber_connectors_sdk.sqlite_actor import SqliteActor
from amber_schemas.validate import contract_text


class StoreLocked(RuntimeError):
    pass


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
