"use client";

import { AlertCircle, Check, Gem, Info, Tags, X } from "lucide-react";
import { useState } from "react";

import { Alert } from "@/components/ui/Alert";
import { Blade } from "@/components/ui/Blade";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { type MultiSelectOption, MultiSelectPills } from "@/components/ui/MultiSelectPills";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { CURRENCY_OPTIONS } from "@/lib/constants";
import { csrfHeaders } from "@/lib/csrf-client";
import { getCurrencySymbol } from "@/lib/wealth";
import type { WealthAccountDTO } from "@/types";
const PHYSICAL_ASSET_TYPES = [
  ["REAL_ESTATE", "Real Estate / Home"],
  ["GOLD", "Gold"],
  ["SILVER", "Silver"],
  ["JEWELLERY", "Jewellery"],
  ["VEHICLE", "Vehicle"],
  ["COLLECTIBLE", "Collectible / Other Asset"],
] as const;

const ASSET_STATUSES = [
  ["ACTIVE", "Active"],
  ["INACTIVE", "Inactive"],
  ["CLOSED", "Sold / Disposed"],
] as const;

const COMMON_ASSET_TAGS: MultiSelectOption[] = [
  { value: "family", label: "family" },
  { value: "personal", label: "personal" },
  { value: "heirloom", label: "heirloom" },
  { value: "insured", label: "insured" },
  { value: "real-estate", label: "real-estate" },
  { value: "bullion", label: "bullion" },
];

const ASSET_PLACEHOLDERS: Record<string, { name: string; location: string; spec: string }> = {
  REAL_ESTATE: {
    name: "e.g. Primary Home / Apartment",
    location: "e.g. Mumbai / Self-occupied",
    spec: "e.g. 1200 sq ft, 3 BHK",
  },
  GOLD: {
    name: "e.g. 24K Gold Bars / Coins / SGB",
    location: "e.g. HDFC Locker / Home Safe",
    spec: "e.g. 50g · 24K (999)",
  },
  SILVER: {
    name: "e.g. Silver Bullion / Coins",
    location: "e.g. Home Safe / Bank Locker",
    spec: "e.g. 500g · 999 Fine",
  },
  JEWELLERY: {
    name: "e.g. Family Gold & Diamond Jewellery",
    location: "e.g. Bank Locker",
    spec: "e.g. 22K ornaments",
  },
  VEHICLE: {
    name: "e.g. Family Car",
    location: "e.g. Garage / Registered in MH",
    spec: "e.g. 2023 Sedan",
  },
  COLLECTIBLE: {
    name: "e.g. Watch / Art / Valuables",
    location: "e.g. Home Safe",
    spec: "e.g. Insured collectible",
  },
};

interface AssetFormState {
  name: string;
  type: string;
  status: string;
  currentBalance: string;
  currency: string;
  provider: string;
  category: string;
  startDate: string;
  notes: string;
  tags: string[];
}

