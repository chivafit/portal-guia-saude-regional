export type GoalProgress = { realizedCents: number; remainingCents: number; attainmentPercent: number | null };

export function parseGoalTargetCents(value: string): number | null {
  const match = /^(0|[1-9]\d*)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents <= 2147483647 ? cents : null;
}

export function calculateGoalProgress(targetCents: number, realizedCents: number | null): GoalProgress | null {
  if (!Number.isSafeInteger(targetCents) || targetCents < 0 || realizedCents === null || !Number.isSafeInteger(realizedCents)) return null;
  return {
    realizedCents,
    remainingCents: Math.max(0, targetCents - realizedCents),
    attainmentPercent: targetCents === 0 ? (realizedCents === 0 ? 100 : null) : (realizedCents / targetCents) * 100,
  };
}
