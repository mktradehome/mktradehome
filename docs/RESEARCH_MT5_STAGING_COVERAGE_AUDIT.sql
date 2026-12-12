-- Mktradehome research MT5 staging coverage audit
-- READ ONLY: run in the Supabase SQL editor. This file creates no tables and changes no data.
-- Important: large intervals include weekends/market closures as well as possible missing data.
-- Treat these as candidate gaps for inspection, not automatically as collector failures.

-- 1) Per-source coverage summary.
with frame_seconds(timeframe, expected_seconds) as (
  values ('M5', 300), ('M15', 900), ('H1', 3600), ('H4', 14400)
),
ordered as (
  select
    s.source,
    s.account_server,
    s.symbol,
    s.broker_symbol,
    s.timeframe,
    s.candle_time,
    f.expected_seconds,
    lag(s.candle_time) over (
      partition by s.source, s.account_server, s.symbol, s.broker_symbol, s.timeframe
      order by s.candle_time
    ) as previous_candle_time
  from public.research_mt5_candle_staging s
  join frame_seconds f using (timeframe)
)
select
  source,
  account_server,
  symbol,
  broker_symbol,
  timeframe,
  count(*) as stored_rows,
  count(distinct candle_time) as distinct_candles,
  count(*) - count(distinct candle_time) as duplicate_rows,
  min(candle_time) as first_candle_utc,
  max(candle_time) as latest_candle_utc,
  round((extract(epoch from (now() - max(candle_time))) / 3600)::numeric, 2) as latest_age_hours,
  count(*) filter (
    where previous_candle_time is not null
      and extract(epoch from (candle_time - previous_candle_time)) > expected_seconds * 1.5
  ) as intervals_over_1_5_bars,
  round((max(extract(epoch from (candle_time - previous_candle_time))) / 3600)::numeric, 2) as largest_observed_interval_hours
from ordered
group by source, account_server, symbol, broker_symbol, timeframe
order by symbol, timeframe, source;

-- 2) Inspect the largest intervals. Weekend closures and scheduled market breaks
-- must be classified before deciding whether an interval represents missing history.
with frame_seconds(timeframe, expected_seconds) as (
  values ('M5', 300), ('M15', 900), ('H1', 3600), ('H4', 14400)
),
ordered as (
  select
    s.source,
    s.account_server,
    s.symbol,
    s.broker_symbol,
    s.timeframe,
    s.candle_time,
    f.expected_seconds,
    lag(s.candle_time) over (
      partition by s.source, s.account_server, s.symbol, s.broker_symbol, s.timeframe
      order by s.candle_time
    ) as previous_candle_time
  from public.research_mt5_candle_staging s
  join frame_seconds f using (timeframe)
)
select
  source,
  account_server,
  symbol,
  broker_symbol,
  timeframe,
  previous_candle_time as gap_start_utc,
  candle_time as next_candle_utc,
  round((extract(epoch from (candle_time - previous_candle_time)) / 3600)::numeric, 2) as interval_hours,
  round((extract(epoch from (candle_time - previous_candle_time)) / expected_seconds)::numeric, 1) as expected_bar_intervals
from ordered
where previous_candle_time is not null
  and extract(epoch from (candle_time - previous_candle_time)) > expected_seconds * 1.5
order by (candle_time - previous_candle_time) desc
limit 500;
