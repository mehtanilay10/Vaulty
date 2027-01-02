"use client";

import { KeyRound, Plus, ShieldCheck, Trash2, UserCheck, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Switch } from "@/components/ui/Switch";
import { Tab, Tabs } from "@/components/ui/Tabs";
import { K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import { cn } from "@/lib/utils";

const fields = [
  ["firstName", K.settings.pdf.fieldFirstName],
  ["lastName", K.settings.pdf.fieldLastName],
  ["mobile", K.settings.pdf.fieldMobile],
  ["dateOfBirth", K.settings.pdf.fieldDob],
  ["pan", K.settings.pdf.fieldPan],
] as const;

type Template = { id: string; institution: string; pattern: string; enabled: boolean };
type PdfTab = "personal" | "templates";

export function PdfPasswordSettings() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<PdfTab>("personal");
  const [values, setValues] = useState<Record<string, string>>({});
  const [masked, setMasked] = useState<Record<string, string | null>>({});
  const [customName, setCustomName] = useState("");
  const [customValue, setCustomValue] = useState("");
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [clearFields, setClearFields] = useState<string[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/settings/pdf-passwords", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || t(K.settings.pdf.loadFailed));
        if (active) {
          setMasked(data.values || {});
          setTemplates(data.templates || []);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : t(K.settings.pdf.loadGeneric));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t]);

  const savedCustomEntries = useMemo(
    () =>
      Object.entries(masked)
        .filter(([key, val]) => key.startsWith("custom:") && val)
        .map(([key, val]) => ({ name: key.slice(7), maskedKey: key, maskedValue: val as string })),
    [masked],
  );

  const stagedCustomEntries = useMemo(
    () => Object.entries(customValues).map(([name, val]) => ({ name, length: val.length })),
    [customValues],
  );

  const availableTokens = useMemo(() => {
    const base = ["firstName", "lastName", "dateOfBirth", "pan", "mobile"];
    const customNames = new Set([
      ...savedCustomEntries.filter((e) => !clearFields.includes(e.maskedKey)).map((e) => e.name),
      ...stagedCustomEntries.map((e) => e.name),
    ]);
    return [...base, ...Array.from(customNames)];
  }, [savedCustomEntries, stagedCustomEntries, clearFields]);

  const addCustomValue = () => {
    const cleanName = customName.trim();
    if (!cleanName || !customValue) return;
    setClearFields((items) => items.filter((item) => item !== `custom:${cleanName}`));
    setCustomValues((current) => ({ ...current, [cleanName]: customValue }));
    setCustomName("");
    setCustomValue("");
  };

  const addTemplate = () =>
    setTemplates((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        institution: "",
        pattern: "{{firstName}}{{dateOfBirth}}",
        enabled: true,
      },
    ]);

  const save = async () => {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/settings/pdf-passwords", {
        method: "PUT",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          values,
          customValues,
          clearFields,
          templates,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t(K.settings.pdf.saveFailed));
      setMasked(data.values || {});
      setValues({});
      setCustomValues({});
      setClearFields([]);
      setCustomName("");
      setCustomValue("");
      setTemplates(data.templates || []);
      setMessage(t(K.settings.pdf.saved));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.settings.pdf.saveGeneric));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <p className="py-6 text-xs text-text-muted">{t(K.settings.pdf.loading)}</p>;
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-border-subtle bg-surface-muted/50 p-3.5 text-xs text-text-secondary">
        <div className="flex items-center gap-2 font-semibold text-text-primary">
          <ShieldCheck className="h-4 w-4 text-success" />
          <span>{t(K.settings.pdf.encTitle)}</span>
        </div>
        <p className="mt-1 leading-relaxed">{t(K.settings.pdf.encDesc)}</p>
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as PdfTab)}>
        <Tab
          value="personal"
          active={activeTab === "personal"}
          onClick={() => setActiveTab("personal")}
          icon={<UserCheck className="h-3.5 w-3.5" />}
        >
          <span>Personal Values</span>
          <span className="ml-1.5 rounded-full bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-text-secondary">
            {fields.filter(([k]) => Boolean(masked[k] || values[k])).length +
              savedCustomEntries.length +
              stagedCustomEntries.length}
          </span>
        </Tab>
        <Tab
          value="templates"
          active={activeTab === "templates"}
          onClick={() => setActiveTab("templates")}
          icon={<KeyRound className="h-3.5 w-3.5" />}
        >
          <span>Password Templates</span>
          <span className="ml-1.5 rounded-full bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-text-secondary">
            {templates.length}
          </span>
        </Tab>
      </Tabs>

      {activeTab === "personal" ? (
        <div className="space-y-5">
          {/* 5 Standard Personal Fields */}
          <div className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-text-primary">Personal Fields</h4>
              <span className="text-[11px] text-text-muted">
                Used as base tokens in password templates
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {fields.map(([key, label]) => {
                const isMarkedClear = clearFields.includes(key);
                const isSaved = Boolean(masked[key]) && !isMarkedClear;
                return (
                  <div key={key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Label htmlFor={`pdf-${key}`}>{t(label)}</Label>
                        <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
                          {`{{${key}}}`}
                        </code>
                      </div>
                      {masked[key] && (
                        <button
                          type="button"
                          className="text-[11px] font-medium text-danger hover:underline"
                          onClick={() =>
                            setClearFields((items) =>
                              isMarkedClear
                                ? items.filter((i) => i !== key)
                                : [...new Set([...items, key])],
                            )
                          }
                        >
                          {isMarkedClear ? "Undo" : t(K.settings.pdf.clearSaved)}
                        </button>
                      )}
                    </div>
                    <Input
                      id={`pdf-${key}`}
                      type="password"
                      autoComplete="off"
                      value={values[key] || ""}
                      onChange={(event) => {
                        setClearFields((items) => items.filter((item) => item !== key));
                        setValues((current) => ({ ...current, [key]: event.target.value }));
                      }}
                      placeholder={
                        isSaved
                          ? t(K.settings.pdf.savedPrefix, { value: masked[key] ?? "" })
                          : t(K.settings.pdf.notConfigured)
                      }
                    />
                    {isMarkedClear && (
                      <p className="text-[11px] text-warning">{t(K.settings.pdf.willClear)}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Custom Personal Values */}
          <div className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4">
            <div className="flex flex-col gap-0.5">
              <h4 className="text-sm font-semibold text-text-primary">
                {t(K.settings.pdf.customTitle)}
              </h4>
              <p className="text-xs text-text-muted">
                Add derived tokens (e.g. <code>first4Upper</code>, <code>dobDDMM</code>) or
                bank-specific customer IDs for templates.
              </p>
            </div>

            <div className="grid gap-2 rounded-lg border border-border-subtle bg-surface-muted/35 p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div className="space-y-1">
                <Label htmlFor="pdf-custom-token" className="text-[11px]">
                  Token name
                </Label>
                <Input
                  id="pdf-custom-token"
                  value={customName}
                  onChange={(event) =>
                    setCustomName(event.target.value.replace(/[^a-zA-Z0-9_-]/g, ""))
                  }
                  placeholder={t(K.settings.pdf.tokenPlaceholder)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pdf-custom-value" className="text-[11px]">
                  Value
                </Label>
                <Input
                  id="pdf-custom-value"
                  type="password"
                  autoComplete="off"
                  value={customValue}
                  onChange={(event) => setCustomValue(event.target.value)}
                  placeholder={t(K.settings.pdf.valuePlaceholder)}
                />
              </div>
              <Button
                variant="secondary"
                disabled={!customName.trim() || !customValue}
                onClick={addCustomValue}
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                {t(K.settings.pdf.addValue)}
              </Button>
            </div>

            {savedCustomEntries.length === 0 && stagedCustomEntries.length === 0 ? (
              <p className="py-2 text-center text-xs text-text-muted">
                No custom personal values added yet.
              </p>
            ) : (
              <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
                {stagedCustomEntries.map((entry) => (
                  <div
                    key={`staged-${entry.name}`}
                    className="flex items-center justify-between gap-3 bg-brand-subtle/25 px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] font-medium text-brand">
                        {`{{${entry.name}}}`}
                      </code>
                      <span className="font-mono text-text-muted">
                        {"•".repeat(Math.min(8, Math.max(4, entry.length)))}
                      </span>
                      <Badge variant="brand">Pending save</Badge>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCustomValues((prev) => {
                          const next = { ...prev };
                          delete next[entry.name];
                          return next;
                        })
                      }
                      className="rounded p-1 text-text-muted hover:bg-surface-muted hover:text-danger"
                      title="Remove"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}

                {savedCustomEntries.map((entry) => {
                  const willClear = clearFields.includes(entry.maskedKey);
                  return (
                    <div
                      key={entry.maskedKey}
                      className={cn(
                        "flex items-center justify-between gap-3 px-3 py-2 text-xs",
                        willClear && "bg-danger-subtle/30 opacity-75",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-text-primary">
                          {`{{${entry.name}}}`}
                        </code>
                        <span className="font-mono text-text-muted">{entry.maskedValue}</span>
                        {willClear && (
                          <Badge variant="warning">{t(K.settings.pdf.willClearOnSave)}</Badge>
                        )}
                      </div>
                      <button
                        type="button"
                        className="text-[11px] font-medium text-danger hover:underline"
                        onClick={() =>
                          setClearFields((items) =>
                            willClear
                              ? items.filter((i) => i !== entry.maskedKey)
                              : [...new Set([...items, entry.maskedKey])],
                          )
                        }
                      >
                        {willClear ? "Undo" : t(K.settings.pdf.clear)}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-text-primary">
                {t(K.settings.pdf.templatesTitle)}
              </h4>
              <p className="text-xs text-text-muted">
                {t(K.settings.pdf.templatesDescPre)} <code>{"{{firstName}}"}</code>,{" "}
                <code>{"{{dateOfBirth}}"}</code>, <code>{"{{pan}}"}</code>{" "}
                {t(K.settings.pdf.templatesDescPost)}
              </p>
            </div>
            <Button size="sm" variant="secondary" onClick={addTemplate}>
              <Plus className="mr-1 h-3.5 w-3.5" /> {t(K.settings.pdf.addTemplate)}
            </Button>
          </div>

          {/* Available Tokens Reference */}
          <div className="rounded-lg border border-border-subtle bg-surface-muted/35 px-3 py-2">
            <div className="mb-1.5 text-[11px] font-medium text-text-muted">Available tokens</div>
            <div className="flex flex-wrap gap-1.5">
              {availableTokens.map((tok) => (
                <code
                  key={tok}
                  className="rounded border border-border-subtle bg-surface px-1.5 py-0.5 font-mono text-[11px] text-text-secondary"
                >
                  {`{{${tok}}}`}
                </code>
              ))}
            </div>
          </div>

          {templates.length === 0 ? (
            <EmptyState
              icon={<KeyRound className="h-5 w-5" />}
              title="No password templates yet"
              description="Add an institution template (e.g. Kalupur -> {{pan}}) to unlock PDF statements automatically."
              action={
                <Button size="sm" variant="secondary" onClick={addTemplate}>
                  <Plus className="mr-1 h-3.5 w-3.5" /> {t(K.settings.pdf.addTemplate)}
                </Button>
              }
            />
          ) : (
            <div className="space-y-2">
              {templates.map((template, index) => (
                <div
                  key={template.id}
                  className={cn(
                    "flex flex-col gap-2.5 rounded-xl border border-border-subtle bg-surface p-3 transition-opacity sm:flex-row sm:items-center",
                    !template.enabled && "opacity-60",
                  )}
                >
                  <div className="flex items-center justify-between gap-2 sm:w-20 sm:shrink-0">
                    <span className="font-mono text-[11px] font-semibold text-text-muted">
                      #{index + 1}
                    </span>
                    <Switch
                      checked={template.enabled}
                      onChange={(checked: boolean) =>
                        setTemplates((items) =>
                          items.map((item) =>
                            item.id === template.id ? { ...item, enabled: checked } : item,
                          ),
                        )
                      }
                      aria-label={t(K.settings.pdf.enabled)}
                    />
                  </div>
                  <div className="sm:w-44 sm:shrink-0">
                    <Input
                      value={template.institution}
                      onChange={(event) =>
                        setTemplates((items) =>
                          items.map((item) =>
                            item.id === template.id
                              ? { ...item, institution: event.target.value }
                              : item,
                          ),
                        )
                      }
                      placeholder={t(K.settings.pdf.institutionPlaceholder)}
                      aria-label={`Template ${index + 1} institution`}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Input
                      value={template.pattern}
                      onChange={(event) =>
                        setTemplates((items) =>
                          items.map((item) =>
                            item.id === template.id
                              ? { ...item, pattern: event.target.value }
                              : item,
                          ),
                        )
                      }
                      placeholder="{{firstName}}{{dateOfBirth}}"
                      className="font-mono text-xs"
                      aria-label={`Template ${index + 1} pattern`}
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="self-end text-danger hover:bg-danger-subtle hover:text-danger sm:self-auto"
                    onClick={() =>
                      setTemplates((items) => items.filter((item) => item.id !== template.id))
                    }
                    title={t(K.settings.pdf.remove)}
                    aria-label={t(K.settings.pdf.remove)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {error && <Alert variant="danger">{error}</Alert>}
      {message && <Alert variant="success">{message}</Alert>}

      <div className="flex items-center justify-end border-t border-border-subtle pt-4">
        <Button onClick={save} disabled={saving}>
          {saving ? t(K.settings.pdf.saving) : t(K.settings.pdf.save)}
        </Button>
      </div>
    </div>
  );
}
