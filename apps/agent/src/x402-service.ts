// Agent CFO — x402 research service (the agent's job)
// The agent sells ONE thing: a sourced NVDA research brief for $5 USDC.
// x402 `exact` protects the route. No payment = no brief.
// This is the revenue that funds the CFO loop — real payment, not paper trading.
//
// Docs: Base Accept Payments — Charge for an API with x402 `exact`.
// In production use the official x402 / Coinbase x402 facilitator.
// Product metadata only. The live handler is in server.ts; x402.ts handles settlement.

export const RESEARCH_PRODUCT = {
  name: 'NVDA Research Brief',
  priceUsdc: 5,
  priceAtomic: 5_000_000, // USDC 6 decimals
  x402Mode: 'exact',
  whatYouGet: [
    'NVDA bull / bear case, with sources',
    'Key risks + what would change the thesis',
    'Facts vs assumptions vs opinions, separated',
    'Disclaimer: not financial advice; agent is a tool, user decides',
  ],
  refusalExample:
    'Portfolio execution and other stocks are outside this single NVDA research product. The separate treasury mandate caps debt/collateral LTV at 40%; it is not a portfolio concentration rule.',
} as const;

export const X402_ROUTES = {
  brief: 'POST /api/brief',
  health: 'GET /api/health',
  ledger: 'GET /api/ledger',
} as const;
