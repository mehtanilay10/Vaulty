"use client";

import { AlertTriangle, Check, Folder, Search, Trash2, UserPlus, Users, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useDemo } from "@/components/demo/DemoContext";
import { Blade } from "@/components/ui/Blade";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import type { FolderWithCounts, User } from "@/types";

export function FolderPropertiesModal({
  isOpen,
  onClose,
  folder,
  isOwner,
  onFolderUpdated,
}: {
  isOpen: boolean;
  onClose: () => void;
  folder: FolderWithCounts;
  isOwner: boolean;
  onFolderUpdated?: () => void;
}) {
  const { t, formatDate } = useTranslation();
  const router = useRouter();
  const demo = useDemo();
  const [activeTab, setActiveTab] = useState<"general" | "sharing">("general");
  const [folderName, setFolderName] = useState(folder?.name || "");
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [userQuery, setUserQuery] = useState("");
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [shares, setShares] = useState(folder?.shares || []);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [prevFolder, setPrevFolder] = useState(folder);
  if (folder !== prevFolder) {
    setPrevFolder(folder);
    if (folder) {
      setFolderName(folder.name);
      setShares(folder.shares || []);
    }
  }

  const [prevQueryReady, setPrevQueryReady] = useState(() => userQuery.trim().length >= 2);
  const queryReady = userQuery.trim().length >= 2;
  if (queryReady !== prevQueryReady) {
    setPrevQueryReady(queryReady);
    if (!queryReady) {
      setSearchResults([]);
    }
  }

  useEffect(() => {
    const trimmed = userQuery.trim();
    if (trimmed.length < 2) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/users/search?q=${encodeURIComponent(trimmed)}`);
        if (res.ok && active) {
          const data = await res.json();
          setSearchResults(data.users || []);
        }
      } catch (err) {
        console.error(err);
      }
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [userQuery]);

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderName.trim()) return;

    try {
      const res = await fetch(`/api/folders/${folder.id}`, {
        method: "PATCH",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ name: folderName.trim() }),
      });

      if (!res.ok) throw new Error(t(K.folders.properties.renameFailed));

      setSuccessMsg(t(K.folders.properties.renamed));
      if (onFolderUpdated) onFolderUpdated();
    } catch (err) {
      const message = err instanceof Error ? err.message : t(K.folders.properties.renameFallback);
      setError(message);
    }
  };

  const handleDeleteFolder = async () => {
    setIsDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/folders/${folder.id}`, {
        method: "DELETE",
        headers: csrfHeaders(),
      });

      if (!res.ok) throw new Error(t(K.folders.properties.deleteFailed));

      onClose();
      if (demo.isDemo) {
        demo.navigate("/my-vault/folders");
      } else {
        router.push("/my-vault/folders");
        router.refresh();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : t(K.folders.properties.deleteFailed);
      setError(message);
      setIsDeleting(false);
    }
  };

  const handleShareWithUser = async (userId: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/folders/${folder.id}/shares`, {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ sharedWithUserId: userId }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t(K.folders.properties.shareFailed));

      setUserQuery("");
      setSearchResults([]);
      setSuccessMsg(t(K.folders.properties.shared));
      if (onFolderUpdated) onFolderUpdated();
    } catch (err) {
      const message = err instanceof Error ? err.message : t(K.folders.properties.shareFallback);
      setError(message);
    }
  };

  const handleRevokeShare = async (userId: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/folders/${folder.id}/shares?userId=${userId}`, {
        method: "DELETE",
        headers: csrfHeaders(),
      });

      if (!res.ok) throw new Error(t(K.folders.properties.revokeFailed));

      setSuccessMsg(t(K.folders.properties.revoked));
      if (onFolderUpdated) onFolderUpdated();
    } catch (err) {
      const message = err instanceof Error ? err.message : t(K.folders.properties.revokeFallback);
      setError(message);
    }
  };

  if (!isOpen || !folder) return null;

  return (
    <Blade
      open={isOpen}
      onClose={onClose}
      title={folder.name}
      description={t(K.folders.properties.desc)}
      icon={<Folder className="h-4 w-4" />}
      size="lg"
      subheader={
        <div className="flex bg-surface-muted px-6">
          <button
            onClick={() => setActiveTab("general")}
            className={`py-3 px-4 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === "general"
                ? "border-brand text-brand"
                : "border-transparent text-text-muted hover:text-text-primary"
            }`}
          >
            {t(K.folders.properties.tabGeneral)}
          </button>
          <button
            onClick={() => setActiveTab("sharing")}
            className={`py-3 px-4 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === "sharing"
                ? "border-brand text-brand"
                : "border-transparent text-text-muted hover:text-text-primary"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>{t(K.folders.properties.tabSharing, { n: shares.length })}</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {error && (
          <div className="p-3 rounded-xl bg-danger-subtle border border-danger/20 text-danger text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-xl bg-success-subtle border border-success/20 text-success text-xs flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {activeTab === "general" && (
          <div className="space-y-6">
            <form onSubmit={handleRename} className="space-y-3">
              <Label htmlFor="folder-properties-name" className="mb-0 text-xs">
                {t(K.folders.properties.folderName)}
              </Label>
              <div className="flex gap-2">
                <Input
                  id="folder-properties-name"
                  type="text"
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  disabled={!isOwner}
                  className="flex-1"
                />
                {isOwner && (
                  <Button type="submit" variant="primary" size="md">
                    {t(K.folders.properties.save)}
                  </Button>
                )}
              </div>
            </form>

            <div className="p-4 rounded-2xl bg-surface-muted border border-border-subtle text-xs text-text-secondary space-y-2">
              <div className="flex justify-between">
                <span>{t(K.folders.properties.owner)}</span>
                <span className="text-text-primary font-medium">
                  {folder.owner?.name || folder.owner?.email || t(K.folders.properties.you)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>{t(K.folders.properties.created)}</span>
                <span className="text-text-primary">{formatDate(folder.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span>{t(K.folders.properties.yourPermission)}</span>
                <span className="text-brand font-semibold uppercase">
                  {isOwner
                    ? t(K.folders.properties.permOwner)
                    : t(K.folders.properties.permReadOnly)}
                </span>
              </div>
            </div>

            {isOwner && (
              <div className="pt-4 border-t border-border-subtle">
                {!confirmDelete ? (
                  <button
                    onClick={() => setConfirmDelete(true)}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-danger-subtle hover:bg-danger-subtle border border-danger/20 text-danger font-medium text-xs transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>{t(K.folders.properties.deleteFolderBtn)}</span>
                  </button>
                ) : (
                  <div className="p-4 rounded-2xl bg-danger-subtle border border-danger/20 space-y-3">
                    <div className="flex items-center gap-2 text-danger font-semibold text-xs">
                      <AlertTriangle className="w-4 h-4" />
                      <span>{t(K.folders.properties.confirmDeleteTitle)}</span>
                    </div>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      {t(K.folders.properties.confirmDeleteDesc, { name: folder.name })}
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setConfirmDelete(false)}
                        className="flex-1"
                      >
                        <X className="w-3.5 h-3.5" />
                        {t(K.folders.properties.cancel)}
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={handleDeleteFolder}
                        disabled={isDeleting}
                        className="flex-1"
                      >
                        {isDeleting ? (
                          t(K.folders.properties.deleting)
                        ) : (
                          <>
                            <Trash2 className="w-3.5 h-3.5" />
                            {t(K.folders.properties.permanentlyDelete)}
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === "sharing" && (
          <div className="space-y-6">
            {!isOwner ? (
              <div className="p-4 rounded-2xl bg-surface-muted border border-border-subtle text-xs text-text-secondary space-y-1">
                <p className="font-semibold text-text-primary">
                  {t(K.folders.properties.sharedNoticeTitle)}
                </p>
                <p>{t(K.folders.properties.sharedNoticeDesc)}</p>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="folder-properties-share-search" className="mb-0 text-xs">
                    {t(K.folders.properties.shareWithUser)}
                  </Label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-text-muted absolute left-3 top-2.5 pointer-events-none" />
                    <Input
                      id="folder-properties-share-search"
                      type="text"
                      value={userQuery}
                      onChange={(e) => setUserQuery(e.target.value)}
                      placeholder={t(K.folders.properties.searchPlaceholder)}
                      className="pl-9"
                    />
                  </div>

                  {searchResults.length > 0 && (
                    <div className="bg-surface border border-border-subtle rounded-2xl p-2 space-y-1 shadow-xl max-h-48 overflow-y-auto">
                      {searchResults.map((u) => (
                        <div
                          key={u.id}
                          className="flex items-center justify-between p-2 rounded-xl hover:bg-surface-muted transition-colors"
                        >
                          <div className="flex items-center gap-2.5 truncate">
                            <UserAvatar src={u.image} name={u.name} email={u.email} size="sm" />
                            <div className="truncate text-xs">
                              <p className="font-semibold text-text-primary truncate">
                                {u.name || t(K.folders.properties.userFallback)}
                              </p>
                              <p className="text-text-muted truncate">{u.email}</p>
                            </div>
                          </div>

                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() => handleShareWithUser(u.id)}
                            className="shrink-0"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>{t(K.folders.properties.share)}</span>
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-semibold text-text-secondary">
                    {t(K.folders.properties.usersWithAccess, { n: shares.length })}
                  </h3>

                  {shares.length === 0 ? (
                    <p className="text-xs text-text-muted italic">
                      {t(K.folders.properties.privateFolder)}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {shares.map((share) => (
                        <div
                          key={share.id}
                          className="flex items-center justify-between p-3 rounded-2xl bg-surface-muted border border-border-subtle text-xs"
                        >
                          <div className="flex items-center gap-3 truncate">
                            <UserAvatar
                              src={share.sharedWith?.image}
                              name={share.sharedWith?.name}
                              email={share.sharedWith?.email}
                              size="md"
                            />
                            <div className="truncate">
                              <p className="font-semibold text-text-primary truncate">
                                {share.sharedWith?.name || t(K.folders.properties.userFallback)}
                              </p>
                              <p className="text-text-muted truncate">{share.sharedWith?.email}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span className="px-2 py-0.5 rounded-md bg-surface text-brand text-[10px] font-medium uppercase border border-border-subtle">
                              {share.permission}
                            </span>
                            <button
                              onClick={() =>
                                share.sharedWith?.id && handleRevokeShare(share.sharedWith.id)
                              }
                              disabled={!share.sharedWith?.id}
                              className="text-danger hover:text-danger font-medium text-xs hover:underline cursor-pointer"
                            >
                              {t(K.folders.properties.revoke)}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </Blade>
  );
}
