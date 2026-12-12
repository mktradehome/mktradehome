# Unified Evidence Shadow Layer

Date: 2026-12-12  
Version: `unified-evidence-shadow-v1`

## Purpose

Bring independent evidence sources into one inspectable snapshot per market without changing the production trading path. This is a shadow research layer only.

## Inputs

- **Production technical candidate:** latest saved `trade_signals` BUY/SELL candidate within its existing 10-minute lifetime, including its independent engine proof and existing GOOD AND CLEAR / NORMAL classification.
- **Exness MT5 demo archive:** latest completed candle for M5, M15, H1 and H4 from `research_mt5_candle_staging`, restricted to Exness-MT5Trial10. The source remains distinct from BiQuote.
- **Market Structure:** latest saved `market_structure_shadow_snapshots` direction, state and age.
- **Market Foresight:** latest forecast direction, model, horizon, age and evaluation state. Its probabilities are explicitly excluded because all current forecast rows report `probabilities_calibrated=false`.
- **Quote archive:** latest BiQuote quote age, market state, spread and stale flag.

## Shadow classifications

- `GOOD_AND_CLEAR`: fresh, valid technical candidate; fresh/open quote; all four MT5 demo timeframes fresh; fresh Market Structure agrees; fresh Foresight direction does not conflict.
- `NORMAL`: valid fresh candidate and quote without a hard conflict, but one or more corroborating sources are missing, stale or incomplete.
- `WAIT`: no fresh candidate, invalid/expired technical proof, stale/closed quote, or direct Market Structure conflict.

These labels do not represent win probabilities or approval decisions. The technical score remains a quality score only. Uncalibrated forecast probabilities are not used. Foresight direction is a corroborating observation, not an execution trigger.

## Storage and security

- Snapshot table: `public.unified_evidence_shadow_snapshots`.
- RLS enabled. No anon access. Authenticated SELECT is restricted to the configured dashboard owner. Service role may insert snapshots.
- Edge Function: `unified-evidence-shadow`, version 2, JWT verification enabled; it also verifies the authenticated dashboard user server-side.
- Dashboard panel: `unified-evidence-shadow-ui.js`; manual **Run evidence check** action invokes the shadow function, then reads the saved snapshots.
- No cron schedule is enabled yet. Initial runs are deliberately manual so the first results can be inspected.

## Hard safety boundary

The evaluator only reads the source tables listed above and inserts into `unified_evidence_shadow_snapshots`. It does not write to `trade_signals`, Approval Centre tables, MT5 bridge snapshots, order/close queues, or execution settings. It cannot place, approve, modify or close trades.

## Initial source audit

- MT5 demo staging currently contains 26,555 rows across the 16 symbol/timeframe combinations. The collector has been active, but several higher-timeframe candles naturally lag the latest M5 observation; the evaluator checks freshness per timeframe and never fills gaps.
- Market Foresight currently has 6,300 forecast rows approximately; recent outcome rows exist, but zero forecasts have calibrated probabilities. This source is retained as directional context only.
- Market Structure currently has 411 snapshots per market. Latest snapshots for some markets reported WAIT_DATA / stale candle inputs, which must remain visible as missing evidence rather than being treated as confirmation.
- The unified snapshot table is empty until the first authenticated dashboard run. Deployment and access-control checks passed; end-to-end invocation still requires the dashboard's signed-in session.

## Validation gate before any production integration

1. Run the shadow check and inspect all four markets.
2. Confirm source ages, missing-candle reasons and conflict reasons are correctly surfaced.
3. Collect a sufficiently broad sample across market sessions and market regimes.
4. Evaluate the shadow classifications against outcomes with costs and realistic execution assumptions.
5. Only propose an Approval Centre evidence display after validation. Do not weaken or bypass its independent proof, freshness, price, expiry or manual-approval checks.

## Follow-up implementation and source audit — 2026-12-12

- Edge Function advanced to v3. The technical candidate lookup is now explicitly scoped to the configured dashboard owner's `user_id`, in addition to symbol, BUY/SELL status and the existing 10-minute freshness window.
- Unified Evidence Lab now displays each MT5 timeframe's individual age/freshness and the age of Structure, Foresight and quote evidence. Missing ages are shown as unavailable, not as zero.
- Live source audit at approximately 2026-12-12 04:01 UTC: BTCUSD had fresh BiQuote data and current Foresight/Structure observations, but Structure reported `NO_ALIGNMENT` / WAIT. EURUSD, XAUUSD and USDJPY quote and Foresight archives were stale (last observations around 2026-12-11 03:55 UTC); their latest MT5 candles also predated the market pause. Latest Structure snapshots for those three markets reported `WAIT_DATA`.
- Latest saved production technical candidate was BTCUSD SELL at 2026-12-11 22:25 UTC, outside the evaluator's 10-minute window at audit time. Therefore the current source state should produce WAIT/no-candidate results rather than manufacture a fresh signal.
- The shadow snapshot table remains empty until a signed-in dashboard user presses **Run evidence check**. No end-to-end run has been claimed. Function logs show no invocation yet.
- Security advisor review found no missing-policy finding for `unified_evidence_shadow_snapshots`. Existing unrelated advisor findings on other tables/functions were not modified as part of this work.
