"use client";

import {
  ArrowLeft,
  Calendar,
  Check,
  Loader2,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Plus,
  Search,
  StickyNote,
  Trash2,
  Users,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useFeedback } from "@/components/providers/FeedbackProvider";
import { PageHeader } from "@/components/shell/PageHeader";
import { Button } from "@/components/ui/Button";
import {
  CommandBar,
  CommandBarButton,
  CommandBarDivider,
  CommandBarFilterGroup,
} from "@/components/ui/CommandBar";
import { ResizableSplitPane } from "@/components/ui/ResizableSplitPane";
import { K, type TranslationKey, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import { cn } from "@/lib/utils";
import type { NotePageItem } from "@/types/notes";

const NoteEditor = dynamic(
  () => import("@/components/my-vault/notes/NoteEditor").then((mod) => mod.NoteEditor),
  { ssr: false },
);

const NOTE_COLORS = [
  {
    key: "default",
    value: null,
    bgClass: "bg-surface-muted",
    borderClass: "border-border-subtle",
  },
  {
    key: "teal",
    value: "#0d9488",
    bgClass: "bg-teal-500/10",
    borderClass: "border-teal-500/40",
  },
  {
    key: "blue",
    value: "#2563eb",
    bgClass: "bg-blue-500/10",
    borderClass: "border-blue-500/40",
  },
  {
    key: "purple",
    value: "#9333ea",
    bgClass: "bg-purple-500/10",
    borderClass: "border-purple-500/40",
  },
  {
    key: "emerald",
    value: "#059669",
    bgClass: "bg-emerald-500/10",
    borderClass: "border-emerald-500/40",
  },
  {
    key: "amber",
    value: "#d97706",
    bgClass: "bg-amber-500/10",
    borderClass: "border-amber-500/40",
  },
  {
    key: "rose",
    value: "#e11d48",
    bgClass: "bg-rose-500/10",
    borderClass: "border-rose-500/40",
  },
] as const;

type NoteColorKey = (typeof NOTE_COLORS)[number]["key"];

const NOTE_COLOR_LABEL_KEYS: Record<NoteColorKey, TranslationKey> = {
  default: K.notes.colorDefault,
  teal: K.notes.colorTeal,
  blue: K.notes.colorBlue,
  purple: K.notes.colorPurple,
  emerald: K.notes.colorEmerald,
  amber: K.notes.colorAmber,
  rose: K.notes.colorRose,
};

function formatNoteDate(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    return new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(date);
  } catch {
    return dateStr;
  }
}

function formatShortDate(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
    }).format(date);
  } catch {
    return dateStr;
  }
}

interface NotesClientProps {
  initialNotes: NotePageItem[];
  hasFamilyNotes?: boolean;
}

