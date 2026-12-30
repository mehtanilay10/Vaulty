"use client";

import { AlertTriangle, Check, RefreshCw, Sparkles, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useDemo } from "@/components/demo/DemoContext";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Blade } from "@/components/ui/Blade";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FolderTreeSelect } from "@/components/ui/FolderTreeSelect";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { MultiSelectPills } from "@/components/ui/MultiSelectPills";
import { K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import type { DocumentWithRelations } from "@/types";

const DOCUMENT_TAG_KEYS = [
  "identity",
  "finance",
  "taxes",
  "medical",
  "insurance",
  "legal",
  "receipt",
  "personal",
] as const;

export function DocumentPropertiesModal({
  isOpen,
  onClose,
  document,
  folders,
  isOwner,
  onDocumentUpdated,
}: {
  isOpen: boolean;
  onClose: () => void;
  document: DocumentWithRelations | null;
  folders: { id: string; name: string; parentId?: string | null }[];
  isOwner: boolean;
  onDocumentUpdated?: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const demo = useDemo();
  const [docName, setDocName] = useState(document?.name || "");
  const [targetFolderId, setTargetFolderId] = useState(document?.folderId || "");
  const [expiryDate, setExpiryDate] = useState(
    document?.expiryDate ? new Date(document.expiryDate).toISOString().slice(0, 10) : "",
  );
  const [tags, setTags] = useState<string[]>(document?.tags.map((t) => t.tag.name) || []);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isAiRetrying, setIsAiRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const storageLabel = "Google Drive";

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (document) {
      setDocName(document.name);
      setTargetFolderId(document.folderId || "");
      setTags((document.tags || []).map((t) => t.tag?.name).filter(Boolean) as string[]);
      setExpiryDate(() => {
        if (!document.expiryDate) return "";
        try {
          const d = new Date(document.expiryDate);
          return isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
        } catch {
          return "";
        }
      });
    }
  }, [document]);
  /* eslint-enable react-hooks/set-state-in-effect */

  if (!document) {
    return null;
  }

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    try {
      const tagsArray = tags.map((t) => t.trim().toLowerCase()).filter((t) => t.length > 0);

      const res = await fetch(`/api/documents/${document.id}`, {
        method: "PATCH",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          name: docName.trim(),
          folderId: targetFolderId,
          tags: tagsArray,
          expiryDate: expiryDate || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t(K.documents.properties.updateFailed));

      setSuccessMsg(t(K.documents.properties.updated));
      if (onDocumentUpdated) onDocumentUpdated();
      setTimeout(() => {
        onClose();
      }, 600);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t(K.documents.properties.updateFailedFallback);
      setError(message);
    }
  };

  const handleRetryAi = async () => {
    setIsAiRetrying(true);
    setError(null);
    try {
      const res = await fetch(`/api/documents/${document.id}/ai`, {
        method: "POST",
        headers: csrfHeaders(),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t(K.documents.properties.aiStartFailed));

      setSuccessMsg(t(K.documents.properties.aiRetrying));
      if (onDocumentUpdated) onDocumentUpdated();
    } catch (err) {
      const message = err instanceof Error ? err.message : t(K.documents.properties.aiRetryFailed);
      setError(message);
    } finally {
      setIsAiRetrying(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/documents/${document.id}`, {
        method: "DELETE",
        headers: csrfHeaders(),
      });

      if (!res.ok) throw new Error(t(K.documents.properties.deleteFailed));

      onClose();
      if (document.folderId) {
        if (demo.isDemo) {
          demo.navigate(`/my-vault/folders/${document.folderId}`);
        } else {
          router.push(`/my-vault/folders/${document.folderId}`);
        }
      } else {
        if (demo.isDemo) {
          demo.navigate("/my-vault/documents");
        } else {
          router.push("/my-vault/documents");
        }
      }
      if (!demo.isDemo) router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : t(K.documents.properties.deleteFailed);
      setError(message);
      setIsDeleting(false);
    }
  };

  return (
    <Blade
      open={isOpen}
      onClose={onClose}
      title={document?.name || t(K.documents.properties.titleFallback)}
      description={t(K.documents.properties.description)}
      size="lg"
      footer={
        isOwner ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              <X className="w-4 h-4" />
              {t(K.common.close)}
            </Button>
            <Button onClick={handleUpdate}>
              <Check className="w-4 h-4" />
              {t(K.common.saveChanges)}
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={onClose}>
            <X className="w-4 h-4" />
            {t(K.common.close)}
          </Button>
        )
      }
    >
      <div className="space-y-5">
        {error && (
          <Alert variant="danger">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </Alert>
        )}

        {successMsg && (
          <Alert variant="success">
            <Check className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </Alert>
        )}

        {!isOwner ? (
          <Card>
            <p className="text-xs text-text-secondary">
              {t(K.documents.properties.sharedViewNotice)}
            </p>
          </Card>
        ) : (
          <form onSubmit={handleUpdate} className="space-y-4">
            <div>
              <Label>{t(K.documents.properties.docName)}</Label>
              <Input value={docName} onChange={(e) => setDocName(e.target.value)} />
            </div>

            <div>
              <Label>{t(K.documents.properties.folderLocation)}</Label>
              <FolderTreeSelect
                folders={folders}
                value={targetFolderId}
                onChange={setTargetFolderId}
                placeholder={t(K.documents.properties.folderPlaceholder)}
              />
            </div>

            <div>
              <Label>{t(K.documents.properties.expiryLabel)}</Label>
              <Input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
              />
              <p className="mt-1 text-[11px] text-text-muted">
                {t(K.documents.properties.expiryHint)}
              </p>
            </div>

            <div>
              <Label className="mb-1.5 block">{t(K.documents.properties.tags)}</Label>
              <MultiSelectPills
                options={DOCUMENT_TAG_KEYS.map((key) => ({
                  value: key,
                  label: t(`documents.properties.tagSuggestions.${key}`),
                }))}
                value={tags}
                onChange={(vals) => setTags(vals as string[])}
                allowCustom
                placeholder={t(K.documents.properties.tagsPlaceholder)}
              />
              <p className="mt-1 text-[11px] text-text-muted">
                {t(K.documents.properties.tagsHint)}
              </p>
            </div>
          </form>
        )}

        {isOwner && (
          <Card>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-brand font-medium text-xs">
                <Sparkles className="w-4 h-4" strokeWidth={1.5} />
                <span>{t(K.documents.properties.aiProcessing)}</span>
              </div>
              <Badge variant="info" className="text-[10px]">
                {document.aiProcessing?.status || "NOT_REQUESTED"}
              </Badge>
            </div>

            <p className="text-[11px] text-text-muted mb-3">{t(K.documents.properties.aiDesc)}</p>

            <Button onClick={handleRetryAi} disabled={isAiRetrying} className="w-full">
              <RefreshCw className={`w-3.5 h-3.5 ${isAiRetrying ? "animate-spin" : ""}`} />
              <span>
                {document.aiProcessing?.status === "FAILED"
                  ? t(K.documents.properties.retryAi)
                  : document.aiProcessing?.status
                    ? t(K.documents.properties.rerunAi)
                    : t(K.documents.properties.enableAi)}
              </span>
            </Button>
          </Card>
        )}

        {isOwner && (
          <div className="pt-4 border-t border-border-subtle">
            {!confirmDelete ? (
              <Button variant="danger" onClick={() => setConfirmDelete(true)} className="w-full">
                <Trash2 className="w-4 h-4" />
                {t(K.documents.properties.deleteDoc)}
              </Button>
            ) : (
              <Card className="bg-danger-subtle border-danger/20">
                <div className="flex items-center gap-2 text-danger font-semibold text-xs mb-2">
                  <AlertTriangle className="w-4 h-4" />
                  <span>{t(K.documents.properties.confirmDeleteTitle)}</span>
                </div>
                <p className="text-[11px] text-text-secondary leading-relaxed mb-3">
                  {t(K.documents.properties.confirmDeleteDesc, {
                    name: document.name,
                    storage: storageLabel,
                  })}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1"
                  >
                    <X className="w-4 h-4" />
                    {t(K.common.cancel)}
                  </Button>
                  <Button
                    variant="danger"
                    onClick={handleDelete}
                    disabled={isDeleting}
                    className="flex-1"
                  >
                    {isDeleting ? (
                      t(K.documents.properties.deleting)
                    ) : (
                      <>
                        <Trash2 className="w-4 h-4" />
                        {t(K.documents.properties.permanentlyDelete)}
                      </>
                    )}
                  </Button>
                </div>
              </Card>
            )}
          </div>
        )}
      </div>
    </Blade>
  );
}
