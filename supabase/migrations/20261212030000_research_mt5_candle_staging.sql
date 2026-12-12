create table if not exists public.research_mt5_candle_staging (
  id bigint generated always as identity primary key,
  source text not null default 'exness_mt5'
    check (source = 'exness_mt5'),
  account_server text not null
    check (account_server = 'Exness-MT5Trial10'),
  symbol text not null
    check (symbol in ('BTCUSD','EURUSD','XAUUSD','USDJPY')),
  broker_symbol text not null
    check (broker_symbol in ('BTCUSDm','EURUSDm','XAUUSDm','USDJPYm')),
  timeframe text not null
    check (timeframe in ('M5','M15','H1','H4')),
  candle_time timestamptz not null,
  broker_time_epoch_seconds bigint not null,
  server_utc_offset_seconds integer not null check (server_utc_offset_seconds between -43200 and 50400),
  open numeric not null check (open > 0),
  high numeric not null check (high > 0),
  low numeric not null check (low > 0),
  close numeric not null check (close > 0),
  tick_volume bigint not null default 0 check (tick_volume >= 0),
  real_volume bigint not null default 0 check (real_volume >= 0),
  collector_version text not null check (length(collector_version) between 1 and 64),
  received_at timestamptz not null default now(),
  constraint research_mt5_candle_ohlc_valid
    check (high >= greatest(open, close) and low <= least(open, close) and high >= low),
  constraint research_mt5_candle_source_key
    unique (account_server, broker_symbol, timeframe, candle_time)
);

create index if not exists research_mt5_candle_lookup_idx
  on public.research_mt5_candle_staging (symbol, timeframe, candle_time desc);

alter table public.research_mt5_candle_staging enable row level security;
revoke all on public.research_mt5_candle_staging from anon, authenticated;
grant all on public.research_mt5_candle_staging to service_role;
grant usage, select on sequence public.research_mt5_candle_staging_id_seq to service_role;
