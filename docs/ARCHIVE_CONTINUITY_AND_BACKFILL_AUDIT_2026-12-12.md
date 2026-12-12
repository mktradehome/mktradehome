# Mktradehome Archive Continuity Audit — 2026-12-12

**Scope:** read-only investigation. No production functions, database rows, cron schedules, trading rules or account settings changed.

## 1. Confirmed archive discontinuities

The candle archive contains valid OHLC values in the inspected rows, but the timestamp series is not continuous. The following counts use a descriptive threshold of more than 1.5 expected bar intervals; they are flags, not proof of missing market data because FX and metals have market closures.

| Market | 5M flagged gaps | Largest 5M gap | 15M flagged gaps | Largest 15M gap |
|---|---:|---:|---:|---:|
| BTCUSD | 7 | 750,300s | 4 | 649,800s |
| EURUSD | 11 | 962,400s | 4 | 688,500s |
| USDJPY | 15 | 962,400s | 4 | 688,500s |
| XAUUSD | 12 | 1,028,700s | 13 | 747,900s |

Some gaps are multi-day. For example, 5M archive rows by week show BTCUSD has no rows between 2026-11-25 22:15 UTC and 2026-12-04 14:40 UTC; EURUSD and USDJPY have no 5M rows for the week beginning 2026-11-30; XAUUSD also has no rows for that week. This is not a small intraday gap and must be resolved before historical replay or cross-market modelling is treated as dependable.

The audit found zero invalid OHLC rows and zero adjacent duplicate/out-of-order timestamps in the inspected sequences. That does not make the archive complete.

## 2. Why cron success did not prove archive health

The active `mktradehome-market-monitor` cron schedule is `*/5 * * * *`. Its SQL command calls `net.http_post` to enqueue a request to the Edge Function. Historical `cron.job_run_details` rows report `return_message = '1 row'` and very short durations; that proves the enqueue statement succeeded, not that the Edge Function completed its data fetch and database writes.

The deployed source requests BiQuote OHLC with `limit=240`, then inserts only candles newer than the latest archived timestamp. If the archive falls behind beyond the provider's rolling response window, this code path cannot recover the entire missed period merely by resuming the five-minute schedule. A successful new candle insert does not prove older gaps were repaired.

The historical Edge Function logs for the original gap period were not available in the inspected log window, so the exact cause of each gap remains unconfirmed. Do not blame the provider or cron without evidence.

## 3. Provider recovery opportunity — not yet verified

BiQuote's published API reference describes `GET /api/{symbol}/ohlc` with:
- interval selection including 5m, 15m, 1h and 4h;
- `from` and `to` ISO timestamps;
- a `limit` parameter up to 1,000;
- a response containing OHLC bars and an `isOpen` flag for the currently forming candle.

This suggests a bounded historical backfill may be possible, but the exact historical date-range behaviour and retention for our four symbols have not yet been tested against the live endpoint. The documentation also describes a rolling OHLC window; the range parameters must be tested rather than assumed to provide unlimited history.

Reference: https://api.biquote.io/docs/

## 4. Safe backfill protocol

Do not write provider results directly into the production archive until a read-only preview passes all checks.

1. Probe a known missing range for one symbol and timeframe using `from`/`to`; record HTTP status, response schema, requested range, returned range and count.
2. Verify symbol identity, timeframe identity, UTC open-time interpretation, chronological order, unique timestamps, OHLC validity and whether the current forming candle is excluded.
3. Compare the returned first/last candles with existing archive neighbours. Reject unexplained discontinuities and mismatched price scales.
4. Preserve provenance for every row (provider, retrieval time, original candle time, request range and validation status).
5. Backfill in bounded chunks with rate limits and idempotent keys `symbol,timeframe,candle_time`. Never synthesize bars.
6. Write to a staging table or a dry-run report first. Promote validated rows only after a before/after diff and duplicate check.
7. Re-run the gap audit after every batch. If provider history is unavailable, use verified MT5-exported rates as a separately attributed source; never silently blend feeds.
8. Add archive freshness and gap alerts based on actual Edge Function response logs, not only cron enqueue status.

## 5. Cross-market context is not ready for signal use

Synchronized 5M log-return correlations were calculated from same-timestamp observations. Pair correlations changed substantially across the three weeks with adequate aligned observations:

| Pair | Week of Nov 16 | Week of Nov 23 | Week of Dec 7 |
|---|---:|---:|---:|
| BTCUSD / EURUSD | +0.144 | +0.145 | -0.508 |
| BTCUSD / USDJPY | +0.347 | +0.453 | +0.598 |
| BTCUSD / XAUUSD | +0.458 | +0.500 | +0.685 |
| EURUSD / USDJPY | -0.234 | -0.151 | -0.897 |
| EURUSD / XAUUSD | +0.209 | +0.249 | -0.585 |
| USDJPY / XAUUSD | +0.253 | +0.211 | +0.659 |

The week beginning 2026-11-30 had insufficient common 5M data for these pair calculations. The sample is short, incomplete and affected by missing periods. These correlations are descriptive only—not stable relationships, predictive evidence or trade filters. Any future cross-market feature must be tested with synchronized, gap-audited, point-in-time returns and rolling out-of-sample stability.

## 6. Next engineering sequence

1. Build a provider range-query preview and schema validation test; do not write rows.
2. Establish whether the missing dates can actually be retrieved for all four symbols/timeframes.
3. If verified, implement an authenticated, read-only preview endpoint and a separate, manually triggered, bounded backfill path with explicit dry-run and audit logging.
4. Add a durable archive-health monitor that distinguishes missing data, expected market closures, provider staleness and failed Edge Function requests.
5. Only after data continuity improves, build and evaluate rolling cross-market context.
6. Keep all of this outside the production signal and execution path until independently validated.

## Safety invariants

- No live engine or Approval Centre changes in this audit.
- No automatic execution; real-account entry lock remains unchanged.
- Research/backfill code must never create trade signals, approval rows, queue items, alerts or orders.
- Never treat an HTTP enqueue as proof of successful archival.
- Never fill gaps with invented candles or silently combine sources.
