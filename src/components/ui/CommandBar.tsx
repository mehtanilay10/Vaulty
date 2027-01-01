"use client";

import { MoreVertical } from "lucide-react";
import React from "react";

import { Dropdown, DropdownItem } from "@/components/ui/Dropdown";
import { cn } from "@/lib/utils";

export interface CommandBarItem {
  key: string;
  label: string;
  icon?: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  primary?: boolean;
  danger?: boolean;
  active?: boolean;
  href?: string;
  title?: string;
  className?: string;
}

export interface CommandBarButtonProps {
  item?: CommandBarItem;
  children?: React.ReactNode;
  icon?: React.ReactNode;
  primary?: boolean;
  danger?: boolean;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  title?: string;
  className?: string;
}

interface CommandBarProps {
  className?: string;
  children?: React.ReactNode;
  items?: CommandBarItem[];
  farItems?: React.ReactNode | CommandBarItem[];
  compact?: boolean;
  mobileVisibleCount?: number;
}

type FlattenedEntry =
  | { kind: "divider"; key: string; className?: string }
  | { kind: "button"; key: string; props: CommandBarButtonProps }
  | { kind: "custom"; key: string; node: React.ReactNode };

const itemBase =
  "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-[background-color,border-color,color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:text-current";

function itemTone(opts: { primary: boolean; danger: boolean; active: boolean }) {
  if (opts.active) {
    return "bg-surface-muted text-text-primary border border-border font-semibold hover:bg-surface-muted/90";
  }
  if (opts.primary) {
    return "bg-brand text-white border border-brand hover:bg-brand-hover active:bg-brand-hover shadow-fluent-2";
  }
  if (opts.danger) {
    return "text-danger border border-transparent hover:bg-danger-subtle active:bg-danger-subtle/80";
  }
  return "text-text-primary border border-transparent hover:bg-surface-muted active:bg-surface-muted/80";
}

function flattenChildren(nodes: React.ReactNode, prefix = "cb"): FlattenedEntry[] {
  const entries: FlattenedEntry[] = [];
  React.Children.forEach(nodes, (child, index) => {
    if (child === null || child === undefined || typeof child === "boolean") {
      return;
    }
    const key = `${prefix}-${index}`;
    if (Array.isArray(child)) {
      entries.push(...flattenChildren(child, key));
      return;
    }
    if (React.isValidElement(child)) {
      if (child.type === React.Fragment) {
        const fragProps = child.props as { children?: React.ReactNode };
        entries.push(
          ...flattenChildren(fragProps.children, child.key != null ? String(child.key) : key),
        );
        return;
      }
      if (child.type === CommandBarDivider) {
        const divProps = child.props as { className?: string };
        entries.push({
          kind: "divider",
          key: child.key != null ? String(child.key) : key,
          className: divProps.className,
        });
        return;
      }
      if (child.type === CommandBarButton) {
        const btnProps = child.props as CommandBarButtonProps;
        entries.push({
          kind: "button",
          key: child.key != null ? String(child.key) : (btnProps.item?.key ?? key),
          props: btnProps,
        });
        return;
      }
      entries.push({
        kind: "custom",
        key: child.key != null ? String(child.key) : key,
        node: child,
      });
    }
  });
  return entries;
}

function normalizeOverflowEntries(entries: FlattenedEntry[]): FlattenedEntry[] {
  const result: FlattenedEntry[] = [];
  for (const entry of entries) {
    if (entry.kind === "divider") {
      if (result.length === 0 || result[result.length - 1].kind === "divider") {
        continue;
      }
    }
    result.push(entry);
  }
  while (result.length > 0 && result[result.length - 1].kind === "divider") {
    result.pop();
  }
  return result;
}

