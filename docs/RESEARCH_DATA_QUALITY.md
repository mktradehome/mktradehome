# Mktradehome Research Data Quality Contract

Status: research specification; additive documentation only.

## Purpose
This document defines when market data may be used to investigate market behaviour, compare signal methods, or support a future production decision. A large dataset is not automatically a trustworthy dataset. Every observation must retain its source, clock, instrument, timeframe, and known limitations.

## Current source separation

| Source | Intended use | Production use |
|---|---|---|
| BiQuote live quotes and rolling OHLC | Current monitoring and the existing production feed | Existing production path only |
| `market_candle_archive` | Historical archive of candles collected by the production monitor | Not a complete deep-history source; coverage must be checked per symbol/timeframe |
| `research_mt5_candle_staging` | Exness-MT5Trial10 demo candles for independent comparison | Never read by production signal or approval functions |
| Market Structure Shadow | Observation-only structure research | No approvals or orders |
| Market Foresight | Forecast research and outcome measurement | Not calibrated; no production authority |

Do not silently combine BiQuote and Exness candles. First align instrument contract, price basis, candle boundaries, broker timezone/DST, and missing-bar behaviour. Keep raw source timestamps available for every transformation.

## Latest database coverage snapshot

A read-only query grouped rows by source, symbol, and timeframe.

- `research_mt5_candle_staging`: zero rows at the time of inspection. The collector has been deployed but has not yet been compiled and run in the Exness demo terminal.
- `market_candle_archive`: coverage is uneven. The inspected first/last timestamps and row counts are recorded below.

| Symbol | M5 rows / first → last UTC | M15 rows / first → last UTC | H1 rows / first → last UTC | H4 rows / first → last UTC |
|---|---|---|---|---|
| BTCUSD | 3,770 / 2026-11-18 07:55 → 2026-12-12 02:10 | 1,632 / 2026-11-17 03:45 → 2026-12-12 02:00 | 657 / 2026-11-12 03:00 → 2026-12-12 01:00 | 318 / 2026-10-20 00:00 → 2026-12-11 20:00 |
| EURUSD | 2,645 / 2026-11-18 07:50 → 2026-12-11 03:50 | 1,145 / 2026-11-17 03:45 → 2026-12-11 03:30 | 527 / 2026-11-10 03:00 → 2026-12-11 02:00 | 278 / 2026-10-09 00:00 → 2026-12-10 20:00 |
| USDJPY | 2,643 / 2026-11-18 07:45 → 2026-12-11 03:50 | 1,145 / 2026-11-17 03:45 → 2026-12-11 03:30 | 527 / 2026-11-10 03:00 → 2026-12-11 02:00 | 278 / 2026-10-09 00:00 → 2026-12-10 20:00 |
| XAUUSD | 2,386 / 2026-11-18 06:55 → 2026-12-11 03:50 | 1,049 / 2026-11-17 01:45 → 2026-12-11 03:30 | 502 / 2026-11-09 19:00 → 2026-12-11 02:00 | 277 / 2026-10-09 00:00 → 2026-12-10 20:00 |

These are archive coverage boundaries, not proof that every interval between them is complete. The archive has known multi-day gaps. A future data-quality job must report missing intervals and continuity per timeframe, not just min/max timestamps or total row count.

The BTC archive has later timestamps than the other three markets in this snapshot. This is an archive observation only; it does not establish that the current live provider feed is stale or healthy. Live quote freshness must be checked from a fresh provider response at decision time.

## MT5 candle collector: limitations and acceptance

The demo-only collector is intentionally isolated:
- Only `Exness-MT5Trial10` is accepted by both EA and ingest endpoint.
- It uploads completed M5/M15/H1/H4 candles for BTCUSDm, EURUSDm, XAUUSDm, USDJPYm.
- It writes only to `research_mt5_candle_staging`.
- It has no trade placement, modification, close, queue, approval, or signal code.
- The existing bridge secret must remain private and be entered only in the EA input.

Before its data is used:
1. Compile the EA in MetaEditor with zero errors and warnings.
2. Run it on the demo terminal only and verify successful uploads.
3. Confirm nonzero row counts for all expected symbols/timeframes.
4. Check duplicate keys, chronological ordering, OHLC geometry, bar closure, missing intervals, and received-at delays.
5. Compare overlapping Exness and BiQuote candles after matching contract and time boundaries.
6. Verify broker UTC offset across daylight-saving changes. The collector preserves broker timestamps and the offset observed at upload; one current offset must not be assumed correct for all historical dates.
7. Keep source-specific series separate until all alignment checks pass.

The collector's in-memory upload checkpoint resets when the EA restarts. Re-uploading is designed to be idempotent through the staging table's unique key and endpoint upsert. This may repeat network transfer after restart but should not create duplicate logical candle rows.

## Research requirements before a strategy claim

### Data integrity
- Measure missing bars and irregular intervals per symbol/timeframe.
- Detect duplicate timestamps, invalid OHLC, impossible jumps, stale quotes, and inconsistent candle boundaries.
- Retain source, broker symbol, canonical symbol, contract specification, timestamp basis, and collection time.
- Do not treat tick volume as exchange-traded volume. Keep MT5 tick volume and real volume as separate fields; a zero real-volume field is not evidence of zero market activity.
- For OTC FX/CFDs, a broker's depth-of-market display is broker-specific liquidity/quotes, not a consolidated global order book.

### Fair model evaluation
- Use chronological train/validation/test splits. Never randomly shuffle time series.
- Prevent overlapping forecast horizons from leaking into evaluation; report non-overlapping results as well as the exact selection rule.
- Compare against simple baselines, including zero-return and persistence forecasts.
- Include bid/ask spread, commission, swap, slippage, financing, and realistic fill/stop assumptions wherever data permits.
- Report results by symbol, timeframe, market regime, session, and direction; also report aggregate results without allowing one market to hide another.
- Show sample size, confidence intervals or uncertainty, maximum drawdown, expectancy in R, profit factor, turnover, and cost sensitivity.
- Keep a genuinely untouched out-of-sample period. Do not tune thresholds on the final test period.
- Treat a score as a score, not a win probability, unless probability calibration has been independently demonstrated.

### Promotion gates
A research feature remains shadow-only until:
1. Its data passes integrity and source-alignment checks.
2. Its hypothesis and success metric are written before testing.
3. It beats relevant baselines after realistic costs on an untouched out-of-sample period.
4. Results are stable enough across markets/regimes and have adequate sample size.
5. A separate shadow run reproduces the result without production writes.
6. The change is reviewed and explicitly approved before any production integration.

No single backtest, high directional hit rate, or short winning streak is sufficient evidence.

## Current known research conclusions

- The existing Market Foresight baseline has not demonstrated reliable aggregate predictive improvement over a zero-return baseline in the latest non-overlapping audit. It must not control production decisions.
- Cross-market correlations changed substantially across the limited observed sample. They are not currently eligible as signal features.
- Market Structure Shadow is an observation tool, not a validated entry system.
- BiQuote OHLC is a rolling window and did not provide the known missing historical period in the range probe.
- More data is useful only if its provenance, time alignment, completeness, and costs are measured.

## Safety boundary

This work does not authorize live trading, automatic execution, removal of approval checks, or changes to the production strategy. Demo/manual review remains the only permitted path for any future execution testing. The Real-account new-entry lock must remain in place until a separate, evidence-based safety review is completed.
