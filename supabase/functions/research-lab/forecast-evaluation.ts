export type ForecastObservation = {
  id: string;
  symbol: string;
  horizon: string;
  horizonMinutes: number;
  generatedAt: string;
  expectedReturn: number;
  actualReturn: number;
  intervalCovered: boolean | null;
};

export type ForecastEvaluation = {
  symbol: string;
  horizon: string;
  horizonMinutes: number;
  sampleSize: number;
  directionalAgreementPct: number | null;
  modelMaePct: number;
  zeroReturnMaePct: number;
  intervalCoveragePct: number | null;
  firstAt: string;
  lastAt: string;
  overlapPolicy: "GREEDY_NON_OVERLAPPING";
};

/**
 * Selects the earliest realized forecast, then skips every subsequent
 * forecast whose decision time falls inside the selected forecast horizon.
 * Runs independently per symbol and horizon. All inputs must be realized
 * observations available from the historical archive.
 */
export function evaluateNonOverlappingForecasts(
  observations: ForecastObservation[],
): ForecastEvaluation[] {
  const groups = new Map<string, ForecastObservation[]>();
  for (const row of observations) {
    const time = Date.parse(row.generatedAt);
    if (!row.id || !row.symbol || !row.horizon ||
        !Number.isFinite(time) || !Number.isInteger(row.horizonMinutes) ||
        row.horizonMinutes <= 0 ||
        !Number.isFinite(row.expectedReturn) ||
        !Number.isFinite(row.actualReturn)) continue;
    const key = row.symbol + "|" + row.horizon + "|" + row.horizonMinutes;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }

  const results: ForecastEvaluation[] = [];
  for (const group of groups.values()) {
    group.sort((a, b) => Date.parse(a.generatedAt) - Date.parse(b.generatedAt));
    const selected: ForecastObservation[] = [];
    let nextAllowedAt = Number.NEGATIVE_INFINITY;
    for (const row of group) {
      const time = Date.parse(row.generatedAt);
      if (time < nextAllowedAt) continue;
      selected.push(row);
      nextAllowedAt = time + row.horizonMinutes * 60_000;
    }
    if (!selected.length) continue;

    const directional = selected.filter(x => x.expectedReturn !== 0 && x.actualReturn !== 0);
    const covered = selected.filter(x => x.intervalCovered !== null);
    const modelMae = selected.reduce((sum, x) => sum + Math.abs(x.actualReturn - x.expectedReturn), 0) / selected.length;
    const zeroMae = selected.reduce((sum, x) => sum + Math.abs(x.actualReturn), 0) / selected.length;
    results.push({
      symbol: selected[0].symbol,
      horizon: selected[0].horizon,
      horizonMinutes: selected[0].horizonMinutes,
      sampleSize: selected.length,
      directionalAgreementPct: directional.length
        ? 100 * directional.filter(x => Math.sign(x.expectedReturn) === Math.sign(x.actualReturn)).length / directional.length
        : null,
      modelMaePct: modelMae * 100,
      zeroReturnMaePct: zeroMae * 100,
      intervalCoveragePct: covered.length
        ? 100 * covered.filter(x => x.intervalCovered === true).length / covered.length
        : null,
      firstAt: selected[0].generatedAt,
      lastAt: selected[selected.length - 1].generatedAt,
      overlapPolicy: "GREEDY_NON_OVERLAPPING",
    });
  }
  return results.sort((a, b) => a.symbol.localeCompare(b.symbol) || a.horizonMinutes - b.horizonMinutes);
}
