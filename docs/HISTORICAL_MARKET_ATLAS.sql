-- Mktradehome Historical Market Atlas (research-only, read-only)
-- Source: isolated Exness demo MT5 M5 staging candles only.
-- No writes, production tables, signal decisions, or trade actions.
--
-- IMPORTANT:
-- 1) Period boundaries below are UTC calendar boundaries, NOT verified broker-session boundaries.
-- 2) A partial first/last period or gaps in M5 history can distort OHLC and ranges.
-- 3) Run the staging coverage audit first. Do not interpret incomplete periods as complete history.
-- 4) Do not mix this broker feed with BiQuote or production archive data in the same series.

with source_bars as (
  select
    source,
    account_server,
    symbol,
    broker_symbol,
    candle_time,
    open,
    high,
    low,
    close
  from public.research_mt5_candle_staging
  where source = 'exness_mt5'
    and account_server = 'Exness-MT5Trial10'
    and timeframe = 'M5'
),
periodized as (
  select
    source, account_server, symbol, broker_symbol,
    'D1_UTC'::text as period_type,
    date_trunc('day', candle_time at time zone 'UTC') as period_start_utc,
    candle_time, open, high, low, close
  from source_bars
  union all
  select
    source, account_server, symbol, broker_symbol,
    'W1_UTC'::text,
    date_trunc('week', candle_time at time zone 'UTC'),
    candle_time, open, high, low, close
  from source_bars
  union all
  select
    source, account_server, symbol, broker_symbol,
    'MN1_UTC'::text,
    date_trunc('month', candle_time at time zone 'UTC'),
    candle_time, open, high, low, close
  from source_bars
),
aggregated as (
  select
    source, account_server, symbol, broker_symbol, period_type, period_start_utc,
    (array_agg(open order by candle_time asc))[1] as period_open,
    max(high) as period_high,
    min(low) as period_low,
    (array_agg(close order by candle_time desc))[1] as period_close,
    min(candle_time) as first_source_candle_utc,
    max(candle_time) as last_source_candle_utc,
    count(*) as source_m5_bars
  from periodized
  group by source, account_server, symbol, broker_symbol, period_type, period_start_utc
),
with_previous as (
  select
    a.*,
    lag(period_close) over w as previous_period_close,
    lag(period_high) over w as previous_period_high,
    lag(period_low) over w as previous_period_low
  from aggregated a
  window w as (
    partition by source, account_server, symbol, broker_symbol, period_type
    order by period_start_utc
  )
),
metrics as (
  select
    p.*,
    period_high - period_low as period_range,
    abs(period_close - period_open) as body_size,
    period_high - greatest(period_open, period_close) as upper_wick,
    least(period_open, period_close) - period_low as lower_wick,
    case
      when previous_period_close is null then null
      else greatest(
        period_high - period_low,
        abs(period_high - previous_period_close),
        abs(period_low - previous_period_close)
      )
    end as true_range
  from with_previous p
),
final as (
  select
    m.*,
    avg(true_range) over (
      partition by source, account_server, symbol, broker_symbol, period_type
      order by period_start_utc
      rows between 13 preceding and current row
    ) as atr_14_periods,
    case
      when period_open = 0 then null
      else (period_close - period_open) / period_open * 100
    end as period_return_pct,
    case
      when previous_period_close is null or previous_period_close = 0 then null
      else (period_open - previous_period_close) / previous_period_close * 100
    end as open_gap_from_previous_close_pct,
    case
      when period_high = period_low then null
      else (period_close - period_low) / (period_high - period_low)
    end as close_location_0_to_1
  from metrics m
)
select
  source, account_server, symbol, broker_symbol, period_type, period_start_utc,
  period_open, period_high, period_low, period_close,
  previous_period_high, previous_period_low, previous_period_close,
  period_range, body_size, upper_wick, lower_wick,
  true_range, atr_14_periods,
  period_return_pct, open_gap_from_previous_close_pct, close_location_0_to_1,
  source_m5_bars, first_source_candle_utc, last_source_candle_utc
from final
order by symbol, period_type, period_start_utc;

-- Research interpretation notes:
-- - close_location near 1 means close near period high; near 0 means close near period low.
-- - A large upper/lower wick is descriptive evidence, not by itself a reversal signal.
-- - Prior-period highs/lows are reference levels, not proof of resting orders or liquidity.
-- - Compare only like-for-like source, symbol, timezone convention and period type.
-- - Before using this atlas for model training, label incomplete periods and exclude them.
