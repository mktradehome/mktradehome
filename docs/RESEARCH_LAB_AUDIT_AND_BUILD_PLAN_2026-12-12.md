# Mktradehome Research Lab — Baseline Audit and Build Contract

**Date:** 2026-12-12  
**Branch:** `research/market-intelligence-lab-2026-12`  
**Status:** research specification and measured baseline; no production strategy or execution changes.

## Mission

Build proprietary, explainable market intelligence for BTCUSD, EURUSD, XAUUSD and USDJPY. Improve decisions through better data, market-state understanding, cost-aware research and repeated out-of-sample evidence—not through higher signal frequency or inflated confidence.

The Research Lab is isolated from the production signal engine. It may observe, forecast and simulate. It must never create production trade signals, Approval Centre rows, MT5 queue items, alerts or orders.

## Existing components discovered

1. **Market Foresight v10** — a recent 5M log-return drift and volatility baseline. It creates 15M/1H/4H scenarios. Probabilities are explicitly uncalibrated. It archives candles and quotes and evaluates forecasts against completed 5M candles.
2. **Market Structure Shadow v5** — confirmed 2-left/2-right swing pivots, HH/HL and LH/LL structure, close-confirmed breaks, wick-reclaim sweeps and ATR-tolerant retests. It combines 4H/1H/15M/5M context. It is observation-only.
3. **V100 Shadow v5** — a second technical-rule candidate builder, but its core EMA/RSI/MACD calculations and much of its setup logic are close to the existing technical engine. It is not yet an independent predictive model.
4. **V100 Shadow Backtest v18** — includes a distinct short-term 15M-trigger/5M-confirmation hypothesis and diagnostic helpers. This is the best existing place to extend alternative-entry research without touching production.
5. **Shared technical engine and tests** — production signal analysis, timeframe confirmation, approval proof, and historical backtest parity are already shared. Preserve that contract.

Do not create a duplicate shadow engine. Extend the existing research layer and keep experiment versions explicit.

## Live data audit (read-only)

Database inventory at audit time:
- `market_candle_archive`: 19,770 rows.
- `market_quote_archive`: 2,036 rows.
- `market_structure_shadow_snapshots`: 1,544 rows.
- `market_foresight_forecasts`: 6,228 rows.
- `market_foresight_outcomes`: 5,537 rows.

### Candle archive coverage

Coverage is uneven and currently spans roughly 2026-10-09 through 2026-12-12. The 4H and 1H archives begin earlier than the 5M and 15M archives; weekend/market closures create expected gaps in FX and gold. Do not fill gaps with synthetic candles.

| Market | 5M rows | 15M rows | 1H rows | 4H rows |
|---|---:|---:|---:|---:|
| BTCUSD | 3,764 | 1,630 | 656 | 318 |
| EURUSD | 2,645 | 1,145 | 527 | 278 |
| XAUUSD | 2,386 | 1,049 | 502 | 277 |
| USDJPY | 2,643 | 1,145 | 527 | 278 |

### Quote archive

| Market | Samples | Median spread | 90th percentile spread |
|---|---:|---:|---:|
| BTCUSD | 699 | 4.480000 | 4.480000 |
| EURUSD | 454 | 0.000060 | 0.000060 |
| XAUUSD | 425 | 0.155000 | 0.168000 |
| USDJPY | 459 | 0.007000 | 0.007000 |

These are stored provider quote observations, not a complete tick history. Sampling is sparse for intraday execution-cost reconstruction. They do not include broker commission, swap, or a reliable full distribution of actual MT5 fills. No order-book depth is present. Candle archive schema has OHLC but no volume field; do not describe tick volume, traded volume, order flow or depth as observed features unless a verified source is added.

## Forecast baseline audit

A read-only join of realized forecast outcomes to forecasts was grouped by market and horizon. Directional accuracy means sign agreement between expected return and realized horizon-close return. It is **not** a trade win rate or calibrated probability. MAE figures below are percentage-return units, compared with a zero-return forecast baseline. Forecasts overlap in time, so the rows are not independent observations and must not be treated as confidence intervals.

