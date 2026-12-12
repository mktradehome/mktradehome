import { classifyMarketRegime, type ResearchCandle } from "./regime-features.ts";

function assert(ok: boolean, message: string) {
  if (!ok) throw new Error(message);
}
function makeCandles(closes: number[], ranges: number[] = []): ResearchCandle[] {
  return closes.map((close, i) => {
    const range = ranges[i] ?? 0.4;
    return {
      time: (i + 1) * 300_000,
      open: close - 0.05,
      high: close + range,
      low: close - range,
      close,
    };
  });
}

Deno.test("insufficient history fails closed", () => {
  const result = classifyMarketRegime(makeCandles(Array.from({ length: 40 }, (_, i) => 100 + i)));
  assert(result.status === "INSUFFICIENT_DATA", "short history must not be classified");
});

Deno.test("steady directional market is classified as an uptrend", () => {
  const closes = Array.from({ length: 140 }, (_, i) => 100 + i * 0.8);
  const result = classifyMarketRegime(makeCandles(closes));
  assert(result.status === "READY" && result.regime === "TREND_UP", "expected TREND_UP");
});

Deno.test("oscillating low-efficiency market is classified as a range", () => {
  const closes = Array.from({ length: 140 }, (_, i) => 100 + Math.sin(i * Math.PI / 2) * 0.25);
  const result = classifyMarketRegime(makeCandles(closes));
  assert(result.status === "READY" && result.regime === "RANGE", "expected RANGE");
});

Deno.test("higher recent range is classified as volatility expansion", () => {
  const closes = Array.from({ length: 140 }, (_, i) => 100 + Math.sin(i * Math.PI / 2) * 0.1);
  const ranges = closes.map((_, i) => i < 120 ? 0.1 : 2.0);
  const result = classifyMarketRegime(makeCandles(closes, ranges));
  assert(result.status === "READY" && result.regime === "VOL_EXPANSION", "expected VOL_EXPANSION");
});

Deno.test("duplicate or out-of-order timestamps are rejected", () => {
  const candles = makeCandles(Array.from({ length: 140 }, (_, i) => 100 + i * 0.1));
  candles[100].time = candles[99].time;
  let rejected = false;
  try { classifyMarketRegime(candles); } catch { rejected = true; }
  assert(rejected, "duplicate timestamps must be rejected");
});

Deno.test("future candles are not fetched or synthesized by the classifier", () => {
  const candles = makeCandles(Array.from({ length: 140 }, (_, i) => 100 + i * 0.2));
  const result = classifyMarketRegime(candles);
  assert(result.features.observations === candles.length, "classifier must use only supplied observations");
  assert(result.status === "READY", "valid completed-candle input should be classifiable");
});
