import { validateCollectorPayload } from "./validation.ts";

function assert(ok: boolean, message: string) {
  if (!ok) throw new Error(message);
}
const now = Date.UTC(2026, 11, 12, 2, 0, 0);
function payload(candles: unknown[] = [{ time: 1_797_000_000, open: 100, high: 102, low: 99, close: 101, tickVolume: 12, realVolume: 0 }]) {
  return {
    accountServer: "Exness-MT5Trial10",
    serverUtcOffsetSeconds: 7200,
    brokerSymbol: "BTCUSDm",
    timeframe: "M5",
    collectorVersion: "test-1",
    candles,
  };
}

Deno.test("valid demo BTC candles map to canonical research rows", () => {
  const p = payload([
    { time: 1_797_000_000, open: 100, high: 102, low: 99, close: 101, tickVolume: 12, realVolume: 0 },
    { time: 1_797_000_300, open: 101, high: 103, low: 100, close: 102, tickVolume: 14, realVolume: 0 },
  ]);
  const result = validateCollectorPayload(p, now);
  assert(result.ok, "valid payload should pass");
  if (result.ok) {
    assert(result.rows.length === 2, "both bars should be retained");
    assert(result.rows[0].symbol === "BTCUSD" && result.rows[0].source === "exness_mt5", "source and canonical symbol should be explicit");
    assert(result.rows[0].account_server === "Exness-MT5Trial10", "demo server should be recorded");
    assert(result.rows[0].broker_time_epoch_seconds === 1_797_000_000, "raw broker timestamp must be preserved");
    assert(result.rows[0].server_utc_offset_seconds === 7200, "observed server offset must be preserved");
    assert(Date.parse(result.rows[0].candle_time) === (1_797_000_000 - 7200) * 1000, "UTC candle time must be normalized using the recorded offset");
    assert(!("account_number" in result.rows[0]), "account number must never be stored");
  }
});

Deno.test("real server and unsupported broker symbols are rejected", () => {
  assert(!validateCollectorPayload({ ...payload(), accountServer: "Exness-MT5Real30" }, now).ok, "real server must be rejected");
  assert(!validateCollectorPayload({ ...payload(), brokerSymbol: "BTCUSD" }, now).ok, "canonical symbol must not bypass broker mapping");
});

Deno.test("unclosed candles are rejected", () => {
  const futureTime = Math.floor(now / 1000) + 7200 - 100;
  const result = validateCollectorPayload(payload([{ time: futureTime, open: 100, high: 101, low: 99, close: 100, tickVolume: 1, realVolume: 0 }]), now);
  assert(!result.ok, "a candle whose period has not ended must be rejected");
});

Deno.test("invalid geometry and duplicate timestamps are rejected", () => {
  const badGeometry = payload([{ time: 1_797_000_000, open: 100, high: 99, low: 98, close: 100, tickVolume: 1, realVolume: 0 }]);
  assert(!validateCollectorPayload(badGeometry, now).ok, "invalid OHLC geometry must fail");
  const duplicate = payload([
    { time: 1_797_000_000, open: 100, high: 101, low: 99, close: 100, tickVolume: 1, realVolume: 0 },
    { time: 1_797_000_000, open: 100, high: 101, low: 99, close: 100, tickVolume: 1, realVolume: 0 },
  ]);
  assert(!validateCollectorPayload(duplicate, now).ok, "duplicate timestamps must fail");
});

Deno.test("oversized batches and invalid volume fields are rejected", () => {
  const tooMany = payload(Array.from({ length: 501 }, (_, i) => ({ time: 1_797_000_000 + i * 300, open: 100, high: 101, low: 99, close: 100, tickVolume: 1, realVolume: 0 })));
  assert(!validateCollectorPayload(tooMany, now).ok, "more than 500 bars must fail");
  const invalidVolume = payload([{ time: 1_797_000_000, open: 100, high: 101, low: 99, close: 100, tickVolume: -1, realVolume: 0 }]);
  assert(!validateCollectorPayload(invalidVolume, now).ok, "negative volume must fail");
});
