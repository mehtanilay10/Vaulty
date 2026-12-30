"use client";

import { AlertCircle, FolderPlus, X } from "lucide-react";
import { useState } from "react";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Modal } from "@/components/ui/Modal";
import { K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";

export function CreateFolderModal({
  isOpen,
  onClose,
  parentId,
  onFolderCreated,
}: {
  isOpen: boolean;
  onClose: () => void;
  parentId?: string | null;
  onFolderCreated?: () => void;
}) {
  const { t } = useTranslation();
  const [folderName, setFolderName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderName.trim()) {
      setError(t(K.folders.errEmptyName));
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/folders", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          name: folderName.trim(),
          parentId: parentId || null,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || t(K.folders.errCreateFailed));
      }

      setFolderName("");
      onClose();
      if (onFolderCreated) onFolderCreated();
    } catch (err) {
      const message = err instanceof Error ? err.message : t(K.folders.errCreateFailed);
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title={t(K.folders.createTitle)}
      description={t(K.folders.createDesc)}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            <X className="w-4 h-4" />
            {t(K.folders.cancel)}
          </Button>
          <Button onClick={handleSubmit} disabled={loading || !folderName.trim()}>
            {loading ? (
              t(K.folders.creating)
            ) : (
              <>
                <FolderPlus className="w-4 h-4" />
                {t(K.folders.createFolder)}
              </>
            )}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert variant="danger">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </Alert>
        )}

        <div>
          <Label className="mb-1.5 block">{t(K.folders.folderName)}</Label>
          <Input
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            placeholder={t(K.folders.folderNamePlaceholder)}
            autoFocus
            className="h-10"
          />
        </div>
      </form>
    </Modal>
  );
}
