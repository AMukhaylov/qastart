import assert from "node:assert/strict";
import test from "node:test";
import { buildConsultationSlotPreview } from "../../src/lib/meeting-schedule.ts";
import { getDueMeetingReminders } from "../../deploy/meeting-reminders.mjs";

test("builds four consecutive 60-minute Moscow slots", () => {
  const slots = buildConsultationSlotPreview(
    {
      startDate: "2026-12-15",
      startTime: "17:00",
      endTime: "21:00",
      durationMinutes: 60,
      breakMinutes: 0,
      repeatDays: [],
    },
    Date.parse("2026-12-12T00:00:00Z"),
  );
  assert.deepEqual(
    slots.map((slot) => slot.startsAt),
    [
      "2026-12-15T14:00:00.000Z",
      "2026-12-15T15:00:00.000Z",
      "2026-12-15T16:00:00.000Z",
      "2026-12-15T17:00:00.000Z",
    ],
  );
  assert.equal(slots.length, 4);
});

test("repeats only on selected weekdays and respects the interval end date", () => {
  const slots = buildConsultationSlotPreview(
    {
      startDate: "2026-12-14",
      endDate: "2026-12-20",
      startTime: "17:00",
      endTime: "18:00",
      durationMinutes: 60,
      breakMinutes: 0,
      repeatDays: [1, 3],
    },
    Date.parse("2026-12-12T00:00:00Z"),
  );
  assert.deepEqual(
    slots.map((slot) => slot.startsAt),
    ["2026-12-14T14:00:00.000Z", "2026-12-16T14:00:00.000Z"],
  );
});

test("skips past starts and rejects invalid intervals", () => {
  const slots = buildConsultationSlotPreview(
    {
      startDate: "2026-12-12",
      startTime: "10:00",
      endTime: "12:00",
      durationMinutes: 60,
      breakMinutes: 0,
      repeatDays: [],
    },
    Date.parse("2026-12-12T10:00:00Z"),
  );
  assert.equal(slots.length, 0);
  assert.throws(
    () =>
      buildConsultationSlotPreview({
        startDate: "2026-12-12",
        startTime: "21:00",
        endTime: "17:00",
        durationMinutes: 60,
        breakMinutes: 0,
        repeatDays: [],
      }),
    /позже/,
  );
});

test("sends meeting reminders in the 24-hour and 1-hour windows only", () => {
  const startsAt = Date.parse("2026-12-20T17:00:00Z");
  assert.deepEqual(
    getDueMeetingReminders(new Date(startsAt).toISOString(), startsAt - 1439 * 60_000),
    [1440],
  );
  assert.deepEqual(
    getDueMeetingReminders(new Date(startsAt).toISOString(), startsAt - 59 * 60_000),
    [60],
  );
  assert.deepEqual(
    getDueMeetingReminders(new Date(startsAt).toISOString(), startsAt - 30 * 60_000),
    [],
  );
});
