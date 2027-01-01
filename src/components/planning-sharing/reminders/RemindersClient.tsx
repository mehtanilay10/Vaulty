"use client";

import {
  Bell,
  BellRing,
  Calendar,
  CalendarClock,
  Check,
  Circle,
  Clock3,
  CreditCard,
  Edit,
  FileText,
  List,
  Mail,
  Plus,
  Repeat2,
  ShieldCheck,
  Smartphone,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  type CalendarEvent,
  ReminderCalendarClient,
} from "@/components/planning-sharing/reminders/ReminderCalendarClient";
import { useFeedback } from "@/components/providers/FeedbackProvider";
import { PageHeader } from "@/components/shell/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Blade } from "@/components/ui/Blade";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CommandBar, CommandBarButton, CommandBarDivider } from "@/components/ui/CommandBar";
import { DocumentPickerBlade } from "@/components/ui/DocumentPickerBlade";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { MultiSelectPills } from "@/components/ui/MultiSelectPills";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { Select } from "@/components/ui/Select";
import { StatCard } from "@/components/ui/StatCard";
import { Switch } from "@/components/ui/Switch";
import { Textarea } from "@/components/ui/Textarea";
import { K, type TFunc, type TranslationKey, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import type { DetectedRecurringItem } from "@/lib/recurring-detector";
import { cn } from "@/lib/utils";
import { startViewTransition } from "@/lib/view-transition";
import type { LinkedDocumentDTO } from "@/types";

type Category = "DOCUMENT" | "PAYMENT" | "INSURANCE" | "SUBSCRIPTION" | "PERSONAL";
type Recurrence = "NONE" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
interface Reminder {
  id: string;
  title: string;
  description: string | null;
  category: Category;
  dueAt: string;
  recurrence: Recurrence;
  notifyDaysBefore: number[];
  notifyInApp: boolean;
  notifyByEmail: boolean;
  isCompleted: boolean;
  documentId?: string | null;
  wealthAccountId?: string | null;
  document?: LinkedDocumentDTO | null;
  wealthAccount?: { id: string; name: string; type: string } | null;
  createdAt: string;
}

interface WealthAccountOption {
  id: string;
  name: string;
  type: string;
}

const categoryLabelKeys: Record<Category, TranslationKey> = {
  DOCUMENT: K.reminders.catDocument,
  PAYMENT: K.reminders.catPayment,
  INSURANCE: K.reminders.catInsurance,
  SUBSCRIPTION: K.reminders.catSubscription,
  PERSONAL: K.reminders.catPersonal,
};
const recurrenceLabelKeys: Record<Recurrence, TranslationKey> = {
  NONE: K.reminders.recNone,
  DAILY: K.reminders.recDaily,
  WEEKLY: K.reminders.recWeekly,
  MONTHLY: K.reminders.recMonthly,
  YEARLY: K.reminders.recYearly,
};
const categoryVisuals: Record<Category, { icon: React.ElementType; tone: string }> = {
  DOCUMENT: { icon: FileText, tone: "bg-info-subtle text-info" },
  PAYMENT: { icon: CreditCard, tone: "bg-warning-subtle text-warning" },
  INSURANCE: { icon: ShieldCheck, tone: "bg-success-subtle text-success" },
  SUBSCRIPTION: { icon: Repeat2, tone: "bg-brand-subtle text-brand" },
  PERSONAL: { icon: Bell, tone: "bg-surface-muted text-text-muted" },
};

function dayDistance(date: string) {
  const target = new Date(date);
  const today = new Date();
  const a = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const b = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  return Math.round((b - a) / 86400000);
}

function dueLabel(date: string, t: TFunc) {
  const days = dayDistance(date);
  if (days < 0)
    return t(days === -1 ? K.reminders.overdueOne : K.reminders.overdueMany, {
      n: Math.abs(days),
    });
  if (days === 0) return t(K.reminders.dueToday);
  if (days === 1) return t(K.reminders.dueTomorrow);
  return t(K.reminders.inDays, { n: days });
}

function PreferenceRow({
  icon,
  title,
  description,
  checked,
  onChange,
  disabled,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-border-subtle bg-surface p-3">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-surface-muted text-text-muted">
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-text-primary">{title}</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-text-muted">{description}</p>
        </div>
      </div>
      <Switch
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        aria-label={title}
        className="mt-0.5"
      />
    </div>
  );
}

function ReminderRow({
  item,
  completed = false,
  onComplete,
  onSnooze,
  onDelete,
  onEdit,
}: {
  item: Reminder;
  completed?: boolean;
  onComplete: (item: Reminder) => void;
  onSnooze: (item: Reminder, days: number) => void;
  onDelete: (item: Reminder) => void;
  onEdit: (item: Reminder) => void;
}) {
  const { t, formatDate } = useTranslation();
  const days = dayDistance(item.dueAt);
  const visual = categoryVisuals[item.category];
  const Icon = visual.icon;
  const isFromDocument = item.description && item.description.includes("Extracted from ");
  const documentName =
    isFromDocument && item.description
      ? item.description.match(/Extracted from ([^.]+)/)?.[1]?.trim()
      : null;
  return (
    <div
      className={cn(
        "flex items-start gap-3 border-b border-border-subtle px-4 py-4 transition-colors last:border-0 hover:bg-surface-muted/30",
        completed && "opacity-65",
      )}
    >
      <button
        type="button"
        onClick={() => !completed && onComplete(item)}
        disabled={completed}
        aria-label={t(K.reminders.completeAria, { title: item.title })}
        className="mt-1.5 rounded-full text-text-muted transition-colors hover:text-success disabled:cursor-default"
      >
        {completed ? <Check className="h-5 w-5 text-success" /> : <Circle className="h-5 w-5" />}
      </button>
      <span
        className={cn(
          "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
          visual.tone,
        )}
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className={cn("text-sm font-semibold text-text-primary", completed && "line-through")}>
            {item.title}
          </p>
          {!completed && (
            <Badge variant={days < 0 ? "danger" : days <= 3 ? "warning" : "default"}>
              {dueLabel(item.dueAt, t)}
            </Badge>
          )}
          {isFromDocument && (
            <Badge variant="info" className="text-[10px]">
              {t(K.reminders.fromDocument)}
            </Badge>
          )}
        </div>
        {item.description && (
          <p className="mt-0.5 text-xs text-text-muted">
            {isFromDocument && documentName
              ? t(K.reminders.extractedFrom, { name: documentName })
              : item.description}
          </p>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-muted">
          <span>{t(categoryLabelKeys[item.category])}</span>
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="h-3 w-3" />
            {formatDate(item.dueAt)}
          </span>
          {item.recurrence !== "NONE" && (
            <span className="inline-flex items-center gap-1">
              <Repeat2 className="h-3 w-3" />
              {t(recurrenceLabelKeys[item.recurrence])}
            </span>
          )}
          {item.notifyByEmail && (
            <span className="inline-flex items-center gap-1">
              <Mail className="h-3 w-3" />
              {t(K.reminders.emailChannel)}
            </span>
          )}
          {item.notifyInApp && (
            <span className="inline-flex items-center gap-1">
              <Smartphone className="h-3 w-3" />
              {t(K.reminders.inAppChannel)}
            </span>
          )}
        </div>
        {(item.document || item.wealthAccount) && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {item.document && (
              <Link
                href={`/my-vault/documents/${item.document.id}`}
                className="inline-flex items-center gap-1 rounded-md border border-brand/20 bg-brand-subtle/60 px-2 py-0.5 text-[11px] font-medium text-brand hover:underline"
              >
                <FileText className="h-3 w-3 shrink-0" />
                <span className="max-w-[200px] truncate">{item.document.name}</span>
              </Link>
            )}
            {item.wealthAccount && (
              <Link
                href={`/my-vault/wealth/accounts/${item.wealthAccount.id}`}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:underline"
              >
                <Wallet className="h-3 w-3 shrink-0" />
                <span className="max-w-[200px] truncate">{item.wealthAccount.name}</span>
              </Link>
            )}
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
        {!completed && days <= 0 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSnooze(item, 1)}
              title={t(K.reminders.snooze1d)}
              className="rounded-md border border-border-subtle bg-surface px-2 py-1 text-[11px] font-medium text-text-secondary transition-colors hover:border-border-strong hover:bg-surface-muted hover:text-text-primary"
            >
              +1d
            </button>
            <button
              type="button"
              onClick={() => onSnooze(item, 7)}
              title={t(K.reminders.snooze1w)}
              className="rounded-md border border-border-subtle bg-surface px-2 py-1 text-[11px] font-medium text-text-secondary transition-colors hover:border-border-strong hover:bg-surface-muted hover:text-text-primary"
            >
              +1w
            </button>
          </div>
        )}
        {!completed && (
          <button
            type="button"
            onClick={() => onComplete(item)}
            title={t(K.reminders.markComplete)}
            aria-label={t(K.reminders.completeAria, { title: item.title })}
            className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface px-2 py-1 text-[11px] font-medium text-text-secondary transition-colors hover:border-success/40 hover:bg-success-subtle hover:text-success sm:hidden"
          >
            {t(K.reminders.done)}
          </button>
        )}
        {!completed && (
          <button
            type="button"
            onClick={() => onEdit(item)}
            aria-label={t(K.reminders.editAria, { title: item.title })}
            className="rounded-lg p-1.5 text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
          >
            <Edit className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => onDelete(item)}
          aria-label={t(K.reminders.deleteAria, { title: item.title })}
          className="rounded-lg p-1.5 text-text-muted transition-colors hover:bg-danger-subtle hover:text-danger"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

const REMINDER_NOTIFY_OPTIONS: {
  value: number;
  labelKey: TranslationKey;
  hintKey?: TranslationKey;
}[] = [
  { value: 0, labelKey: K.reminders.opt0, hintKey: K.reminders.opt0Hint },
  { value: 1, labelKey: K.reminders.opt1, hintKey: K.reminders.opt1Hint },
  { value: 3, labelKey: K.reminders.opt3 },
  { value: 7, labelKey: K.reminders.opt7, hintKey: K.reminders.opt7Hint },
  { value: 14, labelKey: K.reminders.opt14, hintKey: K.reminders.opt14Hint },
  { value: 30, labelKey: K.reminders.opt30, hintKey: K.reminders.opt30Hint },
];

export function RemindersClient({
  initialReminders,
  initialView = "list",
  hasFamilyReminders = false,
  detectedRecurring = [],
}: {
  initialReminders?: Reminder[];
  initialView?: "list" | "calendar";
  hasFamilyReminders?: boolean;
  detectedRecurring?: DetectedRecurringItem[];
} = {}) {
  const { t } = useTranslation();
  const { toast, confirmAction } = useFeedback();
  const searchParams = useSearchParams();
  const searchParamsKey = searchParams.toString();
  const [prevSearchParamsKey, setPrevSearchParamsKey] = useState(searchParamsKey);
  const [viewMode, setViewMode] = useState<"list" | "calendar">(initialView);
  const [items, setItems] = useState<Reminder[]>(initialReminders ?? []);
  const [loading, setLoading] = useState(initialReminders === undefined);
  const [showForm, setShowForm] = useState(() => searchParams.get("action") === "new");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<"upcoming" | "completed">("upcoming");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState(() =>
    searchParams.get("action") === "new" ? searchParams.get("title") || "" : "",
  );
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<Category>(() => {
    if (searchParams.get("action") !== "new") return "PERSONAL";
    const preCat = searchParams.get("category");
    return preCat &&
      ["DOCUMENT", "PAYMENT", "INSURANCE", "SUBSCRIPTION", "PERSONAL"].includes(preCat)
      ? (preCat as Category)
      : "PERSONAL";
  });
  const [dueAt, setDueAt] = useState(() =>
    searchParams.get("action") === "new" ? searchParams.get("dueAt") || "" : "",
  );
  const [recurrence, setRecurrence] = useState<Recurrence>("NONE");
  const [notifyDaysBefore, setNotifyDaysBefore] = useState<number[]>([7, 1, 0]);
  const [notifyInApp, setNotifyInApp] = useState(true);
  const [notifyByEmail, setNotifyByEmail] = useState(true);
  const [documentId, setDocumentId] = useState<string | null>(() =>
    searchParams.get("action") === "new" ? searchParams.get("documentId") || null : null,
  );
  const [linkedDocument, setLinkedDocument] = useState<LinkedDocumentDTO | null>(null);
  const [docPickerOpen, setDocPickerOpen] = useState(false);
  const [wealthAccountId, setWealthAccountId] = useState<string>(() =>
    searchParams.get("action") === "new" ? searchParams.get("wealthAccountId") || "" : "",
  );
  const [wealthAccounts, setWealthAccounts] = useState<WealthAccountOption[]>([]);

  if (searchParamsKey !== prevSearchParamsKey) {
    setPrevSearchParamsKey(searchParamsKey);
    if (searchParams.get("action") === "new") {
      setEditingId(null);
      setTitle(searchParams.get("title") || "");
      setDescription("");
      setDueAt(searchParams.get("dueAt") || "");
      const preCat = searchParams.get("category");
      if (
        preCat &&
        ["DOCUMENT", "PAYMENT", "INSURANCE", "SUBSCRIPTION", "PERSONAL"].includes(preCat)
      ) {
        setCategory(preCat as Category);
      }
      setDocumentId(searchParams.get("documentId") || null);
      setLinkedDocument(null);
      setWealthAccountId(searchParams.get("wealthAccountId") || "");
      setShowForm(true);
    }
  }

  useEffect(() => {
    if (!showForm || wealthAccounts.length > 0) return;
    let active = true;
    fetch("/api/wealth/accounts")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.accounts)) {
          setWealthAccounts(
            data.accounts.map((a: WealthAccountOption) => ({
              id: a.id,
              name: a.name,
              type: a.type,
            })),
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [showForm, wealthAccounts.length]);

  useEffect(() => {
    if (!showForm || !documentId || linkedDocument?.id === documentId) return;
    let active = true;
    fetch(`/api/documents/${encodeURIComponent(documentId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.document) {
          setLinkedDocument({
            id: data.document.id,
            name: data.document.name,
            mimeType: data.document.mimeType,
            folder: data.document.folder,
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [showForm, documentId, linkedDocument]);

  const load = useCallback(
    async (isInitial = false) => {
      if (isInitial) setLoading(true);
      try {
        const response = await fetch("/api/reminders", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || t(K.reminders.loadFailed));
        setItems(data.reminders || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : t(K.reminders.loadFailed));
      } finally {
        setLoading(false);
      }
    },
    [t],
  );

  useEffect(() => {
    if (!initialReminders) {
      queueMicrotask(() => {
        void load(true);
      });
    }
  }, [initialReminders, load]);

  const activeItems = useMemo(() => items.filter((item) => !item.isCompleted), [items]);
  const completedItems = useMemo(() => items.filter((item) => item.isCompleted), [items]);
  const visibleItems = view === "upcoming" ? activeItems : completedItems;

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setDescription("");
    setCategory("PERSONAL");
    setDueAt("");
    setRecurrence("NONE");
    setNotifyDaysBefore([7, 1, 0]);
    setNotifyInApp(true);
    setNotifyByEmail(true);
    setDocumentId(null);
    setLinkedDocument(null);
    setWealthAccountId("");
    setError("");
  };

  const openEditForm = (item: Reminder) => {
    setEditingId(item.id);
    setTitle(item.title);
    setDescription(item.description || "");
    setCategory(item.category);
    setDueAt(item.dueAt.slice(0, 10));
    setRecurrence(item.recurrence);
    setNotifyDaysBefore(item.notifyDaysBefore);
    setNotifyInApp(item.notifyInApp);
    setNotifyByEmail(item.notifyByEmail);
    setDocumentId(item.documentId ?? item.document?.id ?? null);
    setLinkedDocument(item.document ?? null);
    setWealthAccountId(item.wealthAccountId ?? item.wealthAccount?.id ?? "");
    setError("");
    setShowForm(true);
  };

  const createReminder = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (!dueAt) throw new Error(t(K.reminders.chooseDueDate));
      const isEdit = editingId !== null;
      const response = await fetch("/api/reminders", {
        method: isEdit ? "PATCH" : "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(
          isEdit
            ? {
                id: editingId,
                title,
                description,
                category,
                dueAt: new Date(`${dueAt}T12:00:00`).toISOString(),
                recurrence,
                notifyDaysBefore,
                notifyInApp,
                notifyByEmail,
                documentId: documentId || null,
                wealthAccountId: wealthAccountId || null,
              }
            : {
                title,
                description,
                category,
                dueAt: new Date(`${dueAt}T12:00:00`).toISOString(),
                recurrence,
                notifyDaysBefore,
                notifyInApp,
                notifyByEmail,
                documentId: documentId || null,
                wealthAccountId: wealthAccountId || null,
              },
        ),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(
          data.error || (isEdit ? t(K.reminders.updateFailed) : t(K.reminders.createFailed)),
        );
      setShowForm(false);
      resetForm();
      await load();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : editingId
            ? t(K.reminders.updateFailed)
            : t(K.reminders.createFailed),
      );
    } finally {
      setSaving(false);
    }
  };

  const completeReminder = async (item: Reminder) => {
    const response = await fetch("/api/reminders", {
      method: "PATCH",
      headers: csrfHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ id: item.id, completed: true }),
    });
    if (response.ok) await load();
  };

  const snoozeReminder = async (item: Reminder, addDays: number) => {
    const currentDue = new Date(item.dueAt);
    const now = new Date();
    // Anchor overdue items to today (preserving time-of-day) so +1d always lands tomorrow
    const anchor =
      dayDistance(item.dueAt) < 0
        ? new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate(),
            currentDue.getHours(),
            currentDue.getMinutes(),
            currentDue.getSeconds(),
          )
        : currentDue;
    anchor.setDate(anchor.getDate() + addDays);

    const response = await fetch("/api/reminders", {
      method: "PATCH",
      headers: csrfHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ id: item.id, dueAt: anchor.toISOString() }),
    });
    if (response.ok) {
      toast(
        addDays === 1 ? t(K.reminders.snoozed1) : t(K.reminders.snoozedN, { n: addDays }),
        "success",
      );
      await load();
    } else {
      toast(t(K.reminders.snoozeFailed), "error");
    }
  };

  const deleteReminder = async (item: Reminder) => {
    if (
      !(await confirmAction({
        title: t(K.reminders.deleteTitle),
        description: t(K.reminders.deleteDesc, { title: item.title }),
        confirmLabel: t(K.reminders.deleteConfirm),
        tone: "danger",
      }))
    )
      return;

    const response = await fetch(`/api/reminders?id=${encodeURIComponent(item.id)}`, {
      method: "DELETE",
      headers: csrfHeaders(),
    });
    if (response.ok) setItems((current) => current.filter((entry) => entry.id !== item.id));
  };

  const calendarEvents = useMemo<CalendarEvent[]>(() => {
    return items.map((r) => ({
      id: r.id,
      type: "REMINDER" as const,
      title: r.title,
      date: new Date(r.dueAt).toISOString().slice(0, 10),
      category: r.category,
      isCompleted: r.isCompleted,
    }));
  }, [items]);

  const [dismissedRecurring, setDismissedRecurring] = useState<Record<string, number>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const raw = localStorage.getItem("vaulty-dismissed-recurring");
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });

  const [nowTs] = useState(() => Date.now());
  const untrackedRecurring = useMemo(() => {
    const trackedTitles = new Set(items.map((r) => r.title.trim().toLowerCase()));
    return detectedRecurring.filter((item) => {
      if (trackedTitles.has(item.title.trim().toLowerCase())) return false;
      const hiddenUntil = dismissedRecurring[item.key];
      if (hiddenUntil && (hiddenUntil === -1 || hiddenUntil > nowTs)) return false;
      return true;
    });
  }, [detectedRecurring, items, dismissedRecurring, nowTs]);

  const handleDismissRecurring = (key: string, snoozeDays?: number) => {
    const until = snoozeDays ? Date.now() + snoozeDays * 86_400_000 : -1;
    setDismissedRecurring((prev) => {
      const next = { ...prev, [key]: until };
      try {
        localStorage.setItem("vaulty-dismissed-recurring", JSON.stringify(next));
      } catch {}
      return next;
    });
    toast(
      snoozeDays ? `Snoozed for ${snoozeDays} days` : "Dismissed detected subscription",
      "info",
    );
  };

  const handleTrackRecurring = (item: DetectedRecurringItem) => {
    setEditingId(null);
    setTitle(item.title);
    setDescription(
      item.accountName
        ? `Auto-detected from ${item.accountName} (${item.occurrences} charges)`
        : "Auto-detected from synced email",
    );
    setCategory(item.category);
    setDueAt(item.nextDueAt.slice(0, 10));
    setRecurrence(item.cadence);
    setWealthAccountId(item.accountId || "");
    setDocumentId(null);
    setLinkedDocument(null);
    setShowForm(true);
  };

  return (
    <>
      <div className="space-y-3">
        <PageHeader title={t(K.reminders.title)} icon={<BellRing className="h-5 w-5" />} />

        <CommandBar
          farItems={
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors",
                  viewMode === "list"
                    ? "bg-surface-muted text-brand font-semibold"
                    : "text-text-muted hover:text-text-primary",
                )}
              >
                <List className="h-3.5 w-3.5" />
                {t(K.reminders.listView)}
              </button>
              <button
                type="button"
                onClick={() => setViewMode("calendar")}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors",
                  viewMode === "calendar"
                    ? "bg-surface-muted text-brand font-semibold"
                    : "text-text-muted hover:text-text-primary",
                )}
              >
                <Calendar className="h-3.5 w-3.5" />
                {t(K.reminders.calendarView)}
              </button>
            </div>
          }
        >
          <CommandBarButton
            primary
            icon={<Plus className="h-3.5 w-3.5 text-white" />}
            onClick={() => {
              setEditingId(null);
              resetForm();
              setShowForm(true);
            }}
          >
            {t(K.reminders.addReminder)}
          </CommandBarButton>
          {hasFamilyReminders && (
            <>
              <CommandBarDivider />
              <CommandBarButton
                icon={<Users className="h-3.5 w-3.5" />}
                item={{
                  key: "family-reminders",
                  label: t(K.reminders.familyReminders),
                  href: "/planning-sharing/family/reminders",
                }}
              />
            </>
          )}
        </CommandBar>
      </div>

      {viewMode === "calendar" ? (
        <div className="mt-6">
          <ReminderCalendarClient events={calendarEvents} embedded />
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {error && !showForm && <Alert variant="danger">{error}</Alert>}

          <section
            className="grid grid-cols-1 gap-3 sm:grid-cols-3"
            aria-label={t(K.reminders.overviewAria)}
          >
            <StatCard
              label={t(K.reminders.statActive)}
              value={activeItems.length}
              icon={<CalendarClock className="h-4 w-4" />}
              hint={t(K.reminders.statActiveHint)}
              tone="brand"
            />
            <StatCard
              label={t(K.reminders.statDue7)}
              value={
                activeItems.filter(
                  (item) => dayDistance(item.dueAt) >= 0 && dayDistance(item.dueAt) <= 7,
                ).length
              }
              icon={<Clock3 className="h-4 w-4" />}
              hint={t(K.reminders.statDue7Hint)}
              tone="warning"
            />
            <StatCard
              label={t(K.reminders.statEmail)}
              value={activeItems.filter((item) => item.notifyByEmail).length}
              icon={<BellRing className="h-4 w-4" />}
              hint={t(K.reminders.statEmailHint)}
              tone="success"
            />
          </section>

          {untrackedRecurring.length > 0 && (
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-subtle text-brand">
                    <Repeat2 className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold text-text-primary">
                      Detected Subscriptions &amp; Renewals ({untrackedRecurring.length})
                    </h2>
                    <p className="text-xs text-text-muted">
                      Derived from your bank statements and synced emails
                    </p>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {untrackedRecurring.slice(0, 6).map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface-muted/40 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-text-primary">
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-text-muted">
                        {item.cadence === "YEARLY" ? "Yearly" : "Monthly"}
                        {item.amount !== null && item.currency
                          ? ` · ${item.currency} ${item.amount.toLocaleString()}`
                          : ""}
                        {` · Next ${item.nextDueAt.slice(0, 10)}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleTrackRecurring(item)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Track
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDismissRecurring(item.key, 30)}
                        title="Snooze for 30 days"
                        aria-label={`Snooze ${item.title} for 30 days`}
                      >
                        <Clock3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDismissRecurring(item.key)}
                        title="Dismiss"
                        aria-label={`Dismiss ${item.title}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
            <Card className="overflow-hidden p-0">
              <div className="flex flex-col gap-3 border-b border-border-subtle px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-text-primary">
                    {t(K.reminders.yourReminders)}
                  </h2>
                  <p className="mt-0.5 text-xs text-text-muted">
                    {view === "upcoming"
                      ? t(K.reminders.upcomingDesc)
                      : t(K.reminders.completedDesc)}
                  </p>
                </div>
                <div
                  role="tablist"
                  aria-label={t(K.reminders.viewAria)}
                  className="inline-flex items-center self-start rounded-lg border border-border-subtle bg-surface-muted/60 p-0.5 sm:self-auto"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={view === "upcoming"}
                    onClick={() => {
                      if (view !== "upcoming") startViewTransition(() => setView("upcoming"));
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors",
                      view === "upcoming"
                        ? "bg-surface text-text-primary shadow-fluent-2"
                        : "text-text-muted hover:text-text-primary",
                    )}
                  >
                    {t(K.reminders.tabUpcoming)}
                    <span className="rounded-full bg-surface-muted px-1.5 text-[10px] text-text-muted">
                      {activeItems.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={view === "completed"}
                    onClick={() => {
                      if (view !== "completed") startViewTransition(() => setView("completed"));
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors",
                      view === "completed"
                        ? "bg-surface text-text-primary shadow-fluent-2"
                        : "text-text-muted hover:text-text-primary",
                    )}
                  >
                    {t(K.reminders.tabCompleted)}
                    <span className="rounded-full bg-surface-muted px-1.5 text-[10px] text-text-muted">
                      {completedItems.length}
                    </span>
                  </button>
                </div>
              </div>

              {loading && items.length === 0 ? (
                <div className="space-y-4 p-4">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div key={index} className="flex items-center gap-3">
                      <div className="skeleton h-9 w-9 rounded-xl" />
                      <div className="flex-1 space-y-2">
                        <div className="skeleton h-3 w-2/5" />
                        <div className="skeleton h-3 w-1/4" />
                      </div>
                      <div className="skeleton h-6 w-16 rounded-full" />
                    </div>
                  ))}
                </div>
              ) : visibleItems.length ? (
                visibleItems.map((item) => (
                  <ReminderRow
                    key={item.id}
                    item={item}
                    completed={view === "completed"}
                    onComplete={completeReminder}
                    onSnooze={snoozeReminder}
                    onDelete={deleteReminder}
                    onEdit={openEditForm}
                  />
                ))
              ) : (
                <EmptyState
                  icon={
                    view === "upcoming" ? (
                      <CalendarClock className="h-6 w-6" />
                    ) : (
                      <Check className="h-6 w-6" />
                    )
                  }
                  title={
                    view === "upcoming"
                      ? t(K.reminders.emptyUpcomingTitle)
                      : t(K.reminders.emptyCompletedTitle)
                  }
                  description={
                    view === "upcoming"
                      ? t(K.reminders.emptyUpcomingDesc)
                      : t(K.reminders.emptyCompletedDesc)
                  }
                  action={
                    view === "upcoming" ? (
                      <Button
                        onClick={() => {
                          setEditingId(null);
                          resetForm();
                          setShowForm(true);
                        }}
                      >
                        <Plus className="h-4 w-4" /> {t(K.reminders.addReminder)}
                      </Button>
                    ) : undefined
                  }
                />
              )}
            </Card>

            <aside className="space-y-4">
              <Card className="p-4.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-brand/20 bg-brand-subtle text-brand">
                    <BellRing className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-[13px] font-semibold text-text-primary">
                      {t(K.reminders.notifChannels)}
                    </h2>
                    <p className="text-[11px] text-text-muted">{t(K.reminders.managedCentrally)}</p>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-text-muted">
                  {t(K.reminders.channelsDescPre)}
                  <Link href="/settings" className="font-semibold text-brand hover:underline">
                    {t(K.reminders.channelsDescLink)}
                  </Link>
                  {t(K.reminders.channelsDescPost)}
                </p>
              </Card>

              <Card className="bg-surface-muted/40 p-4.5">
                <div className="flex items-start gap-2.5">
                  <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" />
                  <div>
                    <h3 className="text-[13px] font-semibold text-text-primary">
                      {t(K.reminders.deliveryTitle)}
                    </h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-text-muted">
                      {t(K.reminders.deliveryDesc)}
                    </p>
                  </div>
                </div>
              </Card>
            </aside>
          </div>
        </div>
      )}

      <Blade
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editingId ? t(K.reminders.bladeEditTitle) : t(K.reminders.bladeCreateTitle)}
        description={editingId ? t(K.reminders.bladeEditDesc) : t(K.reminders.bladeCreateDesc)}
        icon={<BellRing className="h-4 w-4" />}
        size="lg"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
              {t(K.reminders.cancel)}
            </Button>
            <Button
              type="submit"
              form="reminder-form"
              disabled={saving || (!notifyInApp && !notifyByEmail)}
            >
              {saving
                ? t(K.reminders.saving)
                : editingId
                  ? t(K.reminders.saveChanges)
                  : t(K.reminders.createReminderBtn)}
            </Button>
          </>
        }
      >
        <form id="reminder-form" onSubmit={createReminder} className="space-y-5">
          <div>
            <Label htmlFor="reminder-title">{t(K.reminders.titleLabel)}</Label>
            <Input
              id="reminder-title"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t(K.reminders.titlePlaceholder)}
            />
          </div>

          <div>
            <Label htmlFor="reminder-description">
              {t(K.reminders.descLabel)}{" "}
              <span className="font-normal text-text-muted">{t(K.reminders.optional)}</span>
            </Label>
            <Textarea
              id="reminder-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              maxLength={2000}
              placeholder={t(K.reminders.descPlaceholder)}
              className="resize-y"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="reminder-type">{t(K.reminders.typeLabel)}</Label>
              <Select
                id="reminder-type"
                value={category}
                onChange={(e) => setCategory(e.target.value as Category)}
              >
                {Object.entries(categoryLabelKeys).map(([value, labelKey]) => (
                  <option key={value} value={value}>
                    {t(labelKey)}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="reminder-due">{t(K.reminders.dueDateLabel)}</Label>
              <Input
                id="reminder-due"
                required
                type="date"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="reminder-repeat">{t(K.reminders.repeatLabel)}</Label>
            <Select
              id="reminder-repeat"
              value={recurrence}
              onChange={(e) => setRecurrence(e.target.value as Recurrence)}
            >
              {Object.entries(recurrenceLabelKeys).map(([value, labelKey]) => (
                <option key={value} value={value}>
                  {t(labelKey)}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label className="mb-1.5 block">
                {t(K.reminders.linkedDoc)}{" "}
                <span className="font-normal text-text-muted">{t(K.reminders.optional)}</span>
              </Label>
              {linkedDocument && documentId ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-brand" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-text-primary">
                        {linkedDocument.name}
                      </p>
                      {linkedDocument.folder?.name && (
                        <p className="truncate text-[11px] text-text-muted">
                          {linkedDocument.folder.name}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDocumentId(null);
                      setLinkedDocument(null);
                    }}
                    aria-label={t(K.common.pickerRemoveAria)}
                    className="rounded p-1 text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  className="h-9 w-full justify-start gap-2 text-xs"
                  onClick={() => setDocPickerOpen(true)}
                >
                  <FileText className="h-3.5 w-3.5 text-brand" />
                  {t(K.reminders.docPickerPlaceholder)}
                </Button>
              )}
            </div>
            <div>
              <Label htmlFor="reminder-wealth-account" className="mb-1.5 block">
                {t(K.reminders.linkedAccount)}{" "}
                <span className="font-normal text-text-muted">{t(K.reminders.optional)}</span>
              </Label>
              <SearchableSelect
                id="reminder-wealth-account"
                ariaLabel={t(K.reminders.linkedAccount)}
                value={wealthAccountId}
                onChange={setWealthAccountId}
                emptyLabel={t(K.reminders.none)}
                placeholder={t(K.reminders.none)}
                options={wealthAccounts.map((acc) => ({
                  value: acc.id,
                  label: acc.name,
                  hint: acc.type,
                }))}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="reminder-notify-schedule" className="mb-1.5 block">
              {t(K.reminders.notifyMe)}
            </Label>
            <MultiSelectPills
              id="reminder-notify-schedule"
              options={REMINDER_NOTIFY_OPTIONS.map((opt) => ({
                value: opt.value,
                label: t(opt.labelKey),
                hint: opt.hintKey ? t(opt.hintKey) : undefined,
              }))}
              value={notifyDaysBefore}
              onChange={(vals) => setNotifyDaysBefore(vals as number[])}
              placeholder={t(K.reminders.notifyPlaceholder)}
              badgeClassName="bg-brand-subtle text-brand border-brand/25"
            />
            <p className="mt-1.5 text-[11px] text-text-muted">{t(K.reminders.notifyHint)}</p>
          </div>

          <div>
            <Label>{t(K.reminders.channelsLabel)}</Label>
            <div className="space-y-2">
              <PreferenceRow
                icon={<Smartphone className="h-3.5 w-3.5" />}
                title={t(K.reminders.inAppTitle)}
                description={t(K.reminders.inAppDesc)}
                checked={notifyInApp}
                onChange={setNotifyInApp}
              />
              <PreferenceRow
                icon={<Mail className="h-3.5 w-3.5" />}
                title={t(K.reminders.emailTitle)}
                description={t(K.reminders.emailDesc)}
                checked={notifyByEmail}
                onChange={setNotifyByEmail}
              />
            </div>
          </div>

          {error && <Alert variant="danger">{error}</Alert>}
        </form>
      </Blade>

      <DocumentPickerBlade
        open={docPickerOpen}
        onClose={() => setDocPickerOpen(false)}
        value={documentId}
        selectedDocument={linkedDocument}
        onChange={(docId, doc) => {
          setDocumentId(docId);
          setLinkedDocument(doc ?? null);
        }}
      />
    </>
  );
}
