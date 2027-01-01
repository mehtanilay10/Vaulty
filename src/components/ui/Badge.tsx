import { cn } from "@/lib/utils";

export function Badge({
  variant = "default",
  className,
  children,
}: {
  variant?:
    | "default"
    | "success"
    | "warning"
    | "danger"
    | "info"
    | "brand"
    | "violet"
    | "purple"
    | "emerald"
    | "teal"
    | "amber"
    | "orange"
    | "rose"
    | "sky";
  className?: string;
  children: React.ReactNode;
}) {
  const variants = {
    default: "bg-surface-muted text-text-secondary border border-border-subtle",
    success: "bg-success-subtle text-success border border-success/20",
    warning: "bg-warning-subtle text-warning border border-warning/25",
    danger: "bg-danger-subtle text-danger border border-danger/20",
    info: "bg-info-subtle text-info border border-info/20",
    brand: "bg-brand-subtle text-brand border border-brand/20",
    violet: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border border-violet-500/25",
    purple: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/25",
    emerald: "bg-success-subtle text-success border border-success/20",
    teal: "bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/25",
    amber: "bg-warning-subtle text-warning border border-warning/25",
    orange: "bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/25",
    rose: "bg-danger-subtle text-danger border border-danger/20",
    sky: "bg-info-subtle text-info border border-info/20",
  };

  return <span className={cn("badge", variants[variant], className)}>{children}</span>;
}
