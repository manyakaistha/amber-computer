// Pure-logic check of the D01 delivery fact. Run: node apps/mission_control/scripts/delivery_check.mjs (Node >= 22.18 type stripping).
import assert from "node:assert/strict";
import { deliveryFact } from "../src/truth/delivery.ts";
// Shape per evals/test_r1_dates_award.py:216-217 and outbound.py:590-595
const dates = (sens) => ({ need_date: "2027-03-15", planned_award_date: "2027-01-11", forecast_basis: "planned_award_date", order_by_sensitivity: sens });
const rec = (p80, sens = { "V-B": { award_date: "2027-03-01", p80: "2027-03-20", late_vs_need: true, p80_at_planned_award: p80 } }, verdict = { vendor_id: "V-B", eligible: true, reasons: [] }) =>
  ({ recommended_vendor: "V-B", verdicts: [verdict], dates: dates(sens) });
const show = (n, f) => { console.log(n.padEnd(34), JSON.stringify(f)); return f; };
let f = show("on_time", deliveryFact(rec("2027-03-02")));
assert.equal(f.state, "on_time"); assert.equal(f.basis, "forecast at planned award 2027-01-11"); assert.equal(f.orderBy.late, true);
f = show("late", deliveryFact(rec("2027-03-30"))); assert.equal(f.state, "late");
f = show("pending (no output)", deliveryFact(null)); assert.equal(f.state, "pending");
f = show("unavailable (no p80, verdict silent)", deliveryFact({ recommended_vendor: "V-B", verdicts: [], dates: dates({}) })); assert.equal(f.state, "unavailable");
f = show("unavailable (no vendor)", deliveryFact({ recommended_vendor: null, dates: dates({}) })); assert.equal(f.state, "unavailable");
f = show("schedule_risk fallback on_time", deliveryFact(rec(null, {}), { schedule: { dates: { P80: "2027-03-01" } }, need_date: "2027-03-15", award_date: "2027-01-11" })); assert.equal(f.state, "on_time"); assert.equal(f.p80, "2027-03-01");
f = show("verdict p80_late fallback", deliveryFact(rec(null, {}, { vendor_id: "V-B", eligible: false, reasons: ["p80_late:2027-04-01>2027-03-15"] }))); assert.equal(f.state, "late"); assert.equal(f.p80, "2027-04-01");
f = show("verdict eligible, no date", deliveryFact(rec(null, {}))); assert.equal(f.state, "check_passed_no_date"); assert.equal(f.p80, null);
f = show("vendor w/o verdict, no p80", deliveryFact(rec(null, {}, { vendor_id: "X", eligible: true, reasons: [] }))); assert.equal(f.state, "unavailable");
console.log("ALL OK");
