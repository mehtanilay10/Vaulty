export type Serialized<T> = T extends Date
  ? string
  : T extends { toNumber: () => number }
    ? number
    : T extends Array<infer U>
      ? Serialized<U>[]
      : T extends object
        ? { [K in keyof T]: Serialized<T[K]> }
        : T;

/**
 * Converts Prisma Date and Decimal instances into plain JSON-safe primitives
 * without allocating and re-parsing an intermediate JSON string.
 */
export function serializePrisma<TResult = unknown>(value: unknown): TResult {
  if (value === null || value === undefined || typeof value !== "object") {
    return value as TResult;
  }
  if (value instanceof Date) {
    return value.toISOString() as unknown as TResult;
  }
  if ("toNumber" in value && typeof (value as { toNumber?: unknown }).toNumber === "function") {
    return (value as { toNumber: () => number }).toNumber() as unknown as TResult;
  }
  if (Array.isArray(value)) {
    return value.map((item) => serializePrisma(item)) as unknown as TResult;
  }
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value)) {
    out[key] = serializePrisma(val);
  }
  return out as TResult;
}
