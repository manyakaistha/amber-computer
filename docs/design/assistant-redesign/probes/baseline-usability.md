# Amber usability and consistency probe (read-only)
Method: probe.py (Playwright, Chromium). Viewports 1440x1000 and 390x844. Screens: home, Inbox, Jobs, job detail ("Procure the Alpha 480V"), Connections, Activity panel open. No decision buttons clicked. No JS errors logged. Full-page PNGs in this folder. The Activity pill is fixed, so a full-page capture paints it once at its first-viewport position; findings 14, 20, 21, 23 and 25 describe what shows on load, before scrolling.

## Findings
1. Section headers differ: home "In focus" is small bold, "Latest work" is tiny grey, Inbox "Recently finished" is a larger dark heading. Readers cannot tell which headers are sections and which are labels.
2. Buttons: filled dark teal ("New job", "Review request", "Approve draft"), outlined ("Decline request", "Browse all jobs"), pale ("View job"), greyed "Send". Pills (Dictate, chips) and rounded rectangles (Send, Review request) are mixed, so no single action style is recognisable.
3. Top nav 1440: "Ask Amber" has no icon while Inbox, Jobs and Connections do, so the first tab looks like a different component.
4. Eyebrow labels differ: "Your working day" is small letterspaced text (home), "Your workspace" is sentence case (Jobs), "Workspace" is tiny grey (Connections). Review inbox has no eyebrow or subtitle at all.
5. Four card treatments: home glass cards with no header, Jobs table with a light green header row, Connections cards with beige header bands and tag chips, Inbox white panels. Nothing signals that these are the same kind of container.
6. Job detail 1440: title, tabs and chat bar span x 45-1395, but the status cards sit in a narrower centred column (x 220-1220). The left edges do not line up, so the page looks assembled rather than designed.
7. Job detail 1440 mixes date formats: "12/4/2026, 10:58:50 AM", "12-04 05:28:50Z", "Nov 12, 2027", "Dec 1, 2027". UTC stamps sit beside local times with no zone label, which a manager cannot reconcile.
8. Job detail work history shows raw system text: "EVIDENCE_CONFLICT: distinct cited valu" (cut mid-word) and "<9783aa3c...@amber.local>" message IDs. A manager cannot act on these and may not trust them.
9. Job detail work history labels three escalation warnings "Request approved", which reads as a decision already made and undermines trust in the record.
10. Inbox 1440: "Approve draft", "Approve V-C Rev A" (request card) and "Review request" name one decision three ways. The consequence, "Draft only · Supplier not notified", is small grey footer text beside the buttons, where a manager is unlikely to read it before clicking.
11. Inbox 1440: the Delivery section and the third Evidence excerpt are cut off by the bottom of their panel, so the content looks truncated.
12. Connections 1440: "Send reconciliation" is tagged "Live data" while the section below is tagged "Sample fixture, not live". The status labels contradict each other, so the manager cannot tell what is real.
13. Connections 1440 and 390: developer wording such as "no specialist registry is wired into this amberd", "mcp_gmail, #36", "UNMATCHED_THREAD", "PARSE_FAILED". A manager gets no meaning and no next step.
14. Activity pill 1440 Connections, on load: it sits over the "Quarantined inbound messages" banner and hides the words "Sample fixtures" at its start, leaving only "...not live mail".
15. Activity panel 1440: it opens over the page with no backdrop. Its heading "Recent activity" differs from the pill label "Activity", so it is unclear whether this is a menu or a view.
16. Jobs 1440: rows look like static table text. The small chevron is the only click cue, and the "Next action" column is the only hint of what to do.
17. Header "Sandbox demo" and home "Live workspace" both appear in small light grey text. "Sandbox demo" tells a manager the data is fake, while "Live workspace" says the opposite.
18. Home 1440: "Send" is greyed with no hint why (empty composer). The glossy purple-orange "Dictate" orb is the most saturated element on the page and reads as decoration.
19. Mobile header 390: the logo, search, filter and New job sit on one row, and the nav tabs wrap onto a second row. Tab labels are small and crowded.
20. Mobile home, on load: the Activity pill covers the "In focus" card subtitle ("...alpha 480V main switchgear").
21. Mobile Inbox, on load: the Activity pill covers the decision step tracker ("Plan approved", "Quotes requested").
22. Mobile Inbox: Approve draft and Decline request sit about 80% of the way down a ~3590px page, after the supplier comparison and evidence. A manager scrolling from the top has to hunt for the decision.
23. Mobile job detail, on load: the "Workflow status" card is visibly inset from the left edge of the "Status" card below it. The Activity pill covers "Quote plus owner's extra costs" and "Nov 12, 2027".
24. Mobile Jobs 390: only Job and Status columns are visible. "Next action" ("1 decision to review") and "Updated" are not shown, so the one cue that says what to do is missing on mobile.
25. Mobile Connections, on load: "01-" / "12 14:03:00Z" wraps mid-timestamp inside monospace rows. The Activity pill covers the "Send reconciliation" empty-state text.
26. Mobile job detail: work-history message IDs break into monospace fragments across several lines, which makes the list hard to scan.
27. Mobile home: suggestion chips run off the right edge, and the second is cut ("What has Ambe") with no visual scroll cue.
28. Page-title sizes differ: "Jobs" and "Connections" are noticeably larger than "Review inbox", so the same level of page does not look the same.
29. Spacing: home content sits in a centred column starting at x 190, while Jobs and Connections start at x 45. The Inbox panel starts at x 39. Page left edges shift from screen to screen.
30. Header search: the top bar has "Search jobs" with a shortcut hint, and the Jobs page has a second "Search jobs..." field right below the tabs. Two search boxes on one screen compete.
31. The sliders icon in the top bar has no label, so a manager cannot tell what it does.

## Top 5 fixes
1. Stop the Activity control covering content. Dock it in the top bar, or reserve bottom padding so it never sits over cards, banners or step trackers (14, 20, 21, 23, 25).
2. Replace raw system text with plain-English summaries, with IDs and codes behind a "Details" toggle. Rename "Request approved" escalations to say what is actually pending (8, 9, 13, 26).
3. Adopt one button, card and section-header system: one primary, one secondary, one radius, one header style. Align page left edges to one column (1-6, 28, 29).
4. Name the decision once and state its effect beside the buttons, using the wording the mobile panel already uses: "Approve creates an unissued draft. No supplier notification." (10, 22).
5. Fix mobile: keep "Next action" on the Jobs list, move the decision near the top of the Inbox, collapse the nav to one row, and align card edges (19, 22, 23, 24).
