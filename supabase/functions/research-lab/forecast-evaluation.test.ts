import { evaluateNonOverlappingForecasts, type ForecastObservation } from "./forecast-evaluation.ts";

function assert(ok: boolean, message: string) {
  if (!ok) throw new Error(message);
}
function row(id: string, minute: number, expected: number, actual: number): ForecastObservation {
  return {
    id, symbol: "EURUSD", horizon: "15M", horizonMinutes: 15,
    generatedAt: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString(),
    expectedReturn: expected, actualReturn: actual, intervalCovered: true,
  };
}

Deno.test("overlapping forecasts are removed per symbol and horizon", () => {
  const result = evaluateNonOverlappingForecasts([
    row("a", 0, 0.01, 0.02),
    row("b", 5, -0.01, 0.01),
    row("c", 15, 0.02, -0.01),
    row("d", 20, 0.01, -0.01),
    row("e", 30, -0.01, -0.02),
  ]);
  assert(result.length === 1, "expected one symbol/horizon group");
  assert(result[0].sampleSize === 3, "expected forecasts at minutes 0, 15 and 30 only");
  assert(Math.abs((result[0].directionalAgreementPct ?? 0) - 66.6667) < 0.001, "directional agreement must use selected nonzero returns");
});

Deno.test("separate symbols and horizons are evaluated independently", () => {
  const rows = [row("a", 0, 1, 1), { ...row("b", 0, 1, 1), symbol: "BTCUSD" }, { ...row("c", 0, 1, 1), horizon: "1H", horizonMinutes: 60 }];
  assert(evaluateNonOverlappingForecasts(rows).length === 3, "expected independent groups");
});

Deno.test("zero-return baseline and interval coverage are reported", () => {
  const rows = [row("a", 0, 0.01, 0.02), { ...row("b", 15, 0.01, 0.01), intervalCovered: null }];
  const result = evaluateNonOverlappingForecasts(rows)[0];
  assert(Math.abs(result.modelMaePct - 0.5) < 1e-9, "model MAE should be 0.5 percent");
  assert(Math.abs(result.zeroReturnMaePct - 1.5) < 1e-9, "zero-return MAE should be 1.5 percent");
  assert(result.intervalCoveragePct === 100, "coverage should use only rows with observed interval labels");
});

Deno.test("invalid rows are skipped and input is not mutated", () => {
  const rows = [row("b", 15, 0.01, 0.01), row("a", 0, 0.01, 0.01), { ...row("bad", 30, 1, 1), generatedAt: "invalid" }];
  const original = [...rows];
  const result = evaluateNonOverlappingForecasts(rows)[0];
  assert(result.sampleSize === 2, "invalid timestamp must be skipped");
  assert(rows[0].id === original[0].id, "input order must remain unchanged");
});
