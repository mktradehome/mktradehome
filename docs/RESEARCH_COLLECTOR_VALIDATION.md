# Research MT5 Candle Collector — Validation Record

**Validated:** 2026-12-12 (UTC)  
**Collector:** `research-mt5-candle-collector-1.0.3`  
**MT5 server:** `Exness-MT5Trial10` (demo only)  
**Destination:** `public.research_mt5_candle_staging`

## External terminal test

- User compiled the v1.03 MQL5 source in MetaEditor: **0 errors, 0 warnings**.
- Attached to a BTCUSDm chart while logged in to the configured Exness demo server.
- Successful upload messages were observed for the four supported markets and all four timeframes.
- Supabase rows confirm successful end-to-end uploads from the actual terminal, not just a local compile or preview deployment.

## Database evidence (point-in-time snapshot)

- **26,552 rows** across **16** symbol/timeframe combinations.
- Symbols: BTCUSD, EURUSD, XAUUSD, USDJPY.
- Timeframes: M5, M15, H1, H4.
- Collector version on every inspected row: `research-mt5-candle-collector-1.0.3`.
- Account server on every inspected row: `Exness-MT5Trial10`.
- No future-dated rows.
- No duplicate (account_server, broker_symbol, timeframe, candle_time) keys.
- Zero invalid OHLC geometry rows and zero negative volume rows.

## Storage and access controls

- RLS is enabled on the staging table.
- No RLS policies grant direct table access to client roles.
- Table grants are limited to `postgres` and `service_role`; no `anon` or `authenticated` table grants were found.
- The ingest Edge Function checks the private `x-bridge-secret` before parsing and writing, validates the demo server, symbol, timeframe, chronological timestamps, completed-candle status, OHLC geometry and non-negative integer volumes, then upserts using the unique candle key.
- Database constraints independently restrict the server, symbols, timeframes, positive prices, OHLC geometry and non-negative volumes.
- The collector source contains no order, position-open, modify, or close calls. It is not connected to the production signal/approval/execution path.

## Coverage caveats

- FX weekend closures and the observed daily session breaks are retained as real gaps; no synthetic candles were inserted.
- A small number of isolated 10-minute M5 gaps remain unexplained by this database-only audit (including BTCUSD on 2026-12-06 and 2026-12-08, and one 2026-12-08 interval shared by the FX/metals symbols). They remain flagged; do not silently fill them or treat this sample as perfectly continuous.
- This 20-day staging sample is suitable for further archive validation and research development, not by itself sufficient for a robust long-horizon backtest or a claim of strategy profitability.
- Exness server UTC offset is stored as zero, based on the documented GMT+0 server-time basis. Validate this again if the broker changes its server-time policy.

## Cross-source timestamp and price comparison — 2026-12-12

- Compared Exness MT5 staging rows against the existing BiQuote archive after exact timeframe normalization (M5 ↔ 5M, M15 ↔ 15M, H1 ↔ 1H, H4 ↔ 4H).
- Found **13,452 exact symbol/timeframe/timestamp overlaps** across all 16 combinations in the original comparison snapshot. This supports timestamp alignment for the overlapping sample; it does not prove every historical candle is complete.
- Across that original overlap set, average absolute close-price difference was **0.00487%**, 95th percentile **0.00866%**, and maximum **0.22534%**. Candle open/close direction agreed on **98.134%** of overlaps.
- Follow-up per-market/timeframe aggregation confirmed that disagreement is not uniform. The largest observed BTCUSD M15 close difference remained 0.225337% at 2026-11-22 05:00 UTC. Three BTCUSD M15 overlaps exceeded 0.05%; one BTCUSD M5 overlap exceeded 0.05%. USDJPY M5 had seven overlaps above 0.05%, with 68 direction disagreements across 1,946 overlaps. These require source-aware treatment, not blind merging.
- The BTCUSD M15 outlier candle had MT5 OHLC 59181.85 / 59197.90 / 58826.65 / 58849.82 versus BiQuote 59181.93 / 59201.19 / 58967.42 / 58982.73. Adjacent matched candles at 04:30 and 04:45 were much closer; the 05:15 candle existed in MT5 but was absent from BiQuote, while 05:30 was again present in both. This points to a localized feed/candle discrepancy or missing BiQuote observation; available data does not prove which provider is correct.
- USDJPY M5 around 2026-12-08 22:05–22:30 UTC showed repeated, consistent level differences between feeds over consecutive matched bars. This is evidence of feed-price divergence, not a timestamp gap. Do not shift timestamps to force price agreement.
- **Decision:** keep Exness MT5 and BiQuote candles separate. Do not concatenate or substitute one source for the other. Comparative research must preserve source labels, use exact timestamp joins, report feed disagreement, and quarantine material outliers or directional conflicts for source-specific review.

## Research test gate

Before any strategy backtest uses these candles:
1. Select one source for the entire test run; never switch sources to patch missing intervals.
2. Require exact timeframe cadence and explicit coverage reporting for every symbol and timeframe.
3. Exclude or mark unresolved gaps; never synthesize candles.
4. Report overlap count, close-difference distribution, direction disagreements, and material OHLC outliers separately.
5. Keep gross mid-price results labelled as incomplete until spread, commission, swap, slippage, and broker execution effects are modelled.
6. Keep all tests read-only and shadow-only; no production signal, approval, real-account, or execution changes.

## Decision

**Terminal-tested and data-ingest verified for isolated demo research.** Cross-source checks confirm timestamp overlap but also reveal material feed-specific differences. The dataset is suitable for continued source-aware research and test-harness development, not yet for a robust long-horizon profitability conclusion. No production signal rules, Approval Centre settings, real-account state, or execution permissions were changed.


## Follow-up cadence-gap test

- Recomputed consecutive-candle intervals independently for each MT5 symbol/timeframe. Repeated 10-minute FX M5 intervals from 21:55 to 22:05 UTC and XAUUSD H1 intervals from 21:00 to 23:00 UTC align with recurring daily session breaks in this sample; retain them as closed-session gaps, not missing candles.
- A separate 10-minute interval from 19:15 to 19:25 UTC occurred across EURUSD, USDJPY and XAUUSD M5 on 2026-12-08, suggesting a shared collector/terminal interruption or missing upload rather than a market-wide closure. It remains unexplained and must be flagged.
- BTCUSD M5 also had isolated 10-minute intervals on 2026-12-06 07:15–07:25 UTC and 2026-12-08 19:15–19:25 UTC. The latter overlaps the multi-market interval above. These remain unresolved; do not fill them.
- The cadence check therefore distinguishes recurring scheduled session breaks from isolated/unexplained interruptions, but does not yet certify full continuity. Historical tests must reject or explicitly segment intervals with unresolved gaps.
