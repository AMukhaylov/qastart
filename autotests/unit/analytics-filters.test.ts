import assert from "node:assert/strict";
import test from "node:test";
import {
  filterAnalyticsStudentRows,
  filterAnalyticsStudents,
  getAnalyticsPaymentStatus,
} from "../../src/lib/analytics-filters.ts";

const students = [
  {
    id: "active-paid",
    group_id: "active",
    archived_at: null,
    created_at: "2026-12-01T00:00:00.000Z",
    payment_status: "paid" as const,
  },
  {
    id: "active-pending",
    group_id: "active",
    archived_at: null,
    created_at: "2026-09-01T00:00:00.000Z",
    payment_status: "pending" as const,
  },
  {
    id: "archived-student",
    group_id: "active",
    archived_at: "2026-12-01T00:00:00.000Z",
    created_at: "2026-12-01T00:00:00.000Z",
    payment_status: "free" as const,
  },
  {
    id: "archived-flow",
    group_id: "old",
    archived_at: null,
    created_at: "2026-12-01T00:00:00.000Z",
    payment_status: "unpaid" as const,
  },
];
const now = new Date("2026-12-12T00:00:00.000Z");

test("analytics filters exclude archived students and archived flows by default", () => {
  assert.deepEqual(
    filterAnalyticsStudents(students, new Set(["old"]), {}, now).map(({ id }) => id),
    ["active-paid", "active-pending"],
  );
});

test("analytics filters can include archives and narrow by flow and payment", () => {
  const result = filterAnalyticsStudents(
    students,
    new Set(["old"]),
    { includeArchived: true, groupId: "active", paymentStatus: "pending" },
    now,
  );
  assert.deepEqual(
    result.map(({ id }) => id),
    ["active-pending"],
  );
});

test("registration periods keep only profiles registered within the selected window", () => {
  assert.deepEqual(
    filterAnalyticsStudents(
      students,
      new Set(),
      { includeArchived: true, registrationPeriod: "30" },
      now,
    ).map(({ id }) => id),
    ["active-paid", "archived-student", "archived-flow"],
  );
});

test("student table filters status even with an empty search query", () => {
  const rows = [
    {
      name: "Мария",
      login: "maria",
      passedCourse: false,
      firstActivityAt: "2026-12-10T00:00:00Z",
      idleDays: 1,
    },
    {
      name: "Олег",
      login: "oleg",
      passedCourse: false,
      firstActivityAt: "2026-12-01T00:00:00Z",
      idleDays: 8,
    },
    {
      name: "Иван",
      login: "ivan",
      passedCourse: true,
      firstActivityAt: "2026-11-01T00:00:00Z",
      idleDays: 2,
    },
  ];
  assert.deepEqual(
    filterAnalyticsStudentRows(rows, { query: "", status: "active7d" }).map(({ name }) => name),
    ["Мария", "Иван"],
  );
  assert.deepEqual(
    filterAnalyticsStudentRows(rows, { query: "oleg", status: "inactive7" }).map(
      ({ name }) => name,
    ),
    ["Олег"],
  );
});

test("payment status distinguishes paid, awaiting, trial, and revoked access", () => {
  assert.equal(getAnalyticsPaymentStatus({ hasPaidOrder: true, hasPendingRequest: true }), "paid");
  assert.equal(
    getAnalyticsPaymentStatus({ hasPaidOrder: false, hasPendingRequest: true }),
    "pending",
  );
  assert.equal(
    getAnalyticsPaymentStatus({
      hasPaidOrder: false,
      hasPendingRequest: false,
      enrollment: { kind: "trial", status: "trial" },
    }),
    "free",
  );
  assert.equal(
    getAnalyticsPaymentStatus({
      hasPaidOrder: false,
      hasPendingRequest: false,
      enrollment: { kind: "legacy", status: "revoked" },
    }),
    "unpaid",
  );
});
