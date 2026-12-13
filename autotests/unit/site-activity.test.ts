import assert from "node:assert/strict";
import test from "node:test";
import {
  getActivityVisitorId,
  normalizeActivityLabel,
  normalizeActivityPath,
  normalizeActivityTarget,
} from "../../src/lib/site-activity.ts";

test("activity paths omit query strings and reject non-site origins", () => {
  assert.equal(normalizeActivityPath("/lessons/4?answer=secret#quiz"), "/lessons/4");
  assert.equal(normalizeActivityPath("https://startqa.ru/dashboard?token=secret"), "/dashboard");
  assert.equal(normalizeActivityPath("https://example.com/"), null);
});

test("activity click targets keep destinations but remove query and fragment data", () => {
  assert.equal(
    normalizeActivityTarget("https://startqa.ru/lessons/1?key=secret#top"),
    "/lessons/1",
  );
  assert.equal(
    normalizeActivityTarget("https://vk.ru/qa_school?ref=private"),
    "https://vk.ru/qa_school",
  );
  assert.equal(normalizeActivityTarget("javascript:alert(1)"), null);
});

test("activity labels strip control characters and redact email addresses", () => {
  assert.equal(normalizeActivityLabel("\n   Записаться   на курс\t"), "Записаться на курс");
  assert.equal(normalizeActivityLabel("Написать на test@example.com"), "Написать на [email]");
  assert.equal(normalizeActivityLabel("  \n "), null);
});

test("visitor ids persist within browser session storage", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
  const first = getActivityVisitorId(storage);
  assert.match(first, /^[0-9a-f-]{36}$/i);
  assert.equal(getActivityVisitorId(storage), first);
});
