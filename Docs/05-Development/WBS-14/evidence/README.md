# WBS 14.3.x Evidence Artifacts

This directory contains verification evidence for WBS 14.3.x (Causal Chain Navigation).

## Evidence Files

| File | Description | Generation Command |
|------|-------------|-------------------|
| `14.3.x-typecheck-A.txt` | TypeScript compilation output (debug off) | `npm run typecheck -w @ai-collab/extension > 14.3.x-typecheck-A.txt 2>&1` |
| `14.3.x-typecheck-B.txt` | TypeScript compilation output (debug on) | `DEBUG=* npm run typecheck -w @ai-collab/extension > 14.3.x-typecheck-B.txt 2>&1` |
| `14.3.x-unit-tests-A.txt` | Unit test output (debug off) | `npm run test -w @ai-collab/extension -- chain-navigator.test.ts cycle-detector.test.ts > 14.3.x-unit-tests-A.txt 2>&1` |
| `14.3.x-unit-tests-B.txt` | Unit test output (debug on) | `DEBUG=* npm run test -w @ai-collab/extension -- chain-navigator.test.ts cycle-detector.test.ts > 14.3.x-unit-tests-B.txt 2>&1` |
| `14.3.x-two-run-diff.txt` | Diff between Run A and Run B proving determinism | `diff 14.3.x-unit-tests-A.txt 14.3.x-unit-tests-B.txt > 14.3.x-two-run-diff.txt` |

## Verification Status

- [ ] Typecheck Run A complete
- [ ] Typecheck Run B complete
- [ ] Unit tests Run A complete
- [ ] Unit tests Run B complete
- [ ] Two-run diff generated
- [ ] Smoke test manual verification

## Expected Outcomes

### Typecheck
- Zero TypeScript compilation errors
- Exhaustive switch verification (compile error if artifact type missing)

### Unit Tests
- All tests pass
- Test IDs verified:
  - CHAIN-NAV-EXPLICIT-REF-1
  - CHAIN-DECISION-MULTI-REF-1
  - CHAIN-PLAN-TERMINAL-1
  - CHAIN-MISSING-ARTIFACT-1
  - CHAIN-CYCLE-DETECT-1
  - CHAIN-TYPE-SAFETY-1

### Two-Run Diff
- Clean test output (Run A): No debug logging
- Debug output (Run B): May include DEBUG flag logging
- Proves: Tests deterministic regardless of debug flag

## Notes

Generate evidence after implementation is complete (WBS 14.3.x Phase 5).

See plan Section C (Step 4.2) for full verification procedure.
