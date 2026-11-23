"""Deterministic technical-parameter reading: ``Label: value`` lines, xlsx label/value rows and a few numeric patterns.

Used by the bid-leveler's TableExtractor (vendor statements) and the compliance server's regex ParamMapper.
Every hit carries the unit it was read from, so the caller can build a verified citation. The LLM path (Claude
mapper) is a different implementation of the same ``TechHit`` output.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from amber_specialist_common.sources import SourceSet, Unit, norm_ws

BLANKET = "blanket_compliance_statement"

LABELS: dict[str, re.Pattern[str]] = {
    "standard": re.compile(r"^(?:standard|listing|listed to|applicable standard)s?$", re.I),
    "interrupting_rating_kA_480V": re.compile(
        r"^(?:(?:bus |breaker )?interrupting (?:rating|capacity)|aic(?: rating)?|short[- ]circuit (?:current )?rating"
        r"|interrupting rating(?: @ ?480 ?v)?)$", re.I),
    "main_bus_ampacity_A": re.compile(r"^(?:main bus(?: ampacity| rating| amps?)?|bus (?:ampacity|rating))$", re.I),
    "bus_material": re.compile(r"^(?:bus (?:material|bar|conductor)|bus bracing material)$", re.I),
    "breaker_type": re.compile(r"^(?:breaker type|breakers?|circuit breakers?)$", re.I),
    "arc_flash_mitigation": re.compile(r"^(?:arc[- ]flash(?: mitigation)?|arc[- ]energy reduction)$", re.I),
    "seismic_certification": re.compile(r"^seismic(?: certification| qualification| rating)?$", re.I),
    "factory_witness_test": re.compile(r"^(?:factory )?witness(?: test(?:ing)?)?$", re.I),
    "finish": re.compile(r"^(?:finish|paint|paint finish|enclosure finish)$", re.I),
    "warranty_months": re.compile(r"^warranty(?: period| term)?$", re.I),
}
NUMERIC = {"interrupting_rating_kA_480V", "main_bus_ampacity_A", "warranty_months"}

_LINE_LABEL = re.compile(r"^\s*(?:[\d.]+\s+)?(?P<label>[A-Za-z][A-Za-z /&@-]{2,40}?)\s*:\s*(?P<value>\S.*?)\s*$")
_EXCL = re.compile(r"not included|exclud|by others|additional cost|n/a", re.I)
_KAIC = re.compile(r"(\d+(?:\.\d+)?)\s*kAIC", re.I)
_KA_INT = re.compile(r"(?:interrupting|AIC|short[- ]circuit)[^.;\n]{0,40}?(\d+(?:\.\d+)?)\s*kA|(\d+(?:\.\d+)?)\s*kA\s+(?:interrupting|AIC|short[- ]circuit)", re.I)
_BUS_AMP = re.compile(r"(\d{3,5})\s*A(?:mps?)?\b[^.;\n]{0,20}\bbus\b|\bbus\b[^.;\n:]{0,25}?(\d{3,5})\s*A\b", re.I)
_BUS_MAT = re.compile(r"\b(copper|aluminum|aluminium)\s+bus\b|\bbus\b[^.;\n]{0,20}\b(copper|aluminum|aluminium)\b", re.I)
_WITNESS_COST = re.compile(r"witness[^.;\n]{0,40}\b(available at additional cost|at additional cost|optional)\b", re.I)
_SEISMIC = re.compile(r"IBC[ -]certified,?\s*Sds\s*=\s*[\d.]+", re.I)
_BLANKET = re.compile(
    r"(?:fully\s+)?(?:(?:in\s+)?compl\w+|conform\w*|as\s+per|per|in\s+accordance\s+with)\s+(?:with\s+)?(?:the\s+)?"
    r"(?:project\s+)?(?:plans?\s*(?:and|&)\s*)?spec(?:s|ification|ifications)?\b", re.I)


@dataclass(frozen=True)
class TechHit:
    param: str
    value: Any
    uid: str
    quote: str
    col: str | None = None


def norm_value(v: Any) -> str:
    if isinstance(v, bool):
        return str(v).lower()
    if isinstance(v, (int, float)):
        return str(float(v)).rstrip("0").rstrip(".")
    return " ".join(re.findall(r"[a-z0-9.]+", str(v).lower().replace("-", " ")))


def _num(m: re.Match[str] | None) -> float | int | None:
    if not m:
        return None
    g = next(x for x in m.groups() if x)
    f = float(g.replace(",", ""))
    return int(f) if f == int(f) else f


def param_for_label(label: str) -> str | None:
    lab = norm_ws(label)
    return next((p for p, rx in LABELS.items() if rx.match(lab)), None)


def interpret(param: str, value_text: str) -> tuple[Any, str] | None:
    """Typed value + the exact substring to cite, for a ``Label: value`` hit."""
    v = value_text.strip().rstrip(".").strip()
    if not v or _EXCL.search(v):
        return None
    if param == "interrupting_rating_kA_480V":
        m = re.search(r"(\d+(?:\.\d+)?)\s*k\s*A", v, re.I)
        return (_num(m), m.group(0)) if m else None
    if param == "main_bus_ampacity_A":
        m = re.search(r"(\d[\d,]*)\s*A(?:mps?)?\b", v, re.I)
        return (int(m.group(1).replace(",", "")), m.group(0)) if m else None
    if param == "warranty_months":
        m = re.search(r"(\d+)\s*(months?|yrs?|years?)", v, re.I)
        if not m:
            return None
        n = int(m.group(1))
        return (n * 12 if m.group(2).lower().startswith(("y",)) else n, m.group(0))
    if param == "bus_material":
        m = re.search(r"\b(copper|aluminum|aluminium)\b", v, re.I)
        return (m.group(1).lower(), m.group(0)) if m else None
    return v, v


def _pattern_hits(text: str) -> list[tuple[str, Any, str]]:
    out: list[tuple[str, Any, str]] = []
    for m in _KAIC.finditer(text):
        out.append(("interrupting_rating_kA_480V", _num(m), m.group(0)))
    if not _KAIC.search(text):
        for m in _KA_INT.finditer(text):
            out.append(("interrupting_rating_kA_480V", _num(m), m.group(0)))
    for m in _BUS_AMP.finditer(text):
        out.append(("main_bus_ampacity_A", _num(m), m.group(0)))
    for m in _BUS_MAT.finditer(text):
        out.append(("bus_material", next(g for g in m.groups() if g).lower().replace("aluminium", "aluminum"), m.group(0)))
    for m in _WITNESS_COST.finditer(text):
        out.append(("factory_witness_test", "available at additional cost", m.group(0)))
    for m in _SEISMIC.finditer(text):
        out.append(("seismic_certification", m.group(0), m.group(0)))
    for m in _BLANKET.finditer(text):
        out.append((BLANKET, m.group(0), m.group(0)))
    return out


def tech_hits(src: SourceSet) -> list[TechHit]:
    """Every parameter reading found in the sources (deduplicated per unit/param/value)."""
    hits: list[TechHit] = []
    seen: set[tuple[str, str, str]] = set()

    def add(p: str, v: Any, u: Unit, quote: str, col: str | None = None) -> None:
        k = (p, norm_value(v), u.uid)
        if k not in seen and v is not None:
            seen.add(k)
            hits.append(TechHit(p, v, u.uid, quote, col))

    for u in src.units:
        if u.kind == "block":
            for line in u.text.splitlines() or [u.text]:
                m = _LINE_LABEL.match(line)
                if m and (p := param_for_label(m["label"])):
                    got = interpret(p, m["value"])
                    if got:
                        add(p, got[0], u, got[1])
                for p, v, q in _pattern_hits(line):
                    add(p, v, u, q)
        elif u.kind == "row":
            for col, txt in u.cells.items():
                for p, v, q in _pattern_hits(txt):
                    add(p, v, u, q, col)
        else:
            for p, v, q in _pattern_hits(u.text):
                add(p, v, u, q)
    # xlsx label/value rows: "Interrupting rating | 65kAIC @ 480V frames" -> cite the VALUE cell
    for di in range(len(src.docs)):
        for sheet, rows in src.sheet_rows(di).items():
            for rownum, cols in rows.items():
                ordered = [cols[c] for c in sorted(cols)]
                if len(ordered) >= 2 and (p := param_for_label(ordered[0].text)):
                    got = interpret(p, ordered[1].text)
                    if got:
                        add(p, got[0], ordered[1], got[1])
    return hits


def merge_hits(hits: list[TechHit], src: SourceSet) -> dict[str, dict[str, Any]]:
    """Group hits by parameter -> ``{value, citation_ids, conflict}`` (all cited values kept; never resolved).

    More than one distinct concrete value -> ``value`` is the list of distinct values (document order),
    ``conflict=True`` (EVIDENCE_CONFLICT downstream, E-29). A blanket claim is stored under
    ``blanket_compliance_statement`` and never counts as a concrete value.
    """
    groups: dict[str, dict[str, list]] = {}
    for h in hits:
        cid = src.cite(h.uid, h.quote, h.col)
        if cid is None:
            continue  # unverifiable evidence is dropped, never reported
        g = groups.setdefault(h.param, {})
        slot = g.setdefault(norm_value(h.value), [h.value, []])
        if cid not in slot[1]:
            slot[1].append(cid)
    out: dict[str, dict[str, Any]] = {}
    for p, g in groups.items():
        vals = [slot[0] for slot in g.values()]
        cids = [c for slot in g.values() for c in slot[1]]
        if p == BLANKET:
            out[p] = {"value": vals[0], "citation_ids": cids}
        elif len(vals) == 1:
            out[p] = {"value": vals[0], "citation_ids": cids, "conflict": False}
        else:
            out[p] = {"value": vals, "citation_ids": cids, "conflict": True}
    return out
