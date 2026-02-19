# WBS 18.3.x Accessibility Checklist

**Date:** 2026-02-19
**Component:** Evidence Context Panel and Verification Run Detail View (Evidence Chain Section)

---

## Tab-stop Ordering in the Evidence Panel

| Item | Status | Notes |
|---|---|---|
| Each chain list item has `tabindex="0"` | DONE | Present in `buildChainHtml()` — verified by unit test `renders chain items with tabindex="0"` |
| Tab order follows visual/DOM order (first to last chain item) | DONE | List items rendered in array index order; DOM tab order matches |
| No positive tabindex values (which disrupt natural order) | DONE | Only `tabindex="0"` is used |
| Error state container does not introduce rogue tab stops | DONE | Error state uses `div.error-state` with no focusable elements |

---

## Focus Return After Panel Close

| Item | Status | Notes |
|---|---|---|
| Panel disposal calls `this.panel?.dispose()` | DONE | `dispose()` method in `EvidenceContextPanel` |
| VS Code webview framework handles focus return to editor on panel close | DONE | Managed by VS Code platform; no extension override needed |
| No focus traps created within the panel HTML | DONE | No modal dialogs or `aria-modal` regions; panel is non-interactive (scripts disabled) |

---

## Screen-reader Label Presence on Interactive Elements

| Item | Status | Notes |
|---|---|---|
| Chain list items have `aria-label` describing position, artifactId, and version | DONE | Format: `Artifact {n}: {id} version {v}` — verified by unit test `renders aria-label on each chain item` |
| Chain section has `aria-labelledby` pointing to `chain-heading` | DONE | `aria-labelledby="chain-heading"` on `<ol>` — verified by unit test |
| Error state uses `role="alert"` for screen-reader announcement | DONE | Present on `.error-state` div — verified by unit test `uses role="alert" on error state` |
| Panel title is descriptive: "Evidence Context" | DONE | Verified by unit test `panel title is "Evidence Context"` |
| Numeric index badge has `aria-hidden="true"` (decorative) | DONE | Present in `buildChainHtml()` — prevents duplicate announcement |
| Evidence chain section in detail view has `aria-label` | DONE | `aria-label="Evidence causal chain"` on section; list has `aria-label="Causal artifact chain"` |
| Chain items in detail view have `tabindex="0"` and `aria-label` | DONE | Same pattern as evidence panel, verified by `renderEvidenceChainSection()` |

---

## Additional Keyboard / Focus Checks

| Item | Status | Notes |
|---|---|---|
| Visible focus indicator (`:focus` outline) on chain items | DONE | `outline: 2px solid var(--vscode-focusBorder)` in both panel and detail view CSS |
| No keyboard traps (focus cannot be trapped inside panel) | DONE | Scripts disabled (`enableScripts: false`); no event listeners in panel HTML |
| Panel opens in `vscode.ViewColumn.Three` (non-disruptive to editor focus) | DONE | Does not steal focus from primary editor |

---

## Verification Method

All structural accessibility attributes (tabindex, aria-label, aria-labelledby, role, aria-hidden) are verified by unit tests in:

- `/apps/extension/src/components/evidence-context-panel.test.ts` (accessibility describe block)
- `/apps/extension/src/test/views/webview-security.test.ts` (XSS/CSP block)

Manual verification of visual focus ring and screen-reader announcements requires a running VS Code instance, which is outside the scope of unit testing.
