"use client";

import { FileText, Loader2, Search, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  type FolderTreeItem,
  FolderTreeSidebar,
} from "@/components/my-vault/folders/FolderTreeSidebar";
import { Blade } from "@/components/ui/Blade";
import { Button } from "@/components/ui/Button";
import { K, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import type { LinkedDocumentDTO } from "@/types";

interface FolderRecord extends FolderTreeItem {
  parentId?: string | null;
}

interface DocumentPickerBladeProps {
  open: boolean;
  onClose: () => void;
  value: string | null;
  selectedDocument?: LinkedDocumentDTO | null;
  onChange: (documentId: string | null, doc?: LinkedDocumentDTO | null) => void;
  excludeDocumentIds?: string[];
}

export function DocumentPickerBlade({
  open,
  onClose,
  value,
  selectedDocument = null,
  onChange,
  excludeDocumentIds = [],
}: DocumentPickerBladeProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [folders, setFolders] = useState<FolderRecord[]>([]);
  const [foldersLoaded, setFoldersLoaded] = useState(false);
  const [docs, setDocs] = useState<LinkedDocumentDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const excludeKey = excludeDocumentIds.join(",");

  useEffect(() => {
    if (!open || foldersLoaded) return;
    let active = true;
    fetch("/api/folders")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.folders)) {
          setFolders(
            (data.folders as Array<{ id: string; name: string; parentId?: string | null }>).map(
              (f) => ({ id: f.id, name: f.name, parentId: f.parentId ?? null }),
            ),
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setFoldersLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [open, foldersLoaded]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const excluded = new Set(excludeKey ? excludeKey.split(",") : []);
    const timer = setTimeout(async () => {
      if (!active) return;
      setLoading(true);
      try {
        const params = new URLSearchParams({ limit: "50", scope: "all", sort: "name" });
        if (query.trim()) params.set("q", query.trim());
        if (activeFolderId) params.set("folderId", activeFolderId);
        const res = await fetch(`/api/documents?${params.toString()}`);
        if (res.ok && active) {
          const data = await res.json();
          const list = Array.isArray(data.documents) ? (data.documents as LinkedDocumentDTO[]) : [];
          setDocs(list.filter((d) => !excluded.has(d.id)));
        }
      } catch {
        // Non-fatal picker search error
      } finally {
        if (active) setLoading(false);
      }
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, query, activeFolderId, excludeKey]);

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      setQuery("");
      setActiveFolderId(null);
      searchRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [open]);

  const selectedDoc = selectedDocument && selectedDocument.id === value ? selectedDocument : null;

  const pick = useCallback(
    (doc: LinkedDocumentDTO) => {
      onChange(doc.id, doc);
      onClose();
    },
    [onChange, onClose],
  );

  const clearSelection = useCallback(() => {
    onChange(null, null);
    onClose();
  }, [onChange, onClose]);

  return (
    <Blade
      open={open}
      onClose={onClose}
      title={t(K.common.linkDocumentTitle)}
      description={t(K.common.linkDocumentDesc)}
      size="xl"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          {value ? (
            <Button variant="ghost" size="sm" onClick={clearSelection}>
              <X className="h-3.5 w-3.5" />
              {t(K.common.pickerRemoveAria)}
            </Button>
          ) : (
            <span />
          )}
          <Button variant="secondary" onClick={onClose}>
            {t(K.common.close)}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
          <input
            ref={searchRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveFolderId(null);
            }}
            placeholder={t(K.common.pickerSearchPlaceholder)}
            className="input h-9 w-full pl-8 pr-3 text-sm"
          />
          {loading && (
            <Loader2 className="absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-brand" />
          )}
        </div>

        <div className="flex gap-3">
          {folders.length > 0 && (
            <div className="hidden shrink-0 md:block">
              <FolderTreeSidebar
                folders={folders}
                activeFolderId={activeFolderId}
                onSelectFolder={(id) => setActiveFolderId(id || null)}
                allDocumentsLabel={t(K.documents.library.allFolders)}
              />
            </div>
          )}

          <div className="min-w-0 flex-1">
            {docs.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle py-12 text-center">
                <FileText className="mb-2 h-8 w-8 text-text-muted" />
                <p className="text-xs text-text-muted">
                  {loading ? t(K.common.pickerLoading) : t(K.common.pickerEmpty)}
                </p>
              </div>
            ) : (
              <ul className="max-h-[50vh] space-y-1 overflow-y-auto rounded-xl border border-border-subtle bg-surface-muted/30 p-1.5">
                {docs.map((doc) => {
                  const isSelected = doc.id === value;
                  const folderName =
                    doc.folder?.name ?? folders.find((f) => f.id === doc.folder?.id)?.name ?? null;
                  return (
                    <li key={doc.id}>
                      <button
                        type="button"
                        onClick={() => pick(doc)}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs transition-colors hover:bg-surface-muted",
                          isSelected && "bg-brand-subtle/60",
                        )}
                      >
                        <FileText
                          className={cn(
                            "h-4 w-4 shrink-0",
                            isSelected ? "text-brand" : "text-text-muted",
                          )}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-text-primary">
                            {doc.name}
                          </span>
                          {folderName && (
                            <span className="block truncate text-[10px] text-text-muted">
                              {folderName}
                            </span>
                          )}
                        </span>
                        {isSelected && (
                          <span className="text-[10px] font-semibold text-brand">✓</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {selectedDoc && (
              <p className="mt-2 truncate text-[11px] text-text-muted">
                {t(K.common.pickerInFolder, { folder: selectedDoc.folder?.name ?? "" })}
              </p>
            )}
          </div>
        </div>
      </div>
    </Blade>
  );
}
