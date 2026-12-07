import assert from "node:assert/strict";

const base = process.env.WORKSPACE_TEST_URL;
assert.ok(
  base,
  "Set WORKSPACE_TEST_URL to an isolated running Agent CFO web server.",
);
const url = new URL(base);
assert.ok(
  ["localhost", "127.0.0.1"].includes(url.hostname),
  "Route rehearsal runs on loopback only.",
);

const routes = [
  [
    "/",
    "An agent needs more than capital. It needs a CFO.",
    'href="/overview"',
  ],
  ["/overview", "Treasury overview", "Holdings &amp; reserve"],
  ["/credit", "Credit & risk", "Credit line"],
  ["/earnings", "Earnings & allocations", "Brief revenue &amp; allocations"],
  ["/activity", "Activity", "Activity history"],
  [
    "/mandate",
    "Mandate & deployment",
    "Base Sepolia contracts &amp; data sources",
  ],
  ["/brief", "NVDA educational research brief", "Preview and methodology"],
  ["/brief/read", "Your research brief", "Brief checkout and recovery"],
  ["/brief/receipt", "Brief payment receipt", "Checkout and recovery"],
];

for (const [path, heading, content] of routes) {
  // Each request is a direct document load, exercising refresh/deep-link routing.
  const response = await fetch(new URL(path, base));
  assert.equal(response.status, 200, `${path}: direct route load`);
  const html = await response.text();
  const headingHtml = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "";
  const headingText = headingHtml
    .replace(/<!--[^]*?-->/g, "")
    .replace(/<br\s*\/?\s*>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  assert.equal(headingText, heading, `${path}: page-specific heading`);
  assert.ok(html.includes(content), `${path}: expected feature rendered`);
  if (path !== "/" && !path.startsWith("/brief")) {
    for (const route of [
      "/overview",
      "/credit",
      "/earnings",
      "/activity",
      "/mandate",
    ]) {
      assert.ok(
        html.includes(`href="${route}"`),
        `${path}: workspace route ${route}`,
      );
    }
    assert.ok(
      !html.includes('href="#credit"'),
      "Workspace navigation uses routes.",
    );
  }
  if (path === "/") {
    assert.ok(
      !html.includes('class="app-shell"'),
      "Landing stays outside the operator shell.",
    );
    assert.ok(
      !html.includes("Amount to borrow"),
      "Landing does not expose treasury forms.",
    );
  }
  if (path === "/activity")
    assert.ok(
      !html.includes("Amount to borrow"),
      "Activity does not render unrelated credit forms.",
    );
  if (path === "/credit")
    assert.ok(
      !html.includes("Activity history"),
      "Credit does not render the entire dashboard.",
    );
}
const missing = await fetch(new URL("/missing-route-rehearsal", base));
assert.equal(missing.status, 404);
assert.ok((await missing.text()).includes("Page not found"));
console.log(
  "PASS: landing, five workspace and three buyer direct routes, isolated content/navigation, and product 404.",
);
