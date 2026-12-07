/** Matches TestStockDesk.buy integer units: USDC 6, stock 8, NAV 8, multiplier 18. */
export function stockQuantity(usdcAtomic: bigint, navPrice: bigint, multiplier: bigint): bigint {
 if(usdcAtomic < 0n || navPrice <= 0n || multiplier <= 0n) throw new Error('Invalid stock quote inputs');
 return usdcAtomic * 10n ** 10n * 10n ** 18n / (navPrice * multiplier);
}
