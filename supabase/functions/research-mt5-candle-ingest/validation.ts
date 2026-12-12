export type CollectorTimeframe = "M5" | "M15" | "H1" | "H4";

export type ResearchCandleRow = {
  source: "exness_mt5";
  account_server: "Exness-MT5Trial10";
  symbol: "BTCUSD" | "EURUSD" | "XAUUSD" | "USDJPY";
  broker_symbol: "BTCUSDm" | "EURUSDm" | "XAUUSDm" | "USDJPYm";
  broker_time_epoch_seconds: number;
  server_utc_offset_seconds: number;
  timeframe: CollectorTimeframe;
  candle_time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  tick_volume: number;
  real_volume: number;
  collector_version: string;
};

const SYMBOL_MAP = {
  BTCUSDm: "BTCUSD",
  EURUSDm: "EURUSD",
  XAUUSDm: "XAUUSD",
  USDJPYm: "USDJPY",
} as const;
const PERIOD_SECONDS: Record<CollectorTimeframe, number> = {
  M5: 300,
  M15: 900,
  H1: 3600,
  H4: 14400,
};

export type ValidationResult =
  | { ok: true; rows: ResearchCandleRow[] }
  | { ok: false; error: string };

export function validateCollectorPayload(
  payload: unknown,
  nowMs = Date.now(),
): ValidationResult {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, error: "Payload must be an object." };
  }
  const body = payload as Record<string, unknown>;
  if (body.accountServer !== "Exness-MT5Trial10") {
    return { ok: false, error: "Only the configured Exness demo server is accepted." };
  }
  const brokerSymbol = body.brokerSymbol;
  if (typeof brokerSymbol !== "string" || !Object.prototype.hasOwnProperty.call(SYMBOL_MAP, brokerSymbol)) {
    return { ok: false, error: "Unsupported broker symbol." };
  }
  const timeframe = body.timeframe;
  if (typeof timeframe !== "string" || !Object.prototype.hasOwnProperty.call(PERIOD_SECONDS, timeframe)) {
    return { ok: false, error: "Unsupported timeframe." };
  }
  const serverUtcOffsetSeconds = body.serverUtcOffsetSeconds;
  if (!Number.isSafeInteger(serverUtcOffsetSeconds) ||
      (serverUtcOffsetSeconds as number) < -43_200 ||
      (serverUtcOffsetSeconds as number) > 50_400) {
    return { ok: false, error: "Invalid broker UTC offset." };
  }
  const collectorVersion = body.collectorVersion;
  if (typeof collectorVersion !== "string" ||
      collectorVersion.length < 1 || collectorVersion.length > 64) {
    return { ok: false, error: "Invalid collector version." };
  }
  const candles = body.candles;
  if (!Array.isArray(candles) || candles.length < 1 || candles.length > 500) {
    return { ok: false, error: "Each request must contain 1 to 500 candles." };
  }

  const rows: ResearchCandleRow[] = [];
  let previousTime = 0;
  const periodSeconds = PERIOD_SECONDS[timeframe as CollectorTimeframe];
  const nowSeconds = Math.floor(nowMs / 1000);
  for (const item of candles) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { ok: false, error: "Candle row must be an object." };
    }
    const c = item as Record<string, unknown>;
    const time = c.time;
    const open = c.open, high = c.high, low = c.low, close = c.close;
    const tickVolume = c.tickVolume, realVolume = c.realVolume;
    if (!Number.isSafeInteger(time) || (time as number) <= 0) {
      return { ok: false, error: "Candle time must be a positive Unix timestamp in seconds." };
    }
    const t = time as number;
    if (t <= previousTime) {
      return { ok: false, error: "Candles must be strictly chronological with unique timestamps." };
    }
    const utcTime = t - (serverUtcOffsetSeconds as number);
    if (utcTime + periodSeconds > nowSeconds) {
      return { ok: false, error: "Unclosed or future candles are not accepted." };
    }
    if (![open, high, low, close].every(v => typeof v === "number" && Number.isFinite(v) && v > 0)) {
      return { ok: false, error: "OHLC values must be finite positive numbers." };
    }
    if ((high as number) < Math.max(open as number, close as number) ||
        (low as number) > Math.min(open as number, close as number) ||
        (high as number) < (low as number)) {
      return { ok: false, error: "Invalid OHLC geometry." };
    }
    if (![tickVolume, realVolume].every(v => Number.isSafeInteger(v) && (v as number) >= 0)) {
      return { ok: false, error: "Volumes must be non-negative safe integers." };
    }

    rows.push({
      source: "exness_mt5",
      account_server: "Exness-MT5Trial10",
      symbol: SYMBOL_MAP[brokerSymbol as keyof typeof SYMBOL_MAP],
      broker_symbol: brokerSymbol as ResearchCandleRow["broker_symbol"],
      timeframe: timeframe as CollectorTimeframe,
      broker_time_epoch_seconds: t,
      server_utc_offset_seconds: serverUtcOffsetSeconds as number,
      candle_time: new Date(utcTime * 1000).toISOString(),
      open: open as number,
      high: high as number,
      low: low as number,
      close: close as number,
      tick_volume: tickVolume as number,
      real_volume: realVolume as number,
      collector_version: collectorVersion,
    });
    previousTime = t;
  }
  return { ok: true, rows };
}
