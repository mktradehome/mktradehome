-- Mktradehome production market archive coverage review
-- READ ONLY. This query inspects existing archive rows; it does not alter data.
-- Keep each source separate. Do not treat weekend/session closures as missing bars.
-- Gaps longer than 72 hours are multi-day outage candidates, not proof of provider failure.

with frame_seconds(timeframe, expected_seconds) as (
  values ('5M', 300), ('15M', 900), ('1H', 3600), ('4H', 14400)
),
ordered as (
  select
    a.symbol,
    a.timeframe,
    a.source,
    a.candle_time,
    f.expected_seconds,
    lag(a.candle_time) over (
      partition by a.symbol, a.timeframe, a.source
      order by a.candle_time
    ) as previous_candle_time
  from public.market_candle_archive a
  join frame_seconds f using (timeframe)
)
-- 1) Coverage and candidate interruption summary by source/instrument/timeframe.
select
  symbol,
  timeframe,
  source,
  count(*) as stored_rows,
  min(candle_time) as first_candle_utc,
  max(candle_time) as latest_candle_utc,
  round((extract(epoch from (now() - max(candle_time))) / 3600)::numeric, 2) as latest_age_hours,
  count(*) filter (
    where previous_candle_time is not null
      and extract(epoch from (candle_time - previous_candle_time)) > expected_seconds * 1.5
  ) as intervals_over_1_5_bars,
  count(*) filter (
    where previous_candle_time is not null
      and candle_time - previous_candle_time > interval '24 hours'
  ) as intervals_over_24_hours,
  count(*) filter (
    where previous_candle_time is not null
      and candle_time - previous_candle_time > interval '72 hours'
  ) as multi_day_outage_candidates,
  round((
    max(extract(epoch from (candle_time - previous_candle_time))) / 3600
  )::numeric, 2) as largest_interval_hours
from ordered
group by symbol, timeframe, source
order by symbol, timeframe, source;

-- 2) Exact long intervals for manual classification.
with frame_seconds(timeframe, expected_seconds) as (
  values ('5M', 300), ('15M', 900), ('1H', 3600), ('4H', 14400)
),
ordered as (
  select
    a.symbol,
    a.timeframe,
    a.source,
    a.candle_time,
    f.expected_seconds,
    lag(a.candle_time) over (
      partition by a.symbol, a.timeframe, a.source
      order by a.candle_time
    ) as previous_candle_time
  from public.market_candle_archive a
  join frame_seconds f using (timeframe)
)
select
  symbol,
  timeframe,
  source,
  previous_candle_time as previous_candle_utc,
  candle_time as next_candle_utc,
  round((extract(epoch from (candle_time - previous_candle_time)) / 3600)::numeric, 2) as gap_hours,
  round((extract(epoch from (candle_time - previous_candle_time)) / expected_seconds)::numeric, 1) as expected_bar_intervals,
  case
    when candle_time - previous_candle_time > interval '72 hours'
      then 'MULTI_DAY_PROVIDER_OUTAGE_CANDIDATE'
    else 'WEEKEND_OR_SESSION_CLOSURE_REVIEW'
  end as review_class
from ordered
where previous_candle_time is not null
  and candle_time - previous_candle_time > interval '24 hours'
order by (candle_time - previous_candle_time) desc
limit 500;

-- Interpretation:
-- - FX/metal gaps near 48 hours commonly include weekly market closure.
-- - A gap beyond 72 hours deserves provider/session/holiday investigation.
-- - BTC CFDs may trade beyond FX market hours; do not apply FX closure assumptions.
-- - Never fill gaps by forward-filling prices or silently merging another source.
-- - Backtests must disclose the excluded intervals and the exact source used.
