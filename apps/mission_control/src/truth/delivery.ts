// Pure derivation of the delivery-risk fact shown in Overview. Field paths mirror the persisted
// `decide.recommend` output (packages/amber_harness/src/amber_harness/outbound.py: Recommend._dates, lines ~575-595)
// and the upstream `schedule_risk:<vendor>` output (ForecastQuote.run, lines ~413-436). Never infers schedule
// compliance from the mere presence of a recommendation.

export type DeliveryState = "pending" | "unavailable" | "on_time" | "late" | "check_passed_no_date";

export interface DeliveryFact {
  state: DeliveryState;
  p80: string | null;
  need: string | null;
  /** e.g. "forecast at planned award 2027-01-11"; null when no basis is recorded. */
  basis: string | null;
  /** Why the state is unavailable, or what the on-time claim rests on when no date is recorded. */
  note: string | null;
  /** Sensitivity at the order-by date, when the backend reported one. */
  orderBy: { award_date: string; p80: string; late: boolean } | null;
}

type Verdict = { vendor_id?: string; eligible?: boolean; reasons?: string[] };
type Sensitivity = { award_date?: string; p80?: string; late_vs_need?: boolean; p80_at_planned_award?: string | null };
export type RecommendOutput = {
  recommended_vendor?: string | null;
  recommended_total_usd?: number | null;
  recommended_price_usd?: number | null;
  owner_adders_usd?: number | null;
  verdicts?: Verdict[];
  dates?: {
    need_date?: string | null; planned_award_date?: string | null; forecast_basis?: string | null;
    order_by_sensitivity?: Record<string, Sensitivity>;
  };
};
/** Output of the `schedule_risk:<vendor>` node. */
export type ScheduleOutput = { schedule?: { dates?: { P80?: string } }; need_date?: string; award_date?: string };

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v);

export function deliveryFact(output: RecommendOutput | null | undefined, schedule?: ScheduleOutput | null): DeliveryFact {
  const base = { p80: null, need: null, basis: null, note: null, orderBy: null };
  if (!output) return { state: "pending", ...base };
  const vendor = output.recommended_vendor;
  if (!vendor) return { state: "unavailable", ...base, note: "No eligible vendor, so no delivery forecast applies." };
  const dates = output.dates ?? {};
  const need = isDate(dates.need_date) ? dates.need_date : isDate(schedule?.need_date) ? schedule.need_date : null;
  const sens = dates.order_by_sensitivity?.[vendor];
  const orderBy = sens && isDate(sens.p80) && isDate(sens.award_date)
    ? { award_date: sens.award_date, p80: sens.p80, late: Boolean(sens.late_vs_need) } : null;

  let p80: string | null = null;
  let basis: string | null = null;
  if (isDate(sens?.p80_at_planned_award)) {
    p80 = sens.p80_at_planned_award;
    basis = dates.forecast_basis === "planned_award_date" && dates.planned_award_date
      ? `forecast at planned award ${dates.planned_award_date}` : `forecast basis ${dates.forecast_basis ?? "not recorded"}`;
  } else if (isDate(schedule?.schedule?.dates?.P80)) {
    p80 = schedule.schedule.dates.P80;
    basis = schedule.award_date ? `forecast at planned award ${schedule.award_date}` : null;
  }
  if (p80 && need) return { state: p80 > need ? "late" : "on_time", p80, need, basis, note: null, orderBy };

  // No P80 date reachable: fall back to the award rule's own persisted verdict for this vendor.
  const verdict = output.verdicts?.find((v) => v.vendor_id === vendor);
  const late = verdict?.reasons?.find((r) => r.startsWith("p80_late:"));
  if (late) {
    const m = /^p80_late:(\d{4}-\d{2}-\d{2})>(\d{4}-\d{2}-\d{2})/.exec(late);
    if (m) return { state: "late", p80: m[1], need: m[2], basis, note: null, orderBy };
  }
  if (verdict?.eligible === true && verdict.reasons?.length === 0) {
    // Not an on-time claim (D01): the award rule saw a schedule and raised no p80_late reason, but no date is recorded.
    return { state: "check_passed_no_date", p80: null, need, basis, note: "The award rule recorded no late-delivery reason; the forecast date itself is not in this output.", orderBy };
  }
  return { state: "unavailable", p80, need, basis, note: "No P80 forecast recorded for this vendor.", orderBy };
}
