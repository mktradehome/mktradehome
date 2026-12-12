# Mktradehome — Finished Platform Screen Structure

This is the target information architecture for the completed broker-connected trading terminal. It is a build specification, not a claim that every screen or capability is already implemented.

## Global application frame

- **Top bar:** Mktradehome logo; selected broker/account; Demo or Real environment badge; connection heartbeat; market status; notifications; profile/security.
- **Primary navigation:** Overview, Markets, Charts, Analysis, Trade, Positions, Portfolio, History, Research, Alerts, Settings.
- **Persistent safety strip:** account mode, broker connection, quote freshness, execution permission state. Any unknown or stale state is shown as blocked/unknown, never green by assumption.
- **Responsive behavior:** desktop left navigation + main workspace; mobile bottom navigation + compact top account/status bar. All screens remain within Mktradehome.

## 1. Overview — Home
- Account summary: balance, equity, free margin, used margin and currency.
- Open exposure and broker-confirmed positions.
- Market watch summary for BTCUSD, EURUSD, XAUUSD and USDJPY.
- Current verified candidates and their expiry; WAIT when no candidate qualifies.
- System health: MT5 heartbeat, market data freshness, scanner status and last successful sync.
- Recent broker events and alerts.

## 2. Markets — Market Watch
- Searchable instrument list and watchlists.
- Bid, ask, spread, daily change, market-open state and last quote time.
- Broker symbol mapping and contract details.
- Filters for favorites, open positions and available instruments.
- Stale or closed instruments are clearly marked and cannot be used to submit orders.

## 3. Charts — Trading Workspace
- Main candlestick chart with symbol and timeframe selector.
- Timeframes: 5M, 15M, 1H and 4H initially.
- Indicators and drawing tools; saved chart layouts.
- Layers toggles for technical analysis, structure observations, unapproved candidates, pending orders and broker-confirmed open positions.
- Legend differentiates research, signal, order and position states.
- Side panel for quote, spread, instrument specification and selected chart evidence.

## 4. Analysis — Signal & Decision Centre
- Production technical engine output: BUY, SELL or WAIT with reason codes.
- GOOD AND CLEAR / NORMAL labels only where the verified rules support them.
- Multi-timeframe evidence and freshness per timeframe.
- Entry, stop, TP1, expiry and risk geometry for eligible candidates.
- Unified Evidence, Market Structure and Market Foresight shown as separately labelled context/research sources.
- Candidate is not an order; analysis never submits an order.

## 5. Trade — Order Ticket
- Instrument, Buy/Sell, market/pending order type, volume and price parameters.
- Stop-loss and take-profit controls.
- Broker contract-aware cash-risk and margin preview.
- Spread, estimated fees and execution warnings.
- Server-side validation summary and explicit final confirmation.
- Order submission is unavailable until the broker adapter, account permissions, risk checks and Demo acceptance gates pass.
- No unattended live execution.

## 6. Positions — Open Trades
- Broker-confirmed open positions only.
- Ticket, instrument, direction, volume, entry/current price, SL/TP, floating P/L, swap and open time.
- Position details and broker-confirmed modification/close actions where supported.
- Pending orders shown separately from open positions.
- Reconciliation status and last broker update visible on every record.

## 7. Portfolio — Exposure & Risk
- Equity and margin overview.
- Exposure by instrument, direction and account.
- Open cash risk, daily loss, drawdown and margin safeguards.
- Risk limits and account-level warnings.
- Currency conversion and contract assumptions displayed.
- Block new order preview if risk or account data is stale/incomplete.

## 8. History — Orders & Journal
- Separate tabs for order requests, broker orders, fills/deals, closed trades and account events.
- Filters by date, instrument, status and account.
- Entry/exit, volume, realized P/L, commission, swap and fees.
- Exportable records and transparent performance methodology.
- Rejected, cancelled, expired and timed-out requests retained for audit.

## 9. Research — Strategy Lab
- Live Engine Historical Backtest with actual sample coverage and limitations.
- Market Foresight forecast/outcome evaluation.
- Market Structure Shadow observations.
- Unified Evidence Lab.
- Exness Demo candle archive quality and provider comparison.
- Every research module is read-only with respect to production signals and execution until separately approved.

## 10. Alerts — Notification Centre
- Candidate created/expired, account disconnected, stale quote, risk warning, order accepted/rejected, fill, position change and closure.
- In-app notifications first; optional external delivery channels.
- Group duplicate events by candidate/order/position.
- Read/unread state and delivery diagnostics.

## 11. Settings — Account & Platform
- Broker connections and account selection.
- Symbol mapping and chart preferences.
- Notification and alert preferences.
- Security/session controls.
- Risk limits and user confirmations.
- Data-source status and platform diagnostics.
- Execution permissions are not a casual settings toggle; they remain server-controlled and gated.

## 12. Admin / Operations — Private
- Service and Edge Function health.
- Scheduler/cron health and last successful run.
- Broker bridge heartbeat and reconciliation queue.
- Data freshness, archive coverage and source outages.
- Audit log, error log and deployment/version record.
- No secrets displayed in the browser.

## Existing component placement

| Existing component | Target destination | Integration rule |
|---|---|---|
| V63 production monitor | Analysis | Preserve as production source until approved replacement |
| Approval Centre | Trade / Analysis | Candidate approval remains distinct from broker execution |
| MT5 Demo bridge | Account, Positions, History | Broker-confirmed data only |
| MT5 Real bridge | Account, Positions | Read-only and locked until separate readiness review |
| Market Structure Shadow | Research + Analysis context | Observation-only |
| Market Foresight | Research + Analysis context | Uncalibrated scenarios are not probabilities or orders |
| Unified Evidence Lab | Analysis + Research | Evidence status cannot bypass production rules |
| Historical backtest | Research | Disclose sample coverage and omitted costs |
| Research candle collector | Research | Keep source-labelled staging data separate |
| Notifications | Alerts | Group duplicates and distinguish candidate/order/fill events |

## Build sequence

1. Inventory and protect the existing application.
2. Verify account/bridge snapshots and implement complete position/order reporting.
3. Build the new navigation and Overview/Markets/Charts screens around existing data.
4. Build order preview and broker-aware risk calculations in non-executing mode.
5. Complete Demo order lifecycle, reconciliation and failure-mode testing.
6. Qualify research and performance evidence.
7. Conduct a separate Real-account readiness review; retain the Real new-entry lock unless explicitly authorized after all gates pass.

## Acceptance rule

A screen is not considered complete merely because it renders. It must show correct source data, freshness, loading/error/empty states, permission boundaries, and tested behavior. Broker actions require broker confirmation and audit records. No mock data may be presented as live account or position data.
