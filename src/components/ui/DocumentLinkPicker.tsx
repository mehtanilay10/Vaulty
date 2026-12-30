"use client";

import { FileText, Loader2, Search, X } from "lucide-react";
import { useEffect, useState } from "react";

import { Input } from "@/components/ui/Input";
import { K, useTranslation } from "@/i18n";
import type { LinkedDocumentDTO } from "@/types";

interface DocumentLinkPickerProps {
  value: string | null;
  selectedDocument?: LinkedDocumentDTO | null;
  onChange: (documentId: string | null, doc?: LinkedDocumentDTO | null) => void;
  placeholder?: string;
  excludeDocumentIds?: string[];
}

export function DocumentLinkPicker({
  value,
  selectedDocument = null,
  onChange,
  placeholder,
  excludeDocumentIds = [],
}: DocumentLinkPickerProps) {
  const { t } = useTranslation();
  const resolvedPlaceholder = placeholder ?? t(K.common.pickerSearchPlaceholder);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [options, setOptions] = useState<LinkedDocumentDTO[]>([]);
  const [pickedDoc, setPickedDoc] = useState<LinkedDocumentDTO | null>(null);
  const excludeKey = excludeDocumentIds.join(",");

  useEffect(() => {
    if (!open) return;
    let active = true;
    const excluded = new Set(excludeKey ? excludeKey.split(",") : []);
    const timer = setTimeout(async () => {
      if (!active) return;
      setLoading(true);
      try {
        const params = new URLSearchParams({ limit: "15", scope: "all" });
        if (query.trim()) params.set("q", query.trim());
        const res = await fetch(`/api/documents?${params.toString()}`);
        if (res.ok && active) {
          const data = await res.json();
          const docs = Array.isArray(data.documents) ? (data.documents as LinkedDocumentDTO[]) : [];
          setOptions(docs.filter((d) => !excluded.has(d.id)));
        }
      } catch {
        // Non-fatal picker search error
      } finally {
        if (active) setLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, query, excludeKey]);

  const activeDoc =
    pickedDoc && pickedDoc.id === value
      ? pickedDoc
      : selectedDocument && selectedDocument.id === value
        ? selectedDocument
        : null;

  if (value && activeDoc) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="h-4 w-4 shrink-0 text-brand" />
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-text-primary">{activeDoc.name}</p>
            {activeDoc.folder?.name && (
              <p className="truncate text-[11px] text-text-muted">
                {t(K.common.pickerInFolder, { folder: activeDoc.folder.name })}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setPickedDoc(null);
            onChange(null, null);
          }}
          aria-label={t(K.common.pickerRemoveAria)}
          className="rounded p-1 text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
        <Input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={resolvedPlaceholder}
          className="pl-8 pr-8 text-xs"
        />
        {loading && (
          <Loader2 className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-brand" />
        )}
      </div>

      {open && (
        <div className="mt-1.5 max-h-48 overflow-y-auto rounded-lg border border-border bg-surface-elevated p-1 shadow-fluent-8">
          {options.length === 0 ? (
            <div className="px-3 py-3 text-center text-xs text-text-muted">
              {loading ? t(K.common.pickerLoading) : t(K.common.pickerEmpty)}
            </div>
          ) : (
            options.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => {
                  setPickedDoc(doc);
                  onChange(doc.id, doc);
                  setOpen(false);
                  setQuery("");
                }}
                className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors hover:bg-surface-muted"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <FileText className="h-3.5 w-3.5 shrink-0 text-brand" />
                  <span className="truncate font-medium text-text-primary">{doc.name}</span>
                </span>
                {doc.folder?.name && (
                  <span className="shrink-0 text-[10px] text-text-muted">{doc.folder.name}</span>
                )}
              </button>
            ))
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mt-1 w-full rounded-md border-t border-border-subtle px-2.5 py-1.5 text-center text-[11px] text-text-muted hover:bg-surface-muted"
          >
            {t(K.common.close)}
          </button>
        </div>
      )}
    </div>
  );
}
