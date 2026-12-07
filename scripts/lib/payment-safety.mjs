// Fail closed before asking a buyer to authorize any live payment.
export function assertLivePaymentHealth(health) {
  if (health.apiVersion !== 2 || health.mode !== 'testnet' || health.chainId !== 84532
      || !health.testnetConfigured || !health.payToMatchesAgent || !health.mandateEnforced
      || !health.executionReady || health.accountingHealthy !== true || health.pendingExecution) {
    throw new Error('A configured API v2 on Base Sepolia with a matching agent recipient is required. Nothing was signed.');
  }
}

export function assertLivePaymentTerms(terms, expectedRecipient, payer, prohibitedPayers = []) {
  const accepted = terms?.accepts?.[0];
  if (terms?.x402Version !== 2 || accepted?.scheme !== 'exact'
      || accepted?.network !== 'eip155:84532' || accepted?.amount !== '5000000'
      || accepted?.asset?.toLowerCase() !== '0x036cbd53842c5426634e7929541ec2318f3dcf7e'
      || !/^0x[0-9a-fA-F]{40}$/.test(accepted?.payTo ?? '')
      || /^0x0{40}$/i.test(accepted.payTo)
      || accepted.payTo.toLowerCase() !== expectedRecipient.toLowerCase()) {
    throw new Error('Payment terms must match the expected recipient and $5 Circle test USDC on Base Sepolia. Nothing was signed.');
  }
  if ([accepted.payTo, ...prohibitedPayers].some(address => address?.toLowerCase() === payer.toLowerCase())) {
    throw new Error('Use a separate buyer wallet. Self-payments are not revenue. Nothing was signed.');
  }
  return accepted;
}