| Market | Horizon | N | Direction agreement | Model MAE (%) | Zero-return MAE (%) |
|---|---|---:|---:|---:|---:|
| BTCUSD | 15M | 703 | 50.4% | 0.2693 | 0.2657 |
| BTCUSD | 1H | 674 | 43.8% | 0.6162 | 0.5237 |
| BTCUSD | 4H | 629 | 54.8% | 1.4391 | 1.0642 |
| EURUSD | 15M | 446 | 52.0% | 0.0259 | 0.0257 |
| EURUSD | 1H | 424 | 64.9% | 0.0494 | 0.0546 |
| EURUSD | 4H | 367 | 59.7% | 0.1180 | 0.1068 |
| USDJPY | 15M | 446 | 40.6% | 0.0259 | 0.0243 |
| USDJPY | 1H | 424 | 44.8% | 0.0481 | 0.0403 |
| USDJPY | 4H | 367 | 61.0% | 0.0922 | 0.0792 |
| XAUUSD | 15M | 405 | 53.8% | 0.1797 | 0.1776 |
| XAUUSD | 1H | 365 | 53.7% | 0.3883 | 0.3747 |
| XAUUSD | 4H | 289 | 58.1% | 0.7414 | 0.5799 |

Interpretation: the current drift baseline is not reliably adding forecast value. It is worse than zero-return on many market/horizon combinations. EURUSD 1H is a promising research lead, not a deployable edge. First correct the evaluation protocol for overlap and uncertainty before claiming improvement.

Latest saved structure snapshot at 2026-12-12 01:45 UTC: BTCUSD NO_ALIGNMENT; EURUSD, XAUUSD and USDJPY WAIT_DATA. These states are point-in-time observations; FX/gold closure and stale completed candles can explain WAIT_DATA. Do not interpret a closed-market WAIT_DATA as a strategy failure.

## Research programme

### Track A — Data integrity and execution reality (priority 1)

- Keep the existing completed-candle archive; measure missing intervals and source freshness by symbol/timeframe.
- Add a durable, time-stamped quote collection path with adequate cadence for spread regimes. Separate provider quotes from MT5 broker quotes.
- Capture MT5 deal-level entry/exit price, commission, swap, fee, close reason, and position identifiers. Reconcile broker truth to the Mktradehome Approved Trades History. Manual/unapproved trades must never enter Mktradehome performance statistics.
- Add data-quality flags for stale, duplicate, malformed, out-of-order, market-closed and provider-mismatch records.
- Do not fabricate order book, volume, news or event data. Add external data only after source, licensing, timestamp and symbol mapping are verified.

### Track B — Market regime intelligence (priority 2)

Build a transparent regime feature set from information available at decision time:
- trend strength and direction: normalized EMA slopes, moving-average separation, directional efficiency;
- range/chop: rolling efficiency ratio, overlap and failed-break frequency;
- volatility state: ATR and realized-volatility percentiles, expansion/contraction;
- structural context: existing confirmed swings, break/retest and sweep observations;
- execution suitability: spread/ATR, quote age, session and market-open state.

Output named states such as TREND_UP, TREND_DOWN, RANGE, VOL_EXPANSION, VOL_CONTRACTION, TRANSITION and DATA_UNRELIABLE. Keep features separate initially; do not add them to production candidate eligibility until they pass controlled tests.

### Track C — Independent strategy hypotheses (priority 3)

Test one hypothesis at a time against the same timestamped data and the production baseline:
1. Existing multi-timeframe EMA/RSI/MACD baseline.
2. Existing V100 short-term 15M trigger + 5M confirmation.
3. Market-structure break/retest and sweep observations.
4. Trend continuation only in strong-trend regimes.
5. Mean reversion only in statistically range-bound regimes.
6. Volatility expansion after compression, with a cost-aware entry threshold.
7. Session-conditioned variants, only when timestamps and broker session behaviour support them.

Each experiment must have a frozen rule definition, code version, market list, horizon, entry/exit rules and cost assumptions before the test window is opened. No parameter fishing on the final test period.

### Track D — Cross-market context (priority 4)

Start with synchronized returns from the four existing instruments only. Test whether EURUSD and USDJPY jointly provide a stable USD-strength context, and whether gold adds independent information. BTCUSD should initially be treated separately. Use rolling correlations and stability checks; correlation is not causation and may reverse. External DXY/futures/order-book feeds are a later optional data acquisition task, not an assumed capability.

