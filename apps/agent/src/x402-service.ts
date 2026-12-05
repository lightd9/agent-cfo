// Agent CFO — x402 research service (the agent's job)
// The agent sells ONE thing: a sourced NVDA research brief for $5 USDC.
// x402 `exact` protects the route. No payment = no brief.
// This is the revenue that funds the CFO loop — real payment, not paper trading.
//
// Docs: Base Accept Payments — Charge for an API with x402 `exact`.
// In production use the official x402 / Coinbase x402 facilitator.
// This file is the product spec + route shape; wire the facilitator in
// apps/agent/src/x402.ts before demo day. Do NOT fake a payment in the Loom.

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
  // The brief must say when the available assets cannot meet the brief,
  // and must refuse to break a mandate constraint. That refusal is a feature.
  refusalExample:
    'Brief asked for 80% in one stock — refused: mandate caps any single stock at 40% LTV / portfolio rules.',
} as const;

export const X402_ROUTES = {
  brief: 'POST /api/brief',
  health: 'GET /api/health',
  ledger: 'GET /api/ledger',
} as const;