function toInputValue(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

function toDateInputValue(value: unknown): string {
  if (!value) return "";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function parseTagsArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map(String).filter(Boolean);
  if (typeof val === "string") {
    return val
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function buildAssetForm(asset?: Partial<WealthAccountDTO> | null): AssetFormState {
  if (!asset) {
    return {
      name: "",
      type: "REAL_ESTATE",
      status: "ACTIVE",
      currentBalance: "0",
      currency: "INR",
      provider: "",
      category: "",
      startDate: "",
      notes: "",
      tags: [],
    };
  }

  return {
    name: toInputValue(asset.name),
    type: toInputValue(asset.type) || "REAL_ESTATE",
    status: toInputValue(asset.status) || "ACTIVE",
    currentBalance: toInputValue(asset.currentBalance),
    currency: toInputValue(asset.currency) || "INR",
    provider: toInputValue(asset.provider || asset.bankName),
    category: toInputValue(asset.category),
    startDate: toDateInputValue(asset.startDate),
    notes: toInputValue(asset.notes),
    tags: parseTagsArray(asset.tags),
  };
}

/**
 * Dedicated Blade modal for adding and editing physical / real-world assets
 * (Home / Real Estate, Gold, Silver, Jewellery, Vehicle, Collectibles).
 */
export function AssetFormModal({
  isOpen,
  onClose,
  asset,
  onSaved,
}: {
  isOpen: boolean;
  onClose: () => void;
  asset?: Partial<WealthAccountDTO> | null;
  onSaved?: () => void;
}) {
  const [form, setForm] = useState<AssetFormState>(() => buildAssetForm(asset));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEditing = Boolean(asset?.id);
  const copy = ASSET_PLACEHOLDERS[form.type] ?? ASSET_PLACEHOLDERS.COLLECTIBLE;
  const currencySymbol = getCurrencySymbol(form.currency);
  const currencyOptions = CURRENCY_OPTIONS.some((option) => option.code === form.currency)
    ? CURRENCY_OPTIONS
    : [...CURRENCY_OPTIONS, { code: form.currency, label: `${form.currency} — Custom` }];

  const update = <K extends keyof AssetFormState>(field: K, value: AssetFormState[K]) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!form.name.trim()) {
      setError("Asset name is required.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        isEditing ? `/api/wealth/accounts/${asset?.id}` : "/api/wealth/accounts",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: csrfHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(form),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save asset.");
      }

      onClose();
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save asset.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Blade
      open={isOpen}
      onClose={onClose}
      title={isEditing ? "Edit Physical Asset" : "Add Physical Asset"}
      description={
        isEditing
          ? "Update valuation and details for this asset."
          : "Track home, gold, silver, jewellery, vehicles, or valuables toward your net worth."
      }
      icon={<Gem className="h-4 w-4" />}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            <X className="w-4 h-4" />
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={loading || !form.name.trim()}>
            {loading ? (
              "Saving..."
            ) : (
              <>
                <Check className="w-4 h-4" />
                {isEditing ? "Save Changes" : "Add Asset"}
              </>
            )}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert variant="danger">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </Alert>
        )}

        <section className="rounded-xl border border-border-subtle bg-surface-muted/40 p-4">
          <div className="mb-4 flex items-start gap-3">
            <div className="rounded-lg bg-brand-subtle p-2 text-brand">
              <Gem className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-text-primary">Asset details</h3>
              <p className="mt-0.5 text-xs text-text-muted">
                The essentials used to calculate your net worth.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label className="mb-1.5 block">
                Asset Type <span className="text-danger">*</span>
              </Label>
              <Select
                value={form.type}
                onChange={(event) => update("type", event.target.value)}
                className="h-10 w-full"
              >
                {PHYSICAL_ASSET_TYPES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label className="mb-1.5 block">
                Asset Name <span className="text-danger">*</span>
              </Label>
              <Input
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
                placeholder={copy.name}
                className="h-10"
                autoFocus
              />
            </div>

            <div>
              <Label className="mb-1.5 block">Custodian / Location</Label>
              <Input
                value={form.provider}
                onChange={(event) => update("provider", event.target.value)}
                placeholder={copy.location}
                className="h-10"
              />
            </div>

            <div>
              <Label className="mb-1.5 block">Currency</Label>
              <Select
                value={form.currency}
                onChange={(event) => update("currency", event.target.value)}
                className="h-10 w-full"
              >
                {currencyOptions.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="sm:col-span-2">
              <Label className="mb-1.5 block">Current Valuation</Label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-text-muted">
                  {currencySymbol}
                </span>
                <Input
                  type="number"
                  step="0.01"
                  value={form.currentBalance}
                  onChange={(event) => update("currentBalance", event.target.value)}
                  placeholder="0.00"
                  className="h-12 pl-10 text-lg font-semibold"
                />
              </div>
              <p className="mt-1.5 text-xs text-text-muted">
                Enter the current estimated market value.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-border-subtle bg-surface-muted/40 p-4">
          <div className="mb-4 flex items-start gap-3">
            <div className="rounded-lg bg-brand-subtle p-2 text-brand">
              <Info className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-text-primary">Additional details</h3>
              <p className="mt-0.5 text-xs text-text-muted">
                Optional specifications, acquisition date, and storage details.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label className="mb-1.5 block">Status</Label>
              <Select
                value={form.status}
                onChange={(event) => update("status", event.target.value)}
                className="h-10 w-full"
              >
                {ASSET_STATUSES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label className="mb-1.5 block">Specs / Weight / Purity</Label>
              <Input
                value={form.category}
                onChange={(event) => update("category", event.target.value)}
                placeholder={copy.spec}
                className="h-10"
              />
            </div>

            <div>
              <Label className="mb-1.5 block">Acquisition / Purchase Date</Label>
              <Input
                type="date"
                value={form.startDate}
                onChange={(event) => update("startDate", event.target.value)}
                className="h-10"
              />
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-border-subtle bg-surface-muted/40 p-4">
          <div className="mb-4 flex items-start gap-3">
            <div className="rounded-lg bg-brand-subtle p-2 text-brand">
              <Tags className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-text-primary">Tags &amp; Notes</h3>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <Label className="mb-1.5 block">Tags</Label>
              <MultiSelectPills
                options={COMMON_ASSET_TAGS}
                value={form.tags}
                onChange={(vals) => update("tags", vals as string[])}
                allowCustom
                placeholder="Select or type tags and press Enter..."
              />
              <p className="mt-1.5 text-xs text-text-muted">
                Pick from suggestions or type custom tags and press Enter or comma.
              </p>
            </div>
            <div>
              <Label className="mb-1.5 block">Notes</Label>
              <Textarea
                value={form.notes}
                onChange={(event) => update("notes", event.target.value)}
                placeholder="Receipt info, hallmark number, property survey details, etc."
                className="h-32 w-full"
              />
            </div>
          </div>
        </section>
      </form>
    </Blade>
  );
}
