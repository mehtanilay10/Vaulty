import { prisma } from "@/lib/prisma";

export const REMINDER_RECURRENCES = ["NONE", "DAILY", "WEEKLY", "MONTHLY", "YEARLY"] as const;
export type ReminderRecurrence = (typeof REMINDER_RECURRENCES)[number];

export const REMINDER_CATEGORIES = [
  "DOCUMENT",
  "PAYMENT",
  "INSURANCE",
  "SUBSCRIPTION",
  "PERSONAL",
] as const;
export type ReminderCategory = (typeof REMINDER_CATEGORIES)[number];

export function nextOccurrence(current: Date, recurrence: string): Date {
  const next = new Date(current);
  if (recurrence === "DAILY") next.setDate(next.getDate() + 1);
  if (recurrence === "WEEKLY") next.setDate(next.getDate() + 7);
  if (recurrence === "MONTHLY") {
    const day = next.getDate();
    next.setDate(1);
    next.setMonth(next.getMonth() + 1);
    const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
    next.setDate(Math.min(day, lastDay));
  }
  if (recurrence === "YEARLY") {
    const month = next.getMonth();
    const day = next.getDate();
    next.setDate(1);
    next.setFullYear(next.getFullYear() + 1);
    next.setMonth(month);
    const lastDay = new Date(next.getFullYear(), month + 1, 0).getDate();
    next.setDate(Math.min(day, lastDay));
  }
  return next;
}

/**
 * Mark a reminder complete/incomplete following the same recurrence semantics as
 * PATCH /api/reminders: completing a recurring reminder advances dueAt to the next
 * future occurrence and keeps the reminder active.
 */
export async function setReminderCompletion(params: {
  userId: string;
  reminderId: string;
  completed: boolean;
}) {
  const reminder = await prisma.reminder.findFirst({
    where: { id: params.reminderId, userId: params.userId, isActive: true },
  });
  if (!reminder) {
    throw new Error("Reminder not found.");
  }

  let nextDueAt = reminder.dueAt;
  let isCompleted = params.completed;
  if (params.completed && reminder.recurrence !== "NONE") {
    nextDueAt = nextOccurrence(reminder.dueAt, reminder.recurrence);
    while (nextDueAt <= new Date()) nextDueAt = nextOccurrence(nextDueAt, reminder.recurrence);
    isCompleted = false;
  }

  return prisma.reminder.update({
    where: { id: reminder.id },
    data: { isCompleted, dueAt: nextDueAt },
    select: { id: true, title: true, isCompleted: true, dueAt: true, recurrence: true },
  });
}
