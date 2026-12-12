export type AnalyticsPopulationFilter = {
  groupId?: string | null;
  paymentStatus?: "all" | "paid" | "pending" | "free" | "unpaid";
  includeArchived?: boolean;
  registrationPeriod?: "all" | "30" | "90" | "365";
};

export function getAnalyticsPaymentStatus(input: {
  hasPaidOrder: boolean;
  hasPendingRequest: boolean;
  enrollment?: { kind: string; status: string } | null;
}): "paid" | "pending" | "free" | "unpaid" {
  if (input.hasPaidOrder) return "paid";
  if (input.hasPendingRequest) return "pending";
  const enrollment = input.enrollment;
  if (!enrollment || enrollment.status === "revoked") return "unpaid";
  if (enrollment.kind === "trial" && enrollment.status === "trial") return "free";
  if (
    ["legacy", "individual", "group"].includes(enrollment.kind) &&
    ["active", "completed", "pending_start"].includes(enrollment.status)
  )
    return "free";
  return "unpaid";
}

export type AnalyticsFilterStudent = {
  id: string;
  group_id: string | null;
  archived_at: string | null;
  created_at: string | null;
  payment_status: "paid" | "pending" | "free" | "unpaid";
};

export function filterAnalyticsStudents<T extends AnalyticsFilterStudent>(
  students: T[],
  archivedGroups: Set<string>,
  filters: AnalyticsPopulationFilter,
  now = new Date(),
) {
  return students.filter((student) => {
    if (
      !filters.includeArchived &&
      (student.archived_at || (student.group_id && archivedGroups.has(student.group_id)))
    )
      return false;
    if (filters.groupId && student.group_id !== filters.groupId) return false;
    if (
      filters.paymentStatus &&
      filters.paymentStatus !== "all" &&
      student.payment_status !== filters.paymentStatus
    )
      return false;
    const periodDays = Number(filters.registrationPeriod ?? "0");
    if (periodDays > 0) {
      const registered = student.created_at ? Date.parse(student.created_at) : NaN;
      if (!Number.isFinite(registered) || registered < now.getTime() - periodDays * 86_400_000)
        return false;
    }
    return true;
  });
}

export type AnalyticsStudentRowFilter = {
  query?: string;
  status?: string;
};

export function filterAnalyticsStudentRows<
  T extends {
    name: string;
    login: string;
    passedCourse: boolean;
    firstActivityAt: string | null;
    idleDays: number | null;
  },
>(students: T[], filters: AnalyticsStudentRowFilter) {
  const query = filters.query?.trim().toLocaleLowerCase("ru") ?? "";
  const status = filters.status ?? "all";
  return students.filter((student) => {
    const matchesQuery = `${student.name} ${student.login}`.toLocaleLowerCase("ru").includes(query);
    const matchesStatus =
      status === "all" ||
      (status === "started"
        ? Boolean(student.firstActivityAt)
        : status === "active7d"
          ? student.idleDays !== null && student.idleDays < 7
          : status === "completed"
            ? student.passedCourse
            : status === "not_started"
              ? !student.firstActivityAt
              : status === "inactive14"
                ? !student.passedCourse && student.idleDays !== null && student.idleDays >= 14
                : status === "inactive7"
                  ? !student.passedCourse && student.idleDays !== null && student.idleDays >= 7
                  : true);
    return matchesQuery && matchesStatus;
  });
}
