import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Archive,
  Award,
  Ban,
  BookOpen,
  CalendarDays,
  Check,
  ClipboardCheck,
  ClipboardList,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  KeyRound,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Rocket,
  RefreshCw,
  RotateCcw,
  Search,
  Save,
  Trash2,
  Unlock,
  UserRound,
  UsersRound,
  XCircle,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { courseDate, formatCourseDateTime } from "@/lib/course-schedule";
import {
  createAdminStudent,
  deleteAdminStudent,
  generateAdminStudentCredentials,
  listAdminStudentsOverview,
  resetAdminStudentPassword,
  setAdminStudentBlocked,
  updateAdminStudent,
  archiveAdminStudents,
  restoreAdminStudents,
  setAdminStudentFullPayment,
  rejectAdminStudentPaymentRequest,
} from "@/server/students.functions";
import {
  deleteAdminCertificate,
  restoreAdminCertificate,
  revokeAdminCertificate,
} from "@/server/certificates.functions";
import { grantAdditionalFinalQuizAttempt } from "@/server/final-quiz.functions";
import {
  deleteAdminStudentGroup,
  listAdminStudentGroups,
  saveAdminStudentGroup,
  setAdminStudentGroupMembers,
  archiveAdminStudentGroup,
  restoreAdminStudentGroup,
} from "@/server/student-groups.functions";

export const Route = createFileRoute("/admin/students")({ component: AdminStudents });

type Row = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  login: string;
  created_at: string;
  course_start_at: string | null;
  currentDay: number;
  currentAvailableLesson: number;
  courseStatus: string;
  homeworkCounts: { assigned: number; submitted: number; notSubmitted: number };
  blocked: boolean;
  completed: number;
  approved: number;
  pending: number;
  canGrantQuizAttempt: boolean;
  certificate: Certificate | null;
  groups: Array<{ id: string; name: string }>;
  archived_at: string | null;
  is_paid: boolean;
  has_full_access: boolean;
  access_blocked: boolean;
  access_kind: "paid" | "free_full" | "trial" | "none";
  paid_amount_kopecks: number | null;
  paid_at: string | null;
  paymentRequest: {
    id: string;
    status: string;
    created_at: string;
    price_kopecks: number;
    discount_kopecks: number;
    total_kopecks: number;
    promo_code: string | null;
  } | null;
};
type Certificate = {
  id: string;
  user_id: string;
  certificate_number: string;
  verification_code: string;
  revoked_at: string | null;
};
type FormState = {
  userId?: string;
  firstName: string;
  lastName: string;
  login: string;
  password: string;
  courseStartDate: string;
};
type Credentials = { fullName: string; login: string; password: string };
type Group = Awaited<ReturnType<typeof listAdminStudentGroups>>[number] & {
  archived_at: string | null;
};
const blankForm: FormState = {
  firstName: "",
  lastName: "",
  login: "",
  password: "",
  courseStartDate: "",
};

function splitName(value: string | null) {
  const parts = (value ?? "").trim().split(/\s+/).filter(Boolean);
  return { firstName: parts[0] ?? "", lastName: parts.slice(1).join(" ") };
}
function credentialsText(item: Credentials) {
  return `Данные для входа в QA Start\n\nЛогин: ${item.login}\nПароль: ${item.password}`;
}

