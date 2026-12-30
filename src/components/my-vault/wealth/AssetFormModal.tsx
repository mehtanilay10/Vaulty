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
import { K, useTranslation } from "@/i18n";
import { CURRENCY_OPTIONS } from "@/lib/constants";
import { csrfHeaders } from "@/lib/csrf-client";
import { getCurrencySymbol } from "@/lib/wealth";
import type { WealthAccountDTO } from "@/types";

const PHYSICAL_ASSET_TYPES = [
  "REAL_ESTATE",
  "GOLD",
  "SILVER",
  "JEWELLERY",
  "VEHICLE",
  "COLLECTIBLE",
] as const;

type AssetTypeValue = (typeof PHYSICAL_ASSET_TYPES)[number];

const ASSET_TYPE_KEYS: Record<AssetTypeValue, `wealth.modals.assetForm.types.${AssetTypeValue}`> = {
  REAL_ESTATE: K.wealth.modals.assetForm.types.REAL_ESTATE,
  GOLD: K.wealth.modals.assetForm.types.GOLD,
  SILVER: K.wealth.modals.assetForm.types.SILVER,
  JEWELLERY: K.wealth.modals.assetForm.types.JEWELLERY,
  VEHICLE: K.wealth.modals.assetForm.types.VEHICLE,
  COLLECTIBLE: K.wealth.modals.assetForm.types.COLLECTIBLE,
};

const ASSET_STATUSES = ["ACTIVE", "INACTIVE", "CLOSED"] as const;

const ASSET_STATUS_KEYS: Record<
  (typeof ASSET_STATUSES)[number],
  | typeof K.wealth.status.active
  | typeof K.wealth.status.inactive
  | typeof K.wealth.modals.assetForm.statusClosed
> = {
  ACTIVE: K.wealth.status.active,
  INACTIVE: K.wealth.status.inactive,
  CLOSED: K.wealth.modals.assetForm.statusClosed,
};

const PLACEHOLDER_KEYS: Record<
  AssetTypeValue,
  {
    name: `wealth.modals.assetForm.placeholders.${AssetTypeValue}.name`;
    location: `wealth.modals.assetForm.placeholders.${AssetTypeValue}.location`;
    spec: `wealth.modals.assetForm.placeholders.${AssetTypeValue}.spec`;
  }
> = {
  REAL_ESTATE: {
    name: K.wealth.modals.assetForm.placeholders.REAL_ESTATE.name,
    location: K.wealth.modals.assetForm.placeholders.REAL_ESTATE.location,
    spec: K.wealth.modals.assetForm.placeholders.REAL_ESTATE.spec,
  },
  GOLD: {
    name: K.wealth.modals.assetForm.placeholders.GOLD.name,
    location: K.wealth.modals.assetForm.placeholders.GOLD.location,
    spec: K.wealth.modals.assetForm.placeholders.GOLD.spec,
  },
  SILVER: {
    name: K.wealth.modals.assetForm.placeholders.SILVER.name,
    location: K.wealth.modals.assetForm.placeholders.SILVER.location,
    spec: K.wealth.modals.assetForm.placeholders.SILVER.spec,
  },
  JEWELLERY: {
    name: K.wealth.modals.assetForm.placeholders.JEWELLERY.name,
    location: K.wealth.modals.assetForm.placeholders.JEWELLERY.location,
    spec: K.wealth.modals.assetForm.placeholders.JEWELLERY.spec,
  },
  VEHICLE: {
    name: K.wealth.modals.assetForm.placeholders.VEHICLE.name,
    location: K.wealth.modals.assetForm.placeholders.VEHICLE.location,
    spec: K.wealth.modals.assetForm.placeholders.VEHICLE.spec,
  },
  COLLECTIBLE: {
    name: K.wealth.modals.assetForm.placeholders.COLLECTIBLE.name,
    location: K.wealth.modals.assetForm.placeholders.COLLECTIBLE.location,
    spec: K.wealth.modals.assetForm.placeholders.COLLECTIBLE.spec,
  },
};

const ASSET_TAG_LABEL_KEYS: Record<
  string,
  | typeof K.wealth.modals.assetForm.tagLabels.family
  | typeof K.wealth.modals.assetForm.tagLabels.personal
  | typeof K.wealth.modals.assetForm.tagLabels.heirloom
  | typeof K.wealth.modals.assetForm.tagLabels.insured
  | (typeof K.wealth.modals.assetForm.tagLabels)["real-estate"]
  | typeof K.wealth.modals.assetForm.tagLabels.bullion
> = {
  family: K.wealth.modals.assetForm.tagLabels.family,
  personal: K.wealth.modals.assetForm.tagLabels.personal,
  heirloom: K.wealth.modals.assetForm.tagLabels.heirloom,
  insured: K.wealth.modals.assetForm.tagLabels.insured,
  "real-estate": K.wealth.modals.assetForm.tagLabels["real-estate"],
  bullion: K.wealth.modals.assetForm.tagLabels.bullion,
};

