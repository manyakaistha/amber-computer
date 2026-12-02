"""Find the parsed V-C fixture document persisted during a demo run."""
import hashlib
import json
from pathlib import Path
import sys

fixture = Path("fixtures/rendered/quote_VC_cobalt_scan.pdf")
source_id = "sha256:" + hashlib.sha256(fixture.read_bytes()).hexdigest()
found = []
for blob in sorted((Path(sys.argv[1]) / "blobs").glob("[0-9a-f][0-9a-f]/*")):
    try:
        data = json.loads(blob.read_bytes())
    except (UnicodeError, ValueError):
        continue
    if isinstance(data, dict) and data.get("artifact_id") == source_id and "extraction" in data:
        found.append({
            "source_artifact_id": source_id, "parsed_blob_id": "sha256:" + blob.name,
            "extraction": data["extraction"], "blocks": len(data.get("blocks", [])),
        })
print("V-C parsed document", json.dumps(found))
