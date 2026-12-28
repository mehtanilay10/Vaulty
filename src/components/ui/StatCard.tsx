import Link from "next/link";

import { cn } from "@/lib/utils";

const tones = {
  brand: {
    icon: "text-brand",
    value: "text-text-primary",
  },
  success: {
    icon: "text-success",
    value: "text-text-primary",
  },
  warning: {
    icon: "text-warning",
    value: "text-text-primary",
  },
  danger: {
    icon: "text-danger",
    value: "text-text-primary",
  },
  info: {
    icon: "text-info",
    value: "text-text-primary",
  },
  neutral: {
    icon: "text-text-muted",
    value: "text-text-primary",
  },
  violet: {
    icon: "text-purple-600 dark:text-purple-400",
    value: "text-text-primary",
  },
  emerald: {
    icon: "text-emerald-600 dark:text-emerald-400",
    value: "text-text-primary",
  },
  amber: {
    icon: "text-amber-600 dark:text-amber-400",
    value: "text-text-primary",
  },
  rose: {
    icon: "text-rose-600 dark:text-rose-400",
    value: "text-text-primary",
  },
  sky: {
    icon: "text-sky-600 dark:text-sky-400",
    value: "text-text-primary",
  },
} as const;

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  icon: React.ReactNode;
  hint?: string;
  tone?: keyof typeof tones;
  href?: string;
  className?: string;
}

export function StatCard({
  label,
  value,
  icon,
  hint,
  tone = "brand",
  href,
  className,
}: StatCardProps) {
  const style = tones[tone];

  const inner = (
    <div
      className={cn(
        "card relative flex h-full flex-col justify-between overflow-hidden p-4 transition-[background-color,border-color] duration-150",
        href && "group cursor-pointer hover:border-border hover:bg-surface-elevated",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className={cn("shrink-0", style.icon)}>{icon}</span>
          <p className="truncate text-xs font-medium text-text-muted transition-colors group-hover:text-text-secondary">
            {label}
          </p>
        </div>
        {hint && <span className="shrink-0 font-mono text-xs text-text-muted">{hint}</span>}
      </div>
      <div className="mt-3">
        <p
          className={cn(
            "text-[1.625rem] font-medium leading-8 tracking-tight tabular-nums",
            style.value,
          )}
        >
          {value}
        </p>
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full">
        {inner}
      </Link>
    );
  }

  return inner;
}
