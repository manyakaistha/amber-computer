"""Render action results from server records and keep claims out of model prose."""

import re

# Outcome language belongs to server-rendered records. Free-form sentences cannot
# reliably bind their subject to a particular ticket, PO, or external receipt.
_CLAIM = re.compile(
    r"\b(?:issu(?:ed|ance)|sent|shipped|dispatch(?:ed)?|approv(?:ed|al recorded)|"
    r"order(?:ed| placed)|deliver(?:ed|y complete)|done|finished|"
    r"complet(?:e[ds]?|ion)|succeed(?:ed|s)?|success(?:ful(?:ly)?)?|"
    r"submit(?:ted|s)|creat(?:ed|es)|drafted|recorded|resolved|executed|"
    r"processed|finalized|accepted|received|in place|went through|all set)\b"
    r"|(?:\border\b[^.!?]{0,20}\bplaced\b|\bplaced\b[^.!?]{0,20}\b(?:order|po)\b)",
    re.IGNORECASE,
)
_SENTENCES = re.compile(r"(?<=[.!?])\s+|\n+")


def guard_reply(reply):
    removed = 0

    def clean(text):
        nonlocal removed
        # Normalize markdown emphasis so a split word cannot evade the guard.
        kept = []
        for sentence in _SENTENCES.split(text):
            if _CLAIM.search(re.sub(r"[*_`~]", "", sentence)):
                removed += 1
            elif sentence.strip():
                kept.append(sentence.strip())
        return " ".join(kept)

    reply["text"] = clean(reply.get("text", reply.get("summary", "")))
    reply["spoken_summary"] = clean(reply.get("spoken_summary", ""))
    sections = []
    for section in reply["sections"]:
        heading = clean(section.get("heading", section.get("title", "")))
        body = clean(section.get("body", ""))
        bullets = list(filter(None, (clean(bullet) for bullet in section.get("bullets", []))))
        if heading or body or bullets:
            sections.append({**section, "heading": heading, "title": heading, "body": body, "bullets": bullets})
    reply["sections"] = sections
    reply["guard"] = {"removed": removed}
    if not reply["text"]:
        reply["text"] = "Here is the current review." if (
            reply.get("actions") or reply.get("action_ids") or sections
        ) else (
            "I can help review the current work."
        )
    reply["summary"] = reply["text"]


def outcome(kind="none", text="", receipt_ids=()):
    return {"kind": kind, "text": text, "receipt_ids": list(receipt_ids)}


def receipt_outcome(receipt):
    ids = [entry["receipt_id"] for entry in receipt.get("dispatch_receipts", [])] or [
        receipt.get("receipt_id", receipt["action_id"])
    ]
    if receipt["kind"] == "approve" and receipt.get("status") == "APPROVED":
        return outcome("approved", "Approval recorded.", ids)
    if receipt["kind"] == "answer_request" and receipt.get("status") == "EDITED":
        return outcome("answer_submitted", "Information submitted.", ids)
    if receipt["kind"] == "start_job" and receipt.get("created"):
        return outcome("job_started", "Job started.", ids)
    return outcome()


def snapshot_outcome(snapshot, page):
    # Require an explicitly focused job with an unambiguous current PO and
    # a committed ledger row tied to the approval that released the effect.
    if not page["job_id"] or page["request_id"]:
        return outcome()
    detail = snapshot["details"].get(page["job_id"], {})
    orders = detail.get("completion", {}).get("domain", {}).get("purchase_orders", [])
    if len(orders) == 1 and orders[0]["reached"] == "DRAFTED":
        draft = next((row for row in detail["recent_actions"] if (
            row["status"] == "COMMITTED" and row["mode"] == "DRAFT" and row["connector"] == "erp"
            and row["action"] == "create_po_draft"
            and (row["external_ref"] or (row.get("response") or {}).get("po_number")) == orders[0]["po_number"]
            and row["receipt_id"]
        )), None)
        if draft:
            return outcome("draft_created", "Purchase order draft created.", [draft["receipt_id"]])
    return outcome()
