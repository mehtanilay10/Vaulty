"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useSyncExternalStore } from "react";

import { K, useTranslation } from "@/i18n";

const emptySubscribe = () => () => {};

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const { t } = useTranslation();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const isDark =
    resolvedTheme === "dark" ||
    (typeof document !== "undefined" && document.documentElement.classList.contains("dark"));

  const toggleTheme = () => {
    const nextTheme = isDark ? "light" : "dark";
    setTheme(nextTheme);
    try {
      localStorage.setItem("theme", nextTheme);
      if (nextTheme === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) {
        meta.setAttribute("content", nextTheme);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const onToggle = () => toggleTheme();
    window.addEventListener("vaulty:toggle-theme", onToggle);
    return () => window.removeEventListener("vaulty:toggle-theme", onToggle);
  });

  if (!mounted) {
    return <div className="h-8 w-8 rounded-md bg-surface-muted" />;
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="flex h-8 w-8 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
      title={isDark ? t(K.shell.theme.toLight) : t(K.shell.theme.toDark)}
      aria-label={t(K.shell.theme.toggleAria)}
    >
      {isDark ? <Sun className="h-4 w-4 text-warning" /> : <Moon className="h-4 w-4 text-brand" />}
    </button>
  );
}
