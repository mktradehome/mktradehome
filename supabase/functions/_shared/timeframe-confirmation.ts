export type ConfirmedTradeSide = "BUY" | "SELL";

export interface TimeframeSignalEvidence { signal?: string; }
export type TimeframeSignalSet = Partial<Record<"4H" | "1H" | "15M" | "5M", TimeframeSignalEvidence>>;

/** Shared strategy contract for candidate generation and approval validation. */
export function timeframeConfirmationReason(side: ConfirmedTradeSide, frames: TimeframeSignalSet): string | null {
  for (const timeframe of ["4H", "1H", "15M"] as const) {
    if (frames[timeframe]?.signal !== side) {
      return timeframe + " must explicitly confirm " + side + "; got " + String(frames[timeframe]?.signal ?? "MISSING") + ".";
    }
  }
  const lower = frames["5M"]?.signal;
  if (lower !== side && lower !== "WAIT") {
    return "5M must confirm " + side + " or remain WAIT; got " + String(lower ?? "MISSING") + ".";
  }
  return null;
}
