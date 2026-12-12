# Mktradehome Trading Platform Transformation Plan

**Status:** Planning specification only — not an implementation authorization  
**Created:** 2026-12-12  
**Repository:** `mktradehome/mktradehome`  
**Dashboard:** https://mktradehome.pages.dev/

## 1. Vision

Evolve Mktradehome from a market-analysis, signal and approval dashboard into a complete trading terminal/platform experience.

The user should be able to monitor markets, analyse charts, manage risk, place and manage permitted orders through a connected regulated broker, monitor positions and account performance, and review a reliable trade history — all from Mktradehome.

**Important distinction:** Mktradehome can become the user's trading platform/interface without automatically becoming a broker. Holding client funds, operating as a broker, matching customers' orders, or offering brokerage services to the public may require licensing, regulated partners and legal review in each jurisdiction, including Ghana. The first target is a broker-connected trading terminal, not an unlicensed brokerage or exchange.

## 2. Product principles

1. **One coherent workspace:** navigation, charts, analysis, orders, positions, risk, history and settings live inside Mktradehome.
2. **Broker remains the execution and custody authority:** the connected broker confirms balances, orders, fills, positions and withdrawals. Never invent broker state.
3. **Safety before convenience:** default to read-only until every live-trading gate is independently verified. No hidden or automatic execution.
4. **User control:** every order is visible, reviewed and explicitly confirmed by the user. Any future automation must be a separate, opt-in capability with hard limits and an emergency stop.
5. **Evidence-led intelligence:** a signal score is not a win probability. Forecasts must be calibrated and validated before being used in decisions.
6. **Auditability:** record who initiated an action, what was requested, what the broker confirmed, timestamps, prices, fees and resulting state.
7. **Incremental integration:** build and test modules independently, then connect them through documented interfaces. Do not replace working systems wholesale.

## 3. Target platform modules

### A. User workspace and account centre
- Secure sign-in, session management and account recovery.
- Account selector for Demo and Real accounts, with unmistakable environment labels.
- Broker connection status, last heartbeat, data freshness and permissions.
- Account overview: balance, equity, used/free margin, margin level and currency, sourced from broker snapshots.
- User preferences, security settings, notification preferences and activity log.

### B. Market data and market watch
- Instrument directory with broker symbol mapping (including suffixes such as `m`).
- Live bid/ask, spread, quote timestamp, market status and source.
- Watchlists and multi-market overview for BTCUSD, EURUSD, XAUUSD and USDJPY initially.
- Stale-data and market-closed states must be explicit; stale prices cannot authorize an order.
- Provider/source provenance and outage monitoring.

### C. Charts and technical workspace
- Candlestick charts with selectable timeframes and indicators.
- Drawing tools, support/resistance and saved layouts.
- Completed-candle and live-quote distinction.
- Overlays for technical candidates, structure observations and user positions.
- Every overlay must identify whether it is a research observation, unapproved setup, broker-confirmed order or open position.

### D. Analysis and intelligence
- Preserve the current V63 production technical engine until a separately tested replacement is approved.
- Keep Market Structure, Market Foresight and Unified Evidence Lab isolated as research/context layers unless they pass their own validation gates.
- Display BUY / SELL / WAIT, reasons, timeframe evidence, quote freshness, expiry, entry, stop and target.
- Show GOOD AND CLEAR / NORMAL only as defined by the verified engine; never relabel a score as a probability.
- Store forecast versions and evaluate them against later completed market data without look-ahead bias.

### E. Order ticket and execution gateway
- Instrument, direction, order type, volume, entry parameters, stop-loss and take-profit.
- Pre-trade checks: account mode, broker connection, fresh bid/ask, market state, symbol contract, volume step/min/max, tick size/value, margin, leverage, stop-distance rules, spread, exposure and risk budget.
- Show estimated cash risk and costs in account currency before confirmation.
- Require a clear final user confirmation for every live order.
- Send orders only through a supported broker API/MT5 bridge; broker response is the source of truth.
- Use idempotency keys, duplicate-order protection, timeouts and reconciliation to prevent repeated or ambiguous submissions.
- Never assume an order succeeded because a request was sent.

