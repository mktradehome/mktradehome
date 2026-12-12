# Mktradehome MT5 Research History Collector

## Purpose

A separate read-only MetaTrader 5 Expert Advisor that copies completed Exness demo candles into a source-isolated research staging table. It exists because the BiQuote OHLC endpoint does not return the older missing periods in our current archive.

## Hard safety boundary

- Demo-only: the ingest endpoint accepts only `Exness-MT5Trial10`.
- The EA contains no trade library, order placement, order modification, position close, or trade queue logic.
- It uploads market history only; it does not send account numbers, balances, positions, credentials other than the existing bridge secret, or trade instructions.
- It writes only to `research_mt5_candle_staging`, never to the production `market_candle_archive`.
- It cannot create signals, approvals, alerts, queue items or orders.
- Do not attach it to the real account. The server-side allowlist rejects the Real server.

## Data collected

Broker symbols: `BTCUSDm`, `EURUSDm`, `XAUUSDm`, `USDJPYm`.

Timeframes: M5, M15, H1, H4.

Fields: broker server, broker symbol, canonical symbol, timeframe, broker candle timestamp, normalized UTC timestamp, server UTC offset observed at collection, OHLC, tick volume, real volume and collector version. No account number is stored.

The initial default is the most recent 20 days. The EA requests only completed candles and uploads batches of at most 400. It retries missed bars from the last successfully uploaded timestamp on later timer runs. Re-running the initial sync is idempotent.

### Timezone caution

MT5 bar times are broker-server times. The collector records the server UTC offset observed during each upload and preserves the original broker timestamp so the conversion can be audited. Historical bars spanning a broker daylight-saving transition may require offset correction. Until that is verified, this staging data must not be merged into the UTC BiQuote archive or used for cross-source model evaluation.

## Install (only after the PR is merged, migration applied and endpoint deployed)

1. In MT5, confirm the terminal is logged into the Exness demo server `Exness-MT5Trial10`.
2. Open MetaEditor and create an Expert Advisor file named `MktradehomeResearchHistoryCollector.mq5`.
3. Paste the complete source from this folder and compile. Do not replace or edit the existing Mktradehome bridge EA.
4. In MT5, open **Tools → Options → Expert Advisors** and add this WebRequest address to the allowed list: `https://pjwqyveitncygamaaybi.supabase.co`.
5. Attach the new EA to any chart while the demo account is selected.
6. In its inputs, leave the four broker symbols and 20-day history default. Enter the existing private bridge secret in the EA input only. Never paste the secret into chat, GitHub, screenshots or logs.
7. Confirm the Experts tab reports successful research candle uploads. A rejected server, bad timestamp or invalid candle must be investigated—not bypassed.

## Validation status

The TypeScript ingest validator and Deno tests are covered by GitHub Actions. The MQL5 source is statically checked to contain no trading API calls, but it still requires compilation in MetaEditor and a controlled demo-terminal test. The staging-table migration has been applied and the protected ingest Edge Function is active (version 1). The MQL5 source still requires compilation in MetaEditor and a controlled demo-terminal test before any rows are collected.
