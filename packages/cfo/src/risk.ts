// Agent CFO — Risk engine (deterministic, no LLM)
// The LLM writes research. THIS code decides money. Never let the LLM
// override a threshold here.

export type RiskState = 'SAFE' | 'WATCH' | 'WARN' | 'AUTO_REPAY' | 'WEEKEND_DERISK';

export function computeLtvBps(debtUsdc: number, collateralUsdc: number): number {
  if (collateralUsdc <= 0) return debtUsdc > 0 ? Infinity : 0;
  return Math.round((debtUsdc / collateralUsdc) * 10000);
}

// Health factor, simplified: collateralValue * collateralFactor / debt
// Aave's real HF comes from the Spoke position read — use that in prod.
// This is for the dashboard stress test, with NVDAc factor 0.70.
export function healthFactor(
  collateralUsdc: number,
  debtUsdc: number,
  collateralFactor = 0.7,
): number {
  if (debtUsdc <= 0) return Infinity;
  return (collateralUsdc * collateralFactor) / debtUsdc;
}

export function riskState(
  ltvBps: number,
  policy: { warnLtvBps: number; autoRepayLtvBps: number; maxAgentLtvBps: number },
): RiskState {
  if (ltvBps >= policy.autoRepayLtvBps) return 'AUTO_REPAY';
  if (ltvBps >= policy.warnLtvBps) return 'WARN';
  if (ltvBps >= policy.maxAgentLtvBps) return 'WATCH';
  return 'SAFE';
}

// What happens if NVDAc drops X%? Returns LTV + HF after the drop.
export function stressTest(
  collateralUsdc: number,
  debtUsdc: number,
  dropsPct: number[],
) {
  return dropsPct.map((drop) => {
    const newCollateral = collateralUsdc * (1 - drop / 100);
    return {
      dropPct: drop,
      collateralAfterUsdc: Math.round(newCollateral * 100) / 100,
      ltvBps: computeLtvBps(debtUsdc, newCollateral),
      ltvUnbounded: debtUsdc > 0 && newCollateral <= 0,
      healthFactor: debtUsdc <= 0 ? null : Math.round(healthFactor(newCollateral, debtUsdc) * 100) / 100,
    };
  });
}

// B20 balances: ALWAYS use balanceOfUI (raw * multiplier), not raw balance.
// Dividends / splits change the multiplier, not your token balance.
// Example from docs: multiplier 1.02 after a dividend = 1 token redeems 1.02 shares.
export function balanceUi(rawBalance: number, multiplier: number): number {
  return rawBalance * multiplier;
}

// Chainlink NAV is 24/5 and total-return. If updatedAt is stale AND it is
// the weekend, that is EXPECTED — do not treat it as an outage.
// Use the DEX / 0x shadow price instead, and flag drift >1%.
export function isFeedStale(
  updatedAt: Date,
  now = new Date(),
  maxAgeMs = 24 * 60 * 60 * 1000,
): boolean {
  const age = now.getTime() - updatedAt.getTime();
  return !Number.isFinite(age) || age < 0 || !Number.isFinite(maxAgeMs) || maxAgeMs < 0 || age > maxAgeMs;
}

const easternClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', weekday: 'short', hour: '2-digit',
  minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

/** IANA timezone conversion follows Eastern daylight-saving transitions. */
export function easternTimeParts(now: Date): { day: number; hour: number; minute: number; second: number } {
  if (!Number.isFinite(now.getTime())) throw new RangeError('Invalid schedule date');
  const parts = Object.fromEntries(easternClock.formatToParts(now).map(({ type, value }) => [type, value]));
  return {
    day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday),
    hour: Number(parts.hour), minute: Number(parts.minute), second: Number(parts.second),
  };
}

/** Inclusive Friday 20:00 ET; exclusive Sunday 20:00 ET, in both EST and EDT. */
export function isWeekendFreeze(now = new Date()): boolean {
  const { day, hour } = easternTimeParts(now);
  return (day === 5 && hour >= 20) || day === 6 || (day === 0 && hour < 20);
}

/** Keep the 30% target from the mandated Friday 18:00 UTC deadline until feed reopening. */
export function isWeekendDeriskWindow(now = new Date()): boolean {
  const day = now.getUTCDay();
  return isWeekendFreeze(now) || (day === 5 && now.getUTCHours() >= 18) || day === 6;
}
