export type AuditCandle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
};

export type CandleAudit = {
  observations: number;
  invalidOhlc: number;
  duplicateOrOutOfOrderTimestamps: number;
  gapCount: number;
  largestGapMs: number;
  medianGapMs: number | null;
  status: "CLEAN" | "WARN" | "INSUFFICIENT_DATA";
  notes: string[];
};

/**
 * Audits raw candle chronology and OHLC integrity.
 * Gap counts are descriptive only: FX weekends, exchange closures and
 * provider outages must be distinguished by a caller with session metadata.
 */
export function auditCandles(
  candles: AuditCandle[],
  expectedIntervalMs: number,
  gapToleranceIntervals = 1.5,
): CandleAudit {
  if (!Number.isFinite(expectedIntervalMs) || expectedIntervalMs <= 0 ||
      !Number.isFinite(gapToleranceIntervals) || gapToleranceIntervals < 1) {
    throw new Error("Expected interval and gap tolerance must be valid positive values.");
  }
  let invalidOhlc = 0;
  let duplicateOrOutOfOrderTimestamps = 0;
  let gapCount = 0;
  let largestGapMs = 0;
  const gaps: number[] = [];
  let previous = Number.NEGATIVE_INFINITY;
  for (const candle of candles) {
    const valid = [candle.time,candle.open,candle.high,candle.low,candle.close].every(Number.isFinite) &&
      candle.time > 0 && candle.open > 0 && candle.high > 0 && candle.low > 0 && candle.close > 0 &&
      candle.high >= Math.max(candle.open,candle.close) &&
      candle.low <= Math.min(candle.open,candle.close) &&
      candle.high >= candle.low;
    if (!valid) invalidOhlc++;
    if (!Number.isFinite(candle.time) || candle.time <= previous) {
      duplicateOrOutOfOrderTimestamps++;
    } else if (previous !== Number.NEGATIVE_INFINITY) {
      const gap = candle.time - previous;
      gaps.push(gap);
      if (gap > expectedIntervalMs * gapToleranceIntervals) {
        gapCount++;
        largestGapMs = Math.max(largestGapMs,gap);
      }
    }
    if (Number.isFinite(candle.time)) previous = candle.time;
  }
  const sortedGaps = [...gaps].sort((a,b)=>a-b);
  const medianGapMs = sortedGaps.length
    ? sortedGaps[Math.floor((sortedGaps.length - 1) / 2)]
    : null;
  const notes: string[] = [];
  if (invalidOhlc) notes.push("Invalid OHLC values detected.");
  if (duplicateOrOutOfOrderTimestamps) notes.push("Duplicate or out-of-order timestamps detected.");
  if (gapCount) notes.push("Time gaps detected; determine whether they reflect market closure or missing data.");
  if (candles.length < 2) notes.push("At least two candles are needed for chronology checks.");
  return {
    observations: candles.length,
    invalidOhlc,
    duplicateOrOutOfOrderTimestamps,
    gapCount,
    largestGapMs,
    medianGapMs,
    status: candles.length < 2 ? "INSUFFICIENT_DATA" :
      invalidOhlc || duplicateOrOutOfOrderTimestamps || gapCount ? "WARN" : "CLEAN",
    notes,
  };
}