### Track E — Forecast calibration (priority 5)

- Evaluate only non-overlapping horizon samples for primary reporting; show overlapping results separately as descriptive.
- Compare drift/volatility to zero-return, random-walk, simple momentum and simple mean-reversion baselines.
- If probabilities are introduced, score with Brier/log loss and reliability buckets on untouched chronological data. Do not publish probability numbers before calibration.
- Use confidence intervals and sample counts; distinguish direction agreement, forecast error, TP-first outcomes and actual trade profitability.

## Mandatory experiment protocol

1. Freeze hypotheses and metrics before each run.
2. Use chronological train/validation/test windows; never random-shuffle time series.
3. Purge/embargo overlapping labels and horizons.
4. Walk forward repeatedly across different market regimes; keep a final untouched holdout.
5. Include executable-side bid/ask, spread, commissions, swap, slippage and missed/rejected fills when source data permits. If unavailable, label results GROSS/INCOMPLETE and do not claim net profitability.
6. Compare to simple baselines and the current production engine on identical periods.
7. Report trade count, expectancy in R, profit factor, max drawdown, time under water, turnover, adverse/favourable excursion, exposure, cost per trade, and results by market/session/regime.
8. Correct for multiple testing and report uncertainty. A single strong backtest is not sufficient.
9. Run shadow-forward tests after historical tests; compare backtest activity and signal selection with live shadow activity.
10. Promote nothing automatically. Any production change requires a reviewed proposal, regression tests, explicit user approval and rollback path.

### Provisional promotion gates

These are conservative research gates, not guarantees of future performance:
- at least 200 completed out-of-sample shadow trades overall and 40 per market for any market-specific claim, with more data required when confidence intervals remain wide;
- positive net expectancy after realistic costs across multiple walk-forward folds;
- no single market, month or regime responsible for nearly all gains;
- acceptable drawdown and stable performance under worse-than-observed spread/slippage assumptions;
- improvement over the production baseline and simple baselines on pre-registered metrics;
- shadow-forward behaviour consistent with the historical replay;
- independent review of data leakage, implementation parity and execution assumptions.

A failed experiment is useful evidence. Retire it or redesign only with a new version and a new untouched test window.

## Safety invariants

- Production engine, Approval Centre and current manual approval flow remain unchanged by research experiments.
- No shadow process writes `trade_signals`, `mt5_trade_queue`, `trades` or production alerts.
- No automatic execution. Real-account new-entry lock stays in place.
- Demo and Real account records remain separate.
- Only trades present in Mktradehome Approved Trades History count as Mktradehome-approved trades.
- Quality scores are not probabilities. No guaranteed-profit or guaranteed-win language.
- Research data and code are versioned; every result records source data range and experiment version.

## Implementation progress

- **Completed in this branch:** added `supabase/functions/research-lab/regime-features.ts`, a pure offline module for directional efficiency, ATR percentile, normalized EMA slope/separation and explicit regime labels. It has five Deno tests covering insufficient data, uptrend, range, volatility expansion, duplicate timestamps and no future-data fetching.
- **Completed validation:** dedicated Research Lab type-check and unit-test workflow passed on the latest tested code commit. The existing production/shadow engine and dashboard regression workflow also passed.
- The module is not imported by production functions, is not deployed, and has no path to signals, approvals, alerts, queues or orders.

## Immediate next engineering tasks

1. Build a data-quality/coverage report that identifies gaps and stale intervals by market/timeframe.
2. Build a non-overlapping forecast evaluation report and add baseline comparisons.
3. Extend the V100 shadow backtest to compare each hypothesis on identical chronological windows and cost scenarios.
4. Improve quote/deal collection before making execution-cost claims.
5. Add a Research Lab dashboard section only after the data contract and report outputs are stable.

## External research notes

