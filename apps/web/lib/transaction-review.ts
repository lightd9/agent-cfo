import { deriskRepayment, isDeriskReview } from '../../../packages/cfo/src/derisk';

export type ReviewedRequest = {label:string;path:string;body?:unknown};
export type ReviewPosition = {collateralUsdc:number;debtUsdc:number;walletUsdc?:number|null;reserveUsdc:number;borrowCapacityUsdc?:number;maxAgentLtvBps?:number;maxBorrowUsdc?:number;reserveFloorUsdc?:number;pendingDebtRepaymentUsdc?:number;pendingStockUsdc?:number;weekendFreeze?:boolean;weekendBorrowPaused?:boolean;weekendDeriskWindow?:boolean;vaultBorrowPaused?:boolean;borrowingFeedStale?:boolean;mirroredFeedStale?:boolean;tNvdacWalletRaw?:string|null;tNvdacWalletValueUsdc?:number|null};
export function mandateExecutionReason(health:{mandateError?:string|null;executionReady?:boolean;treasuryAddress?:string|null;mandateEnforced?:boolean}|null):string {
 if(health?.mandateError) return health.mandateError;
 if(health?.executionReady===false) return 'A verified treasury vault is required before treasury actions can execute. Review mandate and deployment.';
 if(health?.treasuryAddress && !health.mandateEnforced) return 'The configured treasury mandate has not been verified. Treasury actions are paused.';
 return '';
}
export function matchesReviewedRequest(review:ReviewedRequest|null, request:ReviewedRequest):boolean {
 return !!review && review.label===request.label && review.path===request.path && JSON.stringify(review.body)===JSON.stringify(request.body);
}
/** Bind only the submitted allocation payload to the server-held reviewed quote. */
export function reviewedExecutionBody(review:ReviewedRequest, quote?:{quoteId:string;expiresAt:string}|null, now=Date.now()):unknown {
 if(review.path!=='/treasury/allocate') return review.body;
 if(!quote?.quoteId || !Number.isFinite(Date.parse(quote.expiresAt)) || now>=Date.parse(quote.expiresAt)) throw new Error('Allocation quote expired or unavailable. Cancel and reopen the review.');
 return {quoteId:quote.quoteId};
}
/** Match the server's capped 60-second interest drift; reviewed cash spends stay fixed. */
export function sameAllocationPosition(a:ReviewPosition,b:ReviewPosition):boolean {
 return b.debtUsdc>=a.debtUsdc && b.debtUsdc-a.debtUsdc<=0.00004 && a.collateralUsdc===b.collateralUsdc && a.walletUsdc===b.walletUsdc && a.reserveUsdc===b.reserveUsdc && (a.pendingDebtRepaymentUsdc??0)===(b.pendingDebtRepaymentUsdc??0) && (a.pendingStockUsdc??0)===(b.pendingStockUsdc??0) && !!a.weekendFreeze===!!b.weekendFreeze && !!a.weekendBorrowPaused===!!b.weekendBorrowPaused && !!a.mirroredFeedStale===!!b.mirroredFeedStale;
}
export function reviewExecutionReason(review:ReviewedRequest|null, context:{actionReason:string;isTestnet:boolean;position:ReviewPosition|null;payToMatchesAgent?:boolean;allocationQuoteReady:boolean;allocationQuoteExpired:boolean;allocationQuoteChanged:boolean}):string {
 if(!review) return '';
 if(context.actionReason) return context.actionReason;
 if(!context.isTestnet) return 'Treasury execution requires Base Sepolia testnet mode.';
 const p=context.position;
 if(!p) return 'A verified position is required. Refresh data before executing.';
 const amount=Number((review.body as {amountUsdc?:number})?.amountUsdc??0);
 const repayMaximum=p.walletUsdc==null?0:Math.max(0,Math.min(p.debtUsdc,p.walletUsdc-p.reserveUsdc));
 if(review.path==='/borrow') {
  if(p.vaultBorrowPaused) return 'The treasury owner paused borrowing onchain. Repayments remain available.';
  if(p.weekendBorrowPaused || p.weekendDeriskWindow) return 'Borrowing is paused by the weekend policy. Repayments remain available.';
  if(p.weekendFreeze) return 'Borrowing is paused while the reference NAV is frozen.';
  if(p.mirroredFeedStale || p.borrowingFeedStale) return 'Updated valuation required before borrowing.';
  if(!Number.isFinite(amount)||amount<=0) return 'Enter a positive borrowing amount.';
  if(amount>(p.borrowCapacityUsdc??0)||p.debtUsdc+amount>p.collateralUsdc*Math.min(4000,p.maxAgentLtvBps??4000)/10000||p.debtUsdc+amount>Math.min(500,p.maxBorrowUsdc??500)) return 'Reviewed amount exceeds current borrowing capacity. Cancel and review a new amount.';
 } else if(review.path==='/repay') {
  if(!Number.isFinite(amount)||amount<=0) return 'Enter a positive repayment amount.';
  if(amount>repayMaximum) return 'Reviewed repayment exceeds current debt or wallet cash above reserve. Cancel and review a new amount.';
 } else if(review.path==='/friday-derisk') {
  if(!isDeriskReview(review.body)) return 'Review the repayment limit and current de-risk target before executing.';
  const required=deriskRepayment(p);
  if(required.targetLtvBps!==review.body.targetLtvBps) return 'The owner de-risk target changed. Cancel and review again.';
  if(required.repaymentUsdc>review.body.maxRepaymentUsdc) return 'Required repayment exceeds the reviewed maximum. Cancel and review again.';
  if(required.repaymentUsdc>repayMaximum) return `Insufficient wallet cash above reserve to reach ${required.targetLtvBps/100}% LTV. No execution will be sent.`;
 } else if(review.path==='/treasury/allocate') {
  if(context.payToMatchesAgent===false) return 'Receiving wallet differs from the agent wallet. Allocation is paused.';
  if((p.pendingDebtRepaymentUsdc??0)+(p.pendingStockUsdc??0)<=0) return 'No allocations are pending.';
  if(!context.allocationQuoteReady) return 'Allocation quote unavailable. Cancel and reopen the review to retry.';
  if(context.allocationQuoteExpired) return 'Quote expired. Cancel and reopen the review.';
  if(context.allocationQuoteChanged) return 'Treasury balances changed since this quote. Cancel and reopen the review.';
 } else if(review.path==='/borrowing/resume') {
  if(p.vaultBorrowPaused) return 'The treasury owner must reopen the onchain vault before application borrowing can resume.';
  if(!p.weekendBorrowPaused) return 'Borrowing is already resumed. Refresh the position.';
  if(p.weekendFreeze || p.weekendDeriskWindow) return 'Borrowing can resume after the market reopens.';
  if(p.mirroredFeedStale || p.borrowingFeedStale) return 'Updated valuation required before resuming borrowing.';
  const maxLtv=Math.min(4000,p.maxAgentLtvBps??4000)/100;
  if(p.debtUsdc>p.collateralUsdc*maxLtv/100) return `Reduce LTV to ${maxLtv}% or below before resuming borrowing.`;
 } else if(review.path==='/treasury/supply') {
  const raw=(review.body as {stockRaw?:unknown})?.stockRaw;
  if(typeof raw!=='string' || !/^[1-9]\d*$/.test(raw) || raw.length>78) return 'Review a positive whole number of raw tNVDAc units.';
  if(!p.tNvdacWalletRaw || !/^\d+$/.test(p.tNvdacWalletRaw) || BigInt(raw)>BigInt(p.tNvdacWalletRaw)) return 'Reviewed stock quantity exceeds the current treasury balance. Cancel and review again.';
  if(p.mirroredFeedStale || p.tNvdacWalletValueUsdc==null || !Number.isFinite(p.tNvdacWalletValueUsdc) || p.tNvdacWalletValueUsdc<=0) return 'A fresh positive Sepolia stock valuation is required before supplying collateral.';
 } else return 'This action is not supported by the transaction review.';
 return '';
}
