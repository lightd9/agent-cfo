import { test } from "node:test";
import assert from "node:assert/strict";
import {
  workspaceRoutes,
  legacyWorkspaceRoute,
} from "../apps/web/components/workspace/routes.ts";
test("legacy treasury and event deep links map to canonical routes", () => {
  for (const route of workspaceRoutes)
    assert.equal(legacyWorkspaceRoute(`#${route.key}`), route.href);
  assert.equal(legacyWorkspaceRoute("#overview"), "/overview");
  assert.equal(legacyWorkspaceRoute("#features"), null);
  assert.equal(legacyWorkspaceRoute("#event-123"), "/activity#event-123");
  assert.equal(legacyWorkspaceRoute("#not-a-section"), null);
  assert.equal(
    new Set(workspaceRoutes.map((route) => route.href)).size,
    workspaceRoutes.length,
  );
});
