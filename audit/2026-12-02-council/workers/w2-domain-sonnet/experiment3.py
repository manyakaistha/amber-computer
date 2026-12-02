"""Date probes: lead-time bases the forecaster accepts; effect of award date on P80 (order-by vs planned award)."""
import datetime as dt
from mcp_schedule_risk.server import _check_lead
from mcp_schedule_risk import montecarlo
from mcp_schedule_risk.model import load_model
from amber_connectors_sdk.blobs import BlobStore
import tempfile
from amber_connectors_sdk.tools import ToolFailure

for lead in [{"basis": "UNSTATED", "lo_weeks": 40, "hi_weeks": 40}, {"basis": "ARO", "lo_weeks": 40, "hi_weeks": 40},
             {"basis": "FIXED_SHIP_DATE", "ship_date": "2027-10-15"},
             {"basis": "ARO_AFTER_APPROVED_SUBMITTALS", "lo_weeks": 34, "hi_weeks": 38}]:
    try: _check_lead(lead); print("accepted", lead["basis"])
    except ToolFailure as e: print("REJECTED", lead["basis"], "->", getattr(e, "code", None), str(e)[:90])

m = load_model(None, fixture=None, blobs=BlobStore(tempfile.mkdtemp()))
need = dt.date(2027, 12, 1)
leads = {"V-A": {"basis": "ARO_AFTER_APPROVED_SUBMITTALS", "lo_weeks": 34, "hi_weeks": 38},
         "V-B": {"basis": "ARO_AFTER_APPROVED_SUBMITTALS", "lo_weeks": 28, "hi_weeks": 32},
         "V-C": {"basis": "FIXED_SHIP_DATE_CONDITIONAL", "ship_date": "2027-10-15", "approval_deadline": "2027-03-05"}}
for award in (dt.date(2027, 1, 11), dt.date(2027, 3, 15), dt.date(2027, 5, 1)):
    for v, lead in leads.items():
        r = montecarlo.forecast(m, v, lead, award=award, need=need)
        print(award, v, "P80", r["dates"]["P80"], "P(on time)", r["p_on_time"], "float@P80", r["float_at_p80_days"], "mitigations" in r)
# infeasible-for-all case: need date 2027-06-01
for v, lead in leads.items():
    r = montecarlo.forecast(m, v, lead, award=dt.date(2027, 1, 11), need=dt.date(2027, 6, 1))
    print("need 2027-06-01", v, "P80", r["dates"]["P80"], "float", r["float_at_p80_days"], [x["action"][:30] for x in r.get("mitigations", [])])