export function CommandBar({
  className,
  children,
  items,
  farItems,
  compact = false,
  mobileVisibleCount = 2,
}: CommandBarProps) {
  const itemEntries: FlattenedEntry[] = (items ?? []).map((item) => ({
    kind: "button",
    key: item.key,
    props: { item },
  }));
  const allEntries = [...itemEntries, ...flattenChildren(children)];

  const maxMobileActions = Math.max(1, mobileVisibleCount);
  let seenActions = 0;
  const overflowRaw: FlattenedEntry[] = [];

  const inlineEntries = allEntries.map((entry) => {
    if (entry.kind === "divider") {
      const hiddenOnMobile = seenActions === 0 || seenActions >= maxMobileActions;
      if (seenActions >= maxMobileActions) {
        overflowRaw.push(entry);
      }
      return (
        <CommandBarDivider
          key={entry.key}
          className={cn(entry.className, hiddenOnMobile && "hidden sm:block")}
        />
      );
    }

    const isOverflow = seenActions >= maxMobileActions;
    seenActions += 1;

    if (isOverflow) {
      overflowRaw.push(entry);
    }

    if (entry.kind === "button") {
      return (
        <CommandBarButton
          key={entry.key}
          {...entry.props}
          className={cn(
            entry.props.item?.className,
            entry.props.className,
            isOverflow && "hidden sm:inline-flex",
          )}
        />
      );
    }

    return (
      <span key={entry.key} className={cn(isOverflow && "hidden sm:contents")}>
        {entry.node}
      </span>
    );
  });

  const overflowEntries = normalizeOverflowEntries(overflowRaw);
  const hasOverflow = overflowEntries.some((entry) => entry.kind !== "divider");

  return (
    <div
      className={cn(
        "fluent-command-bar relative z-20 -mx-3 flex w-[calc(100%+1.5rem)] items-center justify-between gap-2 rounded-none border-y border-border-subtle bg-surface px-3 py-1.5 transition-colors sm:-mx-4 sm:w-[calc(100%+2rem)] sm:px-4",
        compact ? "min-h-[40px] py-1" : "min-h-[44px]",
        className,
      )}
      role="toolbar"
      aria-orientation="horizontal"
    >
      <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-1.5 sm:overflow-x-auto sm:scrollbar-hide">
        {inlineEntries}

        {hasOverflow && (
          <div className="ml-auto shrink-0 sm:hidden">
            <Dropdown
              align="right"
              trigger={
                <button
                  type="button"
                  aria-label="More actions"
                  title="More actions"
                  className={cn(
                    itemBase,
                    "w-8 justify-center px-0 text-text-secondary hover:bg-surface-muted/85 hover:text-text-primary active:bg-surface-muted",
                  )}
                >
                  <MoreVertical className="h-4 w-4" />
                </button>
              }
            >
              {overflowEntries.map((entry) => {
                if (entry.kind === "divider") {
                  return (
                    <div key={entry.key} role="separator" className="my-1 h-px bg-border-subtle" />
                  );
                }
                if (entry.kind === "custom") {
                  return (
                    <div key={entry.key} className="px-1 py-0.5">
                      {entry.node}
                    </div>
                  );
                }

                const {
                  item,
                  children: btnChildren,
                  icon,
                  danger,
                  active,
                  disabled,
                  onClick,
                  title,
                } = entry.props;
                const isDanger = item?.danger ?? danger ?? false;
                const isActive = item?.active ?? active ?? false;
                const isDisabled = item?.disabled ?? disabled ?? false;
                const clickHandler = item?.onClick ?? onClick;
                const label = item?.label ?? btnChildren;
                const buttonIcon = item?.icon ?? icon;
                const tooltip = item?.title ?? title;
                const href = item?.href;

                if (href) {
                  return (
                    <a
                      key={entry.key}
                      href={isDisabled ? undefined : href}
                      role="menuitem"
                      title={tooltip}
                      aria-disabled={isDisabled || undefined}
                      onClick={(e) => {
                        if (isDisabled) {
                          e.preventDefault();
                          return;
                        }
                        clickHandler?.();
                      }}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors",
                        isDisabled
                          ? "pointer-events-none opacity-50"
                          : isDanger
                            ? "text-danger hover:bg-danger-subtle"
                            : isActive
                              ? "bg-brand-subtle font-semibold text-brand"
                              : "text-text-secondary hover:bg-surface-muted hover:text-text-primary",
                      )}
                    >
                      {buttonIcon && <span className="shrink-0">{buttonIcon}</span>}
                      {label && <span className="truncate">{label}</span>}
                    </a>
                  );
                }

                return (
                  <DropdownItem
                    key={entry.key}
                    onClick={isDisabled ? undefined : clickHandler}
                    destructive={isDanger}
                    disabled={isDisabled}
                    active={isActive}
                    title={tooltip}
                  >
                    {buttonIcon && <span className="shrink-0">{buttonIcon}</span>}
                    {label && <span className="truncate">{label}</span>}
                  </DropdownItem>
                );
              })}
            </Dropdown>
          </div>
        )}
      </div>

      {farItems && (
        <div className="flex shrink-0 items-center gap-1.5 border-l border-border-subtle pl-2 sm:pl-2.5">
          {Array.isArray(farItems)
            ? farItems.map((item) => (
                <CommandBarButton
                  key={(item as CommandBarItem).key}
                  item={item as CommandBarItem}
                />
              ))
            : farItems}
        </div>
      )}
    </div>
  );
}

export function CommandBarButton({
  item,
  children,
  icon,
  primary = false,
  danger = false,
  active = false,
  disabled = false,
  onClick,
  title,
  className,
}: CommandBarButtonProps) {
  const isPrimary = item?.primary ?? primary;
  const isDanger = item?.danger ?? danger;
  const isActive = item?.active ?? active;
  const isDisabled = item?.disabled ?? disabled;
  const clickHandler = item?.onClick ?? onClick;
  const label = item?.label ?? children;
  const buttonIcon = item?.icon ?? icon;
  const tooltip = item?.title ?? title;
  const tone = itemTone({ primary: isPrimary, danger: isDanger, active: isActive });

  if (item?.href) {
    return (
      <a
        href={item.href}
        title={tooltip}
        className={cn(
          itemBase,
          tone,
          isDisabled && "pointer-events-none opacity-50",
          item?.className,
          className,
        )}
      >
        {buttonIcon && <span className="shrink-0">{buttonIcon}</span>}
        {label && <span>{label}</span>}
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={clickHandler}
      disabled={isDisabled}
      title={tooltip}
      className={cn(itemBase, tone, item?.className, className)}
    >
      {buttonIcon && <span className="shrink-0">{buttonIcon}</span>}
      {label && <span>{label}</span>}
    </button>
  );
}

export function CommandBarDivider({ className }: { className?: string }) {
  return (
    <div
      className={cn("mx-1.5 h-4 w-px shrink-0 bg-border-subtle", className)}
      aria-hidden="true"
    />
  );
}