Recent literature supports disciplined, cost-aware testing rather than model complexity:
- A 2026 retail-accessible FX study reports that several commonly available short-horizon strategies do not survive costs and multiple-testing corrections: https://papers.ssrn.com/sol3/papers.cfm?abstract_id=6871118
- A 2026 crypto microstructure study reports that feature predictability can be small and that transaction costs can erase five-minute strategies: https://www.frontiersin.org/journals/blockchain/articles/10.3389/fbloc.2026.1811716/full
- A 2026 intraday multi-asset study finds only a subset of models remain profitable after realistic costs: https://www.frontiersin.org/journals/applied-mathematics-and-statistics/articles/10.3389/fams.2026.1888767/full
- A 2026 backtest objective study focuses on reducing overfitting and data snooping: https://www.mdpi.com/1911-8074/19/1/60

These studies are research references, not proof that their reported strategies transfer to Exness MT5 or Mktradehome's symbols and data.


## Follow-up evidence: non-overlapping forecast evaluation and data integrity

A second, read-only database audit was run after the initial report. The recursive selection chooses the earliest realized forecast per symbol/horizon, then advances by the forecast horizon so selected forecast windows do not overlap. This avoids treating dense overlapping forecast snapshots as independent evidence. It is still descriptive and does not provide statistical confidence intervals or trade P&L.

| Market | Horizon | Non-overlap N | Direction agreement | Model MAE (%) | Zero-return MAE (%) |
|---|---|---:|---:|---:|---:|
| BTCUSD | 15M | 168 | 48.8% | 0.2830 | 0.2699 |
| BTCUSD | 1H | 61 | 52.5% | 0.5916 | 0.5203 |
| BTCUSD | 4H | 26 | 50.0% | 1.3925 | 1.2873 |
| EURUSD | 15M | 119 | 54.6% | 0.0277 | 0.0282 |
| EURUSD | 1H | 42 | 61.9% | 0.0643 | 0.0653 |
| EURUSD | 4H | 19 | 47.4% | 0.1686 | 0.1260 |
| USDJPY | 15M | 119 | 42.0% | 0.0250 | 0.0239 |
| USDJPY | 1H | 42 | 52.4% | 0.0461 | 0.0433 |
| USDJPY | 4H | 20 | 55.0% | 0.1192 | 0.0780 |
| XAUUSD | 15M | 108 | 49.1% | 0.1752 | 0.1694 |
| XAUUSD | 1H | 40 | 52.5% | 0.2898 | 0.2901 |
| XAUUSD | 4H | 19 | 57.9% | 0.9093 | 0.6420 |

The non-overlap sample makes the limitations clearer. EURUSD 1H remains a possible research lead (42 observations only); several other model/horizon pairs are worse than a zero-return forecast on MAE. These forecast metrics must not be confused with trading expectancy or TP-first win rate.

### Quote archive integrity

| Market | Quote rows | Stale/older-than-30s flags | Duplicate timestamps | Median capture interval | 90th percentile capture interval |
|---|---:|---:|---:|---:|---:|
| BTCUSD | 701 | 0.0% | 0 | 299s | 325.5s |
| EURUSD | 454 | 1.1% | 0 | 298s | 330.8s |
| USDJPY | 459 | 0.9% | 0 | 299s | 336.0s |
| XAUUSD | 425 | 0.5% | 0 | 300s | 336.4s |

Quotes are generally fresh when captured, but the archive is sampled roughly every five minutes. This is not tick data and cannot reconstruct intrabar spread spikes, queue position, order-book depth or precise slippage. Do not use it to claim microstructure alpha. Higher-frequency quote collection needs a separately verified data path and must not add load or risk to the production signal service.

### Candle integrity

The current archive audit found zero invalid OHLC rows and zero adjacent duplicate/out-of-order timestamps in the inspected per-market/timeframe sequences. Gaps above 1.5 expected bar intervals were observed: BTCUSD 0–7 per timeframe, EURUSD 2–9, USDJPY 4–9 and XAUUSD 6–13. These are gap flags, not confirmed missing-data defects; FX/metal market closures and provider outages must be distinguished with a verified session calendar before any bars are repaired or synthesized.

## New isolated research helpers added in the follow-up branch

- `forecast-evaluation.ts`: greedy non-overlapping forecast evaluation, with direction agreement, model MAE, zero-return MAE and interval coverage.
- `data-quality.ts`: OHLC validation, timestamp-order/duplicate checks and descriptive interval-gap reporting.
- Deno tests for both helpers and a dedicated GitHub Actions workflow.
- These remain pure offline helpers; they are not connected to production or deployed as an Edge Function.
