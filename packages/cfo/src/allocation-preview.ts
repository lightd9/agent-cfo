export function allocationEstimate(debt:number,wallet:number,reserve:number,pendingDebt:number,pendingStock:number,deskConfigured:boolean){
 const eligible=Math.max(0,wallet-reserve);
 const debtEarmark=Math.min(pendingDebt,debt);
 const stockEarmark=pendingStock+Math.max(0,pendingDebt-debt);
 const repayment=Math.min(debtEarmark,eligible);
 const stock=deskConfigured?Math.min(stockEarmark,Math.max(0,eligible-repayment)):0;
 return {repayment,stock,pendingDebt:debtEarmark-repayment,pendingStock:stockEarmark-stock,debtAfter:Math.max(0,debt-repayment),walletAfter:wallet-repayment-stock};
}
