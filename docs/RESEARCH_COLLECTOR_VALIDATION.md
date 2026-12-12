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

- **26,551 rows** across **16** symbol/timeframe combinations.
- Symbols: BTCUSD, EURUSD, XAUUSD, USDJPY.
- Timeframes: M5, M15, H1, H4.
- Collector version on every inspected row: `research-mt5-candle-collector-1.0.3`.
- Account server on every inspected row: `Exness-MT5Trial10`.
- Oldest candle: `2026-11-22 03:35:00 UTC`.
- Newest candle: `2026-12-12 03:30:00 UTC`.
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

## Decision

**Terminal-tested and data-ingest verified for isolated demo research.** Keep the table source-separated from BiQuote/production candles. Before any research result uses it, apply explicit coverage checks and exclude or label unresolved intervals. No production signal rules, Approval Centre settings, real-account state, or execution permissions were changed.

## Cross-source timestamp and price comparison — 2026-12-12

- Compared the Exness MT5 staging rows against the existing BiQuote archive after normalizing timeframe labels (M5 ↔ 5M, M15 ↔ 15M, H1 ↔ 1H, H4 ↔ 4H).
- Found **13,452 exact symbol/timeframe/timestamp overlaps** spanning all 16 combinations. This supports the UTC timestamp alignment for the overlapping sample; it does not prove every historical candle is complete.
- On those exact overlaps, average absolute close-price difference was **0.00487%**, median close difference was small, and the 95th percentile was **0.00866%**. The maximum observed difference was **0.22534%** (BTCUSD 15M, 2026-11-22 05:00 UTC).
- Candle open/close direction agreed on **98.134%** of exact overlaps. Differences are consistent with distinct broker/provider feeds and occasional outliers; the series are not interchangeable.
- **Decision:** keep Exness MT5 and BiQuote candles separate. Do not concatenate or substitute one source for the other. Any comparative research must preserve source labels, use exact timestamp joins, report feed disagreement, and investigate material outliers before relying on them.
