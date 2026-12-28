"use client";

import {
  Bell,
  Building2,
  Camera,
  ChevronDown,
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
import { useState } from "react";

import { useDemo } from "@/components/demo/DemoContext";
import { VaultLogo } from "@/components/icons/VaultLogo";
import { KeyboardShortcutsModal } from "@/components/shell/KeyboardShortcutsModal";
import { NotificationsBell } from "@/components/shell/NotificationsBell";
import { Dropdown, DropdownItem } from "@/components/ui/Dropdown";
import { PWAInstallButton } from "@/components/ui/PWAInstallButton";
import { UserAvatar } from "@/components/ui/UserAvatar";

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
  const router = useRouter();
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const SidebarToggleIcon = sidebarCollapsed ? PanelLeftOpen : PanelLeftClose;
  const activeUser = demo.isDemo && demo.demoUser ? demo.demoUser : session?.user;

  return (
    <>
      <header className="command-bar fixed left-0 right-0 top-0 z-40 flex h-14 items-center justify-between px-3 sm:px-5">
        <div className="relative z-20 flex items-center gap-2">
          {onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-pressed={sidebarCollapsed}
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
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
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 hidden w-full max-w-xs -translate-x-1/2 -translate-y-1/2 sm:block sm:max-w-sm lg:max-w-md">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("vaulty:open-command-palette"))}
            aria-label="Search your vault"
            title="Search (Ctrl+K)"
            className="pointer-events-auto group flex h-9 w-full items-center justify-between rounded-lg border border-border bg-surface/90 px-3 text-left text-[13px] text-text-muted transition-colors hover:border-text-muted hover:bg-surface"
          >
            <span className="flex items-center gap-2 truncate">
              <Search
                strokeWidth={1.5}
                className="h-4 w-4 shrink-0 text-text-muted transition-colors group-hover:text-brand"
              />
              <span className="truncate">Search</span>
            </span>
            <kbd className="hidden shrink-0 rounded border border-border-subtle bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-text-muted sm:inline-block">
              Ctrl K
            </kbd>
          </button>
        </div>

        {/* Right Action Rail */}
        <div className="relative z-20 flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("vaulty:open-command-palette"))}
            aria-label="Search"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary sm:hidden"
          >
            <Search className="h-4 w-4" />
          </button>

          <div className="hidden sm:inline-flex">
            <ThemeToggle />
          </div>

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
                  isDriveConnected ? "Upload document to Vaulty" : "Connect Google Drive to upload"
                }
                className="btn btn-primary h-8 rounded-r-none border-r border-white/20 px-2.5 text-xs flex items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                <span className="hidden xs:inline sm:inline">Upload</span>
              </button>
              <Dropdown
                align="right"
                trigger={
                  <button
                    type="button"
                    aria-label="More creation actions"
                    title="Quick Actions"
                    className="btn btn-primary h-8 rounded-l-none px-1.5 text-xs flex items-center justify-center hover:bg-brand-hover"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                }
              >
                <div className="w-64 py-1 sm:w-72">
                  <div className="px-2.5 py-1.5 text-xs font-medium text-text-muted">Documents</div>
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
                      <span className="font-medium text-text-primary">Upload document</span>
                      <span className="text-xs text-text-muted">Save and index in Drive</span>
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
                        <span className="font-medium text-text-primary">Scan document</span>
                        <span className="text-xs text-text-muted">Camera scanner and crop</span>
                      </div>
                    </DropdownItem>
                  )}

                  <div className="my-1.5 border-t border-border-subtle" />

                  <div className="px-2.5 py-1 text-xs font-medium text-text-muted">Credentials</div>
                  <DropdownItem href="/my-vault/credentials?tab=APP&action=new">
                    <Globe
                      strokeWidth={1.5}
                      className="h-4 w-4 text-purple-600 dark:text-purple-400 shrink-0"
                    />
                    <div className="flex flex-col text-left">
                      <span className="font-medium text-text-primary">Add app login</span>
                      <span className="text-xs text-text-muted">Website or app credential</span>
                    </div>
                  </DropdownItem>
                  <DropdownItem href="/my-vault/credentials?tab=BANK&action=new">
                    <Building2
                      strokeWidth={1.5}
                      className="h-4 w-4 text-purple-600 dark:text-purple-400 shrink-0"
                    />
                    <div className="flex flex-col text-left">
                      <span className="font-medium text-text-primary">Add bank login</span>
                      <span className="text-xs text-text-muted">Netbanking, PINs and ATM</span>
                    </div>
                  </DropdownItem>
                  <DropdownItem href="/my-vault/credentials?tab=AUTH&action=new">
                    <ShieldCheck
                      strokeWidth={1.5}
                      className="h-4 w-4 text-purple-600 dark:text-purple-400 shrink-0"
                    />
                    <div className="flex flex-col text-left">
                      <span className="font-medium text-text-primary">Add authentication</span>
                      <span className="text-xs text-text-muted">2FA codes and QR scan</span>
                    </div>
                  </DropdownItem>

                  <div className="my-1.5 border-t border-border-subtle" />

                  <div className="px-2.5 py-1 text-xs font-medium text-text-muted">Wealth</div>
                  <DropdownItem href="/my-vault/wealth/accounts?action=new">
                    <Wallet
                      strokeWidth={1.5}
                      className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                    />
                    <div className="flex flex-col text-left">
                      <span className="font-medium text-text-primary">Add wealth account</span>
                      <span className="text-xs text-text-muted">Bank, card, or investment</span>
                    </div>
                  </DropdownItem>
                  <DropdownItem href="/my-vault/wealth/assets?action=new">
                    <Gem
                      strokeWidth={1.5}
                      className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                    />
                    <div className="flex flex-col text-left">
                      <span className="font-medium text-text-primary">Add asset</span>
                      <span className="text-xs text-text-muted">Gold, property, or valuables</span>
                    </div>
                  </DropdownItem>

                  <div className="my-1.5 border-t border-border-subtle" />

                  <div className="px-2.5 py-1 text-xs font-medium text-text-muted">Planning</div>
                  <DropdownItem href="/my-vault/notes?action=new">
                    <StickyNote
                      strokeWidth={1.5}
                      className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0"
                    />
                    <div className="flex flex-col text-left">
                      <span className="font-medium text-text-primary">New note</span>
                      <span className="text-xs text-text-muted">
                        Rich text, checklists and images
                      </span>
                    </div>
                  </DropdownItem>
                  <DropdownItem href="/planning-sharing/reminders?action=new">
                    <Bell
                      strokeWidth={1.5}
                      className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0"
                    />
                    <div className="flex flex-col text-left">
                      <span className="font-medium text-text-primary">New reminder</span>
                      <span className="text-xs text-text-muted">Due date, bill, or task</span>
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
                aria-label="User menu"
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
                {activeUser?.name || "User Account"}
              </p>
              <p className="truncate text-[11px] text-text-muted">{activeUser?.email}</p>
            </div>
            {demo.isDemo ? (
              <>
                <DropdownItem href="/auth/signin?callbackUrl=/dashboard">
                  <ShieldCheck className="h-4 w-4 text-brand" />
                  Create free vault
                </DropdownItem>
                <DropdownItem onClick={() => setShowShortcutsModal(true)}>
                  <Keyboard className="h-4 w-4 text-text-secondary" />
                  Keyboard shortcuts
                </DropdownItem>
                {demo.resetDemo && (
                  <DropdownItem destructive onClick={() => demo.resetDemo?.()}>
                    <LogOut className="h-4 w-4" />
                    Reset sample data
                  </DropdownItem>
                )}
              </>
            ) : (
              <>
                <DropdownItem href="/settings">
                  <User className="h-4 w-4 text-brand" />
                  Account settings
                </DropdownItem>
                <DropdownItem onClick={() => setShowShortcutsModal(true)}>
                  <Keyboard className="h-4 w-4 text-text-secondary" />
                  Keyboard shortcuts
                </DropdownItem>
                <PWAInstallButton variant="menuitem" />
                <DropdownItem destructive onClick={() => signOut({ callbackUrl: "/" })}>
                  <LogOut className="h-4 w-4" />
                  Sign out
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
