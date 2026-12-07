export type BriefTerms = {
  scheme: string;
  network: string;
  amount: string;
  asset: string;
  payTo: string;
  resource: string;
  maxTimeoutSeconds?: number;
  extra?: Record<string, unknown>;
};

export type WalletProvider = {
  request(args: { method: string; params?: unknown[] }): Promise<any>;
};

export function validateBriefBuyer(payer: string, recipient: string, prohibitedPayers: readonly string[] = []) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(payer) || [recipient, ...prohibitedPayers].some(address => address?.toLowerCase() === payer.toLowerCase())) {
    throw new Error('Use a separate buyer wallet. The treasury recipient, operator and owner cannot pay themselves to create revenue.');
  }
}

const CHAIN_ID = 84532;
const TEST_USDC = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';

export function validateBriefTerms(terms: BriefTerms) {
  if (!terms || terms.scheme !== 'exact' || terms.network !== 'eip155:84532' || terms.amount !== '5000000'
    || terms.asset?.toLowerCase() !== TEST_USDC.toLowerCase()
    || !/^0x[0-9a-fA-F]{40}$/.test(terms.payTo ?? '') || /^0x0{40}$/i.test(terms.payTo)) {
    throw new Error('Payment terms do not match $5 Circle test USDC on Base Sepolia. Nothing was signed.');
  }
  const resource = new URL(terms.resource);
  if (!['http:', 'https:'].includes(resource.protocol)) throw new Error('Invalid brief payment resource.');
}

export function buildBriefAuthorization(terms: BriefTerms, payer: string, nonce: string, now: number) {
  validateBriefTerms(terms);
  validateBriefBuyer(payer, terms.payTo);
  if (!/^0x[0-9a-fA-F]{64}$/.test(nonce)) throw new Error('Invalid payment nonce.');
  return {
    domain: { name: 'USDC', version: '2', chainId: CHAIN_ID, verifyingContract: TEST_USDC },
    types: {
      EIP712Domain: [
        { name: 'name', type: 'string' }, { name: 'version', type: 'string' },
        { name: 'chainId', type: 'uint256' }, { name: 'verifyingContract', type: 'address' },
      ],
      TransferWithAuthorization: [
        { name: 'from', type: 'address' }, { name: 'to', type: 'address' },
        { name: 'value', type: 'uint256' }, { name: 'validAfter', type: 'uint256' },
        { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' },
      ],
    },
    primaryType: 'TransferWithAuthorization',
    message: {
      from: payer, to: terms.payTo, value: '5000000',
      validAfter: String(Math.max(0, now - 60)), validBefore: String(now + 300), nonce,
    },
  };
}

export async function signBriefPayment(terms: BriefTerms, wallet: WalletProvider, expectedPayer?: string, prohibitedPayers: readonly string[] = []): Promise<string> {
  validateBriefTerms(terms);
  let chain = await wallet.request({ method: 'eth_chainId' });
  if (Number(chain) !== CHAIN_ID) {
    await wallet.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x14a34' }] });
    chain = await wallet.request({ method: 'eth_chainId' });
  }
  if (Number(chain) !== CHAIN_ID) throw new Error('Select Base Sepolia in your wallet. Nothing was signed.');
  const accounts = await wallet.request({ method: 'eth_requestAccounts' });
  const payer = accounts?.[0];
  if (typeof payer !== 'string') throw new Error('No buyer account was selected.');
  if (expectedPayer && payer.toLowerCase() !== expectedPayer.toLowerCase()) throw new Error('Buyer wallet changed. Reconnect and review the selected wallet before signing.');
  validateBriefBuyer(payer, terms.payTo, prohibitedPayers);
  const nonce = `0x${Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('')}`;
  const typedData = buildBriefAuthorization(terms, payer, nonce, Math.floor(Date.now() / 1000));
  const signature = await wallet.request({ method: 'eth_signTypedData_v4', params: [payer, JSON.stringify(typedData)] });
  if (typeof signature !== 'string' || !/^0x[0-9a-fA-F]+$/.test(signature)) throw new Error('Wallet did not return a payment signature.');
  const payload = {
    x402Version: 2, scheme: 'exact', network: 'eip155:84532',
    resource: { url: terms.resource, description: 'NVDA Research Brief — $5 test USDC (Base Sepolia)', mimeType: 'application/json' },
    accepted: terms,
    payload: { signature, authorization: typedData.message },
  };
  return btoa(Array.from(new TextEncoder().encode(JSON.stringify(payload)), byte => String.fromCharCode(byte)).join(''));
}
