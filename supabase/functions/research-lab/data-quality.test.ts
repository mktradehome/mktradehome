import { auditCandles, type AuditCandle } from "./data-quality.ts";

function assert(ok: boolean, message: string) {
  if (!ok) throw new Error(message);
}
function candle(time: number, close = 100): AuditCandle {
  return { time, open: close, high: close + 1, low: close - 1, close };
}

Deno.test("valid regularly spaced candles pass", () => {
  const result = auditCandles([candle(300_000), candle(600_000), candle(900_000)], 300_000);
  assert(result.status === "CLEAN" && result.gapCount === 0, "regular candles should be clean");
});

Deno.test("invalid OHLC is flagged", () => {
  const bad = { ...candle(300_000), high: 99 };
  const result = auditCandles([candle(0 + 1), bad], 300_000);
  assert(result.invalidOhlc === 1 && result.status === "WARN", "bad OHLC should warn");
});

Deno.test("duplicate and out-of-order timestamps are flagged", () => {
  const result = auditCandles([candle(300_000), candle(300_000), candle(200_000)], 300_000);
  assert(result.duplicateOrOutOfOrderTimestamps === 2, "both non-increasing timestamps should be flagged");
});

Deno.test("large gaps are reported without assuming they are missing market data", () => {
  const result = auditCandles([candle(300_000), candle(1_800_000)], 300_000);
  assert(result.gapCount === 1 && result.status === "WARN", "large interval gap should be reported");
  assert(result.notes.some(x => x.includes("market closure")), "gap interpretation must remain cautious");
});

Deno.test("single observation is insufficient", () => {
  assert(auditCandles([candle(300_000)], 300_000).status === "INSUFFICIENT_DATA", "one candle is insufficient");
});