const COMMON_ASSET_TAGS: MultiSelectOption[] = [
  { value: "family", label: "family" },
  { value: "personal", label: "personal" },
  { value: "heirloom", label: "heirloom" },
  { value: "insured", label: "insured" },
  { value: "real-estate", label: "real-estate" },
  { value: "bullion", label: "bullion" },
];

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
  const { t } = useTranslation();
  const [form, setForm] = useState<AssetFormState>(() => buildAssetForm(asset));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEditing = Boolean(asset?.id);
  const assetType = (PHYSICAL_ASSET_TYPES as readonly string[]).includes(form.type)
    ? (form.type as AssetTypeValue)
    : "COLLECTIBLE";
  const placeholderKeys = PLACEHOLDER_KEYS[assetType];
  const copy = {
    name: t(placeholderKeys.name),
    location: t(placeholderKeys.location),
    spec: t(placeholderKeys.spec),
  };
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
      setError(t(K.wealth.modals.assetForm.nameRequired));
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
        throw new Error(data.error || t(K.wealth.modals.assetForm.saveFailed));
      }

      onClose();
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.wealth.modals.assetForm.saveFailed));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Blade
      open={isOpen}
      onClose={onClose}
      title={
        isEditing ? t(K.wealth.modals.assetForm.editTitle) : t(K.wealth.modals.assetForm.addTitle)
      }
      description={
        isEditing ? t(K.wealth.modals.assetForm.editDesc) : t(K.wealth.modals.assetForm.addDesc)
      }
      icon={<Gem className="h-4 w-4" />}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            <X className="w-4 h-4" />
            {t(K.common.cancel)}
          </Button>
          <Button onClick={handleSubmit} disabled={loading || !form.name.trim()}>
            {loading ? (
              t(K.common.saving)
            ) : (
              <>
                <Check className="w-4 h-4" />
                {isEditing
                  ? t(K.wealth.modals.assetForm.saveChanges)
                  : t(K.wealth.modals.assetForm.addAssetBtn)}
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
              <h3 className="text-sm font-semibold text-text-primary">
                {t(K.wealth.modals.assetForm.detailsTitle)}
              </h3>
              <p className="mt-0.5 text-xs text-text-muted">
                {t(K.wealth.modals.assetForm.detailsDesc)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label className="mb-1.5 block">
                {t(K.wealth.modals.assetForm.assetTypeLabel)} <span className="text-danger">*</span>
              </Label>
              <Select
                value={form.type}
                onChange={(event) => update("type", event.target.value)}
                className="h-10 w-full"
              >
                {PHYSICAL_ASSET_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {t(ASSET_TYPE_KEYS[value])}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label className="mb-1.5 block">
                {t(K.wealth.modals.assetForm.assetNameLabel)} <span className="text-danger">*</span>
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
              <Label className="mb-1.5 block">{t(K.wealth.modals.assetForm.custodianLabel)}</Label>
              <Input
                value={form.provider}
                onChange={(event) => update("provider", event.target.value)}
                placeholder={copy.location}
                className="h-10"
              />
            </div>

            <div>
              <Label className="mb-1.5 block">{t(K.wealth.modals.assetForm.currencyLabel)}</Label>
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
              <Label className="mb-1.5 block">{t(K.wealth.modals.assetForm.valuationLabel)}</Label>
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
                {t(K.wealth.modals.assetForm.valuationHint)}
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
              <h3 className="text-sm font-semibold text-text-primary">
                {t(K.wealth.modals.assetForm.additionalTitle)}
              </h3>
              <p className="mt-0.5 text-xs text-text-muted">
                {t(K.wealth.modals.assetForm.additionalDesc)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label className="mb-1.5 block">{t(K.wealth.modals.assetForm.statusLabel)}</Label>
              <Select
                value={form.status}
                onChange={(event) => update("status", event.target.value)}
                className="h-10 w-full"
              >
                {ASSET_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {t(ASSET_STATUS_KEYS[value])}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label className="mb-1.5 block">{t(K.wealth.modals.assetForm.specsLabel)}</Label>
              <Input
                value={form.category}
                onChange={(event) => update("category", event.target.value)}
                placeholder={copy.spec}
                className="h-10"
              />
            </div>

            <div>
              <Label className="mb-1.5 block">
                {t(K.wealth.modals.assetForm.acquisitionLabel)}
              </Label>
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
              <h3 className="text-sm font-semibold text-text-primary">
                {t(K.wealth.modals.assetForm.tagsTitle)}
              </h3>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <Label className="mb-1.5 block">{t(K.wealth.modals.assetForm.tagsLabel)}</Label>
              <MultiSelectPills
                options={COMMON_ASSET_TAGS.map((opt) => ({
                  ...opt,
                  label: ASSET_TAG_LABEL_KEYS[opt.value]
                    ? t(ASSET_TAG_LABEL_KEYS[opt.value])
                    : opt.label,
                }))}
                value={form.tags}
                onChange={(vals) => update("tags", vals as string[])}
                allowCustom
                placeholder={t(K.wealth.modals.assetForm.tagsPlaceholder)}
              />
              <p className="mt-1.5 text-xs text-text-muted">
                {t(K.wealth.modals.assetForm.tagsHint)}
              </p>
            </div>
            <div>
              <Label className="mb-1.5 block">{t(K.common.notes)}</Label>
              <Textarea
                value={form.notes}
                onChange={(event) => update("notes", event.target.value)}
                placeholder={t(K.wealth.modals.assetForm.notesPlaceholder)}
                className="h-32 w-full"
              />
            </div>
          </div>
        </section>
      </form>
    </Blade>
  );
}
