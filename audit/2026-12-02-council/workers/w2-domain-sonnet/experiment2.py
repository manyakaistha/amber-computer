"""Follow-up probes: silent drops / sign loss / vacuous compliance. In-process only."""
import asyncio
from amber_specialist_common.sources import SourceSet
from mcp_bid_leveler.table_extractor import TableExtractor
from mcp_bid_leveler.drafts import ExtractRequest
from mcp_bid_leveler.extract import build_quote
from mcp_spec_compliance.requirements import ClauseRequirementsExtractor, build_requirements

def doc(blocks=None, tables=None, aid="sha256:" + "ab" * 32):
    return {"artifact_id": aid, "blocks": [{"block_id": f"b{i}", "text": t, "page": 1, "bbox": [0, 0, 1, 1], "kind": "paragraph"} for i, t in enumerate(blocks or [])],
            "tables": tables or [], "sheets": []}
def table(rows, cols=("Line", "Description", "Amount")):
    return {"table_id": "t1", "columns": list(cols), "rows": [{"row_index": i + 1, "page": 1, "bbox": [0, 0, 1, 1], "cells": dict(zip(cols, r))} for i, r in enumerate(rows)]}

async def quote(label, d):
    d["blocks"] = [{"block_id": "b0", "text": "Quotation Rev A. Lead time: 34-38 weeks ARO after approved submittals.", "page": 1, "bbox": [0,0,1,1], "kind": "paragraph"}]
    src = SourceSet([d]); req = ExtractRequest(vendor_id="V-T", package_id="PKG", scope_items=["freight_to_jobsite"], rev="A")
    try:
        res, meta = await build_quote(src, req, TableExtractor())
        li = [(x["line"], x["desc"], x["amount"]) for x in res["line_items"]]
        print(f"-- {label}\n   lines={li} line_sum={sum(x[2] for x in li)} printed_total={res['printed_total']['amount']}  warnings={[w['code'] for w in meta['warnings']]}")
    except Exception as e:
        print(f"-- {label}\n   RAISED {type(e).__name__}: {e}")

async def main():
    await quote("one line with cents, whole-dollar printed total (vendor rounded)", doc(tables=[table([
        ("1", "Switchgear lineup", "$1,000,000.00"), ("2", "Startup", "$4,500.25"), ("Total", "Total", "$1,004,500")])]))
    await quote("credit/discount line written as ($12,000)", doc(tables=[table([
        ("1", "Switchgear lineup", "$1,000,000"), ("2", "Early-pay discount", "($12,000)"), ("Total", "Total", "$988,000")])]))
    await quote("credit written as -$12,000", doc(tables=[table([
        ("1", "Switchgear lineup", "$1,000,000"), ("2", "Volume discount", "-$12,000"), ("Total", "Total", "$988,000")])]))
    await quote("all amounts whole (control)", doc(tables=[table([
        ("1", "Switchgear lineup", "$1,000,000"), ("2", "Startup", "$4,500"), ("Total", "Total", "$1,004,500")])]))
    for label, lines in {"unnumbered spec": ["Interrupting rating: not less than 100 kAIC at 480 V", "Bus ampacity: 5000 A minimum"]}.items():
        src = SourceSet([doc(blocks=["SECTION 26 23 00 LOW-VOLTAGE SWITCHGEAR Revision B", *lines])])
        result, meta, draft = await build_requirements(src, ClauseRequirementsExtractor())
        print(f"-- {label}: requirements={len(result['requirements'])} meta={meta}")
asyncio.run(main())
