import assert from "node:assert/strict";
import test from "node:test";
import { SITE_AUTO_REFRESH_INTERVAL_MS, shouldAutoRefresh } from "../../src/lib/auto-refresh.ts";

test("site auto refresh runs every five minutes only when the page is visible and idle", () => {
  const base = {
    enabled: true,
    visible: true,
    inFlight: false,
    lastRefreshAt: 1_000,
  };
  assert.equal(
    shouldAutoRefresh({ ...base, now: 1_000 + SITE_AUTO_REFRESH_INTERVAL_MS - 1 }),
    false,
  );
  assert.equal(shouldAutoRefresh({ ...base, now: 1_000 + SITE_AUTO_REFRESH_INTERVAL_MS }), true);
  assert.equal(
    shouldAutoRefresh({ ...base, visible: false, now: 1_000 + SITE_AUTO_REFRESH_INTERVAL_MS }),
    false,
  );
  assert.equal(
    shouldAutoRefresh({ ...base, inFlight: true, now: 1_000 + SITE_AUTO_REFRESH_INTERVAL_MS }),
    false,
  );
  assert.equal(
    shouldAutoRefresh({ ...base, enabled: false, now: 1_000 + SITE_AUTO_REFRESH_INTERVAL_MS }),
    false,
  );
});
