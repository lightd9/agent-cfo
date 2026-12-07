import { randomBytes } from 'node:crypto';

type Snapshot = {
  debtUsdc: number; collateralUsdc: number; walletUsdc: number | null;
  reserveUsdc: number; pendingDebtRepaymentUsdc: number; pendingStockUsdc: number;
};
export type AllocationQuote = {
  quoteId: string; quotedAt: string; expiresAt: string; position: Snapshot;
  repaymentUsdc: number; stockAmountUsdc: number;
  stock: { eligible: boolean; reason: string; stockRaw: string };
  estimate: unknown;
};
const moneyFields = ['debtUsdc', 'collateralUsdc', 'walletUsdc', 'reserveUsdc', 'pendingDebtRepaymentUsdc', 'pendingStockUsdc'] as const;
/** A quote is a one-use authorization. Restart requires a fresh operator review. */
export class AllocationQuotes {
  private quotes = new Map<string, AllocationQuote>();
  constructor(private readonly lifetimeMs = 60_000, private readonly now = () => Date.now()) {}
  issue(input: Omit<AllocationQuote, 'quoteId' | 'quotedAt' | 'expiresAt'>): AllocationQuote {
    for (const [id, quote] of this.quotes) if (Date.parse(quote.expiresAt) <= this.now()) this.quotes.delete(id);
    if (this.quotes.size >= 128) this.quotes.delete(this.quotes.keys().next().value!);
    const quote = structuredClone({ ...input, quoteId: randomBytes(32).toString('hex'), quotedAt: new Date(this.now()).toISOString(), expiresAt: new Date(this.now() + this.lifetimeMs).toISOString() });
    this.quotes.set(quote.quoteId, quote);
    return structuredClone(quote);
  }
  consume(id: unknown, position: Snapshot): AllocationQuote {
    const quote = typeof id === 'string' ? this.quotes.get(id) : undefined;
    if (!quote) throw new Error('A fresh reviewed allocation quote is required.');
    this.quotes.delete(quote.quoteId);
    if (Date.parse(quote.expiresAt) <= this.now()) throw new Error('Allocation quote expired. Review a new quote.');
    // Allow only the maximum 60-second interest increment at the hard $500/4% ceiling.
    // Repayment is still capped to the exact reviewed spend; other changes require review.
    if (moneyFields.some(field => field === 'debtUsdc'
      ? position.debtUsdc < quote.position.debtUsdc || position.debtUsdc - quote.position.debtUsdc > 0.00004
      : quote.position[field] !== position[field])) throw new Error('Treasury changed after review. Review a new allocation quote.');
    return structuredClone(quote);
  }
}