function AdminStudents() {
  const { session, isAdmin } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [totalLessons, setTotalLessons] = useState(14);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingCertificateId, setSavingCertificateId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [issued, setIssued] = useState<Credentials | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupFilter, setGroupFilter] = useState("all");
  const [showGroups, setShowGroups] = useState(false);
  const [activeTab, setActiveTab] = useState<"students" | "flows" | "archive">("students");
  const [archiveView, setArchiveView] = useState<"students" | "flows">("students");
  const [search, setSearch] = useState("");
  const [archiveSort, setArchiveSort] = useState<"newest" | "oldest">("newest");
  const [archiveDateFilter, setArchiveDateFilter] = useState<"all" | "recent" | "older">("all");
  const [archivedFlowSearch, setArchivedFlowSearch] = useState("");
  const [selectedArchivedFlowIds, setSelectedArchivedFlowIds] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [accessFilter, setAccessFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [groupDraft, setGroupDraft] = useState({ name: "", description: "" });
  const [editingGroup, setEditingGroup] = useState<Group | null>(null);
  const [groupEditDraft, setGroupEditDraft] = useState({
    name: "",
    description: "",
    studentIds: [] as string[],
  });
  const [groupSearch, setGroupSearch] = useState("");
  const [studentGroupsStudent, setStudentGroupsStudent] = useState<Row | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<Row | null>(null);
  const [studentGroupSelection, setStudentGroupSelection] = useState<string[]>([]);
  const load = useCallback(
    async (showSpinner = true) => {
      if (!session?.access_token) return;
      if (showSpinner) setLoading(true);
      if (showSpinner) setLoadError(false);
      try {
        const overview = await listAdminStudentsOverview({
          data: { accessToken: session.access_token },
        });
        const students = overview.students;
        const groupData = overview.groups as Group[];
        setGroups(groupData);
        const groupsByStudent = new Map<string, Array<{ id: string; name: string }>>();
        for (const group of groupData) {
          for (const studentId of group.studentIds) {
            const studentGroups = groupsByStudent.get(studentId) ?? [];
            studentGroups.push({ id: group.id, name: group.name });
            groupsByStudent.set(studentId, studentGroups);
          }
        }
        setTotalLessons(overview.totalLessons);
        setRows(
          students.map((student) => {
            return {
              id: student.id,
              full_name: student.full_name,
              avatar_url: student.avatar_url,
              login: student.login,
              created_at: student.created_at,
              course_start_at: student.course_start_at,
              currentDay: student.currentDay,
              currentAvailableLesson: student.currentAvailableLesson,
              courseStatus: student.courseStatus,
              homeworkCounts: student.homeworkCounts,
              blocked: Boolean(student.banned_until),
              completed: student.completed,
              approved: student.approved,
              pending: student.pending,
              canGrantQuizAttempt: Boolean(overview.quizEligibility?.[student.id]),
              certificate: (student.certificate as Certificate | null) ?? null,
              groups: groupsByStudent.get(student.id) ?? [],
              archived_at: student.archived_at ?? null,
              is_paid: Boolean(student.is_paid),
              has_full_access: Boolean(student.has_full_access),
              access_blocked: Boolean(student.access_blocked),
              access_kind: student.access_kind ?? "none",
              paid_amount_kopecks: student.paid_amount_kopecks ?? null,
              paid_at: student.paid_at ?? null,
              paymentRequest: student.paymentRequest ?? null,
            };
          }),
        );
      } catch (error) {
        console.error("Не удалось загрузить студентов", error);
        if (showSpinner) {
          setLoadError(true);
          toast.error("Не удалось загрузить студентов");
        }
      } finally {
        if (showSpinner) setLoading(false);
      }
    },
    [session?.access_token],
  );
  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);
  useEffect(() => {
    const userId = session?.user?.id;
    if (!isAdmin || !userId) return;

    let refreshTimeout: ReturnType<typeof setTimeout> | undefined;
    const scheduleRefresh = () => {
      if (refreshTimeout) clearTimeout(refreshTimeout);
      refreshTimeout = setTimeout(() => void load(false), 400);
    };
    const channel = supabase
      .channel(`admin-students-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `recipient_user_id=eq.${userId}`,
        },
        (payload) => {
          const type = (payload.new as { type?: string }).type;
          if (type === "student_registered" || type === "course_payment_reported") {
            scheduleRefresh();
          }
        },
      )
      .subscribe();
    const fallbackRefresh = setInterval(() => void load(false), 60_000);

    return () => {
      if (refreshTimeout) clearTimeout(refreshTimeout);
      clearInterval(fallbackRefresh);
      void supabase.removeChannel(channel);
    };
  }, [isAdmin, load, session?.user?.id]);
  async function generate() {
    if (!session?.access_token) return;
    try {
      const data = await generateAdminStudentCredentials({
        data: { accessToken: session.access_token },
      });
      setForm((current) => ({
        ...(current ?? blankForm),
        login: data.login,
        password: data.password,
      }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сгенерировать данные");
    }
  }
  function openCreate() {
    setForm(blankForm);
    void generate();
  }
  async function save() {
    if (!session?.access_token || !form) return;
    setSaving(true);
    try {
      const fullName = `${form.firstName.trim()} ${form.lastName.trim()}`.trim();
      if (form.userId) {
        await updateAdminStudent({
          data: {
            accessToken: session.access_token,
            userId: form.userId,
            firstName: form.firstName,
            lastName: form.lastName,
            login: form.login,
            password: form.password,
            courseStartDate: form.courseStartDate || null,
          },
        });
        toast.success("Данные студента обновлены");
      } else {
        const data = await createAdminStudent({
          data: {
            accessToken: session.access_token,
            firstName: form.firstName,
            lastName: form.lastName,
            login: form.login,
            password: form.password,
            courseStartDate: form.courseStartDate || null,
          },
        });
        setIssued({ fullName: data.fullName, login: data.login, password: data.password });
        toast.success("Студент создан");
      }
      setForm(null);
      // Don't keep the save/create dialog waiting for a full course-wide
      // overview refresh; reconcile the list in the background instead.
      void load(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить студента");
    } finally {
      setSaving(false);
    }
  }
  async function resetPassword(row: Row) {
    if (!session?.access_token) return;
    if (
      !window.confirm(
        `Сгенерировать новый пароль для ${row.full_name ?? row.login}? Старый пароль перестанет работать.`,
      )
    )
      return;
    setSaving(true);
    try {
      const { password } = await resetAdminStudentPassword({
        data: { accessToken: session.access_token, userId: row.id },
      });
      setIssued({ fullName: row.full_name ?? "Студент", login: row.login, password });
      toast.success("Новый пароль создан");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сбросить пароль");
    } finally {
      setSaving(false);
    }
  }
  async function resetPasswordForForm() {
    if (!form?.userId) return;
    await resetPassword({
      id: form.userId,
      full_name: `${form.firstName} ${form.lastName}`.trim(),
      avatar_url: null,
      login: form.login,
      created_at: "",
      course_start_at: null,
      currentDay: 0,
      currentAvailableLesson: 0,
      courseStatus: "not_scheduled",
      homeworkCounts: { assigned: 0, submitted: 0, notSubmitted: 0 },
      blocked: false,
      completed: 0,
      approved: 0,
      pending: 0,
      canGrantQuizAttempt: false,
      certificate: null,
      groups: [],
      archived_at: null,
      is_paid: false,
      has_full_access: false,
      access_blocked: false,
      access_kind: "none",
      paid_amount_kopecks: null,
      paid_at: null,
      paymentRequest: null,
    });
  }
  async function grantQuizAttempt(row: Row) {
    if (!session?.access_token) return;
    setSaving(true);
    try {
      const result = await grantAdditionalFinalQuizAttempt({
        data: { accessToken: session.access_token, userId: row.id },
      });
      toast.success(
        `Дополнительная попытка добавлена. Новых попыток доступно: ${result.availableAttempts} из ${result.maxAttempts}`,
      );
      void load(false);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : typeof error === "object" &&
              error &&
              "message" in error &&
              typeof error.message === "string"
            ? error.message
            : "Не удалось добавить попытку";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }
  async function toggleBlocked(row: Row) {
    if (!session?.access_token) return;
    const next = !row.blocked;
    if (
      !window.confirm(
        `${next ? "Заблокировать" : "Разблокировать"} вход для ${row.full_name ?? row.login}?`,
      )
    )
      return;
    setSaving(true);
    try {
      await setAdminStudentBlocked({
        data: { accessToken: session.access_token, userId: row.id, blocked: next },
      });
      setRows((current) =>
        current.map((item) => (item.id === row.id ? { ...item, blocked: next } : item)),
      );
      toast.success(next ? "Студент заблокирован" : "Студент разблокирован");
      void load(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось изменить статус");
    } finally {
      setSaving(false);
    }
  }
  async function deleteStudent(row: Row) {
    if (!session?.access_token) return;
    if (
      !window.confirm(
        `Полностью удалить студента ${row.full_name ?? row.login}? Доступ и учебные данные будут удалены без возможности восстановления. История оплаченных заказов сохранится без привязки к аккаунту.`,
      )
    )
      return;
    setSaving(true);
    try {
      await deleteAdminStudent({
        data: { accessToken: session.access_token, userId: row.id },
      });
      toast.success("Студент полностью удалён");
      setRows((current) => current.filter((item) => item.id !== row.id));
      void load(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось удалить студента");
    } finally {
      setSaving(false);
    }
  }
  async function archiveStudents(ids: string[]) {
    if (!session?.access_token || !ids.length) return;
    if (
      !window.confirm(
        `Переместить в архив ${ids.length} ${ids.length === 1 ? "студента" : "студентов"}? Прогресс, задания и доступ сохранятся.`,
      )
    )
      return;
    setSaving(true);
    try {
      await archiveAdminStudents({ data: { accessToken: session.access_token, studentIds: ids } });
      setSelectedIds([]);
      toast.success(`${ids.length} студентов перемещено в архив`);
      await load(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось архивировать студентов");
    } finally {
      setSaving(false);
    }
  }
  async function restoreStudents(ids: string[]) {
    if (!session?.access_token || !ids.length) return;
    setSaving(true);
    try {
      const result = await restoreAdminStudents({
        data: { accessToken: session.access_token, studentIds: ids },
      });
      setSelectedIds([]);
      toast.success(`Восстановлено студентов: ${result.count}`);
      await load(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось восстановить студентов");
    } finally {
      setSaving(false);
    }
  }
  async function restoreStudentGroups(ids: string[]) {
    if (!session?.access_token || !ids.length) return;
    setSaving(true);
    try {
      const results = await Promise.allSettled(
        ids.map((id) =>
          restoreAdminStudentGroup({ data: { accessToken: session.access_token!, id } }),
        ),
      );
      setSelectedArchivedFlowIds([]);
      await load(false);
      const restored = results.filter((result) => result.status === "fulfilled").length;
      const failed = ids.length - restored;
      if (failed) toast.error(`Восстановлено потоков: ${restored}. Не удалось: ${failed}.`);
      else toast.success(`Восстановлено потоков: ${restored}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось восстановить потоки");
      await load(false);
    } finally {
      setSaving(false);
    }
  }
  async function updatePayment(row: Row, paid: boolean) {
    if (!session?.access_token) return;
    const prompt = paid
      ? `Подтверди получение оплаты за полный курс от ${row.full_name ?? row.login}${row.paymentRequest ? `. К оплате: ${(row.paymentRequest.total_kopecks / 100).toLocaleString("ru-RU")} ₽.` : ". Сумма будет взята из настроек курса."}`
      : `Снять отметку оплаты и отозвать полный доступ у ${row.full_name ?? row.login}? Действие сохранится в истории.`;
    if (!window.confirm(prompt)) return;
    setSaving(true);
    try {
      await setAdminStudentFullPayment({
        data: { accessToken: session.access_token, userId: row.id, paid },
      });
      toast.success(
        paid
          ? "Оплата записана, полный доступ активирован"
          : "Полный доступ отозван, история оплаты сохранена",
      );
      await load(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось обновить оплату и доступ");
    } finally {
      setSaving(false);
    }
  }
  async function rejectPaymentRequest(row: Row) {
    if (!session?.access_token || !row.paymentRequest) return;
    if (
      !window.confirm(
        `Не подтверждать сообщение об оплате от ${row.full_name ?? row.login}? Студент получит уведомление и сможет отправить сообщение повторно. Отметка об оплате и доступ не изменятся.`,
      )
    )
      return;
    setSaving(true);
    try {
      await rejectAdminStudentPaymentRequest({
        data: {
          accessToken: session.access_token,
          requestId: row.paymentRequest.id,
          userId: row.id,
        },
      });
      toast.success("Сообщение об оплате отклонено, студент уведомлён");
      await load(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Не удалось отклонить сообщение об оплате",
      );
    } finally {
      setSaving(false);
    }
  }
  async function revokeCertificate(certificate: Certificate) {
    if (!session?.access_token) return;
    if (!window.confirm(`Аннулировать сертификат ${certificate.certificate_number}?`)) return;
    setSavingCertificateId(certificate.id);
    try {
      await revokeAdminCertificate({
        data: { accessToken: session.access_token, certificateId: certificate.id },
      });
      toast.success("Сертификат аннулирован");
      void load(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось аннулировать сертификат");
    } finally {
      setSavingCertificateId(null);
    }
  }
  async function restoreCertificate(certificate: Certificate) {
    if (!session?.access_token) return;
    if (!window.confirm(`Возобновить сертификат ${certificate.certificate_number}?`)) return;
    setSavingCertificateId(certificate.id);
    try {
      await restoreAdminCertificate({
        data: { accessToken: session.access_token, certificateId: certificate.id },
      });
      toast.success("Сертификат возобновлён");
      void load(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось возобновить сертификат");
    } finally {
      setSavingCertificateId(null);
    }
  }
  async function deleteCertificate(certificate: Certificate) {
    if (!session?.access_token) return;
    if (
      !window.confirm(
        `Удалить сертификат ${certificate.certificate_number}? Это действие нельзя отменить.`,
      )
    )
      return;
    setSavingCertificateId(certificate.id);
    try {
      await deleteAdminCertificate({
        data: { accessToken: session.access_token, certificateId: certificate.id },
      });
      toast.success("Сертификат удалён");
      void load(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось удалить сертификат");
    } finally {
      setSavingCertificateId(null);
    }
  }
  async function copyIssued() {
    if (!issued) return;
    await navigator.clipboard.writeText(credentialsText(issued));
    toast.success("Данные для входа скопированы");
  }
  function openGroupEditor(group: Group) {
    setEditingGroup(group);
    setGroupEditDraft({
      name: group.name,
      description: group.description,
      studentIds: [...group.studentIds],
    });
    setGroupSearch("");
  }
  function openStudentGroups(row: Row) {
    setStudentGroupsStudent(row);
    setStudentGroupSelection(row.groups.map((group) => group.id));
  }
  async function saveStudentGroups() {
    if (!session?.access_token || !studentGroupsStudent) return;
    try {
      await Promise.all(
        groups.map((group) => {
          const hasStudent = group.studentIds.includes(studentGroupsStudent.id);
          const shouldHaveStudent = studentGroupSelection.includes(group.id);
          if (hasStudent === shouldHaveStudent) return Promise.resolve();
          const studentIds = shouldHaveStudent
            ? [...group.studentIds, studentGroupsStudent.id]
            : group.studentIds.filter((id) => id !== studentGroupsStudent.id);
          return setAdminStudentGroupMembers({
            data: { accessToken: session.access_token, groupId: group.id, studentIds },
          });
        }),
      );
      setStudentGroupsStudent(null);
      void load(false);
      toast.success("Потоки студента обновлены");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось обновить потоки студента");
    }
  }
  async function saveGroupEditor() {
    if (!session?.access_token || !editingGroup || !groupEditDraft.name.trim()) return;
    try {
      await saveAdminStudentGroup({
        data: {
          accessToken: session.access_token,
          id: editingGroup.id,
          name: groupEditDraft.name,
          description: groupEditDraft.description,
        },
      });
      await setAdminStudentGroupMembers({
        data: {
          accessToken: session.access_token,
          groupId: editingGroup.id,
          studentIds: groupEditDraft.studentIds,
        },
      });
      setEditingGroup(null);
      void load(false);
      toast.success("Поток сохранён");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить поток");
    }
  }
  const activeRows = rows.filter((row) => !row.archived_at);
  const archivedRows = rows.filter((row) => Boolean(row.archived_at));
  const matchesArchiveDate = (archivedAt: string | null) => {
    if (archiveDateFilter === "all") return true;
    const archivedTime = Date.parse(archivedAt ?? "");
    if (!Number.isFinite(archivedTime)) return false;
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return archiveDateFilter === "recent"
      ? archivedTime >= thirtyDaysAgo
      : archivedTime < thirtyDaysAgo;
  };
  const visibleRows = (activeTab === "archive" ? archivedRows : activeRows)
    .filter((row) => {
      const query = search.trim().toLocaleLowerCase();
      const nameMatches =
        !query || `${row.full_name ?? ""} ${row.login}`.toLocaleLowerCase().includes(query);
      const flowMatches =
        groupFilter === "all" ||
        (groupFilter === "none"
          ? row.groups.length === 0
          : row.groups.some((group) => group.id === groupFilter));
      const status = row.blocked || row.access_blocked ? "blocked" : row.courseStatus;
      const statusMatches = statusFilter === "all" || status === statusFilter;
      const paymentMatches =
        paymentFilter === "all" || (paymentFilter === "paid" ? row.is_paid : !row.is_paid);
      const accessMatches = accessFilter === "all" || row.access_kind === accessFilter;
      const archiveDateMatches = activeTab !== "archive" || matchesArchiveDate(row.archived_at);
      return (
        nameMatches &&
        flowMatches &&
        statusMatches &&
        paymentMatches &&
        accessMatches &&
        archiveDateMatches
      );
    })
    .sort((a, b) => {
      if (activeTab !== "archive") return 0;
      const direction = archiveSort === "newest" ? -1 : 1;
      return direction * (Date.parse(a.archived_at ?? "") - Date.parse(b.archived_at ?? ""));
    });
  const visibleArchivedFlows = groups
    .filter((group) => Boolean(group.archived_at))
    .filter((group) => matchesArchiveDate(group.archived_at))
    .filter((group) => {
      const query = archivedFlowSearch.trim().toLocaleLowerCase();
      return (
        !query || `${group.name} ${group.description ?? ""}`.toLocaleLowerCase().includes(query)
      );
    })
    .sort((a, b) => {
      const direction = archiveSort === "newest" ? -1 : 1;
      return direction * (Date.parse(a.archived_at ?? "") - Date.parse(b.archived_at ?? ""));
    });
  const visibleGroups =
    activeTab === "archive" ? visibleArchivedFlows : groups.filter((group) => !group.archived_at);
  const statCards: Array<[string, number, LucideIcon, string]> = [
    ["Всего студентов", activeRows.length, UsersRound, "text-violet-600 bg-violet-50"],
    [
      "Активные студенты",
      activeRows.filter((row) => row.courseStatus === "in_progress").length,
      Activity,
      "text-emerald-600 bg-emerald-50",
    ],
    [
      "Полный доступ",
      activeRows.filter((row) => row.has_full_access).length,
      BookOpen,
      "text-blue-600 bg-blue-50",
    ],
    ["В архиве", archivedRows.length, Archive, "text-slate-600 bg-slate-100"],
  ];
  if (!isAdmin) return null;
  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">Студенты</h1>
          <p className="mt-1 text-muted-foreground">
            Управление студентами, потоками и доступами к обучению.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} /> Обновить
          </Button>
          {activeTab === "students" && (
            <Button variant="hero" size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Создать студента
            </Button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 border-b border-border">
        {(
          [
            ["students", "Студенты"],
            ["flows", "Потоки"],
            ["archive", "Архив"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setActiveTab(id);
              setSelectedIds([]);
              setSelectedArchivedFlowIds([]);
              setShowGroups(id === "flows");
            }}
            className={`rounded-t-xl px-4 py-2.5 text-sm font-semibold ${activeTab === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
          >
            {label}
            {id === "archive"
              ? ` (${archivedRows.length + groups.filter((group) => group.archived_at).length})`
              : ""}
          </button>
        ))}
      </div>
      {activeTab === "students" && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {statCards.map(([label, value, Icon, tone]) => (
            <div
              key={label}
              className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm"
            >
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${tone}`}>
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <div className="text-sm text-muted-foreground">{label}</div>
                <div className="text-2xl font-extrabold">{value}</div>
              </div>
            </div>
          ))}
        </div>
      )}
      {form && (
        <Sheet open onOpenChange={(open) => !open && setForm(null)}>
          <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-2xl">
            <SheetHeader className="mb-5">
              <SheetTitle>{form.userId ? "Редактирование студента" : "Новый студент"}</SheetTitle>
              <SheetDescription>Данные аккаунта, обучения и доступа.</SheetDescription>
            </SheetHeader>
            {(() => {
              const editingRow = rows.find((row) => row.id === form.userId);
              return (
                <StudentForm
                  form={form}
                  groups={editingRow?.groups ?? []}
                  saving={saving}
                  onChange={setForm}
                  onGenerate={() => void generate()}
                  onClose={() => setForm(null)}
                  onSave={() => void save()}
                  onResetPassword={form.userId ? () => void resetPasswordForForm() : undefined}
                  onManageGroups={editingRow ? () => openStudentGroups(editingRow) : undefined}
                  courseStarted={Boolean(
                    form.userId && rows.find((row) => row.id === form.userId)?.currentDay,
                  )}
                  paid={Boolean(form.userId && rows.find((row) => row.id === form.userId)?.is_paid)}
                  onPaymentToggle={
                    form.userId
                      ? (paid) => {
                          const row = rows.find((item) => item.id === form.userId);
                          if (row) void updatePayment(row, paid);
                        }
                      : undefined
                  }
                  blocked={Boolean(
                    form.userId && rows.find((row) => row.id === form.userId)?.blocked,
                  )}
                  onToggleBlocked={
                    form.userId
                      ? () => {
                          const row = rows.find((item) => item.id === form.userId);
                          if (row) void toggleBlocked(row);
                        }
                      : undefined
                  }
                />
              );
            })()}
          </SheetContent>
        </Sheet>
      )}
      {issued && (
        <CredentialsPanel
          item={issued}
          onCopy={() => void copyIssued()}
          onClose={() => setIssued(null)}
        />
      )}
      {loadError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
          <span>Не удалось получить список студентов. Проверь соединение и попробуй ещё раз.</span>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} /> Повторить
          </Button>
        </div>
      )}
      {loading && !loadError && rows.length === 0 && (
        <div
          role="status"
          className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground"
        >
          <RefreshCw className="mx-auto mb-3 h-5 w-5 animate-spin" />
          Загружаем список студентов и их прогресс…
        </div>
      )}
      {activeTab === "archive" && (
        <div className="flex gap-2">
          {(
            [
              ["students", "Архивные студенты"],
              ["flows", "Архивные потоки"],
            ] as const
          ).map(([id, label]) => (
            <Button
              key={id}
              size="sm"
              variant={archiveView === id ? "hero" : "outline"}
              onClick={() => {
                setArchiveView(id);
                setSelectedIds([]);
                setSelectedArchivedFlowIds([]);
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
      {activeTab === "archive" && archiveView === "students" && (
        <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <div className="border-b border-border p-4">
            <h2 className="text-lg font-bold">Архивные студенты</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="p-3">
                    <input
                      aria-label="Выбрать всех архивных студентов"
                      type="checkbox"
                      checked={
                        visibleRows.length > 0 &&
                        visibleRows.every((r) => selectedIds.includes(r.id))
                      }
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? visibleRows.map((r) => r.id) : [])
                      }
                    />
                  </th>
                  <th className="p-3">Студент</th>
                  <th className="p-3">Дата архивации</th>
                  <th className="p-3">Поток</th>
                  <th className="p-3">Действие</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr key={row.id} className="border-t border-border">
                    <td className="p-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(row.id)}
                        onChange={(e) =>
                          setSelectedIds((current) =>
                            e.target.checked
                              ? [...current, row.id]
                              : current.filter((id) => id !== row.id),
                          )
                        }
                      />
                    </td>
                    <td className="p-3">
                      {row.full_name ?? row.login}{" "}
                      <span className="text-muted-foreground">{row.login}</span>
                    </td>
                    <td className="p-3">
                      {row.archived_at ? formatCourseDateTime(row.archived_at) : "—"}
                    </td>
                    <td className="p-3">{row.groups.map((g) => g.name).join(", ") || "—"}</td>
                    <td className="p-3">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={saving}
                        onClick={() => void restoreStudents([row.id])}
                      >
                        <RotateCcw className="mr-1 h-4 w-4" />
                        Восстановить
                      </Button>
                    </td>
                  </tr>
                ))}
                {!visibleRows.length && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-muted-foreground">
                      В архиве студентов нет
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {(activeTab === "flows" || (activeTab === "archive" && archiveView === "flows")) && (
        <section className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
          {activeTab === "flows" && (
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-52 flex-1 space-y-1 text-sm font-medium">
                Название потока
                <input
                  value={groupDraft.name}
                  onChange={(event) =>
                    setGroupDraft((draft) => ({ ...draft, name: event.target.value }))
                  }
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                  placeholder="QA Start, поток 1"
                />
              </label>
              <label className="min-w-52 flex-1 space-y-1 text-sm font-medium">
                Описание
                <input
                  value={groupDraft.description}
                  onChange={(event) =>
                    setGroupDraft((draft) => ({ ...draft, description: event.target.value }))
                  }
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                />
              </label>
              <Button
                variant="hero"
                onClick={async () => {
                  if (!session?.access_token || !groupDraft.name.trim()) return;
                  await saveAdminStudentGroup({
                    data: {
                      accessToken: session.access_token,
                      name: groupDraft.name,
                      description: groupDraft.description,
                    },
                  });
                  setGroupDraft({ name: "", description: "" });
                  void load(false);
                }}
              >
                Создать поток
              </Button>
            </div>
          )}
          {activeTab === "archive" && (
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-52 flex-1 space-y-1 text-sm font-medium">
                Поиск по архивным потокам
                <input
                  value={archivedFlowSearch}
                  onChange={(event) => setArchivedFlowSearch(event.target.value)}
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                  placeholder="Название или описание"
                />
              </label>
              <label className="space-y-1 text-sm font-medium">
                Сортировка по дате архивации
                <select
                  value={archiveSort}
                  onChange={(event) => setArchiveSort(event.target.value as typeof archiveSort)}
                  className="h-10 rounded-md border border-input bg-background px-3"
                >
                  <option value="newest">Сначала новые</option>
                  <option value="oldest">Сначала старые</option>
                </select>
              </label>
              <label className="space-y-1 text-sm font-medium">
                Период архивации
                <select
                  value={archiveDateFilter}
                  onChange={(event) =>
                    setArchiveDateFilter(event.target.value as typeof archiveDateFilter)
                  }
                  className="h-10 rounded-md border border-input bg-background px-3"
                >
                  <option value="all">За всё время</option>
                  <option value="recent">Последние 30 дней</option>
                  <option value="older">Старше 30 дней</option>
                </select>
              </label>
              <label className="flex h-10 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  aria-label="Выбрать все архивные потоки"
                  checked={
                    visibleArchivedFlows.length > 0 &&
                    visibleArchivedFlows.every((group) =>
                      selectedArchivedFlowIds.includes(group.id),
                    )
                  }
                  onChange={(event) =>
                    setSelectedArchivedFlowIds(
                      event.target.checked ? visibleArchivedFlows.map((group) => group.id) : [],
                    )
                  }
                />
                Выбрать все ({visibleArchivedFlows.length})
              </label>
            </div>
          )}
          {activeTab === "archive" && selectedArchivedFlowIds.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-primary-soft p-3">
              <span className="font-semibold">
                Выбрано потоков: {selectedArchivedFlowIds.length}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => void restoreStudentGroups(selectedArchivedFlowIds)}
              >
                <RotateCcw className="mr-1 h-4 w-4" /> Восстановить выбранные потоки
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setSelectedArchivedFlowIds([])}>
                Снять выбор
              </Button>
            </div>
          )}
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {visibleGroups.map((group) => (
              <div key={group.id} className="rounded-xl border border-border p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    {(() => {
                      const flowStudents = rows.filter((row) =>
                        row.groups.some((item) => item.id === group.id),
                      );
                      const starts = flowStudents
                        .map((row) => row.course_start_at)
                        .filter((value): value is string => Boolean(value))
                        .sort();
                      return (
                        <div className="mb-1 text-xs text-muted-foreground">
                          {group.archived_at
                            ? `Архивирован: ${formatCourseDateTime(group.archived_at)} · `
                            : ""}
                          Начало: {starts[0] ? courseDate(starts[0]) : "не задано"} ·{" "}
                          {group.archived_at ? "В архиве" : "Активен"}
                        </div>
                      );
                    })()}
                    <div className="font-semibold">{group.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {group.description || "Без описания"} · {group.studentIds.length} студентов ·{" "}
                      {
                        rows.filter(
                          (row) => row.groups.some((item) => item.id === group.id) && row.is_paid,
                        ).length
                      }{" "}
                      оплатили
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1">
                    {activeTab === "archive" && (
                      <input
                        type="checkbox"
                        aria-label={`Выбрать поток ${group.name}`}
                        checked={selectedArchivedFlowIds.includes(group.id)}
                        onChange={(event) =>
                          setSelectedArchivedFlowIds((current) =>
                            event.target.checked
                              ? [...current, group.id]
                              : current.filter((id) => id !== group.id),
                          )
                        }
                      />
                    )}
                    {!group.archived_at && (
                      <Button variant="ghost" size="sm" onClick={() => openGroupEditor(group)}>
                        Изменить
                      </Button>
                    )}
                    {group.archived_at ? (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={saving}
                        onClick={() => void restoreStudentGroups([group.id])}
                      >
                        Восстановить
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          if (
                            !session?.access_token ||
                            !window.confirm(
                              `Архивировать поток «${group.name}» и ${group.studentIds.filter((id) => !rows.find((r) => r.id === id)?.archived_at).length} активных студентов?`,
                            )
                          )
                            return;
                          await archiveAdminStudentGroup({
                            data: { accessToken: session.access_token, id: group.id },
                          });
                          await load(false);
                          toast.success("Поток перемещён в архив");
                        }}
                      >
                        В архив
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      onClick={async () => {
                        if (
                          !session?.access_token ||
                          !window.confirm(
                            "Удалить поток без возможности восстановления? История курса сохраняется.",
                          )
                        )
                          return;
                        await deleteAdminStudentGroup({
                          data: { accessToken: session.access_token, id: group.id },
                        });
                        void load(false);
                      }}
                    >
                      Удалить поток
                    </Button>
                  </div>
                </div>
                <div className="mt-3 flex max-h-32 flex-wrap gap-1 overflow-auto">
                  {group.studentIds.length ? (
                    group.studentIds.map((studentId) => {
                      const row = rows.find((item) => item.id === studentId);
                      return (
                        <span
                          key={studentId}
                          className="rounded-full border border-primary bg-primary-soft px-2 py-1 text-xs text-primary"
                        >
                          {row?.full_name ?? row?.login ?? "Студент"}
                        </span>
                      );
                    })
                  ) : (
                    <span className="text-xs text-muted-foreground">Поток пока пустой</span>
                  )}
                </div>
              </div>
            ))}
            {activeTab === "archive" && visibleArchivedFlows.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground md:col-span-2">
                Архивные потоки не найдены
              </p>
            )}
          </div>
        </section>
      )}
      <Dialog
        open={Boolean(studentGroupsStudent)}
        onOpenChange={(open) => !open && setStudentGroupsStudent(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Потоки студента</DialogTitle>
            <DialogDescription>
              {studentGroupsStudent?.full_name ?? studentGroupsStudent?.login ?? "Студент"}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {groups.some((group) => !group.archived_at) ? (
              groups
                .filter((group) => !group.archived_at)
                .map((group) => (
                  <label
                    key={group.id}
                    className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3 hover:bg-muted/50"
                  >
                    <input
                      type="checkbox"
                      checked={studentGroupSelection.includes(group.id)}
                      onChange={(event) =>
                        setStudentGroupSelection((current) =>
                          event.target.checked
                            ? [...current, group.id]
                            : current.filter((id) => id !== group.id),
                        )
                      }
                      className="h-4 w-4 accent-primary"
                    />
                    <span>{group.name}</span>
                    <span className="ml-auto text-xs text-muted-foreground">
                      {group.studentIds.length} студ.
                    </span>
                  </label>
                ))
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">Потоков пока нет</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStudentGroupsStudent(null)}>
              Отмена
            </Button>
            <Button variant="hero" onClick={() => void saveStudentGroups()}>
              Сохранить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(selectedStudent)}
        onOpenChange={(open) => !open && setSelectedStudent(null)}
      >
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto p-4 sm:p-6">
          <DialogHeader className="relative overflow-hidden rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 via-white to-indigo-50 p-5 pr-12 text-left">
            <div className="absolute -right-5 -top-8 text-blue-100/80" aria-hidden="true">
              <BookOpen className="h-36 w-36 -rotate-12" strokeWidth={1.1} />
            </div>
            {selectedStudent && (
              <div className="relative flex items-center gap-4">
                <Avatar className="h-14 w-14 shrink-0 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-xl font-bold text-white shadow-lg shadow-blue-200">
                  {selectedStudent.avatar_url && (
                    <AvatarImage
                      src={selectedStudent.avatar_url}
                      alt={selectedStudent.full_name ?? selectedStudent.login}
                      className="rounded-2xl object-cover"
                    />
                  )}
                  <AvatarFallback className="rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white">
                    {(selectedStudent.full_name ?? selectedStudent.login)[0]?.toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <DialogTitle className="truncate text-xl">
                    {selectedStudent.full_name ?? "Студент"}
                  </DialogTitle>
                  <DialogDescription className="mt-1">
                    Профиль студента · {selectedStudent.login}
                  </DialogDescription>
                </div>
              </div>
            )}
            {selectedStudent && <StudentStatusBadge row={selectedStudent} />}
          </DialogHeader>
          {selectedStudent && (
            <div className="grid gap-3 sm:grid-cols-2">
              <StudentDetail
                icon={UserRound}
                label="Логин"
                value={selectedStudent.login}
                tone="blue"
              />
              <StudentDetail
                icon={CalendarDays}
                label="Регистрация"
                value={formatCourseDateTime(selectedStudent.created_at)}
                tone="violet"
              />
              <StudentDetail
                icon={Rocket}
                label="Начало обучения"
                value={
                  selectedStudent.course_start_at
                    ? formatCourseDateTime(selectedStudent.course_start_at)
                    : "Не назначено"
                }
                tone="blue"
              />
              <StudentDetail
                icon={BookOpen}
                label="Текущий день / доступ"
                value={
                  selectedStudent.currentDay
                    ? `День ${selectedStudent.currentDay} · доступны уроки 1–${selectedStudent.currentAvailableLesson}`
                    : "Обучение ещё не началось"
                }
                tone="indigo"
              />
              <StudentDetail
                icon={UsersRound}
                label="Поток"
                value={
                  selectedStudent.groups.length
                    ? selectedStudent.groups.map((group) => group.name).join(", ")
                    : "Без потока"
                }
                tone="cyan"
              />
              <StudentDetail
                icon={Activity}
                label="Статус"
                value={
                  selectedStudent.blocked
                    ? "Заблокирован"
                    : selectedStudent.courseStatus === "completed"
                      ? "Завершил курс"
                      : selectedStudent.courseStatus === "in_progress"
                        ? "Обучается"
                        : selectedStudent.courseStatus === "upcoming"
                          ? "Ожидает старта"
                          : "Без даты старта"
                }
                tone={selectedStudent.blocked ? "rose" : "green"}
              />
              <StudentDetail
                icon={BookOpen}
                label="Прогресс уроков"
                value={`${selectedStudent.completed} из ${totalLessons} пройдено`}
                tone="indigo"
              />
              <StudentDetail
                icon={ClipboardList}
                label="Домашние задания"
                value={`${selectedStudent.homeworkCounts.submitted} отправлено · ${selectedStudent.homeworkCounts.notSubmitted} не отправлено · ${selectedStudent.homeworkCounts.assigned} всего`}
                tone="cyan"
              />
              <StudentDetail
                icon={Award}
                label="Сертификат"
                value={
                  !selectedStudent.certificate
                    ? "Не выдан"
                    : selectedStudent.certificate.revoked_at
                      ? "Аннулирован"
                      : "Действителен"
                }
                tone={
                  selectedStudent.certificate && !selectedStudent.certificate.revoked_at
                    ? "green"
                    : "amber"
                }
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedStudent(null)}>
              Закрыть
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(editingGroup)} onOpenChange={(open) => !open && setEditingGroup(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Редактирование потока</DialogTitle>
            <DialogDescription>Измените данные и состав потока.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <label className="block space-y-1.5 text-sm font-medium">
              Название потока
              <input
                value={groupEditDraft.name}
                onChange={(event) =>
                  setGroupEditDraft((draft) => ({ ...draft, name: event.target.value }))
                }
                className="h-10 w-full rounded-md border border-input bg-background px-3"
              />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              Описание
              <input
                value={groupEditDraft.description}
                onChange={(event) =>
                  setGroupEditDraft((draft) => ({ ...draft, description: event.target.value }))
                }
                className="h-10 w-full rounded-md border border-input bg-background px-3"
              />
            </label>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3 text-sm font-medium">
                <span>Участники</span>
                <span className="text-primary">Участников: {groupEditDraft.studentIds.length}</span>
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <input
                  value={groupSearch}
                  onChange={(event) => setGroupSearch(event.target.value)}
                  placeholder="Поиск по имени или логину"
                  className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm"
                />
              </div>
              <div className="max-h-64 space-y-1 overflow-y-auto rounded-md border border-border p-2">
                {rows
                  .filter((row) => {
                    const query = groupSearch.trim().toLowerCase();
                    return (
                      !query ||
                      (row.full_name ?? "").toLowerCase().includes(query) ||
                      row.login.toLowerCase().includes(query)
                    );
                  })
                  .map((row) => (
                    <label
                      key={row.id}
                      className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted/50"
                    >
                      <input
                        type="checkbox"
                        checked={groupEditDraft.studentIds.includes(row.id)}
                        onChange={(event) =>
                          setGroupEditDraft((draft) => ({
                            ...draft,
                            studentIds: event.target.checked
                              ? [...draft.studentIds, row.id]
                              : draft.studentIds.filter((id) => id !== row.id),
                          }))
                        }
                        className="h-4 w-4 accent-primary"
                      />
                      <span>{row.full_name ?? "Без имени"}</span>
                      <span className="ml-auto font-mono text-xs text-muted-foreground">
                        {row.login}
                      </span>
                    </label>
                  ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingGroup(null)}>
              Отмена
            </Button>
            <Button
              variant="hero"
              disabled={!groupEditDraft.name.trim()}
              onClick={() => void saveGroupEditor()}
            >
              Сохранить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {(activeTab === "students" || (activeTab === "archive" && archiveView === "students")) && (
        <>
          {(activeTab === "students" ||
            (activeTab === "archive" && archiveView === "students")) && (
            <div className="grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-6">
              <label className="relative min-w-0 sm:col-span-2">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Поиск по имени, фамилии или логину"
                  className="h-10 w-full rounded-xl border border-input bg-card pl-10 pr-3 text-sm"
                />
              </label>
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="h-10 min-w-0 rounded-xl border border-input bg-card px-3 text-sm"
              >
                <option value="all">Все потоки</option>
                <option value="none">Без потока</option>
                {groups
                  .filter((g) =>
                    activeTab === "archive" ? Boolean(g.archived_at) : !g.archived_at,
                  )
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-10 min-w-0 rounded-xl border border-input bg-card px-3 text-sm"
              >
                <option value="all">Все статусы</option>
                <option value="in_progress">Обучается</option>
                <option value="completed">Завершил</option>
                <option value="upcoming">Ожидает старта</option>
                <option value="not_scheduled">Без даты старта</option>
                <option value="blocked">Доступ заблокирован</option>
              </select>
              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="h-10 min-w-0 rounded-xl border border-input bg-card px-3 text-sm"
              >
                <option value="all">Любой статус оплаты</option>
                <option value="paid">Курс оплачен</option>
                <option value="unpaid">Не оплачен</option>
              </select>
              <select
                value={accessFilter}
                onChange={(e) => setAccessFilter(e.target.value)}
                className="h-10 min-w-0 rounded-xl border border-input bg-card px-3 text-sm"
              >
                <option value="all">Все типы доступа</option>
                <option value="paid">Полный курс оплачен</option>
                <option value="free_full">Бесплатный полный доступ</option>
                <option value="trial">Пробный доступ</option>
                <option value="none">Нет доступа</option>
              </select>
              {activeTab === "archive" && archiveView === "students" && (
                <>
                  <select
                    aria-label="Сортировка студентов по дате архивации"
                    value={archiveSort}
                    onChange={(event) => setArchiveSort(event.target.value as typeof archiveSort)}
                    className="h-10 min-w-0 rounded-xl border border-input bg-card px-3 text-sm"
                  >
                    <option value="newest">Сначала новые</option>
                    <option value="oldest">Сначала старые</option>
                  </select>
                  <select
                    aria-label="Фильтр студентов по дате архивации"
                    value={archiveDateFilter}
                    onChange={(event) =>
                      setArchiveDateFilter(event.target.value as typeof archiveDateFilter)
                    }
                    className="h-10 min-w-0 rounded-xl border border-input bg-card px-3 text-sm"
                  >
                    <option value="all">Все даты</option>
                    <option value="recent">Последние 30 дней</option>
                    <option value="older">Старше 30 дней</option>
                  </select>
                </>
              )}
            </div>
          )}
          {selectedIds.length > 0 &&
            (activeTab === "students" ||
              (activeTab === "archive" && archiveView === "students")) && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl bg-primary-soft p-3">
                <span className="font-semibold">Выбрано: {selectedIds.length}</span>
                {activeTab === "archive" ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={saving}
                    onClick={() => void restoreStudents(selectedIds)}
                  >
                    <RotateCcw className="mr-1 h-4 w-4" />
                    Восстановить
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={saving}
                    onClick={() => void archiveStudents(selectedIds)}
                  >
                    <Archive className="mr-1 h-4 w-4" />В архив
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => setSelectedIds([])}>
                  Снять выбор
                </Button>
              </div>
            )}
          {activeTab === "students" && (
            <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
              <div className="max-w-full overflow-x-auto">
                <table className="w-full min-w-[1180px] text-sm">
                  <thead className="sticky top-0 z-10 bg-muted/80 text-left text-xs uppercase tracking-wide text-muted-foreground backdrop-blur">
                    <tr>
                      <th className="px-3 py-3">
                        <input
                          aria-label="Выбрать всех студентов"
                          type="checkbox"
                          checked={
                            visibleRows.length > 0 &&
                            visibleRows.every((r) => selectedIds.includes(r.id))
                          }
                          onChange={(e) =>
                            setSelectedIds(
                              e.target.checked
                                ? Array.from(
                                    new Set([...selectedIds, ...visibleRows.map((r) => r.id)]),
                                  )
                                : selectedIds.filter((id) => !visibleRows.some((r) => r.id === id)),
                            )
                          }
                        />
                      </th>
                      <th className="px-3 py-3">Студент</th>
                      <th className="px-3 py-3">Поток</th>
                      <th className="px-3 py-3">Статус обучения</th>
                      <th className="px-3 py-3">Прогресс</th>
                      <th className="px-3 py-3">ДЗ</th>
                      <th className="px-3 py-3">Оплата / доступ</th>
                      <th className="px-3 py-3">Действия</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row) => (
                      <tr key={row.id} className="border-t border-border">
                        <td className="px-3 py-3">
                          <input
                            aria-label={`Выбрать ${row.full_name ?? row.login}`}
                            type="checkbox"
                            checked={selectedIds.includes(row.id)}
                            onChange={(e) =>
                              setSelectedIds((current) =>
                                e.target.checked
                                  ? [...current, row.id]
                                  : current.filter((id) => id !== row.id),
                              )
                            }
                          />
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setSelectedStudent(row)}
                            className="inline-flex max-w-64 items-center gap-2 text-left font-medium hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            aria-label={`Подробная информация: ${row.full_name ?? row.login}`}
                          >
                            <Avatar className="h-7 w-7 bg-primary-soft text-primary">
                              {row.avatar_url && (
                                <AvatarImage src={row.avatar_url} alt="" className="object-cover" />
                              )}
                              <AvatarFallback className="bg-primary-soft text-primary">
                                {(row.full_name ?? "?")[0]}
                              </AvatarFallback>
                            </Avatar>
                            <span className="min-w-0">
                              <span className="block truncate">{row.full_name ?? "Без имени"}</span>
                              <span className="block truncate font-mono text-xs text-muted-foreground">
                                {row.login}
                              </span>
                            </span>
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {row.groups.length ? (
                              row.groups.map((group) => (
                                <button
                                  key={group.id}
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    openStudentGroups(row);
                                  }}
                                  title="Изменить потоки студента"
                                  className="rounded-full bg-primary-soft px-2 py-0.5 text-xs text-primary"
                                >
                                  {group.name}
                                </button>
                              ))
                            ) : (
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openStudentGroups(row);
                                }}
                                className="text-xs text-muted-foreground underline-offset-2 hover:underline"
                              >
                                Без потока
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={
                              row.blocked || row.access_blocked
                                ? "text-destructive"
                                : "text-primary"
                            }
                          >
                            {row.blocked || row.access_blocked
                              ? "Доступ заблокирован"
                              : row.courseStatus === "completed"
                                ? "Завершил"
                                : row.courseStatus === "in_progress"
                                  ? "Обучается"
                                  : row.courseStatus === "upcoming"
                                    ? "Ожидает старта"
                                    : "Без даты старта"}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-24 overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{
                                  width: `${Math.min(100, (row.completed / Math.max(1, totalLessons)) * 100)}%`,
                                }}
                              />
                            </div>
                            <span className="whitespace-nowrap">
                              {row.completed}/{totalLessons}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className="inline-flex items-center gap-1 whitespace-nowrap"
                            title={`${row.homeworkCounts.submitted} отправлено, ${row.homeworkCounts.notSubmitted} не отправлено`}
                          >
                            <ClipboardCheck className="h-4 w-4" />
                            {row.homeworkCounts.submitted}/{row.homeworkCounts.assigned} сдано
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="space-y-1.5">
                            <label className="flex items-center gap-2 whitespace-nowrap text-xs font-medium">
                              <input
                                type="checkbox"
                                checked={row.is_paid}
                                disabled={saving}
                                onChange={(e) => void updatePayment(row, e.target.checked)}
                              />
                              Полный курс оплачен
                            </label>
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-xs ${row.access_blocked ? "bg-rose-100 text-rose-700" : row.is_paid ? "bg-emerald-100 text-emerald-700" : row.access_kind === "free_full" ? "bg-blue-100 text-blue-700" : row.access_kind === "trial" ? "bg-violet-100 text-violet-700" : "bg-muted text-muted-foreground"}`}
                            >
                              {row.access_blocked
                                ? "Доступ заблокирован"
                                : row.is_paid
                                  ? `Оплачено${row.paid_amount_kopecks ? ` · ${(row.paid_amount_kopecks / 100).toLocaleString("ru-RU")} ₽` : ""}`
                                  : row.access_kind === "free_full"
                                    ? "Бесплатный полный доступ"
                                    : row.access_kind === "trial"
                                      ? "Пробный доступ"
                                      : "Нет доступа"}
                            </span>
                            {row.paymentRequest?.status === "awaiting_confirmation" && (
                              <div className="space-y-1">
                                <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                                  Оплата на проверке
                                </span>
                                <span className="block text-xs text-muted-foreground">
                                  {row.paymentRequest.discount_kopecks > 0
                                    ? `${(row.paymentRequest.price_kopecks / 100).toLocaleString("ru-RU")} ₽ − ${(row.paymentRequest.discount_kopecks / 100).toLocaleString("ru-RU")} ₽${row.paymentRequest.promo_code ? ` · ${row.paymentRequest.promo_code}` : ""} = `
                                    : "К оплате: "}
                                  <strong>
                                    {(row.paymentRequest.total_kopecks / 100).toLocaleString(
                                      "ru-RU",
                                    )}{" "}
                                    ₽
                                  </strong>
                                </span>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="flex h-7 gap-1 px-2 text-xs text-destructive"
                                  disabled={saving}
                                  onClick={() => void rejectPaymentRequest(row)}
                                >
                                  <XCircle className="h-3.5 w-3.5" /> Отклонить
                                </Button>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <StudentActions
                            row={row}
                            saving={saving || savingCertificateId === row.certificate?.id}
                            onEdit={() => {
                              const name = splitName(row.full_name);
                              setForm({
                                userId: row.id,
                                ...name,
                                login: row.login,
                                password: "",
                                courseStartDate: row.course_start_at
                                  ? courseDate(row.course_start_at)
                                  : "",
                              });
                            }}
                            onToggleBlocked={() => void toggleBlocked(row)}
                            onGrantQuizAttempt={() => void grantQuizAttempt(row)}
                            onArchive={() => void archiveStudents([row.id])}
                            onDeleteStudent={() => void deleteStudent(row)}
                            onRevoke={() =>
                              row.certificate && void revokeCertificate(row.certificate)
                            }
                            onRestore={() =>
                              row.certificate && void restoreCertificate(row.certificate)
                            }
                            onDelete={() =>
                              row.certificate && void deleteCertificate(row.certificate)
                            }
                            onManageGroups={() => {
                              setShowGroups(true);
                              setActiveTab("flows");
                            }}
                          />
                        </td>
                      </tr>
                    ))}
                    {!loading && visibleRows.length === 0 && (
                      <tr>
                        <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                          Студенты не найдены
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
function StudentDetail({
  icon: Icon,
  label,
  value,
  tone = "blue",
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  tone?: "blue" | "violet" | "indigo" | "cyan" | "green" | "rose" | "amber";
}) {
  const tones = {
    blue: "bg-blue-100 text-blue-700",
    violet: "bg-violet-100 text-violet-700",
    indigo: "bg-indigo-100 text-indigo-700",
    cyan: "bg-cyan-100 text-cyan-700",
    green: "bg-emerald-100 text-emerald-700",
    rose: "bg-rose-100 text-rose-700",
    amber: "bg-amber-100 text-amber-700",
  };
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-blue-100 bg-white p-3 shadow-sm transition-colors hover:border-blue-200 hover:bg-blue-50/40">
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}
      >
        <Icon className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <div className="text-xs font-medium text-muted-foreground">{label}</div>
        <div className="mt-1 break-words text-sm font-semibold text-foreground">{value}</div>
      </div>
    </div>
  );
}

function StudentStatusBadge({ row }: { row: Row }) {
  const { label, color } = row.blocked
    ? { label: "Заблокирован", color: "border-rose-200 bg-rose-50 text-rose-700" }
    : row.courseStatus === "completed"
      ? { label: "Курс завершён", color: "border-emerald-200 bg-emerald-50 text-emerald-700" }
      : row.courseStatus === "in_progress"
        ? { label: "Обучается", color: "border-blue-200 bg-blue-50 text-blue-700" }
        : row.courseStatus === "upcoming"
          ? { label: "Ожидает старта", color: "border-amber-200 bg-amber-50 text-amber-700" }
          : { label: "Без даты старта", color: "border-slate-200 bg-slate-50 text-slate-600" };

  return (
    <div
      className={`relative mt-4 inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${color}`}
    >
      <span className="h-2 w-2 rounded-full bg-current" aria-hidden="true" />
      {label}
    </div>
  );
}
function StudentActions({
  row,
  saving,
  onEdit,
  onToggleBlocked,
  onGrantQuizAttempt,
  onDeleteStudent,
  onArchive,
  onRevoke,
  onRestore,
  onDelete,
  onManageGroups,
}: {
  row: Row;
  saving: boolean;
  onEdit: () => void;
  onToggleBlocked: () => void;
  onGrantQuizAttempt: () => void;
  onDeleteStudent: () => void;
  onArchive: () => void;
  onRevoke: () => void;
  onRestore: () => void;
  onDelete: () => void;
  onManageGroups: () => void;
}) {
  const certificate = row.certificate;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="h-8 w-8"
          aria-label="Действия студента"
          title="Действия студента"
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil /> Изменить данные
        </DropdownMenuItem>
        <DropdownMenuItem disabled={saving} onSelect={onToggleBlocked}>
          {row.blocked ? <Unlock /> : <Ban />} {row.blocked ? "Разблокировать" : "Заблокировать"}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onManageGroups}>Управление потоками</DropdownMenuItem>
        {row.canGrantQuizAttempt && (
          <DropdownMenuItem disabled={saving} onSelect={onGrantQuizAttempt}>
            <RotateCcw /> Добавить попытку теста
          </DropdownMenuItem>
        )}
        <DropdownMenuItem disabled={saving} onSelect={onArchive}>
          <Archive /> В архив
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={saving}
          onSelect={onDeleteStudent}
          className="text-destructive focus:text-destructive"
        >
          <Trash2 /> Удалить без восстановления
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Сертификат</DropdownMenuLabel>
        {certificate ? (
          <>
            <DropdownMenuItem
              onSelect={() =>
                window.open(
                  `/certificates/${certificate.verification_code}`,
                  "_blank",
                  "noopener,noreferrer",
                )
              }
            >
              <ExternalLink /> Открыть сертификат
            </DropdownMenuItem>
            {certificate.revoked_at ? (
              <DropdownMenuItem disabled={saving} onSelect={onRestore}>
                <RotateCcw /> Возобновить
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem disabled={saving} onSelect={onRevoke}>
                <Ban /> Аннулировать
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              disabled={saving}
              onSelect={onDelete}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 /> Удалить сертификат
            </DropdownMenuItem>
          </>
        ) : (
          <DropdownMenuItem disabled>
            <Award /> Сертификат ещё не выдан
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
function StudentForm({
  form,
  saving,
  onChange,
  onGenerate,
  onClose,
  onSave,
  onResetPassword,
  groups,
  onManageGroups,
  courseStarted,
  paid,
  onPaymentToggle,
  blocked,
  onToggleBlocked,
}: {
  form: FormState;
  saving: boolean;
  onChange: (form: FormState) => void;
  onGenerate: () => void;
  onClose: () => void;
  onSave: () => void;
  onResetPassword?: () => void;
  groups: Array<{ id: string; name: string }>;
  onManageGroups?: () => void;
  courseStarted: boolean;
  paid: boolean;
  onPaymentToggle?: (paid: boolean) => void;
  blocked: boolean;
  onToggleBlocked?: () => void;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const field = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement>) =>
    onChange({ ...form, [key]: e.target.value });
  return (
    <section className="w-full max-w-full rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
      <div className="flex justify-between gap-3">
        <div>
          <h2 className="font-extrabold">
            {form.userId ? "Редактирование студента" : "Новый студент"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Email не используется. Данные для входа выдаёт администратор.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose}>
          Закрыть
        </Button>
      </div>
      <div className="mt-5 rounded-xl border border-border p-4">
        <h3 className="mb-3 font-semibold">Основные данные</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormInput label="Имя" value={form.firstName} onChange={field("firstName")} />
          <FormInput
            label="Фамилия (необязательно)"
            value={form.lastName}
            onChange={field("lastName")}
          />
          <FormInput label="Логин" value={form.login} onChange={field("login")} />
        </div>
      </div>
      <div className="mt-4 rounded-xl border border-border p-4">
        <h3 className="mb-3 font-semibold">Обучение и поток</h3>
        <FormInput
          label="Дата начала обучения"
          type="date"
          value={form.courseStartDate}
          onChange={field("courseStartDate")}
          disabled={courseStarted}
        />
        <p className="mt-1 text-xs text-muted-foreground">
          {courseStarted
            ? "После начала курса дату нельзя изменить обычным редактированием."
            : "Студент может войти в кабинет до этой даты; первый урок откроется в 00:00 по времени курса."}
        </p>
        {form.userId && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">Потоки:</span>
            {groups.length ? (
              groups.map((group) => (
                <span
                  key={group.id}
                  className="rounded-full bg-primary-soft px-2.5 py-1 text-xs text-primary"
                >
                  {group.name}
                </span>
              ))
            ) : (
              <span className="text-sm text-muted-foreground">Без потока</span>
            )}
            {onManageGroups && (
              <Button variant="outline" size="sm" onClick={onManageGroups}>
                Изменить потоки
              </Button>
            )}
          </div>
        )}
      </div>
      {form.userId && (
        <div className="mt-4 rounded-xl border border-border p-4">
          <h3 className="font-semibold">Оплата и доступ</h3>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={paid}
              disabled={saving}
              onChange={(e) => onPaymentToggle?.(e.target.checked)}
            />
            Полный курс оплачен
          </label>
          <p className="mt-1 text-xs text-muted-foreground">
            При изменении потребуется подтверждение. Сумма берётся из настроек курса.
          </p>
        </div>
      )}
      <div className="mt-4 rounded-xl border border-border p-4">
        <h3 className="font-semibold">Безопасность</h3>
        <div className="mt-3 max-w-sm">
          <PasswordInput
            label={form.userId ? "Новый пароль (необязательно)" : "Пароль"}
            type={showPassword ? "text" : "password"}
            value={form.password}
            onChange={field("password")}
            placeholder={form.userId ? "Введите, чтобы заменить текущий" : "Не менее 10 символов"}
            visible={showPassword}
            onToggle={() => setShowPassword((current) => !current)}
          />
        </div>
        {form.userId && onResetPassword && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={onResetPassword} disabled={saving}>
              <KeyRound className="h-4 w-4" />
              Сбросить пароль
            </Button>
          </div>
        )}
      </div>
      {form.userId && (
        <div className="mt-4 rounded-xl border border-border p-4">
          <h3 className="font-semibold">Управление аккаунтом</h3>
          {onToggleBlocked && (
            <div className="mt-3">
              <Button variant="outline" size="sm" onClick={onToggleBlocked} disabled={saving}>
                {blocked ? <Unlock className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
                {blocked ? "Разблокировать вход" : "Заблокировать вход"}
              </Button>
            </div>
          )}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={onGenerate}>
          Сгенерировать логин и пароль
        </Button>
        <Button variant="hero" size="sm" onClick={onSave} disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          <Save className="h-4 w-4" />
          Сохранить
        </Button>
      </div>
    </section>
  );
}
function FormInput({
  label,
  ...props
}: {
  label: string;
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  type?: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <label className="space-y-1.5 text-sm font-medium">
      {label}
      <input
        {...props}
        className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/25"
      />
    </label>
  );
}
function PasswordInput({
  label,
  visible,
  onToggle,
  ...props
}: {
  label: string;
  visible: boolean;
  onToggle: () => void;
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  type: "text" | "password";
  placeholder: string;
}) {
  return (
    <label className="space-y-1.5 text-sm font-medium">
      {label}
      <span className="relative block">
        <input
          {...props}
          className="h-10 w-full rounded-md border border-input bg-background px-3 pr-10 text-sm outline-none focus:ring-2 focus:ring-ring/25"
        />
        <button
          type="button"
          onClick={onToggle}
          className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label={visible ? "Скрыть пароль" : "Показать пароль"}
          title={visible ? "Скрыть пароль" : "Показать пароль"}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </span>
    </label>
  );
}
function CredentialsPanel({
  item,
  onCopy,
  onClose,
}: {
  item: Credentials;
  onCopy: () => void;
  onClose: () => void;
}) {
  return (
    <section className="rounded-2xl border border-primary/30 bg-primary-soft p-5 shadow-[var(--shadow-soft)]">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <h2 className="font-extrabold text-primary">Студент создан</h2>
          <p className="mt-3 text-sm">
            Имя: <strong>{item.fullName}</strong>
          </p>
          <p className="text-sm">
            Логин: <strong className="font-mono">{item.login}</strong>
          </p>
          <p className="text-sm">
            Пароль: <strong className="font-mono">{item.password}</strong>
          </p>
        </div>
        <div className="flex h-fit gap-2">
          <Button variant="hero" size="sm" onClick={onCopy}>
            <Copy className="h-4 w-4" /> Скопировать данные для входа
          </Button>
          <Button variant="ghost" size="sm" onClick={onClose}>
            <Check className="h-4 w-4" /> Готово
          </Button>
        </div>
      </div>
    </section>
  );
}