export function NotesClient({ initialNotes, hasFamilyNotes = false }: NotesClientProps) {
  const { t } = useTranslation();
  const { toast, confirmAction } = useFeedback();

  // Pages state
  const [notes, setNotes] = useState<NotePageItem[]>(initialNotes);
  const initialActiveNote = initialNotes.length > 0 ? initialNotes[0] : null;
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(
    initialActiveNote ? initialActiveNote.id : null,
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [filterPinnedOnly, setFilterPinnedOnly] = useState(false);
  const [mobileView, setMobileView] = useState<"list" | "editor">("list");
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Active note draft
  const activeNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) || null,
    [notes, selectedNoteId],
  );

  const [draftTitle, setDraftTitle] = useState(initialActiveNote?.title || "");
  const [draftColor, setDraftColor] = useState<string | null>(initialActiveNote?.color || null);
  const [draftIsPinned, setDraftIsPinned] = useState(initialActiveNote?.isPinned || false);
  const [draftContent, setDraftContent] = useState(initialActiveNote?.content || "");
  const [savingStatus, setSavingStatus] = useState<"saved" | "saving" | "unsaved">("saved");
  const [colorPickerOpen, setColorPickerOpen] = useState(false);

  // Save debounce timer & dirty tracking
  const saveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const dirtyRef = useRef(false);
  const searchParams = useSearchParams();
  const hasTriggeredActionRef = useRef(false);
  const handledNoteIdRef = useRef<string | null>(null);

  // Latest draft snapshot for debounced saves (avoids stale closures)
  const draftRef = useRef({
    title: initialActiveNote?.title || "",
    color: (initialActiveNote?.color || null) as string | null,
    isPinned: initialActiveNote?.isPinned || false,
    content: initialActiveNote?.content || "",
  });

  const [prevSelectedNoteId, setPrevSelectedNoteId] = useState(selectedNoteId);
  if (selectedNoteId !== prevSelectedNoteId) {
    setPrevSelectedNoteId(selectedNoteId);
    const note = notes.find((n) => n.id === selectedNoteId) || null;
    if (note) {
      setDraftTitle(note.title || "");
      setDraftColor(note.color || null);
      setDraftIsPinned(note.isPinned || false);
      setDraftContent(note.content || "");
      setSavingStatus("saved");
    } else {
      setDraftTitle("");
      setDraftColor(null);
      setDraftIsPinned(false);
      setDraftContent("");
    }
  }

  // Keep dirtyRef and draftRef in sync for debounced saves
  useEffect(() => {
    dirtyRef.current = false;
  }, [selectedNoteId]);

  useEffect(() => {
    draftRef.current = {
      title: draftTitle,
      color: draftColor,
      isPinned: draftIsPinned,
      content: draftContent,
    };
  }, [draftTitle, draftColor, draftIsPinned, draftContent]);

  // Filtered notes list (flat pages)
  const filteredNotes = useMemo(() => {
    return notes.filter((n) => {
      if (filterPinnedOnly && !n.isPinned) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const matchTitle = n.title.toLowerCase().includes(q);
      const matchContent = (n.content || "").toLowerCase().includes(q);
      return matchTitle || matchContent;
    });
  }, [notes, searchQuery, filterPinnedOnly]);

  // Save changes to API
  const persistNote = useCallback(
    async (
      id: string,
      payload: {
        title?: string;
        content?: string | null;
        color?: string | null;
        isPinned?: boolean;
      },
    ) => {
      setSavingStatus("saving");
      try {
        const res = await fetch(`/api/notes/${id}`, {
          method: "PATCH",
          headers: csrfHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          throw new Error(t(K.notes.saveFailed));
        }

        const data = await res.json();
        const updated = data.note as NotePageItem;

        // Update local list
        setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
        setSavingStatus("saved");
      } catch (err) {
        console.error("Error persisting note:", err);
        setSavingStatus("unsaved");
      }
    },
    [t],
  );

  // Debounced auto-save for content/title edits
  const scheduleAutoSave = useCallback(() => {
    if (!selectedNoteId) return;
    dirtyRef.current = true;
    setSavingStatus("unsaved");

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      if (!dirtyRef.current || !selectedNoteId) return;
      dirtyRef.current = false;
      const d = draftRef.current;
      persistNote(selectedNoteId, {
        title: d.title.trim() || t(K.notes.untitledPage),
        content: d.content,
        color: d.color,
        isPinned: d.isPinned,
      });
    }, 800);
  }, [selectedNoteId, persistNote, t]);

  // Flush any pending debounced save (e.g. before switching notes)
  const flushPendingSave = useCallback(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (!dirtyRef.current || !selectedNoteId) return;
    dirtyRef.current = false;
    const d = draftRef.current;
    void persistNote(selectedNoteId, {
      title: d.title.trim() || t(K.notes.untitledPage),
      content: d.content,
      color: d.color,
      isPinned: d.isPinned,
    });
  }, [selectedNoteId, persistNote, t]);

  // Handle Title input change
  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    draftRef.current.title = e.target.value;
    setDraftTitle(e.target.value);
    scheduleAutoSave();
  };

  // Handle markdown content change from the editor
  const handleContentChange = useCallback(
    (markdown: string) => {
      draftRef.current.content = markdown;
      setDraftContent(markdown);
      scheduleAutoSave();
    },
    [scheduleAutoSave],
  );

  // Create new page
  const handleCreatePage = useCallback(async () => {
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          title: t(K.notes.untitledPage),
        }),
      });

      if (!res.ok) throw new Error(t(K.notes.createPageFailed));
      const data = await res.json();
      const newPage = data.note as NotePageItem;

      setNotes((prev) => [newPage, ...prev]);
      setSelectedNoteId(newPage.id);
      setMobileView("editor");
      toast(t(K.notes.pageCreated), "success");
    } catch {
      toast(t(K.notes.createFailed), "error");
    }
  }, [toast, t]);

  useEffect(() => {
    const requestedNoteId = searchParams?.get("noteId");
    if (
      requestedNoteId &&
      handledNoteIdRef.current !== requestedNoteId &&
      notes.some((n) => n.id === requestedNoteId)
    ) {
      handledNoteIdRef.current = requestedNoteId;
      setSelectedNoteId(requestedNoteId);
      setMobileView("editor");
      return;
    }
    if (searchParams?.get("action") === "new" && !hasTriggeredActionRef.current) {
      hasTriggeredActionRef.current = true;
      handleCreatePage();
    }
  }, [searchParams, notes, handleCreatePage]);

  // Delete page
  const handleDeletePage = async (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const confirmed = await confirmAction({
      title: t(K.notes.deleteTitle),
      description: t(K.notes.deleteDesc),
      confirmLabel: t(K.notes.deleteConfirm),
      tone: "danger",
    });
    if (!confirmed) return;
    flushPendingSave();

    try {
      const res = await fetch(`/api/notes/${id}`, {
        method: "DELETE",
        headers: csrfHeaders(),
      });
      if (!res.ok) throw new Error(t(K.notes.deleteFailed));

      setNotes((prev) => prev.filter((n) => n.id !== id));
      if (selectedNoteId === id) {
        const remaining = notes.filter((n) => n.id !== id);
        setSelectedNoteId(remaining.length > 0 ? remaining[0].id : null);
      }
      toast(t(K.notes.pageDeleted), "info");
    } catch {
      toast(t(K.notes.deleteFailed), "error");
    }
  };

  // Pin toggle
  const handleTogglePin = async (id: string, currentPin: boolean, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const nextPin = !currentPin;
    if (id === selectedNoteId) {
      draftRef.current.isPinned = nextPin;
      setDraftIsPinned(nextPin);
    }
    await persistNote(id, { isPinned: nextPin });
  };

  // Color change
  const handleColorChange = async (color: string | null) => {
    draftRef.current.color = color;
    setDraftColor(color);
    setColorPickerOpen(false);
    if (selectedNoteId) {
      await persistNote(selectedNoteId, { color });
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <PageHeader
          title={t(K.notes.title)}
          icon={<StickyNote className="h-5 w-5" />}
          actions={
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="hidden lg:inline-flex"
              title={sidebarOpen ? t(K.notes.hideSidebar) : t(K.notes.showSidebar)}
              aria-label={sidebarOpen ? t(K.notes.hideSidebar) : t(K.notes.showSidebar)}
              aria-pressed={sidebarOpen}
            >
              {sidebarOpen ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeftOpen className="h-4 w-4" />
              )}
            </Button>
          }
        />

        <CommandBar
          farItems={
            <div className="flex items-center gap-2">
              <div className="relative w-36 sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSelectedNoteId(null);
                  }}
                  placeholder={t(K.notes.searchPlaceholder)}
                  className="h-7 w-full rounded-md border border-border-subtle bg-surface-muted/70 pl-8 pr-2.5 text-xs text-text-primary placeholder:text-text-muted focus:border-brand focus:outline-none"
                />
              </div>
              <CommandBarFilterGroup>
                <CommandBarButton
                  variant="filter"
                  icon={<Pin className="h-3.5 w-3.5" />}
                  active={filterPinnedOnly}
                  onClick={() => {
                    setFilterPinnedOnly((prev) => !prev);
                    setSelectedNoteId(null);
                  }}
                >
                  {t(K.notes.pinnedOnly)}
                </CommandBarButton>
              </CommandBarFilterGroup>
              <span className="hidden font-mono text-[11px] tabular-nums text-text-muted sm:inline">
                {t(K.notes.pagesCount, { n: filteredNotes.length })}
              </span>
            </div>
          }
        >
          <CommandBarButton
            primary
            icon={<Plus className="h-3.5 w-3.5" />}
            onClick={handleCreatePage}
          >
            {t(K.notes.newPage)}
          </CommandBarButton>
          <CommandBarDivider />
          <CommandBarButton
            icon={
              sidebarOpen ? (
                <PanelLeftClose className="h-3.5 w-3.5" />
              ) : (
                <PanelLeftOpen className="h-3.5 w-3.5" />
              )
            }
            onClick={() => setSidebarOpen((prev) => !prev)}
            title={sidebarOpen ? t(K.notes.hideSidebar) : t(K.notes.showSidebar)}
          >
            {sidebarOpen ? t(K.notes.hideSidebar) : t(K.notes.showSidebar)}
          </CommandBarButton>
          {hasFamilyNotes && (
            <>
              <CommandBarDivider />
              <CommandBarButton
                icon={<Users className="h-3.5 w-3.5" />}
                item={{
                  key: "family-notes",
                  label: t(K.notes.familyNotes),
                  href: "/planning-sharing/family/notes",
                }}
              />
            </>
          )}
        </CommandBar>
      </div>

      {/* Main split canvas: Page Index (Left) | Editorial Canvas (Right) */}
      <ResizableSplitPane
        storageKey="vaulty-notes-split"
        defaultWidthLg={25}
        defaultWidthMd={35}
        minPanePercent={20}
        leftVisible={sidebarOpen}
        mobileActivePane={mobileView === "editor" ? "right" : "left"}
        ariaLabel="Resize notes list and editor"
        className="h-[calc(100vh-225px)] min-h-[600px]"
        leftClassName="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-xs"
        left={
          <div className="flex h-full flex-col overflow-hidden">
            {/* Flat Pages List */}
            <div className="flex-1 overflow-y-auto divide-y divide-border-subtle/50">
              {filteredNotes.length === 0 ? (
                <div className="p-6 text-center text-xs text-text-muted">
                  <StickyNote className="h-8 w-8 mx-auto text-text-muted/50 mb-2" />
                  <p className="font-semibold text-text-secondary">{t(K.notes.noPagesTitle)}</p>
                  <p className="mt-1">{t(K.notes.noPagesDesc)}</p>
                </div>
              ) : (
                filteredNotes.map((note) => {
                  const isSelected = note.id === selectedNoteId;
                  const noteColor = note.color || null;
                  const borderLeftStyle = noteColor
                    ? { borderLeftColor: noteColor, borderLeftWidth: "4px" }
                    : {};

                  return (
                    <div
                      key={note.id}
                      onClick={() => {
                        flushPendingSave();
                        setSelectedNoteId(note.id);
                        setMobileView("editor");
                      }}
                      style={borderLeftStyle}
                      className={cn(
                        "group p-3 cursor-pointer transition-colors relative text-left",
                        isSelected
                          ? "bg-brand/10 border-l-4 border-l-brand"
                          : "hover:bg-surface-muted/70",
                      )}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <h4
                          className={cn(
                            "text-xs font-semibold truncate flex-1",
                            isSelected ? "text-brand" : "text-text-primary",
                          )}
                        >
                          {note.title || t(K.notes.untitledPage)}
                        </h4>
                        {note.isPinned && (
                          <Pin className="h-3 w-3 text-amber-500 fill-amber-500 shrink-0 ml-1" />
                        )}
                      </div>

                      <div className="mt-1 flex items-center justify-between text-[11px] text-text-muted">
                        <span>{formatShortDate(note.updatedAt)}</span>
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => handleTogglePin(note.id, note.isPinned, e)}
                            className="p-1 hover:text-amber-500 transition-colors"
                            title={note.isPinned ? t(K.notes.unpin) : t(K.notes.pin)}
                          >
                            <Pin className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeletePage(note.id, e)}
                            className="p-1 hover:text-danger transition-colors"
                            title={t(K.notes.delete)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        }
        rightClassName="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-xs"
        right={
          <>
            {activeNote ? (
              <>
                {/* Page Header Bar (Title, timestamp, save status, pin, color, back) */}
                <div className="p-4 sm:px-6 border-b border-border-subtle bg-surface/80">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 md:hidden">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setMobileView("list")}
                        className="px-2"
                      >
                        <ArrowLeft className="h-4 w-4 mr-1" /> {t(K.notes.back)}
                      </Button>
                    </div>

                    <div className="flex-1 min-w-0">
                      <input
                        type="text"
                        value={draftTitle}
                        onChange={handleTitleChange}
                        placeholder={t(K.notes.pageTitlePlaceholder)}
                        className="w-full text-xl sm:text-2xl font-bold tracking-tight text-text-primary bg-transparent border-none outline-none focus:ring-0 placeholder:text-text-muted/60"
                      />
                      <div className="flex items-center gap-2 text-xs text-text-muted mt-0.5">
                        <Calendar className="h-3 w-3" />
                        <span>{formatNoteDate(activeNote.updatedAt)}</span>
                      </div>
                    </div>

                    {/* Actions & Saving state */}
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] text-text-muted font-medium">
                        {savingStatus === "saving" ? (
                          <span className="flex items-center gap-1 text-brand">
                            <Loader2 className="h-3 w-3 animate-spin" /> {t(K.notes.saving)}
                          </span>
                        ) : savingStatus === "saved" ? (
                          <span className="flex items-center gap-1 text-success">
                            <Check className="h-3 w-3" /> {t(K.notes.saved)}
                          </span>
                        ) : (
                          <span className="text-amber-500">{t(K.notes.unsaved)}</span>
                        )}
                      </span>

                      {/* Color picker button */}
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setColorPickerOpen((prev) => !prev)}
                          className="p-1.5 rounded-lg border border-border-subtle text-text-muted hover:text-text-primary hover:bg-surface-muted transition-colors"
                          title={t(K.notes.colorAccent)}
                        >
                          <Palette className="h-4 w-4" />
                        </button>

                        {colorPickerOpen && (
                          <div className="absolute right-0 top-8 z-20 flex gap-1 rounded-lg border border-border-subtle bg-surface p-1.5 shadow-lg">
                            {NOTE_COLORS.map((c) => (
                              <button
                                key={c.key}
                                type="button"
                                onClick={() => handleColorChange(c.value)}
                                className={cn(
                                  "h-5 w-5 rounded-full border border-border-subtle transition-colors",
                                  c.bgClass,
                                  draftColor === c.value && "ring-2 ring-brand",
                                )}
                                title={t(NOTE_COLOR_LABEL_KEYS[c.key])}
                              />
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleTogglePin(activeNote.id, draftIsPinned)}
                        className={cn(
                          "p-1.5 rounded-lg border border-border-subtle transition-colors",
                          draftIsPinned
                            ? "bg-amber-500/10 text-amber-500 border-amber-500/30"
                            : "text-text-muted hover:text-text-primary hover:bg-surface-muted",
                        )}
                        title={draftIsPinned ? t(K.notes.unpinPage) : t(K.notes.pinPage)}
                      >
                        <Pin className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeletePage(activeNote.id)}
                        className="p-1.5 rounded-lg border border-border-subtle text-text-muted hover:text-danger hover:bg-danger-subtle transition-colors"
                        title={t(K.notes.deletePage)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Markdown-backed note editor: rich text / markdown source / preview */}
                <NoteEditor content={draftContent} onChange={handleContentChange} />
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-text-muted">
                <StickyNote className="h-12 w-12 text-brand/30 mb-3" />
                <h3 className="text-base font-semibold text-text-primary">
                  {t(K.notes.emptyTitle)}
                </h3>
                <p className="text-xs text-text-muted max-w-sm mt-1">{t(K.notes.emptyDesc)}</p>
                <Button onClick={handleCreatePage} className="mt-4" size="sm">
                  <Plus className="h-4 w-4 mr-1" />
                  {t(K.notes.createFirstPage)}
                </Button>
              </div>
            )}
          </>
        }
      />
    </div>
  );
}
