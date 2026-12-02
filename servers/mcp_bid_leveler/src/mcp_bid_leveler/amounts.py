"""Signed, cents-exact money parsing for quote figures (R-14b). Pure Python; the model never emits a number.

``specialist_common.money.parse_money`` is whole-dollar and unsigned: it refuses cents and reads ``($12,000)`` as a
charge. Quote extraction needs the exact figure, so this parses to ``Decimal`` first and only then maps to the contract's
integer-USD ``Money``: credits stay negative, and a figure with cents is rounded half away from zero to whole dollars and
REPORTED (``AmountNote``) so the harness can flag it; it is never rounded silently.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

# optional opening "(" / "-" / minus sign, "$", optional "-" after the "$", digits with commas, optional cents, optional ")"
_AMOUNT = re.compile(r"(?P<open>\(|-|−|–)?\s*\$?\s*(?P<neg2>-|−)?\s*(?P<whole>\d[\d,]*)(?:\.(?P<frac>\d+))?\s*(?P<close>\))?")


def parse_amount(v: Any) -> Decimal | None:
    """``$1,294,350.50`` -> Decimal; ``($12,000)`` / ``-$12,000`` / ``$-12,000`` -> negative; no figure -> ``None``."""
    if isinstance(v, bool) or v is None:
        return None
    if isinstance(v, int):
        return Decimal(v)
    if isinstance(v, float):
        return Decimal(str(v))
    m = _AMOUNT.search(str(v))
    if not m:
        return None
    amount = Decimal(m["whole"].replace(",", "") + ("." + m["frac"] if m["frac"] else ""))
    negative = bool(m["neg2"]) or m["open"] in ("-", "−", "–") or (m["open"] == "(" and m["close"] == ")")
    return -amount if negative else amount


@dataclass(frozen=True)
class AmountNote:
    kind: str           # "CENTS" | "CREDIT"
    text: str           # the cited text the figure came from
    exact: str          # the exact decimal, e.g. "1294350.50" / "-12000"
    whole_usd: int      # what the integer-USD contract carries


def to_whole_usd(v: Any) -> tuple[int, AmountNote | None] | None:
    d = parse_amount(v)
    if d is None:
        return None
    whole = int(d.quantize(Decimal(1), rounding=ROUND_HALF_UP))   # ROUND_HALF_UP is away from zero for negatives too
    text = str(v).strip()
    if d != whole:
        return whole, AmountNote("CENTS", text, format(d, "f"), whole)
    if d < 0:
        return whole, AmountNote("CREDIT", text, format(d, "f"), whole)
    return whole, None
