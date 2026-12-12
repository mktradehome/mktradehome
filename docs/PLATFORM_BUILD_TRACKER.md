# Mktradehome Platform Build Tracker

This file tracks implementation of the broker-connected trading terminal described in:
- `docs/TRADING_PLATFORM_TRANSFORMATION_PLAN.md`
- `docs/PLATFORM_SCREEN_STRUCTURE.md`

## Build rules
- Preserve the deployed application and production V63 engine.
- Make changes in small, testable increments.
- Do not mix this project with Adventure or Data2Coin.
- No mock data presented as live broker data.
- Demo and Real account routes remain separate.
- Real account remains read-only/new-entry locked.
- All EA execution switches remain OFF unless the user explicitly requests a separately reviewed change.
- No automated live trading is part of this build.

## Progress

### Step 0 — Architecture and screen specification
- [x] Save the overall transformation roadmap.
- [x] Define the finished application navigation and screen hierarchy.
- [ ] Inventory every current dashboard panel and map its DOM IDs / JS modules.
- [ ] Inventory deployed Edge Functions, database tables, policies, cron jobs and bridge versions.
- [ ] Record baseline CI/deployment status and create regression checklist.

### Step 1 — Broker/account data foundation
- [ ] Verify Demo and Real account identity, permissions and snapshot freshness independently.
- [ ] Verify complete MT5 order and open-position reporting.
- [ ] Add reconciliation contract and failure-mode tests.
- [ ] Keep Real route read-only.

### Step 2 — Platform navigation and workspace
- [ ] Implement target navigation without deleting existing panels.
- [ ] Build Overview and Market Watch using verified existing data.
- [ ] Build Charts workspace and accurate overlay state labels.
- [ ] Add loading, empty, stale and error states.

### Step 3 — Risk and Demo order lifecycle
- [ ] Add broker contract specifications and account-currency risk calculations.
- [ ] Build order ticket preview with submission disabled.
- [ ] Add server-side validation, idempotency and audit trail.
- [ ] Test Demo submit, reject, fill, modify, cancel, timeout and reconciliation.

### Step 4 — Research and evidence
- [ ] Audit historical archive continuity and source differences.
- [ ] Add cost-aware chronological out-of-sample evaluation.
- [ ] Keep research engines separate from production candidate generation.

### Step 5 — Real-account readiness review
- [ ] Independent security and permissions review.
- [ ] Verify local MT5 EA/Algo Trading state and server-side locks.
- [ ] Verify broker reconciliation and risk controls.
- [ ] Obtain explicit user decision for any narrowly scoped live capability.

## Current implementation status

**Only the architecture and screen specification are saved at this point.** No new trading UI, order endpoint, database schema, strategy rule, broker permission or execution switch has been changed by creating these documents. The next coding task is the Step 0 inventory; implementation must be based on the actual current code and deployed service contracts, not assumptions.
