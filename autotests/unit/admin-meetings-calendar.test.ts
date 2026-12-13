import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync("src/routes/admin.meetings.tsx", "utf8").replace(/\r\n/g, "\n");

test("meeting week calendar keeps hour labels in the left gutter through midnight", () => {
  assert.match(
    source,
    /const calendarHours = Array\.from\(\{ length: 15 \}, \(_, index\) => index \+ 9\)/,
  );
  assert.match(
    source,
    /gridTemplateColumns: `64px repeat\(\$\{activeDays\.length\}, minmax\(88px, 1fr\)\)`/,
  );
  assert.match(
    source,
    /gridTemplateRows: `40px repeat\(\$\{calendarHours\.length\}, \$\{compact \? 46 : 58\}px\) 24px`/,
  );
  assert.match(source, /gridColumn: 1, gridRow: row \+ 2/);
  assert.match(source, /pl-2 pt-1 text-left text-xs/);
  assert.match(source, /gridRow: calendarHours\.length \+ 2/);
  assert.match(source, /\n\s+00:00\n/);
  assert.match(source, /if \(hour < 9 \|\| hour > 23\) return null/);
  assert.doesNotMatch(source, /pl-2 pt-1 text-right text-xs/);
});
