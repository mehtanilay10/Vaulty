import type { NoteTodo } from "@/types/notes";

export interface DashboardNotePreview {
  id: string;
  title: string;
  snippet: string | null;
  isPinned: boolean;
  color: string | null;
  checklistTotal: number;
  checklistCompleted: number;
  updatedAt: string;
}

const TASK_LINE_RE = /^\s*(?:[-*+]|\d+\.)\s+\[([ xX])\]\s+(.*)$/gm;

function stripMarkdownSnippet(raw: string): string {
  return raw
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(?:[-*+]|\d+\.)\s+\[[ xX]\]\s+/gm, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^[>\-*+]\s+/gm, "")
    .replace(/[`*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function summarizeNoteForDashboard(note: {
  id: string;
  title: string;
  content?: string | null;
  todos?: unknown;
  color?: string | null;
  isPinned: boolean;
  updatedAt: Date | string;
}): DashboardNotePreview {
  const todosArray = Array.isArray(note.todos) ? (note.todos as NoteTodo[]) : [];
  let checklistTotal = todosArray.length;
  let checklistCompleted = todosArray.filter((t) => Boolean(t?.completed)).length;

  const content = note.content || "";
  if (content) {
    for (const match of content.matchAll(TASK_LINE_RE)) {
      checklistTotal += 1;
      if (match[1].toLowerCase() === "x") {
        checklistCompleted += 1;
      }
    }
  }

  const cleaned = content ? stripMarkdownSnippet(content) : "";
  const firstTodo = todosArray.find((t) => t?.text)?.text?.trim();
  const rawSnippet = cleaned || firstTodo || "";
  const snippet =
    rawSnippet.length > 96 ? `${rawSnippet.slice(0, 93).trimEnd()}...` : rawSnippet || null;

  return {
    id: note.id,
    title: note.title || "Untitled Page",
    snippet,
    isPinned: note.isPinned,
    color: note.color ?? null,
    checklistTotal,
    checklistCompleted,
    updatedAt:
      note.updatedAt instanceof Date ? note.updatedAt.toISOString() : String(note.updatedAt),
  };
}
