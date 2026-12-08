import { test } from "node:test";
import assert from "node:assert/strict";
import {
  connectBrowserWallet,
  forgetWalletAccount,
  readRememberedWalletAccount,
  rememberWalletAccount,
  selectedWalletAccount,
} from "../apps/web/lib/wallet-connection.ts";

const account = "0x1111111111111111111111111111111111111111";

test("wallet row accepts only the selected nonzero EVM account", () => {
  assert.equal(selectedWalletAccount([account]), account);
  for (const invalid of [
    null,
    account,
    [],
    [null, account],
    ["0x123"],
    ["0x" + "0".repeat(40)],
    ["0x" + "g".repeat(40)],
  ]) {
    assert.equal(selectedWalletAccount(invalid), null);
  }
});

test("wallet connection requests accounts only and validates the returned account", async () => {
  const methods: string[] = [];
  assert.equal(
    await connectBrowserWallet({
      request: async ({ method }) => {
        methods.push(method);
        return [account];
      },
    }),
    account,
  );
  assert.deepEqual(methods, ["eth_requestAccounts"]);
  await assert.rejects(
    connectBrowserWallet({ request: async () => ["not-an-address"] }),
    /valid EVM account/,
  );
  await assert.rejects(
    connectBrowserWallet({ request: async () => [] }),
    /valid EVM account/,
  );
});

test("wallet connection exposes recoverable missing-provider, declined, pending and disconnect errors", async () => {
  await assert.rejects(connectBrowserWallet(undefined), /No browser wallet/);
  for (const [code, expected] of [
    [4001, /declined/],
    [-32002, /already open/],
    [4900, /disconnected/],
    [4901, /disconnected/],
    [9999, /Unlock it/],
  ] as const) {
    await assert.rejects(
      connectBrowserWallet({
        request: async () => {
          throw { code };
        },
      }),
      expected,
    );
  }
});

test("remembered wallet storage keeps only a validated public address and clears it on request", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => { values.delete(key); },
  };

  assert.equal(readRememberedWalletAccount(storage), null);
  assert.equal(rememberWalletAccount(storage, account), true);
  assert.equal(readRememberedWalletAccount(storage), account);
  assert.deepEqual([...values.values()], [account]);
  assert.equal([...values.keys()].length, 1);

  for (const secretLike of [
    "private-key-material",
    "signature: 0x" + "a".repeat(130),
    "seed phrase words that must never be stored",
    "0x" + "0".repeat(40),
    "0x1234",
  ]) {
    assert.equal(rememberWalletAccount(storage, secretLike), false);
    assert.equal(readRememberedWalletAccount(storage), account);
    assert.deepEqual([...values.values()], [account]);
  }

  forgetWalletAccount(storage);
  assert.equal(readRememberedWalletAccount(storage), null);
  assert.equal(values.size, 0);
});

test("remembered wallet storage ignores invalid remembered values and unavailable storage", () => {
  const invalidStorage = {
    getItem: () => "private-key-material",
    setItem: () => {},
    removeItem: () => {},
  };
  assert.equal(readRememberedWalletAccount(invalidStorage), null);

  const unavailableStorage = {
    getItem: () => { throw new Error("storage disabled"); },
    setItem: () => { throw new Error("storage disabled"); },
    removeItem: () => { throw new Error("storage disabled"); },
  };
  assert.equal(readRememberedWalletAccount(unavailableStorage), null);
  assert.equal(rememberWalletAccount(unavailableStorage, account), false);
  assert.doesNotThrow(() => forgetWalletAccount(unavailableStorage));
});
