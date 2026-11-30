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
    | "emerald"
    | "amber"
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
    violet: "bg-surface-muted text-text-secondary border border-border-subtle",
    emerald: "bg-success-subtle text-success border border-success/20",
    amber: "bg-warning-subtle text-warning border border-warning/25",
    rose: "bg-danger-subtle text-danger border border-danger/20",
    sky: "bg-info-subtle text-info border border-info/20",
  };

  return <span className={cn("badge", variants[variant], className)}>{children}</span>;
}
