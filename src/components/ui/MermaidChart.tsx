import mermaid from "mermaid";
import { useEffect, useRef } from "react";

mermaid.initialize({
  startOnLoad: false,
  theme: "default",
  securityLevel: "strict",
  htmlLabels: false,
});

const BLOCKED_SVG_TAGS = new Set([
  "script",
  "iframe",
  "object",
  "embed",
  "foreignobject",
  "audio",
  "video",
  "link",
  "meta",
  "base",
  "form",
  "animate",
  "set",
]);

function isUnsafeUrl(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return (
    normalized.startsWith("javascript:") ||
    normalized.startsWith("data:") ||
    normalized.startsWith("vbscript:")
  );
}

function sanitizeMermaidSvg(svg: string): string {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = doc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== "svg" || doc.querySelector("parsererror")) {
    return "";
  }

  const elements = [root, ...Array.from(root.querySelectorAll("*"))];
  for (const el of elements) {
    if (BLOCKED_SVG_TAGS.has(el.tagName.toLowerCase())) {
      el.remove();
      continue;
    }
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const value = attr.value;
      if (
        name.startsWith("on") ||
        ((name === "href" || name === "xlink:href") && isUnsafeUrl(value))
      ) {
        el.removeAttribute(attr.name);
      }
    }
  }

  return new XMLSerializer().serializeToString(root);
}

export function MermaidChart({ chart }: { chart: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current || !chart.trim()) return;
    let cancelled = false;
    const run = async () => {
      try {
        const id = `mermaid-${Math.random().toString(36).slice(2, 9)}`;
        const { svg } = await mermaid.render(id, chart);
        const safeSvg = sanitizeMermaidSvg(svg);
        if (!cancelled && ref.current) {
          ref.current.innerHTML = "";
          if (!safeSvg) {
            throw new Error("Diagram output failed sanitization.");
          }
          const container = document.createElement("div");
          container.innerHTML = safeSvg;
          while (container.firstChild) {
            ref.current.appendChild(container.firstChild);
          }
        }
      } catch {
        if (!cancelled && ref.current) {
          ref.current.innerHTML = "";
          const pre = document.createElement("pre");
          pre.className =
            "text-xs text-danger p-3 rounded-md bg-surface-muted border border-border-subtle";
          pre.textContent = chart;
          ref.current.appendChild(pre);
        }
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [chart]);

  return <div ref={ref} className="flex justify-center py-2" />;
}
