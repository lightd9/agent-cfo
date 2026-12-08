export type BrowserWalletProvider = {
  request: (input: { method: "eth_accounts" | "eth_requestAccounts" }) => Promise<unknown>;
  on?: (event: "accountsChanged" | "disconnect", listener: (value: unknown) => void) => void;
  removeListener?: (event: "accountsChanged" | "disconnect", listener: (value: unknown) => void) => void;
};

const REMEMBERED_ACCOUNT_KEY = "agent-cfo:browser-wallet-account:v1";
type WalletStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** A public address is only a UI hint; it never proves current wallet access. */
export function readRememberedWalletAccount(storage: WalletStorage): string | null {
  try {
    return selectedWalletAccount([storage.getItem(REMEMBERED_ACCOUNT_KEY)]);
  } catch {
    return null;
  }
}

/** Remember the account only after the provider has returned it. */
export function rememberWalletAccount(storage: WalletStorage, account: unknown): boolean {
  const selected = selectedWalletAccount([account]);
  if (!selected) return false;
  try {
    storage.setItem(REMEMBERED_ACCOUNT_KEY, selected);
    return true;
  } catch {
    return false;
  }
}

export function forgetWalletAccount(storage: WalletStorage): void {
  try {
    storage.removeItem(REMEMBERED_ACCOUNT_KEY);
  } catch {
    // Storage can be disabled; a provider disconnect still clears live state.
  }
}

/** The first returned account is the wallet's selected EVM account. */
export function selectedWalletAccount(accounts: unknown): string | null {
  const selected = Array.isArray(accounts) ? accounts[0] : null;
  return typeof selected === "string" && /^0x[0-9a-fA-F]{40}$/.test(selected) && !/^0x0{40}$/i.test(selected) ? selected : null;
}

export async function connectBrowserWallet(provider: BrowserWalletProvider | null | undefined): Promise<string> {
  if (!provider || typeof provider.request !== "function") {
    throw new Error("No browser wallet found. Open this page with an Ethereum wallet to connect.");
  }
  let accounts: unknown;
  try {
    // Connection only: no signature, chain switch, transaction or authorization.
    accounts = await provider.request({ method: "eth_requestAccounts" });
  } catch (cause) {
    const code = cause && typeof cause === "object" && "code" in cause ? Number(cause.code) : null;
    if (code === 4001) throw new Error("Wallet connection declined. You can try again.");
    if (code === -32002) throw new Error("A wallet request is already open. Complete it in your wallet.");
    if (code === 4900 || code === 4901) throw new Error("Browser wallet disconnected. Reconnect it and try again.");
    throw new Error("Could not connect the browser wallet. Unlock it and try again.");
  }
  const account = selectedWalletAccount(accounts);
  if (!account) throw new Error("Your wallet did not return a valid EVM account. Select an account and try again.");
  return account;
}
