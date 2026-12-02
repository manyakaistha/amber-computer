"""What does the shipped offline planner do with the official challenge example sentences? (router=None)"""
import asyncio, json
from amber_harness.planner.goals import parse_goal
from amber_harness.templates import TemplateError, compile_template, load_templates

T = load_templates("config/templates")
GOALS = {
    "1.1-example": "Chase every submittal more than a week late, update the log as vendors reply, and tell me which ones put the schedule at risk",
    "1.2-example": "Get the 480 V switchgear package for Project Alpha ordered by 2027-03-15 within budget $1,450,000",
    "rfi": "Send V-B a clarification asking them to confirm a 100 kAIC rated replacement for their 65 kAIC breaker",
    "slip": "V-A says the switchgear ships three weeks late. Tell me which schedule activities slip and draft a schedule update.",
    "risk": "Which electrical packages are at risk of missing their required-on-site date?",
}
async def main():
    for k, g in GOALS.items():
        gs, _ = await parse_goal(g, {}, T, None)
        t = T.get(gs["job_type"])
        if t is None:
            out = "NO TEMPLATE -> no plan (unresolved job_type)"
        else:
            try:
                p = compile_template(t, gs); out = f"plan nodes={len(p['nodes'])}"
            except TemplateError as e:
                out = f"TemplateError missing={e.missing} -> no plan"
        print(f"{k}: job_type={gs['job_type']} | {out}")
asyncio.run(main())
