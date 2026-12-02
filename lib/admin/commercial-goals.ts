export type GoalProgress = { realizedCents: number; remainingCents: number; attainmentPercent: number | null };

export function calculateGoalProgress(targetCents: number, realizedCents: number | null): GoalProgress | null {
  if (!Number.isSafeInteger(targetCents) || targetCents < 0 || realizedCents === null || !Number.isSafeInteger(realizedCents)) return null;
  return {
    realizedCents,
    remainingCents: Math.max(0, targetCents - realizedCents),
    attainmentPercent: targetCents === 0 ? (realizedCents === 0 ? 100 : null) : (realizedCents / targetCents) * 100,
  };
}
