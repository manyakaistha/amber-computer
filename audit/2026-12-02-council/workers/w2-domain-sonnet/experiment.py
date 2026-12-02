"""In-process probes of the deterministic extractors (no servers, no network). Run: uv run --all-packages python experiment.py"""
import asyncio, json
from amber_specialist_common.money import parse_money
from amber_specialist_common.sources import SourceSet
from mcp_bid_leveler.table_extractor import TableExtractor, TEXT_LINE, TOTAL_LINE
from mcp_bid_leveler.drafts import ExtractRequest
from mcp_bid_leveler.lead_time import parse_lead_time
from mcp_spec_compliance.requirements import ClauseRequirementsExtractor

print("== 1. parse_money")
for v in ["$1,234,567.89", "$1,234,567.00", "$1,234,567", "USD 1.2M", "1.2M", "$1.2 million", "USD 1,234,567", "$ 1 234 567", "1.234.567,89 EUR",
          "$0 - included", "($12,000)", "-$12,000", "TBD", "$1,234,567 +/- 5%", "$1,2OO,000", 1234567.89]:
    print(f"  {v!r:28} -> {parse_money(v)!r}")

print("== 2. TEXT_LINE / TOTAL_LINE on money text lines")
for s in ["1 Main section $286,400", "1 Main section $286,400.50", "2 Tie section USD 214,300", "3 Dist sections $1.2M",
          "Total $1,234,567", "Total $1,234,567.89", "Total: USD 1,234,567", "Total USD 1.2M", "Quote total $1,128,400 USD"]:
    print(f"  {s!r:40} line={bool(TEXT_LINE.match(s)) and TEXT_LINE.match(s).groups()}  total={bool(TOTAL_LINE.search(s)) and TOTAL_LINE.search(s).groups()}")

def doc(blocks=None, tables=None, aid="sha256:" + "ab" * 32):
    return {"artifact_id": aid, "blocks": [{"block_id": f"b{i}", "text": t, "page": 1, "bbox": [0, 0, 1, 1], "kind": "paragraph"} for i, t in enumerate(blocks or [])],
            "tables": tables or [], "sheets": []}

def table(rows, cols=("Line", "Description", "Amount")):
    return {"table_id": "t1", "columns": list(cols), "rows": [{"row_index": i + 1, "page": 1, "bbox": [0, 0, 1, 1], "cells": dict(zip(cols, r))} for i, r in enumerate(rows)]}

async def run_quote(label, d, scope_items=("freight_to_jobsite", "startup_field_service")):
    src = SourceSet([d])
    out = await TableExtractor().extract(src, ExtractRequest(vendor_id="V-T", package_id="PKG", scope_items=list(scope_items), rev="A"))
    print(f"-- {label}")
    print("   lines:", [(l.line, l.desc, l.amount) for l in out.lines], "| total:", out.printed_total[0] if out.printed_total else None)
    print("   scope:", {k: (v.status, v.amount) for k, v in out.scope.items()})
    print("   lead:", out.lead_time and (out.lead_time.basis, out.lead_time.lo_weeks, out.lead_time.hi_weeks))

async def main():
    print("== 3. quote table with cents / 'USD 1.2M' amounts")
    await run_quote("cents in table", doc(tables=[table([("1", "Switchgear lineup", "$1,234,567.89"), ("2", "Startup", "$10,000.00"), ("Total", "Total", "$1,244,567.89")])]))
    await run_quote("USD 1.2M style", doc(tables=[table([("1", "Switchgear lineup", "USD 1.2M"), ("2", "Startup", "$10,000"), ("Total", "Total", "USD 1.21M")])]))
    await run_quote("whole-dollar baseline", doc(tables=[table([("1", "Switchgear lineup", "$1,234,567"), ("2", "Startup", "$10,000"), ("Total", "Total", "$1,244,567")])]))
    print("== 4. line-item exclusion: price table says Freight $0, footnote excludes it; and 'freight priced as separate line'")
    await run_quote("freight line $0 + exclusion footnote", doc(blocks=["Notes: Freight to jobsite by others."],
        tables=[table([("1", "Switchgear lineup", "$1,000,000"), ("2", "Freight to jobsite", "$0"), ("Total", "Total", "$1,000,000")])]))
    await run_quote("freight excluded only in a table cell of its own line (desc says 'EXCLUDED')", doc(
        tables=[table([("1", "Switchgear lineup", "$1,000,000"), ("2", "Freight to jobsite - EXCLUDED", "$0"), ("Total", "Total", "$1,000,000")])]))
    await run_quote("alternate/adder: 'Alternate 1: add $50,000 for aluminum bus' + 'optional start-up'", doc(
        blocks=["Alternate 1: add $50,000 for aluminum bus.", "Optional startup and commissioning at additional cost."],
        tables=[table([("1", "Switchgear lineup", "$1,000,000"), ("Total", "Total", "$1,000,000")])]))
    await run_quote("escalation + tax + validity text only", doc(
        blocks=["Prices subject to copper escalation per clause 15. Sales tax not included. Quote valid 30 days. Payment net 30."],
        tables=[table([("1", "Switchgear lineup", "$1,000,000"), ("Total", "Total", "$1,000,000")])]))
    print("== 5. lead-time grammar")
    for s in ["34-38 weeks ARO after approved submittals", "28 to 32 wks after approved submittals", "Lead time: 40 weeks", "Ship 10/15/2027 provided approved submittals returned by 03/05/2027",
              "Ships 2027-10-15", "approx. 9 months ARO", "Delivery 12-14 months", "Lead time 260 days ARO"]:
        print(f"  {s!r:70} -> {parse_lead_time(s)}")
    print("== 6. spec clause extractor")
    for label, lines in {
        "expected numbering": ["1.5.A Interrupting rating: not less than 100 kAIC at 480 V [R-02]", "1.8.A Warranty: 24 months [R-10]"],
        "no numbering": ["Interrupting rating: not less than 100 kAIC at 480 V", "Warranty: 24 months"],
        "paren numbering 2.1(a)": ["2.1(a) Interrupting rating: 100 kAIC at 480 V"],
        "section-style 'A.' bullet": ["A. Bus ampacity: 5000 A minimum", "B. Bus material: copper"],
        "single-level '1.' numbering": ["1. Bus ampacity: 5000 A minimum"],
        "prose sentence": ["The switchgear shall have a short-circuit rating of at least 100 kA at 480 volts."],
        "three-level w/o label": ["2.3.1 Switchgear shall comply with UL 1558."],
    }.items():
        src = SourceSet([doc(blocks=["SECTION 26 23 00 LOW-VOLTAGE SWITCHGEAR Revision B", *lines])])
        r = await ClauseRequirementsExtractor().extract(src)
        print(f"  {label:28} reqs={[(q.req_id, q.param, q.op, q.value, q.critical) for q in r.requirements]} unmapped={r.unmapped}")
asyncio.run(main())
