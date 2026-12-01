import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Escapes unsafe HTML characters to prevent XSS in email and rendered templates.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const HTML_ENTITY_DECODE_MAP: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  "#39": "'",
};

/**
 * Strips script/style blocks and HTML tags, then decodes basic HTML entities in a single pass
 * so double-escaped sequences cannot re-form executable HTML.
 */
export function htmlToPlainText(value: string, options?: { preserveLineBreaks?: boolean }): string {
  let text = value;
  const blockPattern = /<\s*(script|style)\b[^>]*>[\s\S]*?<\s*\/\s*\1[^>]*>/gi;
  let previous: string;
  do {
    previous = text;
    text = text.replace(blockPattern, " ");
  } while (text !== previous);

  if (options?.preserveLineBreaks) {
    text = text
      .replace(/<\s*br\s*\/?\s*>/gi, "\n")
      .replace(/<\/\s*(?:p|div|li|tr|h[1-6])\s*>/gi, "\n");
  }

  do {
    previous = text;
    text = text.replace(/<[^>]{0,2000}>/g, " ");
  } while (text !== previous);

  return text.replace(
    /&(nbsp|amp|lt|gt|quot|apos|#39);/gi,
    (match, key: string) => HTML_ENTITY_DECODE_MAP[key.toLowerCase()] ?? match,
  );
}