### F. Positions and order management
- Broker-confirmed open positions, pending orders, partial fills and close state.
- Modify/cancel permitted orders and manage stop-loss/take-profit only after broker capability and confirmation are verified.
- Floating P/L, fees, swaps and conversion sourced from broker/account data.
- Reconcile dashboard state against broker state; show discrepancies and stop unsafe actions.
- Position overlays must not confuse a candidate or approval with an executed/open position.

### G. Portfolio, risk and performance
- Exposure by instrument, direction and account.
- Per-trade and daily loss limits, maximum open risk, drawdown and margin safeguards.
- Risk sizing based on broker contract specifications and account currency, not fixed assumptions.
- Closed-trade journal, deposits/withdrawals if broker supplies records, fees, swaps and realized P/L.
- Performance metrics with sample size, period, costs and methodology visible.
- No performance claim based on tiny samples or gross backtests that omit costs.

### H. Notifications and audit
- In-app notifications, optional Telegram/email integrations and grouped duplicate alerts.
- Separate events for candidate created, user approved, order submitted, broker accepted/rejected, fill, position update and closure.
- Immutable or tamper-evident audit records for sensitive actions.
- Clear timestamps and notification delivery status.

### I. Administration and operations
- Private system health view: provider status, bridge heartbeat, Edge Function health, scheduled jobs, queue health and data freshness.
- Role-based access and protected operational controls.
- Secret management server-side only; never expose service-role keys or broker credentials in browser code.
- Backups, recovery procedures, error monitoring and incident log.

## 4. Proposed architecture

Keep the existing web dashboard as the user interface, Supabase as the authenticated application backend/database, and the MT5/broker connection as a separate broker adapter.

Logical flow:

1. **Web application:** account centre, market watch, charts, analysis, order ticket, positions and history.
2. **Application API / Edge Functions:** authenticate user, authorize account, validate requests, enforce risk rules and write audit events.
3. **Market-data adapters:** normalize broker/provider quotes and candles while preserving source and timestamps.
4. **Strategy services:** V63 production engine and separate research engines; strategy output is a proposal, never an order.
5. **Execution gateway:** isolated broker adapter; validates again, requires user confirmation, submits once, and records the broker's actual response.
6. **Reconciliation service:** compares orders, positions, balances and history from the broker with Mktradehome records.
7. **Database:** user settings, market observations, candidates, approvals, order intents, broker order events, positions, trade journal, risk events and audit log. Apply least privilege and row-level security.
8. **Observability:** health checks, logs, alerts, latency, data freshness and failed reconciliation monitoring.

The execution gateway must be isolated from the analysis engine. A strategy function must never call a broker order endpoint directly.

## 5. Delivery phases and attachment order

### Phase 0 — Protect and document the current system
- Freeze a known-good baseline and record current deployed versions.
- Map every existing dashboard panel, Edge Function, table, cron job, bridge and EA.
- Identify source-of-truth fields and dependencies.
- Keep all execution switches OFF and Real new-entry lock closed.
- Add automated regression tests before changing shared components.

**Exit gate:** architecture inventory and regression baseline are complete.

### Phase 1 — Reliable broker/account foundation
- Verify Demo and Real account identity separately.
- Confirm heartbeat, account snapshots, symbol specifications and permissions.
- Complete open-position and order-state reporting from the EA/bridge.
- Add reconciliation and clear stale/disconnected states.

**Exit gate:** repeated end-to-end read-only snapshots and position/order reconciliation match MT5; no guessed state.

### Phase 2 — Trading terminal experience
- Build market watch, chart workspace, instrument search and account centre.
- Add broker-aware order ticket preview with no live submission.
- Add portfolio, position and order views using confirmed broker data.

**Exit gate:** UI and calculations pass tests using Demo data; order ticket remains simulation/preview only.

