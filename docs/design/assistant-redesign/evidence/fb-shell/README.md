# fb-shell: top bar, navigation, search palette, Settings

After-only screenshots (1440 / 820 / 390) of the Ask view, Settings › Connections and the search palette.
No "before" set and no verify_* runs: this pass was build + visual review only (owner request).

What changed
- Primary nav (Ask Tern, Inbox, Jobs) is a centred, floating raised pill with a recessed indicator that springs between items (reduced motion: no spring/lift). That look is used only for primary nav.
- Right cluster: one recessed search pill ("Search", ⌘K) and a circular "+" New job button. Setup and Connections left the top bar.
- Settings (gear, bottom-left beside Activity: keeps the top bar to navigation + search + create, and groups the system controls) holds "Connections" (unchanged panel + one-line intro) and "Workspace setup". `?view=connections` / `?view=setup` route to Settings.
- Palette: one dialog, concentric field (28 − 12 = 16), one grouped list with hairline dividers, 44px rows, inset highlight, "Go to / Jobs" labels. Outside click and Esc close it; focus returns to the trigger.
- Consistency: every control is 44px; pill or circle; `.icon-circle` is the shared circular button (New job, Settings).
- Jobs and Inbox stay mounted (hidden) so tab switches don't refetch; Settings is cached after first open.

Checked by hand at 1440/820/390 (Playwright + Chrome): nav centre offset 0px at all widths, all controls 44px, palette closes on outside click with focus back on the trigger, legacy URL lands in Settings › Connections, no page errors. Chat-dependent checks (thread preserved on return) not run: Codex quota exhausted.
