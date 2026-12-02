# web-haiku: Kaya AI Grand Challenge (Track 01, Amber Computer) — public-web audit

Date: 2026-12-02. Read-only. Worker: web-haiku. No logins, no posts, no submissions.
Raw text: `raw/` — devpost_home/rules/details_dates/resources/updates/forum_topics.txt, x_*.txt (forum threads, usekaya draft/procurement/funnel), usekaya_*.txt, kaya_u_*.txt, nuget/mcpmarket/mcpbundles text, websearch_log.txt, probe_log.txt.
Pre-fetched `evidence/web/p_*.txt`: the key quoted lines (weights, rules, track text) are present in both those files and the live fetches; I did not run a full diff.

URL keys:
- H = https://kaya-ai-grand-challenge.devpost.com/ (Overview)
- R = https://kaya-ai-grand-challenge.devpost.com/rules
- D = https://kaya-ai-grand-challenge.devpost.com/details/dates
- RS = https://kaya-ai-grand-challenge.devpost.com/resources
- FT = https://kaya-ai-grand-challenge.devpost.com/forum_topics (Discussions)
- UK = https://usekaya.ai/products/amber ; UKD = https://usekaya.ai/drafts/amber-computer ; UKF = https://usekaya.ai/funnel/ambercomputer-book-a-demo-2 ; UKP = https://usekaya.ai/products/procurement ; UKO = https://usekaya.ai/products/ofci

## Q1. Mandatory submission requirements

| Question | Verbatim quote | URL |
|---|---|---|
| Repo must be PUBLIC / judge-accessible? | [Not publicly listed]. Only: "Code repository link, with a README explaining setup and how to run the agent" | H |
| Video hosting rules | [Not publicly listed]. Only: "Demo video of up to 5 minutes showing the agent solving a realistic example from start to finish" | H |
| Team size | "Teams of 2 to 4 members; solo submissions will not be accepted" | R |
| Cost per run wording | "Any AI model, framework or language is allowed, as long as you name the models and report cost per run" ; H: "Name the AI models used, with a rough cost and response time per run." | R ; H |
| Specialists original? | "All submissions must be original work created during the hackathon period" | R |
| Mock specialists allowed? | "You can build your own vertical agents, use mock ones, or model them on the Vertical Agents track." | H (Track 01) |
| Sample data allowed? | "Use public sources, or sample data you prepare yourselves, and explain how you got it." | H |
| Public data | "Public data is allowed and must be cited. Don't use confidential client data" | R |
| One challenge only? | "Each team picks any one challenge" ; "One entry per team, in one challenge" ; "Your team picks one challenge." | R ; R ; H |
| Ineligibility | "Round 1 submissions without a working repo and a demo video will be considered ineligible" | R |
| Fabrication | "A fabricated source, vendor, product or model number is heavily penalized" | R |
| IP | "IP terms for entries will be shared before launch" (not yet published) | R |
| Submit list, item 1 | "Your track and challenge (for Track 02, the problem your team chose), and your division (Student or Professional)" | H |
| Other submit items | "Pitch deck of 8 to 10 slides" ; "Names and affiliations (college or company) of all team members" | H |

"What Every Entry Must Do" (H), verbatim, all seven:
1. "Return structured output (for example JSON), not only free text, so another agent can use it"
2. "Be callable by another agent: run as an MCP server, so Amber can connect to it directly"
3. "Show its sources for every answer: the document, page, row, photo, recording or website it came from"
4. "Give a confidence score with each answer, and hand off to a human when it isn't sure instead of guessing"
5. "Never make things up. Invented vendors, products, model numbers or sources are heavily penalized"
6. "Be easy to run, with a README and simple setup steps"
7. "Name the AI models used, with a rough cost and response time per run"

Repo-visibility context (not a visibility rule): RS: "Round 1 (Build, 30 days): The Kaya team, together with Edition 1's winning teams, tries each agent on realistic examples for its challenge." R: "Round 1 submissions without a working repo and a demo video will be considered ineligible".

Other: D: "Sunday, December 6, 2026: Round 1 (Build) closes"; D Schedule: submissions "November 30 at 6:00am IST" to "December 06 at 11:45pm IST".

## Q2. Track 01 text and challenges 1.1–1.3 (verbatim, H)

Track 01 intro: "Your challenge: build Amber Computer, a general-purpose agent for construction. Think Devin, but for construction."

