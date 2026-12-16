# Tester eye: how the owner tests by hand (read FIRST, with _lessons.md)

Source: owner's Super Admin manual findings (2026-12-15), 14 text items + 3 annotated screenshots. Agent run 1 caught 0 of 17.
The owner tests as a real operator using the product for the first time. The agent tested as a security/API engineer. Both are needed; the agent must also test like the owner.

## What the owner notices (classes, in the order they tend to appear)
1. **First-run journey**: where does the app land after login (forced password change should land on Settings, not Overview).
2. **Visual composition**, not just overflow: scattered/unaligned cards, sibling cards with different widths, an orphaned button floating far from its content, anything not "elegant". Uses a red box + one-line note.
3. **Does every visible control actually work** (e.g. Back To Overview), including on the page nobody enumerated.
4. **Feedback quality**: exactly one toast per action, correct wording; no duplicate/contradictory messages ("saved" + "boundaries remain locked").
5. **Live numbers during a flow**: KPI cards that change then reset (Total Students jumps to the typed value then back to 0).
6. **Round trip of entered data**: what was typed in Add must appear in Edit and in lists; a field that cannot be edited or always shows 0 is a bug.
7. **Derived fields**: change the name, the dependent slug / sub-domain must follow (or clearly stay fixed).
8. **Add vs Edit parity**: same field must have the same control type (Payment Method: dropdown in Add, plain text in Edit), same placeholder/default behaviour (approx students as placeholder, not a prefilled value).
9. **Duplicate controls** on one page (two Export buttons) and redundant UI.
10. **Read/unread semantics**: opening notifications should mark them read; read state must not make text blurred/unreadable.
11. **Contrast/legibility**: text invisible on a coloured background (drawer header slug in dark-on-dark).
12. **Reads production too**: one screenshot is from the prod URL; the owner compares behaviours across environments.

## What the owner does NOT test (the agent covers): API gates, RLS, concurrency, payload validation, rate limits, XSS, bounce handling.

## Rules for the agent (apply to every page of every role)
- After login, assert landing page for each profile state (normal, must_change_password).
- Enumerate controls on EVERY route incl. Settings; 0 controls on a page = failure of the tool, not a pass.
- For every action count toasts (exactly 1) and read their text for contradictions.
- For every create flow: poll all KPI cards/lists every 200 ms from click to 5 s after; any value that changes and reverts is a finding. Then open Edit for the same record and compare every field to what was typed.
- Compare the Add and Edit forms of the same entity field by field (control type, label, placeholder, default, editable).
- Fields that derive from others (name -> slug): change the source in Edit and check the dependent.
- Detect duplicate controls (same label/icon/action twice in one view).
- Open-then-check read/unread for notifications; check computed opacity/filter on read items (>= 0.7 opacity, no blur).
- Contrast: for every text node compute contrast vs effective background; < 4.5:1 (3:1 large) is a finding. Screenshot suspicious areas and LOOK at them.
- Layout composition: for pages with stacked cards, compare card widths/left edges; floating action buttons far from their card; unequal sibling widths are findings.