### Phase 3 — Risk and order lifecycle in Demo
- Implement broker contract-aware cash-risk calculations.
- Implement server-side pre-trade validation, idempotency and audit events.
- Submit, modify and cancel Demo orders only after explicit user confirmation.
- Test rejects, timeouts, partial fills, duplicate requests, disconnects and restart recovery.

**Exit gate:** full Demo order lifecycle is repeatable and reconciles exactly with broker history. Execution remains disabled by default.

### Phase 4 — Intelligence and research qualification
- Build continuous, source-labelled historical data with gap audits.
- Evaluate strategy and forecast models using chronological out-of-sample tests.
- Include spread, commissions, swaps, slippage and realistic broker execution assumptions.
- Compare all changes against the frozen baseline; do not promote research models based on a small sample.

**Exit gate:** documented evidence, sufficient sample size and independent review. No model receives execution authority.

### Phase 5 — Real-account readiness review
- Complete security, permissions, account identity, contract, risk, reconciliation and recovery audits.
- Verify local MT5 Algo Trading/EA state and server-side Real lock independently.
- Start with read-only monitoring. Any live order capability requires a separate explicit decision and final checklist.
- Keep a kill switch and strict volume/risk limits.

**Exit gate:** written approval of the exact live scope. This plan itself does not authorize live trading.

### Phase 6 — Optional broader platform capabilities
Only after the broker-connected terminal is stable:
- Additional brokers and instruments.
- Advanced portfolio analytics and multi-account views.
- User-defined alerts and watchlists.
- Mobile-first/PWA experience.
- Additional account types or public multi-user access, subject to security, support and legal review.

## 6. Existing Mktradehome components to preserve and connect later

- V63 production technical signal engine and its shared scoring/candidate logic.
- Approval Centre and server-side proof validation.
- MT5 Demo and Real bridge paths, keeping Real read-only/locked until separately authorized.
- Market monitor and scheduled data collection.
- Market Structure Shadow and its dashboard panel.
- Market Foresight and forecast outcome evaluation.
- Unified Evidence Shadow layer.
- Historical backtest and research collector, keeping source datasets separated.
- Existing notification, account snapshot and trade journal features.

These components are not automatically certified as production-ready just because they exist. Each must pass the relevant acceptance tests before being connected to order execution.

## 7. Non-negotiable safety and compliance boundaries

- Mktradehome is initially a broker-connected terminal, not a custodian, broker or public exchange.
- Do not collect or hold customer deposits or promise withdrawals from Mktradehome.
- Do not advertise guaranteed returns or imply that AI predicts markets with certainty.
- Do not enable unattended live execution as part of this transformation.
- Do not expose broker passwords, API secrets, Supabase service-role keys or monitor secrets to the browser or repository.
- Do not weaken stale-price, market-open, symbol, volume, stop-loss, margin, duplicate or expiry checks.
- Keep Demo and Real data, permissions and execution routes explicitly separated.
- Before offering services to other people or handling client funds/orders, obtain qualified Ghanaian legal/regulatory advice and use appropriately authorized providers.

## 8. Definition of “complete”

Mktradehome can be called a complete broker-connected trading terminal only when:
- The user can see accurate broker account state and market data with freshness indicators.
- Charts and analysis are traceable to identified data sources.
- Orders can be previewed, risk-checked and explicitly confirmed.
- Broker-confirmed orders, fills, open positions and closures are reconciled.
- Portfolio, P/L, fees and trade history match broker records.
- Every sensitive action is authorized, logged and recoverable.
- Demo acceptance tests pass and Real access remains separately gated.
- Security, operational recovery and applicable legal requirements have been reviewed.

## 9. Current status and next action

This document is a roadmap only. No dashboard code, database schema, production strategy, approval rule, broker bridge, account permission or execution switch is changed by saving it.

**Next engineering action:** create a verified system inventory and dependency map from the current repository and deployed Supabase services. Use that inventory to map existing components to the target modules, identify genuine gaps, and produce small implementation tasks in dependency order.

**Current safety state to preserve:** trading paused; Real account read-only/new-entry locked; all EA execution switches OFF; no automatic orders.
