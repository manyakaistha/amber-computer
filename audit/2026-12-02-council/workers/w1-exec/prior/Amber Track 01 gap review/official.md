# Official Amber context and competition requirements

## What is Amber and where does it come from?

### Takeaway
Amber is Kaya AI’s existing commercial construction knowledge-worker product, not the team’s newly created model or an open-source framework supplied by this contest. Our Amber Computer is the team’s implementation of the Track 01 generalist challenge and should be described separately.

### Cited Findings
- Kaya’s product site presents Amber as a plain-language assistant with project context spanning submittals through deliveries, proactive coordination, integration into existing work, and learning of vendor patterns. It describes procurement, supply chain and last-mile work as Amber’s domains and says Kaya is operational for mission-critical owners, GCs and supply-chain partners. These are vendor claims, not independently tested capabilities. [Amber product](https://usekaya.ai/products/amber)
- Kaya’s own December 11, 2025 press release names Mukesh Jain as incoming CTO leading Amber’s development. It describes construction-domain understanding of drawings, specs, RFIs, submittals, quotes, schedules and equipment data unified in a project graph. CEO/cofounder Ojonimi Bako describes Amber coordinating documents, vendors and workflows. The release distinguishes the Mission-Critical Procurement (MCP) Planner, a proprietary small-model product. Here “MCP Planner” means Mission-Critical Procurement, which must not be confused with Model Context Protocol. [Kaya-authored release](https://www.prnewswire.com/news-releases/amazons-rufus-architect-leaves-to-build-ai-for-a-trillion-dollar-industry-construction-302638460.html)
- Current Kaya leadership page names Ojonimi Bako, Nick Selz and Mukesh Jain in the founding-team section. [Leadership](https://usekaya.ai/about-us/members)
- Earlier 2025 independent coverage names Kaya’s assistant “Jarvis”; an indexed legacy Kaya Squarespace page also uses Jarvis, but fetching it returned 404. This supports historical predecessor branding, but does NOT establish an exact rename date, full continuity, or the internal model lineage. [February 2025 industry coverage](https://www.constructionbriefing.com/news/how-one-tech-company-uses-ai-to-aid-supply-chains-for-data-centre-infrastructure-projects/8050669.article)

### Inferences
- The useful interpretation of “AGI” in this track is the organizers’ construction generalist ambition; it is not proof that Kaya has achieved scientific artificial general intelligence.
- Public claims about project graphs and model training do not establish the exact current internal architecture or expose reusable code for entrants.

### Gaps
- No public model weights, Amber SDK, training recipe, official public API credentials or participant-specific Amber instance were found in the official pages and targeted searches.
- The exact origin of the Amber name and its initial launch date were not established.
- Kaya’s company founding year is inconsistent across public profiles (2022/2023); omit a definitive year because it is unnecessary to explain Amber.

## How is Amber used, and how should our submission connect?

### Takeaway
Amber is positioned as an operational layer over project data and tools. The competition asks us to expose our agent through MCP so Amber can invoke it; the public brief does not require an already working connection to Kaya’s private production service.

### Cited Findings
- The official homepage describes Amber managing procurement, equipment tracking and last-mile deliveries. It offers an existing app login and demo request rather than an open developer download. [Kaya homepage](https://usekaya.ai/)
- Kaya’s OFCI product page describes a foundation-model layer, an embeddings/integrations layer connecting project data and systems including Procore, Autodesk ACC, Trimble, SAP and PeopleSoft, and experience surfaces on mobile, desktop and web. This is vendor architecture/coverage marketing, not evidence we have those integrations. [OFCI](https://usekaya.ai/products/ofci)
- A Kaya listing indexed on Procore’s official marketplace describes an OAuth-protected MCP integration with authorized project-scoped reads/writes: querying submittals, deliveries, POs, suppliers and schedule activities; scheduling deliveries; logging issues; and drafting messages for review. Direct page fetch currently returns only marketplace boilerplate, so detailed evidence comes from the search-indexed official marketplace listing and should be qualified if used. [Procore listing](https://marketplace.procore.com/apps/kaya-ai)
- The contest’s general requirements explicitly demand an MCP server, structured outputs, sources, confidence, human handoff when uncertain, easy setup and named models with approximate cost and time. It allows the team’s own tools and public or self-created sample data; Track 01 allows mock specialists. [Official challenge](https://kaya-ai-grand-challenge.devpost.com/)

### Inferences
- Intended submission relationship: project manager or Kaya Amber -> our inbound MCP job interface -> our persistent orchestrator -> specialist agents and project-system tools -> structured result, evidence and action history. This is a recommended interpretation, not a claim about Kaya’s proprietary implementation.
- A localhost MCP test proves interface compatibility in principle. It does not prove Kaya has connected, authorized or accepted our service.
- Real Gmail/SAP adapters would strengthen customer value but should not be presented as a prerequisite for a valid Round 1 demo; own tools/sample data and mock specialists are allowed.

### Gaps
- No published special Kaya SDK, exact hosted-MCP handshake requirements, credential flow or live Amber integration test is provided in the contest material inspected. Ask mentors if actual production integration is desired in Round 2; do not block Round 1 progress on it.

## What matters for judging and delivery?

### Takeaway
The most consequential Track 01 gap is generalizing and finishing work on new jobs. Product polish alone cannot substitute for an agent that forms and adapts its own plan. The supplied Track 01 text already provides the detailed behavioral requirements and can be used directly rather than re-quoting the site extensively.

### Cited Findings
- The official page identifies four judging categories: accuracy on realistic examples, customer value, trustworthiness and build quality. It requests an end-to-end video of no more than five minutes, a repository with setup instructions, an eight-to-ten-slide deck, team identities, and the selected challenge/division. [Official challenge](https://kaya-ai-grand-challenge.devpost.com/)
- Rules require a team of two to four, one challenge/entry, original work made during the hackathon, named models and reported per-run cost, no confidential client data, and a working repository plus demo video for eligibility. Student and Professional divisions are ranked separately; mixed teams enter Professional. [Rules](https://kaya-ai-grand-challenge.devpost.com/rules)
- The official schedule shows Round 1 submissions ending December 6, 2026 at 11:45 pm IST; rules list December 12 for top-ten announcement and December 17 for the Mumbai finale. [Schedule](https://kaya-ai-grand-challenge.devpost.com/details/dates), [Rules](https://kaya-ai-grand-challenge.devpost.com/rules)

### Inferences
- Current date in session is December 2, 2026. Prioritize a concrete closed loop, one unfamiliar-job demonstration, escalation integrity and honest live cost evidence before broad production integrations.
- Subsections 1.1, 1.2 and 1.3 are named challenges under Track 01, while general rules say choose one challenge. A primary 1.3 or 1.2 positioning could better match current strengths; do not claim judges require full delivery of every direction across the entire track. The user’s stated ambition remains general-purpose Amber Computer, so address breadth as the main gap regardless.

### Gaps
- Judging weights and detailed test cases are not published on inspected pages.
- IP terms are said to be forthcoming in the rules; a completed set of IP terms was not visible there.
- No verified statement that a mandatory real business-system connection is required for Round 1.

Research conducted December 2, 2026. No login, messages, signup or changes to external services performed. Source word budgets: official challenge page 200 words derived maximum in report (the user independently supplied the Track 01 text); rules 200; schedule 200; Amber product 200; Kaya-authored press release 200; OFCI 200. Avoid copying marketing performance figures, which were not independently verified.
