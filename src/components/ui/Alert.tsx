import { X } from "lucide-react";

import { cn } from "@/lib/utils";

export function Alert({
  variant = "default",
  className,
  onDismiss,
  dismissLabel = "Dismiss alert",
  children,
}: {
  variant?: "default" | "success" | "warning" | "danger" | "info";
  className?: string;
  onDismiss?: () => void;
  dismissLabel?: string;
  children: React.ReactNode;
}) {
  const variants = {
    default: "bg-surface-muted/80 border-border text-text-secondary",
    success: "bg-success-subtle border-success/25 text-success",
    warning: "bg-warning-subtle border-warning/25 text-warning",
    danger: "bg-danger-subtle border-danger/25 text-danger",
    info: "bg-info-subtle border-info/25 text-info",
  };

  return (
    <div className={cn("alert border", variants[variant], className)}>
      {onDismiss ? (
        <>
          <div className="flex min-w-0 flex-1 items-start gap-3">{children}</div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label={dismissLabel}
            className="ml-auto shrink-0 rounded p-0.5 text-current/70 transition-colors hover:bg-black/5 hover:text-current dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </>
      ) : (
        children
      )}
    </div>
  );
}
