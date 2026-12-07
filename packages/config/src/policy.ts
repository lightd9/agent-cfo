// Agent CFO — Policy (the mandate)
// The agent may ONLY act inside this policy. The user signs any change.
// All LTVs are in basis points: 4000 = 40%.

export const CFO_POLICY = {
  version: 1,
  track: 'Agentic Stock Finance',
  product: 'Agent CFO',

  // v1 scope: ONE stock, ONE borrow asset. Do not expand before Dec 12.
  collateralSymbol: 'NVDAc',
  borrowSymbol: 'USDC',
  allowedSpend: ['compute', 'api'] as const, // nothing else, ever

  // --- Credit limits ---
  maxBorrowUsdc: 500, // hard cap for the quest demo; start live at $80-100
  demoBorrowUsdc: 80,
  demoCollateralUsdc: 200, // $200 NVDAc -> $80 borrow = 40% LTV

  // Agent's own limits — deliberately BELOW Aave's max (70% observed for NVDAc).
  // Aave's liquidation threshold is NOT your target. 40% is.
  maxAgentLtvBps: 4000, // 40% — never borrow above this
  warnLtvBps: 5000, // 50% — alert user, stop discretionary spend
  autoRepayLtvBps: 6000, // 60% — auto-repay from revenue + reserve, no new borrows
  weekendTargetLtvBps: 3000, // 30% — de-risk target before market close Friday
  resumeBorrowLtvBps: 4500, // 45% — must be back under this to borrow again

  // --- Revenue split (x402 income) ---
  // Every $ of revenue: 50% operating reserve, 30% debt repayment, 20% buy NVDAc
  revenueSplitBps: {
    operatingReserve: 5000,
    debtRepayment: 3000,
    buyStock: 2000,
  },

  // --- Operating reserve (the agent CANNOT invest or borrow against this) ---
  operatingReserveFloorUsdc: 20,
  dailySpendCapUsdc: 20,
  maxSingleSpendUsdc: 12,

  // --- Weekend / oracle freeze ---
  // Chainlink 24/5 feeds run Sun 20:00 ET -> Fri 20:00 ET, then hold last close.
  // De-risk by Fri 18:00 UTC and hold the pause until Sun 20:00 ET.
  // Resolve ET with America/New_York (EST/EDT), never a UTC-day approximation.
  // Use Aerodrome / 0x quote as a SHADOW price when the feed is stale.
  // If shadow drifts >1% from the frozen oracle price, flag it and do not borrow.
  weekend: {
    deRiskByUtc: 'Friday 18:00 UTC',
    feedFreezeStartEt: 'Friday 20:00 ET',
    feedResumeEt: 'Sunday 20:00 ET',
    timeZone: 'America/New_York',
    shadowDriftAlertBps: 100, // 1%
    allowNewBorrowsOnWeekend: false,
  },

  // --- Stress test shown on the Risk screen ---
  stressDropsPct: [10, 20, 29], // 29% ≈ fall to liquidation at 50% LTV / HF 1.40

  // --- What the agent can NEVER do ---
  forbidden: [
    'withdraw collateral',
    'change this policy',
    'borrow above maxAgentLtvBps',
    'spend operating reserve on stocks',
    'borrow while the reference NAV feed is frozen',
    'trade US users / offer to US persons',
    'claim voting rights or endorsement from Nvidia / Coinbase / Base',
  ],
} as const;

export type CfoPolicy = typeof CFO_POLICY;
