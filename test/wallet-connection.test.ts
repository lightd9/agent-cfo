import { test } from "node:test";
import assert from "node:assert/strict";
import {
  connectBrowserWallet,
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
