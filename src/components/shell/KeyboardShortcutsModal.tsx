"use client";

import { FileText, Search, Terminal } from "lucide-react";

import { Modal } from "@/components/ui/Modal";
import { K, type TranslationKey, useTranslation } from "@/i18n";

interface ShortcutItem {
  keys: string[];
  descKey: TranslationKey;
}

interface ShortcutGroup {
  titleKey: TranslationKey;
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
      { keys: ["Esc"], descKey: K.shell.shortcuts.closeDialogs },
      { keys: ["Tab"], descKey: K.shell.shortcuts.tabNavigate },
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
          return (
            <div key={group.titleKey} className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-medium text-text-muted">
                <Icon className="h-3.5 w-3.5 text-brand" />
                <span>{t(group.titleKey)}</span>
              </div>

              <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-muted/30">
                {group.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-4 px-3.5 py-2.5 text-xs"
                  >
                    <span className="text-text-primary font-medium flex-1 min-w-[140px]">
                      {t(item.descKey)}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.keys.map((key, kIdx) => (
                        <kbd
                          key={kIdx}
                          className="inline-flex min-w-[24px] items-center justify-center rounded-md border border-border-subtle bg-surface px-2 py-1 font-mono text-[11px] font-semibold text-text-primary shadow-sm"
                        >
                          {key}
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
