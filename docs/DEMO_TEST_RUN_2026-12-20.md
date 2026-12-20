# Mktradehome — Fresh Demo Validation Run

**Run ID:** DEMO-2026-12-20-A  
**Start boundary:** 2026-12-20 19:06:50 UTC  
**Target:** 20–30 completed Demo trades  
**Account:** Exness-MT5Trial10 only  
**Markets:** BTCUSD, EURUSD, XAUUSD, USDJPY  
**Mode:** Demo only; manual Approval Centre approval; no automatic execution.

## Separation rule

Only broker-confirmed Demo trades with `opened_at >= 2026-12-20T19:06:50Z` belong to this run. The 35 historical Demo trades opened before this boundary are legacy results and must not be included in the new run's win rate, profit factor, or net P/L. The 10 historical Real-account trade rows are preserved and excluded entirely.

Existing trade signals, trades, MT5 queue history, candle archives, forecast/outcome data, and research/shadow records were not deleted or reset. This preserves the evidence needed to investigate old wins, losses, and execution failures.

## Notification cleanup

At the baseline check, 4,363 unread alerts were marked read to clear the old notification backlog. No alert rows were deleted. This included the most recent BTCUSD candidate notification (alert 4392), which had already been reviewed/approved by the user and blocked at MT5 because Algo Trading was not permitted. Unread alert count was verified as zero after cleanup.

## Baseline

- Historical Demo journal: 35 CLOSED trade rows before this run.
- Historical Real journal: 10 rows; preserved and out of scope.
- New-run completed trades at start: 0.
- Existing Demo trade journal rows remain untouched.
- Production signal rules, freshness checks, SL/TP rules, approval gates, account permissions and Real-account lock were not changed.

## Recording rules

For every candidate, record timestamp, symbol, side, signal-quality label, signal ID, entry, SL, TP, expiry, quote freshness and approval result. Separately record every MT5 execution attempt, including blocked, expired or rejected attempts and the exact MT5 response. These attempts do not count toward the 20–30 completed-trade target.

For every broker-confirmed trade, record requested and actual fill prices, lot size, spread/commission/swap where available, exit price, net P/L, holding time and close reason. Count only completed, broker-confirmed Demo positions toward the target. Never discard losses or count a signal as a trade.

## Review gates

- Review the first 5 completed trades for data/bridge integrity only; do not change strategy rules based on such a small sample.
- At 20 completed trades, produce a preliminary per-market and overall report.
- Continue to 30 only if the test remains safe and the records are complete.
- Report win rate, net P/L, profit factor, average R, drawdown, execution failures, and per-market breakdown. Include costs where the data supports them.
- Do not claim an edge or promote a strategy from this small sample. Any rule change requires a separate versioned test.

## Safety

Keep Demo manual approval. Do not enable automatic execution, change Real-account permissions, weaken signal rules, force trades to reach the target, or delete historical evidence. If MT5 blocks an order, log the blocker and resolve the terminal permission separately; do not bypass the approval or safety gates.
