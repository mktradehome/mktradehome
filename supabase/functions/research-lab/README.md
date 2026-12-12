# Research Lab — Data Integrity and Forecast Evaluation

Offline, pure TypeScript helpers. These modules do not connect to Supabase, create signals, modify approvals, or execute trades.

## Forecast evaluation
`forecast-evaluation.ts` selects a greedy non-overlapping sample independently per symbol and horizon. It reports direction agreement, forecast MAE, zero-return MAE and interval coverage. It evaluates forecast accuracy, **not** trading profitability or executable fills.

## Data quality
`data-quality.ts` audits OHLC validity, duplicate/out-of-order timestamps and large time gaps. Gap flags are descriptive only; callers must use market-session metadata to distinguish expected closures from missing data.

## Run
```sh
deno check supabase/functions/research-lab/*.ts
deno test supabase/functions/research-lab/*test.ts
```
