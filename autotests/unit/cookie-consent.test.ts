import assert from "node:assert/strict";
import test from "node:test";
import { parseCookieConsent } from "../../src/lib/cookie-consent.ts";

test("cookie consent accepts only explicit necessary or all choices", () => {
  assert.equal(parseCookieConsent("necessary"), "necessary");
  assert.equal(parseCookieConsent("all"), "all");
  assert.equal(parseCookieConsent(null), null);
  assert.equal(parseCookieConsent("declined"), null);
  assert.equal(parseCookieConsent("true"), null);
});
