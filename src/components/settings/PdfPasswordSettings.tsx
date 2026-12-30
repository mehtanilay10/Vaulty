"use client";

import { Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";

const fields = [
  ["firstName", K.settings.pdf.fieldFirstName],
  ["lastName", K.settings.pdf.fieldLastName],
  ["mobile", K.settings.pdf.fieldMobile],
  ["dateOfBirth", K.settings.pdf.fieldDob],
  ["pan", K.settings.pdf.fieldPan],
] as const;
type Template = { id: string; institution: string; pattern: string; enabled: boolean };

export function PdfPasswordSettings() {
  const { t } = useTranslation();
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

  if (loading) return <p className="text-xs text-text-muted">{t(K.settings.pdf.loading)}</p>;
  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-border-subtle bg-surface-muted p-3 text-xs text-text-secondary">
        <div className="flex items-center gap-2 font-semibold text-text-primary">
          <ShieldCheck className="h-4 w-4 text-success" /> {t(K.settings.pdf.encTitle)}
        </div>
        <p className="mt-1">{t(K.settings.pdf.encDesc)}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map(([key, label]) => (
          <div key={key} className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={`pdf-${key}`}>{t(label)}</Label>
              {masked[key] && (
                <button
                  type="button"
                  className="text-[11px] text-danger"
                  onClick={() => setClearFields((items) => [...new Set([...items, key])])}
                >
                  {t(K.settings.pdf.clearSaved)}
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
                masked[key]
                  ? t(K.settings.pdf.savedPrefix, { value: masked[key] })
                  : t(K.settings.pdf.notConfigured)
              }
            />
            {clearFields.includes(key) && (
              <p className="text-[10px] text-warning">{t(K.settings.pdf.willClear)}</p>
            )}
          </div>
        ))}
      </div>
      <div className="space-y-2">
        <h4 className="text-sm font-semibold text-text-primary">{t(K.settings.pdf.customTitle)}</h4>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <Input
            value={customName}
            onChange={(event) => setCustomName(event.target.value.replace(/[^a-zA-Z0-9_-]/g, ""))}
            placeholder={t(K.settings.pdf.tokenPlaceholder)}
          />
          <Input
            type="password"
            autoComplete="off"
            value={customValue}
            onChange={(event) => setCustomValue(event.target.value)}
            placeholder={t(K.settings.pdf.valuePlaceholder)}
          />
          <Button
            variant="secondary"
            disabled={!customName.trim() || !customValue}
            onClick={() => {
              setClearFields((items) => items.filter((item) => item !== `custom:${customName}`));
              setCustomValues((current) => ({ ...current, [customName]: customValue }));
              setCustomName("");
              setCustomValue("");
            }}
          >
            {t(K.settings.pdf.addValue)}
          </Button>
        </div>
        {Object.entries(masked)
          .filter(([key]) => key.startsWith("custom:"))
          .map(([key, value]) => (
            <div key={key} className="flex items-center gap-2 text-xs text-text-muted">
              <span className="flex-1">
                {key.slice(7)}: {value}
              </span>
              <button
                type="button"
                className="text-danger"
                onClick={() => setClearFields((items) => [...new Set([...items, key])])}
              >
                {t(K.settings.pdf.clear)}
              </button>
              {clearFields.includes(key) && (
                <span className="text-warning">{t(K.settings.pdf.willClearOnSave)}</span>
              )}
            </div>
          ))}
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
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
        {templates.map((template, index) => (
          <div key={template.id} className="grid gap-2 rounded-lg border border-border-subtle p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-text-secondary">
                {t(K.settings.pdf.templateN, { n: index + 1 })}
              </span>
              <Button
                size="sm"
                variant="danger"
                onClick={() =>
                  setTemplates((items) => items.filter((item) => item.id !== template.id))
                }
              >
                <Trash2 className="h-3.5 w-3.5" /> {t(K.settings.pdf.remove)}
              </Button>
            </div>
            <Input
              value={template.institution}
              onChange={(event) =>
                setTemplates((items) =>
                  items.map((item) =>
                    item.id === template.id ? { ...item, institution: event.target.value } : item,
                  ),
                )
              }
              placeholder={t(K.settings.pdf.institutionPlaceholder)}
            />
            <Input
              value={template.pattern}
              onChange={(event) =>
                setTemplates((items) =>
                  items.map((item) =>
                    item.id === template.id ? { ...item, pattern: event.target.value } : item,
                  ),
                )
              }
              placeholder="{{firstName}}{{dateOfBirth}}"
            />
            <label className="flex items-center gap-2 text-xs text-text-secondary">
              <input
                type="checkbox"
                checked={template.enabled}
                onChange={(event) =>
                  setTemplates((items) =>
                    items.map((item) =>
                      item.id === template.id ? { ...item, enabled: event.target.checked } : item,
                    ),
                  )
                }
              />{" "}
              {t(K.settings.pdf.enabled)}
            </label>
          </div>
        ))}
      </div>
      {error && <Alert variant="danger">{error}</Alert>}
      {message && <Alert variant="success">{message}</Alert>}
      <Button onClick={save} disabled={saving}>
        {saving ? t(K.settings.pdf.saving) : t(K.settings.pdf.save)}
      </Button>
    </div>
  );
}