Track 01 extra rules: "Extra rules for this track (the agent takes actions, not just answers):
- Asks a human before anything that can’t be undone
- Logs every action it takes and every specialist it calls
- Keeps its own record of where each job stands, so it can pick up again after a restart"

**1.1 Amber Computer: any job, end to end**
- Input: "a job in plain English, such as “Chase every submittal more than a week late, update the log as vendors reply, and tell me which ones put the schedule at risk”, plus access to the project’s mailbox, files, schedule and tools."
- Output: "the job done: emails sent (with approval where needed), records updated, and a short report back, plus a log of every step."
- Good looks like: "an agent you could hand a new kind of job without rebuilding it. It works out the steps itself, asks before anything that can’t be undone, and shows where every decision came from."

**1.2 The conductor: orchestrating specialist agents**
- Input: "a big goal, such as “Get the 480 V switchgear package for Project Alpha ordered by 2027-03-15 within budget X”, and a set of specialist agents it can call (your own, mock ones, or Track 03 style agents), each described by what it takes in and what it returns."
- Output: "the plan, which specialist handled each step, how their outputs were checked and combined, and the final result."
- Good looks like: "the right work goes to the right specialist, disagreements between specialists are caught instead of passed on, and a person can follow how the final result was reached."

**1.3 Work that takes days, not minutes**
- Input: "a multi-step job and a stream of events over simulated days: replies arriving late, dates slipping, documents missing, tool calls failing, and the agent being stopped and restarted."
- Output: "the updated plan and the actions taken at each point, plus the agent’s saved state."
- Good looks like: "it recovers from setbacks on its own where it can, never does the same thing twice (two emails to the same vendor, two orders), picks up correctly after a restart, and leaves a trail a project manager can follow."

Track 02 has no 1.x numbering: "There is no fixed problem statement for this track." Its extra rules: "No tracking or recording of real people. Use synthetic voices, device IDs and driver IDs…".

## Q3. Judging criteria and weights

- **Weights ARE published, on the Resources page only (RS).** Table: Accuracy 40%, Customer value 30%, Trustworthiness 20%, Build quality 10%. Quote: "Build quality / 10% / Easy to run, cost and speed per run, code quality".
- H (Overview) names the four criteria with "What judges look for" text but **no percentages**. R (Rules) has no weights.
- FT (Discussions, real path /forum_topics): two threads only. "Addition of team mates" (one unanswered question) and "Request for resending discord invite". The second says "The Discord link on the Resources page has expired." A Devpost "Manager" replied: "The Discord invite link has been updated. Please check it out." The new link was not captured by my fetch. **No Q&A on repo visibility, mock data, scope or judging is publicly readable.**
- U (Updates): "Stay tuned for important announcements. Organizers will post them here and also send an email to registered participants." No clarifications.
- Discord (named on RS) was not joined; login-gated.
- RS, the only judging-behaviour line: "An agent that says \"not sure, check with a human\" scores better than one that confidently gives a wrong answer."

## Q4. Kaya's commercial "Amber" product

- **Amber / Amber Computer, public:**
  - UK: "Amber AI assistant for construction teams"; UKH: "Kaya deploys Amber, our AI agent who manages your procurement, tracks equipment, and coordinates last-mile deliveries".
  - UKD (sitemap-listed page, URL contains "drafts"; title "Amber Computer: AI Procurement Operator by Kaya AI"): "Amber Computer builds the RFP, coordinates RFIs, levels bids, and recommends the award. It starts from everything your team already knows. Nothing goes out without your approval." Button: "Get Early Access".
  - UKF (funnel, "Amber Computer · Early Access"): "Meet Amber Computer, Kaya’s AI operator for procurement." and "Level bids without touching vendor numbers. Amber fills gaps, flags outliers, and shows sources of every value."
  - UKP (procurement): "Kaya automates the repetitive work behind procurement, from sending RFPs and chasing responses to leveling bids" and "Amber works across your docs and conversations."
  - UK feature names: "Human-Level Conversation", "Anticipatory Coordination", "Full Project Context", "Invisible Integration", "Continuous Learning", "Multi-Lane Intelligence".
