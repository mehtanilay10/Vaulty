"use client";

import jsQR from "jsqr";
import { AlertCircle, Camera, CheckCircle2, KeyRound, RefreshCw, Scan, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { useFeedback } from "@/components/providers/FeedbackProvider";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Modal } from "@/components/ui/Modal";
import { K, useTranslation } from "@/i18n";
import { generateTOTP, getTOTPRemainingSeconds, parseOtpAuthUri } from "@/lib/totp";

export interface Scanned2FAAccount {
  issuer: string;
  account: string;
  secret: string;
  algorithm?: string;
  digits?: number;
  period?: number;
}

interface QRScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanned: (account: Scanned2FAAccount) => void;
}

export function QRScannerModal({ isOpen, onClose, onScanned }: QRScannerModalProps) {
  const { t } = useTranslation();
  const { toast } = useFeedback();
  const [mode, setMode] = useState<"camera" | "upload" | "manual">("camera");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [isScanning, setIsScanning] = useState(false);

  // Manual entry state
  const [manualIssuer, setManualIssuer] = useState("");
  const [manualAccount, setManualAccount] = useState("");
  const [manualSecret, setManualSecret] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);
  const [previewCode, setPreviewCode] = useState<string | null>(null);

  // Preview countdown
  const [remainingSec, setRemainingSec] = useState(30);

  // Scanned result for confirmation
  const [detectedAccount, setDetectedAccount] = useState<Scanned2FAAccount | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  // Stop camera hardware streams without touching React state
  const stopCameraStreams = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  // Stop camera stream cleanly
  const stopCamera = useCallback(() => {
    stopCameraStreams();
    setIsScanning(false);
  }, [stopCameraStreams]);

  // Parse decoded QR text
  const processDecodedString = useCallback(
    async (text: string) => {
      const parsed = parseOtpAuthUri(text);
      if (parsed && parsed.secret) {
        const result: Scanned2FAAccount = {
          issuer: parsed.issuer || t(K.credentials.qr.fallbackIssuer),
          account: parsed.account || t(K.credentials.qr.fallbackAccount),
          secret: parsed.secret,
          algorithm: parsed.algorithm || "SHA1",
          digits: parsed.digits || 6,
          period: parsed.period || 30,
        };
        stopCamera();
        setDetectedAccount(result);
        return true;
      }

      // Check if it's a bare Base32 key
      const cleaned = text
        .trim()
        .toUpperCase()
        .replace(/[\s\-_=]/g, "");
      if (/^[A-Z2-7]{16,64}$/.test(cleaned)) {
        const result: Scanned2FAAccount = {
          issuer: t(K.credentials.qr.fallbackIssuer2fa),
          account: t(K.credentials.qr.fallbackAccount),
          secret: cleaned,
          digits: 6,
          period: 30,
        };
        stopCamera();
        setDetectedAccount(result);
        return true;
      }

      return false;
    },
    [stopCamera, t],
  );

  // Start camera and scanner loop
  const startCamera = useCallback(async () => {
    setCameraError(null);
    stopCamera();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute("playsinline", "true");
        await videoRef.current.play();
        setIsScanning(true);
      }
    } catch (err) {
      console.warn("[QR Scanner] Camera error:", err);
      setCameraError(t(K.credentials.qr.cameraError));
      setMode("upload");
    }
  }, [facingMode, stopCamera, t]);

  // Frame scanning loop with jsQR
  useEffect(() => {
    if (!isScanning || mode !== "camera") return;

    let active = true;

    const scanFrame = () => {
      if (!active) return;

      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: "dontInvert",
          });

          if (code && code.data) {
            processDecodedString(code.data).then((success) => {
              if (!success) {
                // Resume loop if not a valid TOTP QR
                if (active) {
                  animationFrameRef.current = requestAnimationFrame(scanFrame);
                }
              }
            });
            return;
          }
        }
      }

      if (active) {
        animationFrameRef.current = requestAnimationFrame(scanFrame);
      }
    };

    animationFrameRef.current = requestAnimationFrame(scanFrame);

    return () => {
      active = false;
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    };
  }, [isScanning, mode, processDecodedString]);

  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const [prevMode, setPrevMode] = useState(mode);
  if (isOpen !== prevIsOpen || mode !== prevMode) {
    setPrevIsOpen(isOpen);
    setPrevMode(mode);
    if (isOpen !== prevIsOpen && isOpen) {
      setDetectedAccount(null);
      setManualError(null);
    }
    if (!isOpen || mode !== "camera") {
      setIsScanning(false);
    }
  }

  // Lifecycle when modal opens/closes
  useEffect(() => {
    if (isOpen && mode === "camera") {
      const timer = setTimeout(() => {
        void startCamera();
      }, 0);
      return () => {
        clearTimeout(timer);
        stopCameraStreams();
      };
    }
    stopCameraStreams();
    return () => stopCameraStreams();
  }, [isOpen, mode, startCamera, stopCameraStreams]);

  // Handle uploaded image file for QR
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);

        if (code && code.data) {
          const success = await processDecodedString(code.data);
          if (!success) {
            toast(t(K.credentials.qr.alertInvalidQr), "error");
          }
        } else {
          toast(t(K.credentials.qr.alertNoQr), "error");
        }
      };
      img.src = evt.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const [prevManualSecretEmpty, setPrevManualSecretEmpty] = useState(() => !manualSecret.trim());
  const isManualSecretEmpty = !manualSecret.trim();
  if (isManualSecretEmpty !== prevManualSecretEmpty) {
    setPrevManualSecretEmpty(isManualSecretEmpty);
    if (isManualSecretEmpty) {
      setPreviewCode(null);
    }
  }

  // Live TOTP generator for manual entry preview
  useEffect(() => {
    if (!manualSecret.trim()) {
      return;
    }

    let active = true;
    const updatePreview = async () => {
      try {
        const code = await generateTOTP(manualSecret.trim());
        if (!active) return;
        setPreviewCode(code);
        setManualError(null);
      } catch {
        if (!active) return;
        setPreviewCode(null);
        setManualError(t(K.credentials.qr.errSecretFormat));
      }
    };

    void updatePreview();
    const interval = setInterval(() => {
      setRemainingSec(getTOTPRemainingSeconds());
      void updatePreview();
    }, 1000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [manualSecret, t]);

  // Confirm and submit scanned account
  const handleConfirmAccount = () => {
    if (detectedAccount) {
      onScanned(detectedAccount);
      onClose();
    }
  };

  // Submit manual account
  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualSecret.trim()) {
      setManualError(t(K.credentials.qr.errSecretRequired));
      return;
    }

    try {
      const account: Scanned2FAAccount = {
        issuer: manualIssuer.trim() || t(K.credentials.qr.fallbackIssuer),
        account: manualAccount.trim() || t(K.credentials.qr.fallbackAccount),
        secret: manualSecret.trim(),
        digits: 6,
        period: 30,
      };
      onScanned(account);
      onClose();
    } catch {
      setManualError(t(K.credentials.qr.errConfigure));
    }
  };

  return (
    <Modal
      open={isOpen}
      onClose={() => {
        stopCamera();
        onClose();
      }}
      title={t(K.credentials.qr.title)}
      description={t(K.credentials.qr.desc)}
      maxWidth="md"
    >
      <div className="space-y-4">
        {/* If an account has been detected, show the confirmation screen */}
        {detectedAccount ? (
          <div className="rounded-xl border border-success/30 bg-success/5 p-4 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success/20 text-success">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-text-primary">
                {t(K.credentials.qr.detectedTitle)}
              </h3>
              <p className="text-xs text-text-muted mt-1">{t(K.credentials.qr.detectedDesc)}</p>
            </div>

            <div className="rounded-lg border border-border-subtle bg-surface p-3 text-left space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-text-muted">{t(K.credentials.qr.issuerLabel)}</span>
                <span className="font-semibold text-text-primary">{detectedAccount.issuer}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-text-muted">{t(K.credentials.qr.accountLabel)}</span>
                <span className="font-mono text-text-secondary">{detectedAccount.account}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-text-muted">{t(K.credentials.qr.codeTypeLabel)}</span>
                <span className="text-brand font-medium">{t(K.credentials.qr.codeType)}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="ghost"
                onClick={() => {
                  setDetectedAccount(null);
                  if (mode === "camera") startCamera();
                }}
              >
                {t(K.credentials.qr.scanAgain)}
              </Button>
              <Button onClick={handleConfirmAccount}>{t(K.credentials.qr.saveToAuth)}</Button>
            </div>
          </div>
        ) : (
          <>
            {/* Mode switch tabs */}
            <div className="flex rounded-lg border border-border-subtle bg-surface-muted/50 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("camera");
                  startCamera();
                }}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                  mode === "camera"
                    ? "bg-surface text-text-primary shadow-xs"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                {t(K.credentials.qr.tabCamera)}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setMode("upload");
                }}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                  mode === "upload"
                    ? "bg-surface text-text-primary shadow-xs"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                {t(K.credentials.qr.tabUpload)}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setMode("manual");
                }}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                  mode === "manual"
                    ? "bg-surface text-text-primary shadow-xs"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                {t(K.credentials.qr.tabManual)}
              </button>
            </div>

            {/* Mode 1: Live Camera Scanner */}
            {mode === "camera" && (
              <div className="space-y-3">
                <div className="relative mx-auto aspect-square w-full max-w-[320px] overflow-hidden rounded-xl border border-border-subtle bg-black">
                  <video ref={videoRef} className="h-full w-full object-cover" muted />
                  <canvas ref={canvasRef} className="hidden" />

                  {/* Microsoft Authenticator-style targeting reticle */}
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-8">
                    <div className="relative h-48 w-48 rounded-xl border-2 border-brand/60 shadow-lg">
                      {/* Corner marks */}
                      <span className="absolute -top-1 -left-1 h-4 w-4 border-t-3 border-l-3 border-brand" />
                      <span className="absolute -top-1 -right-1 h-4 w-4 border-t-3 border-r-3 border-brand" />
                      <span className="absolute -bottom-1 -left-1 h-4 w-4 border-b-3 border-l-3 border-brand" />
                      <span className="absolute -bottom-1 -right-1 h-4 w-4 border-b-3 border-r-3 border-brand" />
                      {/* Scanning laser animation */}
                      <div className="h-px w-full bg-brand/70" />
                    </div>
                  </div>

                  {cameraError && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface/90 p-4 text-center">
                      <AlertCircle className="h-8 w-8 text-danger mb-2" />
                      <p className="text-xs text-text-secondary">{cameraError}</p>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs text-text-muted px-2">
                  <span>{t(K.credentials.qr.alignHint)}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
                      startCamera();
                    }}
                    className="inline-flex items-center gap-1 hover:text-text-primary transition-colors"
                  >
                    <RefreshCw className="h-3 w-3" /> {t(K.credentials.qr.switchCamera)}
                  </button>
                </div>
              </div>
            )}

            {/* Mode 2: Upload QR Image */}
            {mode === "upload" && (
              <div className="space-y-4 py-4">
                <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border-subtle hover:border-brand/50 bg-surface-muted/30 p-8 cursor-pointer transition-colors text-center">
                  <Scan className="h-10 w-10 text-brand mb-2" />
                  <span className="text-sm font-semibold text-text-primary">
                    {t(K.credentials.qr.uploadTitle)}
                  </span>
                  <span className="text-xs text-text-muted mt-1">
                    {t(K.credentials.qr.uploadHint)}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            )}

            {/* Mode 3: Manual Secret Key Entry */}
            {mode === "manual" && (
              <form onSubmit={handleManualSubmit} className="space-y-3 py-1">
                <div>
                  <Label htmlFor="issuer">{t(K.credentials.qr.issuerField)}</Label>
                  <Input
                    id="issuer"
                    placeholder={t(K.credentials.qr.issuerPlaceholder)}
                    value={manualIssuer}
                    onChange={(e) => setManualIssuer(e.target.value)}
                  />
                </div>

                <div>
                  <Label htmlFor="account">{t(K.credentials.qr.accountField)}</Label>
                  <Input
                    id="account"
                    placeholder={t(K.credentials.qr.accountPlaceholder)}
                    value={manualAccount}
                    onChange={(e) => setManualAccount(e.target.value)}
                  />
                </div>

                <div>
                  <Label htmlFor="secret">{t(K.credentials.qr.secretField)}</Label>
                  <Input
                    id="secret"
                    placeholder="e.g. JBSWY3DPEHPK3PXP"
                    className="font-mono"
                    value={manualSecret}
                    onChange={(e) => setManualSecret(e.target.value)}
                    required
                  />
                  {manualError && <p className="text-xs text-danger mt-1">{manualError}</p>}
                </div>

                {previewCode && (
                  <div className="rounded-lg border border-brand/20 bg-brand/5 p-3 flex items-center justify-between">
                    <div>
                      <p className="text-[11px] text-text-muted">
                        {t(K.credentials.qr.previewLabel)}
                      </p>
                      <p className="text-xl font-mono font-bold text-brand tracking-wider">
                        {previewCode.slice(0, 3)} {previewCode.slice(3)}
                      </p>
                    </div>
                    <span className="text-xs font-mono font-semibold text-text-muted">
                      {remainingSec}s
                    </span>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="ghost" type="button" onClick={onClose}>
                    {t(K.credentials.qr.cancel)}
                  </Button>
                  <Button type="submit" disabled={!manualSecret.trim() || !!manualError}>
                    {t(K.credentials.qr.saveAccount)}
                  </Button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
