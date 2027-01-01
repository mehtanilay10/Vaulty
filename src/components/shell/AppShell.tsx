"use client";

import dynamic from "next/dynamic";
import { useEffect, useSyncExternalStore } from "react";

import { useUpload } from "@/app/contexts/UploadContext";
import { AppFooter } from "@/components/shell/AppFooter";
import { MobileNav } from "@/components/shell/MobileNav";
import { Navbar } from "@/components/shell/Navbar";
import { OfflineBanner } from "@/components/shell/OfflineBanner";
import { Sidebar } from "@/components/shell/Sidebar";
import { useGoogleDriveStatus } from "@/hooks/useGoogleDriveStatus";

const CommandPalette = dynamic(
  () => import("@/components/shell/CommandPalette").then((mod) => mod.CommandPalette),
  { ssr: false },
);

const CameraScanModal = dynamic(
  () =>
    import("@/components/my-vault/documents/CameraScanModal").then((mod) => mod.CameraScanModal),
  { ssr: false },
);

const SIDEBAR_STORAGE_KEY = "vaulty-sidebar-collapsed";
const SIDEBAR_CHANGE_EVENT = "vaulty-sidebar-changed";

function subscribeSidebar(callback: () => void) {
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(SIDEBAR_CHANGE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(SIDEBAR_CHANGE_EVENT, handler);
  };
}

function getSidebarSnapshot() {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getSidebarServerSnapshot() {
  return false;
}

export function AppShell({
  children,
  topBanner,
}: {
  children: React.ReactNode;
  topBanner?: React.ReactNode;
}) {
  const { isConnected } = useGoogleDriveStatus();
  const { openUpload, isCameraOpen, openCamera, closeCamera, activeFolderId } = useUpload();
  const sidebarCollapsed = useSyncExternalStore(
    subscribeSidebar,
    getSidebarSnapshot,
    getSidebarServerSnapshot,
  );

  const toggleSidebar = () => {
    const next = !sidebarCollapsed;
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
    } catch {
      // The control still works for the current session.
    }
    window.dispatchEvent(new Event(SIDEBAR_CHANGE_EVENT));
  };

  useEffect(() => {
    const onToggleSidebar = () => {
      const next = !getSidebarSnapshot();
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {}
      window.dispatchEvent(new Event(SIDEBAR_CHANGE_EVENT));
    };
    window.addEventListener("vaulty:toggle-sidebar", onToggleSidebar);
    const onOpenUpload = () => openUpload();
    window.addEventListener("vaulty:open-upload", onOpenUpload);
    return () => {
      window.removeEventListener("vaulty:toggle-sidebar", onToggleSidebar);
      window.removeEventListener("vaulty:open-upload", onOpenUpload);
    };
  }, [openUpload]);

  return (
    <div className="app-shell-root flex min-h-dvh flex-col bg-background text-text-primary">
      <Navbar
        onOpenUpload={openUpload}
        onOpenScan={openCamera}
        isDriveConnected={isConnected}
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={toggleSidebar}
      />
      <OfflineBanner />

      <div className="flex flex-1 pt-14">
        <Sidebar collapsed={sidebarCollapsed} />

        <main
          className={`flex min-h-[calc(100dvh-3.5rem)] flex-col justify-between min-w-0 flex-1 pb-20 transition-[margin] duration-200 md:pb-0 ${sidebarCollapsed ? "md:ml-[72px]" : "md:ml-60"}`}
        >
          <div className="w-full flex-1 px-3 py-4 sm:px-4">
            {topBanner && <div className="mb-5">{topBanner}</div>}
            <div className="animate-fade-up space-y-5">{children}</div>
          </div>
          <AppFooter className="mt-auto" />
        </main>
      </div>

      <MobileNav onOpenUpload={openUpload} onOpenScan={openCamera} isDriveConnected={isConnected} />
      <CommandPalette />
      <CameraScanModal
        isOpen={isCameraOpen}
        onClose={closeCamera}
        initialFolderId={activeFolderId}
      />
    </div>
  );
}
