# Mktradehome Market Structure Shadow v1

Isolated, read-only market-structure analysis for BTCUSD, EURUSD, XAUUSD and USDJPY.

## What it measures
- Confirmed swing highs/lows using two completed candles on each side.
- HH/HL and LH/LL market structure.
- Close-confirmed break of structure (BOS).
- Wick-through-and-close-back liquidity sweeps.
- ATR-tolerant break/retest observations.
- Weighted 4H/1H/15M/5M confluence.

## Safety contract
This is an observation engine only. It does not create trade signals, approval rows, queue items, alerts or orders. A STRUCTURE_CONFIRMED_SHADOW result is not an instruction to trade and has no entry, stop, target, probability or profitability claim. Any missing/stale timeframe forces WAIT_DATA.

## Runtime
POST to the Supabase Edge Function `market-structure-shadow` with header `x-monitor-secret` set to the existing MARKET_MONITOR_SECRET. No secret belongs in browser code or a public dashboard bundle.

The function reads fresh completed OHLC candles from the market-data provider and persists only isolated observations to `market_structure_shadow_snapshots`. It never writes production signals, approvals, queue items or trades. Authenticated dashboard users have read-only access to these snapshots.
