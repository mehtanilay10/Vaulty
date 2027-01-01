"use client";

import { Compass, FileText, Search, Terminal } from "lucide-react";

import { Modal } from "@/components/ui/Modal";
import { useIsMac } from "@/hooks/useIsMac";
import { K, type TranslationKey, useTranslation } from "@/i18n";

interface ShortcutItem {
  keys: string[];
  descKey?: TranslationKey;
  label?: string;
}

interface ShortcutGroup {
  titleKey?: TranslationKey;
  title?: string;
  icon: React.ElementType;
  items: ShortcutItem[];
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    titleKey: K.shell.shortcuts.globalNav,
    icon: Search,
    items: [
      { keys: ["Ctrl", "K"], descKey: K.shell.shortcuts.openSearch },
      { keys: ["/"], descKey: K.shell.shortcuts.focusSearch },
      { keys: ["?"], descKey: K.shell.shortcuts.openShortcuts },
      { keys: ["["], descKey: K.shell.shortcuts.toggleSidebar },
      { keys: ["Alt", "M"], descKey: K.shell.shortcuts.togglePrivacy },
      { keys: ["Alt", "T"], descKey: K.shell.shortcuts.toggleTheme },
      { keys: ["U"], descKey: K.shell.shortcuts.uploadDocument },
      { keys: ["Esc"], descKey: K.shell.shortcuts.closeDialogs },
      { keys: ["Tab"], descKey: K.shell.shortcuts.tabNavigate },
    ],
  },
  {
    titleKey: K.shell.shortcuts.goToModule,
    icon: Compass,
    items: [
      { keys: ["G", "D"], descKey: K.nav.dashboard },
      { keys: ["G", "F"], descKey: K.nav.documents },
      { keys: ["G", "P"], descKey: K.nav.credentials },
      { keys: ["G", "W"], descKey: K.nav.wealth },
      { keys: ["G", "N"], descKey: K.nav.notes },
      { keys: ["G", "E"], descKey: K.nav.emails },
      { keys: ["G", "R"], descKey: K.nav.reminders },
      { keys: ["G", "Y"], descKey: K.nav.family },
      { keys: ["G", "C"], descKey: K.nav.aiChat },
      { keys: ["G", "A"], descKey: K.nav.aiAgent },
      { keys: ["G", "M"], descKey: K.nav.emailSync },
      { keys: ["G", "S"], descKey: K.nav.settings },
    ],
  },
  {
    titleKey: K.shell.shortcuts.omnibox,
    icon: Terminal,
    items: [
      { keys: ["↑", "↓"], descKey: K.shell.shortcuts.selectResult },
      { keys: ["Enter"], descKey: K.shell.shortcuts.navigateToItem },
      { keys: ["Esc"], descKey: K.shell.shortcuts.closePalette },
    ],
  },
  {
    titleKey: K.shell.shortcuts.documentViewer,
    icon: FileText,
    items: [
      { keys: ["Esc"], descKey: K.shell.shortcuts.exitFullscreen },
      { keys: ["Page Up", "Page Down"], descKey: K.shell.shortcuts.scrollPdf },
    ],
  },
];

export function KeyboardShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const isMac = useIsMac();

  const formatKey = (key: string) => {
    if (!isMac) return key;
    if (key === "Ctrl") return "⌘";
    if (key === "Alt") return "⌥";
    return key;
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t(K.shell.shortcuts.title)}
      description={t(K.shell.shortcuts.description)}
      maxWidth="lg"
      fullScreenMobile={true}
    >
      <div className="space-y-6 py-1">
        {SHORTCUT_GROUPS.map((group) => {
          const Icon = group.icon;
          const groupTitle = group.titleKey ? t(group.titleKey) : (group.title ?? "");
          return (
            <div key={groupTitle} className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-medium text-text-muted">
                <Icon className="h-3.5 w-3.5 text-brand" />
                <span>{groupTitle}</span>
              </div>

              <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-muted/30">
                {group.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-4 px-3.5 py-2.5 text-xs"
                  >
                    <span className="text-text-primary font-medium flex-1 min-w-[140px]">
                      {item.descKey ? t(item.descKey) : item.label}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.keys.map((key, kIdx) => (
                        <kbd
                          key={kIdx}
                          className="inline-flex min-w-[24px] items-center justify-center rounded-md border border-border-subtle bg-surface px-2 py-1 font-mono text-[11px] font-semibold text-text-primary shadow-sm"
                        >
                          {formatKey(key)}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
