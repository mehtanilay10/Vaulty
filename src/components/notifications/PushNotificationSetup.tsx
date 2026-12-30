"use client";

import { BellOff, BellRing } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";

function decodeVapidKey(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from([...raw].map((char) => char.charCodeAt(0)));
}

export function PushNotificationSetup() {
  const supported = useSyncExternalStore(
    () => () => {},
    () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window,
    () => false,
  );
  const iosNeedsInstall = useSyncExternalStore(
    () => () => {},
    () => {
      const isIos =
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
      return isIos && !standalone;
    },
    () => false,
  );
  const [configured, setConfigured] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { t } = useTranslation();

  useEffect(() => {
    if (!supported) return;
    fetch("/api/push/subscription", { cache: "no-store" })
      .then((response) => response.json())
      .then(async (data) => {
        setConfigured(Boolean(data.enabled && data.publicKey));
        const registration = await navigator.serviceWorker.getRegistration("/");
        const subscription = await registration?.pushManager.getSubscription();
        setSubscribed(Boolean(subscription));
      })
      .catch(() => setError(t(K.notifications.push.checkError)));
  }, [supported, t]);

  const enable = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const status = await Notification.requestPermission();
      if (status !== "granted") throw new Error(t(K.notifications.push.permissionError));
      const configResponse = await fetch("/api/push/subscription", { cache: "no-store" });
      const config = await configResponse.json();
      if (!configResponse.ok || !config.enabled || !config.publicKey)
        throw new Error(config.error || t(K.notifications.push.serverConfigError));
      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeVapidKey(config.publicKey),
      });
      const response = await fetch("/api/push/subscription", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(subscription.toJSON()),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t(K.notifications.push.enableError));
      setSubscribed(true);
      setMessage(t(K.notifications.push.enabledMsg));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.notifications.push.enableError));
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        const response = await fetch("/api/push/subscription", {
          method: "DELETE",
          headers: csrfHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        if (!response.ok) throw new Error(t(K.notifications.push.removeError));
        await subscription.unsubscribe();
      }
      setSubscribed(false);
      setMessage(t(K.notifications.push.disabledMsg));
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.notifications.push.disableError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-brand/15 bg-brand-subtle text-brand">
          <BellRing className="h-4 w-4" />
        </span>
        <div>
          <h3 className="text-sm font-semibold text-text-primary">
            {t(K.notifications.push.title)}
          </h3>
          <p className="mt-0.5 text-xs text-text-muted">{t(K.notifications.push.subtitle)}</p>
        </div>
      </div>
      {supported && configured && !iosNeedsInstall ? (
        subscribed ? (
          <Button size="sm" variant="secondary" onClick={disable} disabled={busy}>
            <BellOff className="mr-1.5 h-4 w-4" />
            {busy ? t(K.notifications.push.updating) : t(K.notifications.push.disable)}
          </Button>
        ) : (
          <Button size="sm" onClick={enable} disabled={busy}>
            <BellRing className="mr-1.5 h-4 w-4" />
            {busy ? t(K.notifications.push.enabling) : t(K.notifications.push.enable)}
          </Button>
        )
      ) : (
        <span className="text-xs text-text-muted">
          {iosNeedsInstall
            ? t(K.notifications.push.iosHint)
            : !supported
              ? t(K.notifications.push.unsupported)
              : t(K.notifications.push.notConfigured)}
        </span>
      )}
      {message && (
        <div className="basis-full">
          <Alert variant="success">{message}</Alert>
        </div>
      )}
      {error && (
        <div className="basis-full">
          <Alert variant="danger">{error}</Alert>
        </div>
      )}
    </section>
  );
}
