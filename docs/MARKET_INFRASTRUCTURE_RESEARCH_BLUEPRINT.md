# Mktradehome Market Infrastructure Research Blueprint

## Purpose

Build an evidence-led market intelligence layer inside Mktradehome. It must explain what markets have done, what conditions surround the current price, and how similar historical conditions behaved. It must not claim to know the future or imply access to private bank/order-flow systems.

This blueprint is research-only. It does not change production signal rules, approvals, broker bridges, account permissions, or execution.

## 1. Market layers to observe

### A. Price history and market profile
For BTCUSD, EURUSD, XAUUSD and USDJPY, preserve source-separated OHLCV/tick-volume records at M5, M15, H1, H4 and D1 where available. Derive W1 and MN1 from validated lower-timeframe data or obtain broker-native bars and compare them.

For each day, week and month calculate:
- Open, high, low, close and range.
- Previous-period high/low/close and gaps from prior close to new open.
- Body size, upper/lower wick, close location within range.
- Range and true range, ATR, realised volatility.
- Distance to prior day/week/month extremes.
- Session and weekday context.
- Missing bars, market holidays, weekend gaps and source/timezone metadata.

Monthly charts must show the actual monthly open, high, low and close. Do not synthesize a monthly candle from incomplete lower-timeframe coverage without marking it incomplete.

### B. Market microstructure
Collect broker-observed bid/ask ticks, spread, tick arrival rate and tick flags. Capture Depth of Market only when the connected broker supplies it and record availability explicitly.

Important limitations:
- OTC FX/CFD depth is broker-specific, not a consolidated view of the whole global market.
- Tick volume is activity/count information, not automatically traded volume.
- A quote change is not proof that a bank or institution traded.
- Never label broker depth as global liquidity.

### C. Macro and institutional context
Build a timestamped event/fact layer for central-bank policy rates, policy statements, inflation, employment, GDP, bond yields and scheduled economic releases. Store source, publication time, event time, currency/region, actual, consensus and prior values when licensed/reliably available.

Keep scheduled releases separate from actual published values. Do not backfill revised macro values into a historical simulation as if traders knew the revision at the time. Use point-in-time vintages to prevent look-ahead bias.

### D. Cross-market context
Measure rolling relationships among DXY or a documented USD proxy, EURUSD, USDJPY, XAUUSD, BTCUSD and available rates/yields. Use aligned returns and multiple horizons. Report sample size, regime, confidence intervals and stability. Correlation is descriptive and must not be treated as causation or a standalone trade signal.

## 2. Historical replay and chart requirements

Every symbol should support daily, weekly and monthly OHLC charts plus a table of period statistics. A user must be able to inspect months back, not merely the provider's current rolling window.

For each requested period:
1. Show exact first and last candle timestamps.
2. Report expected versus observed bars and coverage percentage.
3. Mark gaps, broker holidays, weekends and source changes.
4. Preserve raw broker time, UTC conversion, offset and DST metadata.
5. Never silently mix Exness and BiQuote prices.
6. Provide a side-by-side source comparison before any cross-source merge.

A chart is not considered complete just because a query returned rows. Coverage and source provenance must be visible.

## 3. Research and testing protocol

- Use chronological train, validation and untouched out-of-sample windows.
- Use non-overlapping forecast outcomes when measuring forecast accuracy.
- Compare forecasts against simple baselines (zero return, drift and volatility-aware baselines).
- Include spread, commission, swap/funding, slippage, latency and realistic fill assumptions before evaluating trade economics.
- Model bid/ask direction correctly; do not use mid-price fills as executable fills.
- Record stop/target ordering conservatively when OHLC bars touch both.
- Report expectancy in R, profit factor, drawdown, sample size, confidence intervals, turnover and performance by symbol, session and regime.
- Include failed, expired, rejected and unfilled candidates; do not select only completed winners.
- Do not promote a feature because it improves in-sample accuracy alone.

## 4. Data architecture

Keep separate raw/staging datasets for each provider and instrument type:
- Exness MT5 demo candles, ticks and optional broker DOM.
- BiQuote quotes, candles, ticks and documented provider data.
- Macro/economic event data with publication-vintage metadata.
- Derived daily/weekly/monthly bars and research features, each tagged with source lineage and code version.

Only validated, aligned records may feed a common research view. Production market_candle_archive must not receive unverified broker history. Research collectors must be read-only, demo-only where connected to MT5, and unable to call trading APIs.

## 5. Promotion gates

A research feature can be considered for shadow evaluation only after:
- Data coverage and timestamp integrity are demonstrated.
- Broker/source price differences are measured.
- No look-ahead or survivorship leakage is found.
- Reproducible tests and chronological out-of-sample results exist.
- Net-of-cost performance is compared with simple baselines.
- Results are stable across more than one market regime and not driven by one instrument or a tiny sample.

Shadow success still does not authorize production use. Production changes require separate review, regression tests, explicit user decision and continued manual approval. Real-account execution stays locked unless separately and deliberately authorized.

## 6. Immediate research sequence

1. Finish compiling and validating the existing Exness demo historical-candle collector; audit its pagination/checkpoint behaviour before trusting its coverage.
2. Build a coverage report for every symbol/timeframe and identify exact missing date ranges.
3. Add validated daily, weekly and monthly OHLC aggregation with provenance and incomplete-period flags.
4. Add a demo-only tick collector and first test whether Exness provides usable DOM for each symbol.
5. Add macro event history with point-in-time publication data.
6. Build a historical market atlas: monthly/weekly/daily candles, previous-period levels, volatility, session statistics and event overlays.
7. Replay candidate strategies against realistic costs and compare with baselines.

## 7. Non-goals and honesty rules

Mktradehome cannot see every bank's private positions, every OTC FX transaction, or a single complete global order book. No model can know future prices with certainty. The objective is better measurement, clearer explanations, disciplined probabilities and risk-aware decisions—not guaranteed profits.