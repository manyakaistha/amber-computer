"""Deterministic crash points for chaos evals (T-01). Inert unless AMBER_CHAOS_KILL is set.

AMBER_CHAOS_KILL="<point>@<node_id>", point in {after_prepare, after_send}. The process SIGKILLs
itself at exactly that ledger window, which random external kills rarely hit.
"""
from __future__ import annotations

import os
import signal
import sys

# A hard kill leaves no chance for cleanup handlers. POSIX: SIGKILL (returncode -9). Windows has no
# SIGKILL; ``os.kill(pid, 9)`` there is TerminateProcess(handle, 9) (returncode 9), equally uncatchable.
HARD_KILL_RETURNCODE: int = 9 if sys.platform == "win32" else -signal.SIGKILL


def _windows_descendants(pid: int) -> list[int]:
    """Pids of every live descendant of ``pid`` (venv ``python.exe`` is a launcher that spawns the real interpreter)."""
    import ctypes
    from ctypes import wintypes

    class ProcessEntry(ctypes.Structure):
        _fields_ = [("dwSize", wintypes.DWORD), ("cntUsage", wintypes.DWORD), ("th32ProcessID", wintypes.DWORD),
                    ("th32DefaultHeapID", ctypes.c_size_t), ("th32ModuleID", wintypes.DWORD), ("cntThreads", wintypes.DWORD),
                    ("th32ParentProcessID", wintypes.DWORD), ("pcPriClassBase", ctypes.c_long), ("dwFlags", wintypes.DWORD),
                    ("szExeFile", ctypes.c_wchar * 260)]

    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    k32.CreateToolhelp32Snapshot.restype = wintypes.HANDLE
    snap = k32.CreateToolhelp32Snapshot(2, 0)  # TH32CS_SNAPPROCESS
    children: dict[int, list[int]] = {}
    try:
        entry = ProcessEntry()
        entry.dwSize = ctypes.sizeof(ProcessEntry)
        ok = k32.Process32FirstW(snap, ctypes.byref(entry))
        while ok:
            children.setdefault(entry.th32ParentProcessID, []).append(entry.th32ProcessID)
            ok = k32.Process32NextW(snap, ctypes.byref(entry))
    finally:
        k32.CloseHandle(snap)
    out, todo = [], [pid]
    while todo:
        for child in children.get(todo.pop(), []):
            if child != pid and child not in out:
                out.append(child)
                todo.append(child)
    return out


def hard_kill(pid: int) -> None:
    """Uncatchable kill: no handlers, no ``finally``, no atexit. On Windows the whole process tree dies."""
    if sys.platform != "win32":
        os.kill(pid, signal.SIGKILL)
        return
    descendants = _windows_descendants(pid)
    os.kill(pid, 9)  # TerminateProcess(handle, 9)
    for child in descendants:
        try:
            os.kill(child, 9)
        except OSError:
            pass  # already gone


def maybe_kill(point: str, node_id: str) -> None:
    spec = os.environ.get("AMBER_CHAOS_KILL")
    if spec and spec == f"{point}@{node_id}":
        hard_kill(os.getpid())
