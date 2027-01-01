"use client";

import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { K, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

export interface FolderTreeItem {
  id: string;
  name: string;
  parentId?: string | null;
}

interface TreeNode {
  id: string;
  name: string;
  parentId: string | null;
  children: TreeNode[];
}

export function FolderTreeSidebar({
  folders,
  activeFolderId,
  onSelectFolder,
  hrefForFolder,
  allDocumentsHref,
  allDocumentsLabel,
}: {
  folders: FolderTreeItem[];
  activeFolderId?: string | null;
  onSelectFolder?: (folderId: string) => void;
  hrefForFolder?: (folderId: string) => string;
  allDocumentsHref?: string;
  allDocumentsLabel?: string;
}) {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    const set = new Set<string>();
    if (activeFolderId) {
      const map = new Map(folders.map((f) => [f.id, f]));
      let curr = map.get(activeFolderId);
      while (curr?.parentId) {
        set.add(curr.parentId);
        curr = map.get(curr.parentId);
      }
      set.add(activeFolderId);
    }
    return set;
  });

  const [prevActiveId, setPrevActiveId] = useState(activeFolderId);
  if (activeFolderId !== prevActiveId) {
    setPrevActiveId(activeFolderId);
    if (activeFolderId) {
      const map = new Map(folders.map((f) => [f.id, f]));
      const next = new Set(expandedIds);
      let curr = map.get(activeFolderId);
      while (curr?.parentId) {
        next.add(curr.parentId);
        curr = map.get(curr.parentId);
      }
      next.add(activeFolderId);
      setExpandedIds(next);
    }
  }

  const rootNodes = useMemo(() => {
    const childrenMap = new Map<string | null, FolderTreeItem[]>();
    for (const f of folders) {
      const pId = f.parentId || null;
      const list = childrenMap.get(pId) ?? [];
      list.push(f);
      childrenMap.set(pId, list);
    }
    for (const list of childrenMap.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
    }

    const build = (parentId: string | null): TreeNode[] =>
      (childrenMap.get(parentId) ?? []).map((item) => ({
        id: item.id,
        name: item.name,
        parentId: item.parentId ?? null,
        children: build(item.id),
      }));

    return build(null);
  }, [folders]);

  const toggleExpand = (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (collapsed) {
    return (
      <aside className="hidden shrink-0 lg:block">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title={t(K.nav.folders)}
          aria-label={t(K.nav.folders)}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-border-subtle bg-surface text-text-muted transition-colors hover:border-border hover:text-text-primary"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>
      </aside>
    );
  }

  const renderNode = (node: TreeNode, depth = 0) => {
    const hasChildren = node.children.length > 0;
    const isExpanded = expandedIds.has(node.id);
    const isActive = activeFolderId === node.id;

    const inner = (
      <div
        className={cn(
          "group flex items-center gap-1.5 rounded-lg py-1.5 pr-2 text-xs transition-colors",
          isActive
            ? "bg-brand-subtle font-semibold text-brand"
            : "text-text-secondary hover:bg-surface-muted hover:text-text-primary",
        )}
        style={{ paddingLeft: `${8 + depth * 14}px` }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={(e) => toggleExpand(node.id, e)}
            aria-label={isExpanded ? "Collapse folder" : "Expand folder"}
            className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-text-muted hover:text-text-primary"
          >
            {isExpanded ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronRight className="h-3 w-3" />
            )}
          </button>
        ) : (
          <span className="w-4 shrink-0" aria-hidden="true" />
        )}
        {isActive || isExpanded ? (
          <FolderOpen
            className={cn("h-3.5 w-3.5 shrink-0", isActive ? "text-brand" : "text-text-muted")}
          />
        ) : (
          <Folder className="h-3.5 w-3.5 shrink-0 text-text-muted" />
        )}
        <span className="truncate flex-1">{node.name}</span>
      </div>
    );

    return (
      <div key={node.id}>
        {hrefForFolder ? (
          <Link href={hrefForFolder(node.id)} aria-current={isActive ? "page" : undefined}>
            {inner}
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => onSelectFolder?.(node.id)}
            className="w-full text-left"
          >
            {inner}
          </button>
        )}
        {hasChildren && isExpanded && (
          <div className="space-y-0.5">
            {node.children.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside className="hidden w-60 shrink-0 lg:block">
      <div className="sticky top-20 rounded-xl border border-border-subtle bg-surface p-3">
        <div className="mb-2 flex items-center justify-between gap-2 px-1">
          <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
            {t(K.nav.folders)}
          </span>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="Collapse folder tree"
            aria-label="Collapse folder tree"
            className="flex h-6 w-6 items-center justify-center rounded text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
          >
            <PanelLeftClose className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="max-h-[calc(100vh-11rem)] space-y-0.5 overflow-y-auto pr-0.5">
          {(onSelectFolder || allDocumentsHref) &&
            (allDocumentsHref ? (
              <Link
                href={allDocumentsHref}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors",
                  !activeFolderId
                    ? "bg-brand-subtle font-semibold text-brand"
                    : "text-text-secondary hover:bg-surface-muted hover:text-text-primary",
                )}
              >
                <Layers className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {allDocumentsLabel || t(K.documents.library.allFolders)}
                </span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => onSelectFolder?.("")}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors",
                  !activeFolderId
                    ? "bg-brand-subtle font-semibold text-brand"
                    : "text-text-secondary hover:bg-surface-muted hover:text-text-primary",
                )}
              >
                <Layers className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {allDocumentsLabel || t(K.documents.library.allFolders)}
                </span>
              </button>
            ))}

          {rootNodes.length === 0 ? (
            <p className="px-2 py-3 text-xs text-text-muted">{t(K.common.noFolders)}</p>
          ) : (
            rootNodes.map((node) => renderNode(node, 0))
          )}
        </div>
      </div>
    </aside>
  );
}
