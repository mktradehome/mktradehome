export type ResearchCandle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
};

export type MarketRegime =
  | "TREND_UP"
  | "TREND_DOWN"
  | "RANGE"
  | "VOL_EXPANSION"
  | "VOL_CONTRACTION"
  | "TRANSITION"
  | "INSUFFICIENT_DATA";

export type RegimeResult = {
  status: "READY" | "INSUFFICIENT_DATA";
  regime: MarketRegime;
  features: {
    efficiencyRatio: number | null;
    atr: number | null;
    atrPercentile: number | null;
    ema20: number | null;
    ema50: number | null;
    normalizedEmaSlope: number | null;
    normalizedTrendStrength: number | null;
    observations: number;
  };
  reason: string;
};

export type RegimeOptions = {
  efficiencyWindow?: number;
  atrPeriod?: number;
  atrLookback?: number;
  slopeLookback?: number;
};

const finite = (n: number) => Number.isFinite(n);
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

function validateCandles(candles: ResearchCandle[]) {
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (![c.time, c.open, c.high, c.low, c.close].every(finite) ||
        c.time <= 0 || c.open <= 0 || c.low <= 0 ||
        c.high < Math.max(c.open, c.close) ||
        c.low > Math.min(c.open, c.close) || c.high < c.low) {
      throw new Error("Invalid OHLC candle at index " + i);
    }
    if (i > 0 && c.time <= candles[i - 1].time) {
      throw new Error("Candles must be strictly chronological with no duplicate timestamps.");
    }
  }
}

function emaSeries(values: number[], period: number): number[] {
  const alpha = 2 / (period + 1);
  const out: number[] = [];
  let value = values[0];
  for (let i = 0; i < values.length; i++) {
    value = i === 0 ? values[i] : values[i] * alpha + value * (1 - alpha);
    out.push(value);
  }
  return out;
}

function trueRanges(candles: ResearchCandle[]): number[] {
  return candles.map((c, i) => i === 0
    ? c.high - c.low
    : Math.max(c.high - c.low, Math.abs(c.high - candles[i - 1].close), Math.abs(c.low - candles[i - 1].close)));
}

function rollingAtr(values: number[], period: number): number[] {
  const out: number[] = [];
  for (let i = period; i <= values.length; i++) {
    let sum = 0;
    for (let j = i - period; j < i; j++) sum += values[j];
    out.push(sum / period);
  }
  return out;
}

function percentileRank(values: number[], current: number): number {
  if (!values.length) return 0.5;
  const tolerance = Math.max(1e-12, Math.abs(current) * 1e-6);
  const less = values.filter(v => v < current - tolerance).length;
  const equal = values.filter(v => Math.abs(v - current) <= tolerance).length;
  return (less + equal * 0.5) / values.length;
}

/**
 * Classifies the latest supplied completed-candle window.
 * The caller is responsible for truncating input at the decision timestamp;
 * this helper never fetches or infers future data.
 */
export function classifyMarketRegime(
  candles: ResearchCandle[],
  options: RegimeOptions = {},
): RegimeResult {
  const efficiencyWindow = options.efficiencyWindow ?? 20;
  const atrPeriod = options.atrPeriod ?? 14;
  const atrLookback = options.atrLookback ?? 60;
  const slopeLookback = options.slopeLookback ?? 5;
  const minBars = Math.max(60, efficiencyWindow + 1, atrPeriod + atrLookback, 50 + slopeLookback);

  const empty = (reason: string): RegimeResult => ({
    status: "INSUFFICIENT_DATA",
    regime: "INSUFFICIENT_DATA",
    features: {
      efficiencyRatio: null, atr: null, atrPercentile: null,
      ema20: null, ema50: null, normalizedEmaSlope: null,
      normalizedTrendStrength: null, observations: candles.length,
    },
    reason,
  });

  if (!Array.isArray(candles) || candles.length < minBars) {
    return empty("Need at least " + minBars + " completed, chronological candles.");
  }
  validateCandles(candles);

  const closes = candles.map(c => c.close);
  const tr = trueRanges(candles);
  const atrs = rollingAtr(tr, atrPeriod);
  const currentAtr = atrs[atrs.length - 1];
  const atrWindow = atrs.slice(-atrLookback);
  if (!finite(currentAtr) || currentAtr <= 0 || atrWindow.length < atrLookback) {
    return empty("ATR history is incomplete or invalid.");
  }

  const end = closes.length - 1;
  const start = end - efficiencyWindow;
  let pathLength = 0;
  for (let i = start + 1; i <= end; i++) pathLength += Math.abs(closes[i] - closes[i - 1]);
  const efficiencyRatio = pathLength > 0
    ? clamp(Math.abs(closes[end] - closes[start]) / pathLength, 0, 1)
    : 0;

  const ema20Series = emaSeries(closes, 20);
  const ema50Series = emaSeries(closes, 50);
  const ema20 = ema20Series[end];
  const ema50 = ema50Series[end];
  const normalizedEmaSlope = (ema20 - ema20Series[end - slopeLookback]) / currentAtr;
  const normalizedTrendStrength = Math.abs(ema20 - ema50) / currentAtr;
  const atrPercentile = percentileRank(atrWindow, currentAtr);

  let regime: MarketRegime;
  let reason: string;
  if (efficiencyRatio >= 0.35 && normalizedTrendStrength >= 0.75 && normalizedEmaSlope > 0.08) {
    regime = "TREND_UP";
    reason = "Directional efficiency, EMA separation and normalized slope support an upward trend.";
  } else if (efficiencyRatio >= 0.35 && normalizedTrendStrength >= 0.75 && normalizedEmaSlope < -0.08) {
    regime = "TREND_DOWN";
    reason = "Directional efficiency, EMA separation and normalized slope support a downward trend.";
  } else if (atrPercentile >= 0.80) {
    regime = "VOL_EXPANSION";
    reason = "Current ATR is in the upper 20% of its trailing ATR window without a stronger trend classification.";
  } else if (atrPercentile <= 0.20) {
    regime = "VOL_CONTRACTION";
    reason = "Current ATR is in the lower 20% of its trailing ATR window.";
  } else if (efficiencyRatio <= 0.25 && normalizedTrendStrength < 0.75) {
    regime = "RANGE";
    reason = "Low directional efficiency and limited EMA separation indicate range-like conditions.";
  } else {
    regime = "TRANSITION";
    reason = "Trend, range and volatility conditions do not meet a stable classification threshold.";
  }

  return {
    status: "READY",
    regime,
    features: {
      efficiencyRatio, atr: currentAtr, atrPercentile,
      ema20, ema50, normalizedEmaSlope, normalizedTrendStrength,
      observations: candles.length,
    },
    reason,
  };
}
