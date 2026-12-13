import type { PredictionInput } from "./schemas";

export type PaymentInputSnapshot = {
  teamA: string;
  teamB: string;
  matchDate: string;
  competition: string;
  homeTeam: PredictionInput["homeTeam"];
  analysisDepth: PredictionInput["analysisDepth"];
  billingMode: PredictionInput["billingMode"];
  maxUserChargeCents: number;
};

export function paymentInputSnapshot(input: PredictionInput): PaymentInputSnapshot {
  return {
    teamA: input.teamA.trim(),
    teamB: input.teamB.trim(),
    matchDate: input.matchDate.trim(),
    competition: input.competition.trim(),
    homeTeam: input.homeTeam,
    analysisDepth: input.analysisDepth,
    billingMode: input.billingMode,
    maxUserChargeCents: input.maxUserChargeCents
  };
}

/**
 * Field-by-field comparison immune to PostgreSQL jsonb key reordering.
 */
export function orderMatchesInput(stored: unknown, input: PredictionInput): boolean {
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return false;
  const row = stored as Record<string, unknown>;
  const expected = paymentInputSnapshot(input);
  return (
    typeof row.teamA === "string" && row.teamA.trim() === expected.teamA &&
    typeof row.teamB === "string" && row.teamB.trim() === expected.teamB &&
    typeof row.matchDate === "string" && row.matchDate.trim() === expected.matchDate &&
    typeof row.competition === "string" && row.competition.trim() === expected.competition &&
    row.homeTeam === expected.homeTeam &&
    row.analysisDepth === expected.analysisDepth &&
    row.billingMode === expected.billingMode &&
    Number(row.maxUserChargeCents) === expected.maxUserChargeCents
  );
}
