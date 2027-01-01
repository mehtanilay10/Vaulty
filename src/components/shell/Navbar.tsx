"use client";

import {
  Bell,
  Building2,
  Camera,
  ChevronDown,
  Eye,
  EyeOff,
  Gem,
  Globe,
  Keyboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  StickyNote,
  Upload,
  User,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { useEffect, useState } from "react";

import { useDemo } from "@/components/demo/DemoContext";
import { VaultLogo } from "@/components/icons/VaultLogo";
import { KeyboardShortcutsModal } from "@/components/shell/KeyboardShortcutsModal";
import { NotificationsBell } from "@/components/shell/NotificationsBell";
import { Dropdown, DropdownItem } from "@/components/ui/Dropdown";
import { PWAInstallButton } from "@/components/ui/PWAInstallButton";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { useIsMac } from "@/hooks/useIsMac";
import { K, useTranslation } from "@/i18n";

import { ThemeToggle } from "./ThemeToggle";

export function Navbar({
  onOpenUpload,
  onOpenScan,
  isDriveConnected,
  sidebarCollapsed = false,
  onToggleSidebar,
}: {
  onOpenUpload?: () => void;
  onOpenScan?: () => void;
  isDriveConnected?: boolean;
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
}) {
  const { data: session } = useSession();
  const demo = useDemo();
  const { t } = useTranslation();
  const router = useRouter();
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [privacyMasked, setPrivacyMasked] = useState(false);
  const isMac = useIsMac();
  const SidebarToggleIcon = sidebarCollapsed ? PanelLeftOpen : PanelLeftClose;
  const activeUser = demo.isDemo && demo.demoUser ? demo.demoUser : session?.user;

  useEffect(() => {
    try {
      const saved = localStorage.getItem("vaulty-privacy-mask") === "true";
      if (saved) {
        document.documentElement.dataset.privacy = "masked";
        // eslint-disable-next-line react-hooks/set-state-in-effect -- sync persisted privacy mask after hydration
        setPrivacyMasked(true);
      }
    } catch {}
  }, []);

  const togglePrivacyMask = () => {
    setPrivacyMasked((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("vaulty-privacy-mask", String(next));
        if (next) {
          document.documentElement.dataset.privacy = "masked";
        } else {
          delete document.documentElement.dataset.privacy;
        }
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    const onOpenShortcuts = () => setShowShortcutsModal(true);
    const onTogglePrivacy = () => togglePrivacyMask();
    window.addEventListener("vaulty:open-shortcuts", onOpenShortcuts);
    window.addEventListener("vaulty:toggle-privacy-mask", onTogglePrivacy);
    return () => {
      window.removeEventListener("vaulty:open-shortcuts", onOpenShortcuts);
      window.removeEventListener("vaulty:toggle-privacy-mask", onTogglePrivacy);
    };
  }, []);

  return (
    <>
      <header className="command-bar fixed left-0 right-0 top-0 z-40 grid h-14 grid-cols-[auto_1fr_auto] items-center gap-2 px-3 sm:gap-4 sm:px-5">
        <div className="relative z-20 flex items-center gap-2">
          {onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-label={
                sidebarCollapsed
                  ? t(K.shell.userMenu.expandSidebar)
                  : t(K.shell.userMenu.collapseSidebar)
              }
              aria-pressed={sidebarCollapsed}
              title={
                sidebarCollapsed
                  ? t(K.shell.userMenu.expandSidebar)
                  : t(K.shell.userMenu.collapseSidebar)
              }
              className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary md:inline-flex"
            >
              <SidebarToggleIcon className="h-4 w-4" />
            </button>
          )}

          <Link
            href="/dashboard"
            onClick={
              demo.isDemo
                ? (e) => {
                    e.preventDefault();
                    demo.navigate("/dashboard");
                  }
                : undefined
            }
            className="group flex shrink-0 items-center gap-2.5"
          >
            <VaultLogo size={28} className="shrink-0 text-brand" />
            <span className="text-[15px] font-semibold leading-4 tracking-tight text-text-primary">
              Vaulty
            </span>
          </Link>
        </div>

        {/* Desktop Centered Search Trigger */}
        <div className="hidden min-w-0 justify-center sm:flex">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("vaulty:open-command-palette"))}
            aria-label={t(K.shell.userMenu.searchVault)}
            title={t(K.shell.userMenu.searchTitle)}
            className="group flex h-9 w-full max-w-md items-center justify-between rounded-lg border border-border bg-surface/90 px-3 text-left text-[13px] text-text-muted transition-colors hover:border-text-muted hover:bg-surface"
          >
            <span className="flex items-center gap-2 truncate">
              <Search
                strokeWidth={1.5}
                className="h-4 w-4 shrink-0 text-text-muted transition-colors group-hover:text-brand"
              />
              <span className="truncate">{t(K.nav.search)}</span>
            </span>
            <kbd className="hidden shrink-0 rounded border border-border-subtle bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-text-muted sm:inline-block">
              {isMac ? "⌘ K" : "Ctrl K"}
            </kbd>
          </button>
        </div>

        {/* Right Action Rail */}
        <div className="relative z-20 flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("vaulty:open-command-palette"))}
            aria-label={t(K.nav.search)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary sm:hidden"
          >
            <Search className="h-4 w-4" />
          </button>

          <div className="hidden sm:inline-flex">
            <ThemeToggle />
          </div>

          <button
            type="button"
            onClick={togglePrivacyMask}
            aria-pressed={privacyMasked}
            aria-label={
              privacyMasked
                ? t(K.shell.userMenu.showSensitiveAmounts)
                : t(K.shell.userMenu.maskSensitiveAmounts)
            }
            title={
              privacyMasked
                ? t(K.shell.userMenu.showSensitiveAmounts)
                : t(K.shell.userMenu.maskSensitiveAmounts)
            }
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
          >
            {privacyMasked ? (
              <EyeOff className="pointer-events-none h-4 w-4 text-brand" />
            ) : (
              <Eye className="pointer-events-none h-4 w-4" />
            )}
          </button>

          {onOpenUpload && (
            <div className="inline-flex items-center rounded-lg shadow-fluent-2">
              <button
                type="button"
                onClick={() => {
                  if (demo.isDemo) {
                    demo.navigate("/my-vault/documents");
                  } else {
                    router.push("/my-vault/documents");
                  }
                  onOpenUpload();
                }}
                disabled={!isDriveConnected}
                title={
                  isDriveConnected
                    ? t(K.shell.userMenu.uploadTitleConnected)
                    : t(K.shell.userMenu.uploadTitleDisconnected)
                }
                className="btn btn-primary h-8 rounded-r-none border-r border-white/20 px-2.5 text-xs flex items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                <span className="hidden xs:inline sm:inline">{t(K.shell.userMenu.upload)}</span>
              </button>
              <Dropdown
                align="right"
                trigger={
                  <button
                    type="button"
                    aria-label={t(K.shell.userMenu.moreCreationActions)}
                    title={t(K.shell.userMenu.quickActions)}
                    className="btn btn-primary h-8 rounded-l-none px-1.5 text-xs flex items-center justify-center hover:bg-brand-hover"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                }
              >
                <div className="w-64 py-1 sm:w-72">
                  <div className="px-2.5 py-1.5 text-xs font-medium text-text-muted">
                    {t(K.nav.documents)}
                  </div>
                  <DropdownItem
                    onClick={() => {
                      if (demo.isDemo) {
                        demo.navigate("/my-vault/documents");
                      } else {
                        router.push("/my-vault/documents");
                      }
                      onOpenUpload();
                    }}
                  >
                    <Upload strokeWidth={1.5} className="h-4 w-4 text-brand shrink-0" />
                    <div className="flex flex-col text-left">
                      <span className="font-medium text-text-primary">
                        {t(K.shell.userMenu.uploadDocument)}
                      </span>
                      <span className="text-xs text-text-muted">
                        {t(K.shell.userMenu.uploadDocumentHint)}
                      </span>
                    </div>
                  </DropdownItem>
                  {onOpenScan && (
                    <DropdownItem
                      onClick={() => {
                        onOpenScan();
                      }}
                    >
                      <Camera strokeWidth={1.5} className="h-4 w-4 text-brand shrink-0" />
                      <div className="flex flex-col text-left">
                        <span className="font-medium text-text-primary">
                          {t(K.shell.userMenu.scanDocument)}
                        </span>
                        <span className="text-xs text-text-muted">
                          {t(K.shell.userMenu.scanDocumentHint)}
                        </span>
                      </div>
                    </DropdownItem>
                  )}

                  <div className="my-1.5 border-t border-border-subtle" />

                  <div className="px-2.5 py-1 text-xs font-medium text-text-muted">
                    {t(K.nav.credentials)}
                  </div>
                  <DropdownItem href="/my-vault/credentials?tab=APP&action=new">
                    <Globe
                      strokeWidth={1.5}
                      className="h-4 w-4 text-purple-600 dark:text-purple-400 shrink-0"
                    />
                    <div className="flex flex-col text-left">
                      <span className="font-medium text-text-primary">
                        {t(K.shell.userMenu.addAppLogin)}
                      </span>
                      <span className="text-xs text-text-muted">
                        {t(K.shell.userMenu.addAppLoginHint)}
                      </span>
                    </div>
                  </DropdownItem>
                  <DropdownItem href="/my-vault/credentials?tab=BANK&action=new">
                    <Building2
                      strokeWidth={1.5}
                      className="h-4 w-4 text-purple-600 dark:text-purple-400 shrink-0"
                    />
                    <div className="flex flex-col text-left">
                      <span className="font-medium text-text-primary">
                        {t(K.shell.userMenu.addBankLogin)}
                      </span>
                      <span className="text-xs text-text-muted">
                        {t(K.shell.userMenu.addBankLoginHint)}
                      </span>
                    </div>
                  </DropdownItem>
                  <DropdownItem href="/my-vault/credentials?tab=AUTH&action=new">
                    <ShieldCheck
                      strokeWidth={1.5}
                      className="h-4 w-4 text-purple-600 dark:text-purple-400 shrink-0"
                    />
                    <div className="flex flex-col text-left">
                      <span className="font-medium text-text-primary">
                        {t(K.shell.userMenu.addAuthentication)}
                      </span>
                      <span className="text-xs text-text-muted">
                        {t(K.shell.userMenu.addAuthenticationHint)}
                      </span>
                    </div>
                  </DropdownItem>

                  <div className="my-1.5 border-t border-border-subtle" />

                  <div className="px-2.5 py-1 text-xs font-medium text-text-muted">
                    {t(K.nav.wealth)}
                  </div>
                  <DropdownItem href="/my-vault/wealth/accounts?action=new">
                    <Wallet
                      strokeWidth={1.5}
                      className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                    />
                    <div className="flex flex-col text-left">
                      <span className="font-medium text-text-primary">
                        {t(K.shell.userMenu.addWealthAccount)}
                      </span>
                      <span className="text-xs text-text-muted">
                        {t(K.shell.userMenu.addWealthAccountHint)}
                      </span>
                    </div>
                  </DropdownItem>
                  <DropdownItem href="/my-vault/wealth/assets?action=new">
                    <Gem
                      strokeWidth={1.5}
                      className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                    />
                    <div className="flex flex-col text-left">
                      <span className="font-medium text-text-primary">
                        {t(K.shell.userMenu.addAsset)}
                      </span>
                      <span className="text-xs text-text-muted">
                        {t(K.shell.userMenu.addAssetHint)}
                      </span>
                    </div>
                  </DropdownItem>

                  <div className="my-1.5 border-t border-border-subtle" />

                  <div className="px-2.5 py-1 text-xs font-medium text-text-muted">
                    {t(K.nav.groupPlanning)}
                  </div>
                  <DropdownItem href="/my-vault/notes?action=new">
                    <StickyNote
                      strokeWidth={1.5}
                      className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0"
                    />
                    <div className="flex flex-col text-left">
                      <span className="font-medium text-text-primary">
                        {t(K.shell.userMenu.newNote)}
                      </span>
                      <span className="text-xs text-text-muted">
                        {t(K.shell.userMenu.newNoteHint)}
                      </span>
                    </div>
                  </DropdownItem>
                  <DropdownItem href="/planning-sharing/reminders?action=new">
                    <Bell
                      strokeWidth={1.5}
                      className="h-4 w-4 text-orange-600 dark:text-orange-400 shrink-0"
                    />
                    <div className="flex flex-col text-left">
                      <span className="font-medium text-text-primary">
                        {t(K.shell.userMenu.newReminder)}
                      </span>
                      <span className="text-xs text-text-muted">
                        {t(K.shell.userMenu.newReminderHint)}
                      </span>
                    </div>
                  </DropdownItem>
                </div>
              </Dropdown>
            </div>
          )}

          <NotificationsBell />

          <Dropdown
            trigger={
              <button
                type="button"
                aria-label={t(K.shell.userMenu.userMenu)}
                className="flex items-center gap-1.5 rounded-lg p-1 transition-colors hover:bg-surface-muted"
              >
                <UserAvatar
                  src={activeUser?.image}
                  name={activeUser?.name}
                  email={activeUser?.email}
                  size="sm"
                />
                <ChevronDown className="hidden h-3 w-3 text-text-muted sm:block" />
              </button>
            }
            align="right"
          >
            <div className="border-b border-border-subtle px-2.5 py-2 mb-1">
              <p className="truncate text-[13px] font-semibold text-text-primary">
                {activeUser?.name ||
                  activeUser?.email?.split("@")[0] ||
                  t(K.shell.userMenu.userAccount)}
              </p>
              {activeUser?.email && (
                <p className="truncate text-[11px] text-text-muted">{activeUser.email}</p>
              )}
            </div>
            {demo.isDemo ? (
              <>
                <DropdownItem href="/auth/signin?callbackUrl=/dashboard">
                  <ShieldCheck className="h-4 w-4 text-brand" />
                  {t(K.shell.userMenu.createFreeVault)}
                </DropdownItem>
                <DropdownItem onClick={() => setShowShortcutsModal(true)}>
                  <Keyboard className="h-4 w-4 text-text-secondary" />
                  {t(K.shell.userMenu.keyboardShortcuts)}
                </DropdownItem>
                {demo.resetDemo && (
                  <DropdownItem destructive onClick={() => demo.resetDemo?.()}>
                    <LogOut className="h-4 w-4" />
                    {t(K.shell.userMenu.resetSampleData)}
                  </DropdownItem>
                )}
              </>
            ) : (
              <>
                <DropdownItem href="/settings">
                  <User className="h-4 w-4 text-brand" />
                  {t(K.shell.userMenu.accountSettings)}
                </DropdownItem>
                <DropdownItem onClick={() => setShowShortcutsModal(true)}>
                  <Keyboard className="h-4 w-4 text-text-secondary" />
                  {t(K.shell.userMenu.keyboardShortcuts)}
                </DropdownItem>
                <PWAInstallButton variant="menuitem" />
                <DropdownItem destructive onClick={() => signOut({ callbackUrl: "/" })}>
                  <LogOut className="h-4 w-4" />
                  {t(K.shell.userMenu.signOut)}
                </DropdownItem>
              </>
            )}
          </Dropdown>
        </div>
      </header>

      <KeyboardShortcutsModal
        open={showShortcutsModal}
        onClose={() => setShowShortcutsModal(false)}
      />
    </>
  );
}
