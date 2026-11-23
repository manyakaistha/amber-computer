"""Resolve ``sha256:`` refs through the frozen BlobStore, mapping failures to typed tool errors."""
from __future__ import annotations

import json
from typing import Any

from amber_connectors_sdk.blobs import BlobIntegrityError, BlobStore
from amber_connectors_sdk.tools import ToolFailure
from amber_schemas.validate import _def_validator
from jsonschema.exceptions import ValidationError


def get_json(store: BlobStore, ref: str, what: str = "blob") -> Any:
    try:
        raw = store.get(ref)
    except FileNotFoundError:
        raise ToolFailure("NOT_FOUND", f"{what} {ref} is not in the blob store") from None
    except (ValueError, BlobIntegrityError) as e:
        raise ToolFailure("INVALID_INPUT", f"{what} {ref}: {e}") from None
    try:
        return json.loads(raw)
    except ValueError as e:
        raise ToolFailure("INVALID_INPUT", f"{what} {ref} is not JSON: {e}") from None


def put_json(store: BlobStore, obj: Any) -> str:
    """Canonical, deterministic bytes (sorted keys); returns the ``sha256:`` ref."""
    data = json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()
    return store.put_bytes(data)[0]


def load_parsed_document(store: BlobStore, ref: str) -> dict[str, Any]:
    doc = get_json(store, ref, "parsed document")
    try:
        _def_validator("ParsedDocument").validate(doc)
    except ValidationError as e:
        raise ToolFailure("INVALID_INPUT", f"{ref} is not a ParsedDocument: {e.message}") from None
    return doc