- **Integrations named:** none on any Amber page. UKO (OFCI product) says: "The platform connects to the tools and data sources that mission-critical projects already run on: Procore, Autodesk ACC, Trimble, SAP, PeopleSoft…". Attributed to OFCI, not Amber.
- **Public Amber API / SDK / MCP / developer docs / tool schema / confidence format: NONE FOUND.**
  - usekaya.ai sitemap (raw/probe_log.txt) lists no docs, API, developer or MCP pages.
  - Probed, all 404: /docs, /api, /developers, /mcp, /api-docs, /developer. docs./api./developers.usekaya.ai: no response.
  - robots.txt: "User-agent: *  Allow: /". No restriction on crawling.
  - WebSearch (standard), 3 queries — "Kaya AI Amber API", "usekaya MCP server", "Kaya AI Amber developer documentation" — returned no Kaya AI Amber API docs (raw/websearch_log.txt).
  - The only "Kaya MCP" hits are other products, verified by fetch: NuGet Kaya.McpServer = "MCP stdio server for invoking HTTP APIs, gRPC methods, and SignalR hubs through Kaya explorers" (.NET tool); mcpmarket "Kaya" = ".NET API, SignalR & gRPC Debugger & Tester"; mcpbundles "Kaya MCP" connect URL https://kaya.app/api/mcp (domain kaya.app, not usekaya.ai; sign-in required). I cannot confirm whether kaya.app is related to Kaya AI. Treat as NOT Kaya AI's Amber MCP.
  - Not fetched: app.usekaya.ai (login app; not entered).

## Q5. "Round 2"

- H: "The top 10 teams don't just pitch. In Round 2 they take their agents further, closer to how Amber works, and demo them live at the finale in Mumbai."
- RS: "Round 2 (Finals): The top 10 teams take their agents further, working closer to how Amber works. At the finale in Mumbai on December 17, each team demos its agent live before Kaya's CEO, Ojonimi Bako, and our panel of judges (to be announced). Finalists are judged on the same criteria, with extra weight on how much the agent improved during Round 2."
- RS: "Round 2: details are shared with the top 10 teams when they are announced"
- D: "December 12, 2026: Top 10 teams announced. Round 2 (Finals) starts" ; "December 17, 2026: Live finale in Mumbai…"
- No Round 2 rubric, Amber interface spec or data is published.

## Implications for our entry (ALL are MY inference, not organizer statements)

1. **Repo visibility is unresolved.** No page requires a public repo; the only stated item is "Code repository link". Judges run the agent on "realistic examples", and nothing says whether they need account access. Inference: either make the repo public or grant access to organizers before Dec 6, 11:45pm IST, and ask organizers in writing (Discord or email on RS) to confirm which applies. Our repo is private, so this is the top risk.
2. **Weights are 40/30/20/10 and still on RS.** Inference: Accuracy and Trustworthiness carry 60%, so evidence (sources, confidence, correct answers on realistic examples) matters more than polish. Build quality is 10%, but the per-run cost and speed figures are scored there.
3. **"One challenge" is ambiguous.** Track 01 lists 1.1, 1.2 and 1.3 under one track, and the sources say "challenge" without defining it. Inference: confirm with organizers whether a track or a numbered sub-item is the unit before we commit.
4. **Cost reporting.** The rule says "name the models and report cost per run". Inference: report cost per run for the full agent and for each model used, plus response time, so either reading is covered.
5. **Track 01 extra rules are testable.** Ask-before-irreversible, a log of every action and specialist call, and a persisted job record that survives restart. Inference: each needs a visible example in the 5-minute demo video.
6. **Mock specialists are explicitly allowed for Track 01** (and 1.2). Inference: label every mock as mock, and keep the citation and confidence rules that apply to all entries.
7. **No Amber API or MCP schema is public.** Inference: our MCP tool schema and confidence format have to be our own, documented in the README. Do not claim "Amber-compatible" or "Amber-tested" without a source.
8. **Integrations are named only for OFCI** (Procore, Autodesk ACC, Trimble, SAP, PeopleSoft). Inference: treat these as target systems to mock or cite, not as integrations we have.
9. **Amber Computer is a live Kaya product name, in early access.** Inference: our entry will be compared with Kaya's public "Amber Computer" pitch (RFP drafting, RFI coordination, bid leveling, award recommendation, human approval before sending). Scope our claims so they do not overlap or imply Kaya endorsement.
10. **Round 2 rewards improvement from Dec 12 to Dec 17.** Inference: keep a dated changelog of agent improvements during that window, since the rules give extra weight to measured improvement.

## Gaps / not verified
- Discord not joined (login-gated); new invite link not captured.
- No public video-hosting rule and no repo-visibility rule on any page checked.
- Devpost submission form and project gallery not fetched.
- app.usekaya.ai not fetched (login app).
- kaya.app (MCP bundle host) not investigated beyond the MCP listing.
