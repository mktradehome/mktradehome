# Research Lab — Regime Features v0.1

This directory contains a pure, offline research helper. It is not imported by the production market monitor, approval functions, MT5 bridge or execution code.

## Current feature set

- Directional efficiency ratio over a configurable completed-candle window.
- ATR and its trailing-window percentile rank.
- EMA20/EMA50 separation normalized by ATR.
- EMA20 slope normalized by ATR.
- Transparent regime labels: TREND_UP, TREND_DOWN, RANGE, VOL_EXPANSION, VOL_CONTRACTION and TRANSITION.

## Data contract

Input must be chronological, unique, valid OHLC candles. The caller must pass only candles completed at the simulated decision timestamp. This helper does not fetch data, access the database, infer volume/order-book depth, or create trade candidates. It deliberately returns INSUFFICIENT_DATA rather than guessing.

Thresholds are research defaults, not optimized production parameters. They must be evaluated in walk-forward tests before any use in candidate ranking or trading decisions.

## Run tests

```sh
deno check supabase/functions/research-lab/regime-features.ts supabase/functions/research-lab/regime-features.test.ts
deno test supabase/functions/research-lab/regime-features.test.ts
```
