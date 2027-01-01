"use client";

import { AlertCircle, ArrowLeft, Check, Plus, Upload, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { CameraScanCaptureStep } from "@/components/my-vault/documents/CameraScanCaptureStep";
import { CameraScanCropStep } from "@/components/my-vault/documents/CameraScanCropStep";
import { CameraScanReviewStep } from "@/components/my-vault/documents/CameraScanReviewStep";
import { Alert } from "@/components/ui/Alert";
import { Blade } from "@/components/ui/Blade";
import { Button } from "@/components/ui/Button";
import { type MultiSelectOption } from "@/components/ui/MultiSelectPills";
import { K, type TranslationKey, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import { stitchBlobsToPdf } from "@/lib/scanner/pdf-stitcher";
import {
  calculateOutputDimensions,
  compressCanvasToBlob,
  detectDefaultQuad,
  detectDocumentQuad,
  generateThumbnailDataUrl,
  type QuadPoints,
  rotateCanvas,
  type ScanFilter,
  warpImageData,
} from "@/lib/scanner/perspective";

interface FolderOption {
  id: string;
  name: string;
  parentId?: string | null;
}

export interface ScannedPage {
  id: string;
  blob: Blob;
  thumbnail: string;
  previewUrl: string;
  size: number;
  originalSize: number;
}

const DOCUMENT_TAG_VALUES = [
  "identity",
  "finance",
  "taxes",
  "medical",
  "insurance",
  "legal",
  "receipt",
  "personal",
] as const;

type Step = "capture" | "crop" | "review";

interface AspectPreset {
  id: string;
  label: string;
  ratio: number | null; // height / width
}

const ASPECT_PRESETS: AspectPreset[] = [
  { id: "free", label: "", ratio: null },
  { id: "a4", label: "", ratio: 1.4142 },
  { id: "id", label: "", ratio: 0.63 },
  { id: "square", label: "", ratio: 1.0 },
];

const PRESET_LABEL_KEYS: Record<string, TranslationKey> = {
  free: K.documents.scan.presetFree,
  a4: K.documents.scan.presetA4,
  id: K.documents.scan.presetId,
  square: K.documents.scan.presetSquare,
};

const TAG_LABEL_KEYS: Record<string, TranslationKey> = {
  identity: K.documents.scan.tagIdentity,
  finance: K.documents.scan.tagFinance,
  taxes: K.documents.scan.tagTaxes,
  medical: K.documents.scan.tagMedical,
  insurance: K.documents.scan.tagInsurance,
  legal: K.documents.scan.tagLegal,
  receipt: K.documents.scan.tagReceipt,
  personal: K.documents.scan.tagPersonal,
};

export function CameraScanModal({
  isOpen,
  onClose,
  initialFolderId,
  targetDocumentId,
  targetDocumentName,
  onScanComplete,
  onAppendComplete,
}: {
  isOpen: boolean;
  onClose: () => void;
  initialFolderId?: string;
  targetDocumentId?: string;
  targetDocumentName?: string;
  onScanComplete?: (file: File) => void;
  onAppendComplete?: () => void;
}) {
  const { t, formatDate, formatDateTime } = useTranslation();
  const tagSuggestions = useMemo<MultiSelectOption[]>(
    () =>
      DOCUMENT_TAG_VALUES.map((value) => ({
        value,
        label: t(TAG_LABEL_KEYS[value] ?? K.documents.scan.tagPersonal),
      })),
    [t],
  );
  const aspectPresets = useMemo(
    () =>
      ASPECT_PRESETS.map((preset) => ({
        ...preset,
        label: t(PRESET_LABEL_KEYS[preset.id] ?? K.documents.scan.presetFree),
      })),
    [t],
  );
  const [step, setStep] = useState<Step>("capture");
  const [filter, setFilter] = useState<ScanFilter>("document");

  const autoDetectCornersForImage = (img: HTMLImageElement) => {
    try {
      const maxDim = 320;
      const scale = Math.min(maxDim / img.naturalWidth, maxDim / img.naturalHeight, 1);
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        const smallData = ctx.getImageData(0, 0, w, h);
        const detected = detectDocumentQuad(smallData, img.naturalWidth, img.naturalHeight);
        setCorners({
          topLeft: {
            x: detected.topLeft.x / img.naturalWidth,
            y: detected.topLeft.y / img.naturalHeight,
          },
          topRight: {
            x: detected.topRight.x / img.naturalWidth,
            y: detected.topRight.y / img.naturalHeight,
          },
          bottomRight: {
            x: detected.bottomRight.x / img.naturalWidth,
            y: detected.bottomRight.y / img.naturalHeight,
          },
          bottomLeft: {
            x: detected.bottomLeft.x / img.naturalWidth,
            y: detected.bottomLeft.y / img.naturalHeight,
          },
        });
        return;
      }
    } catch (err) {
      console.warn("Auto document corner detection failed, using fallback:", err);
    }

    const defaultQuad = detectDefaultQuad(img.naturalWidth, img.naturalHeight, 0.05);
    setCorners({
      topLeft: {
        x: defaultQuad.topLeft.x / img.naturalWidth,
        y: defaultQuad.topLeft.y / img.naturalHeight,
      },
      topRight: {
        x: defaultQuad.topRight.x / img.naturalWidth,
        y: defaultQuad.topRight.y / img.naturalHeight,
      },
      bottomRight: {
        x: defaultQuad.bottomRight.x / img.naturalWidth,
        y: defaultQuad.bottomRight.y / img.naturalHeight,
      },
      bottomLeft: {
        x: defaultQuad.bottomLeft.x / img.naturalWidth,
        y: defaultQuad.bottomLeft.y / img.naturalHeight,
      },
    });
  };
  const [error, setError] = useState<string | null>(null);

  // Multi-page stack
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [activeReviewPageIndex, setActiveReviewPageIndex] = useState<number>(0);
  const [draggedPageIndex, setDraggedPageIndex] = useState<number | null>(null);

  // Raw captured image for the current page being scanned
  const [rawImageSrc, setRawImageSrc] = useState<string | null>(null);
  const [rawImageDims, setRawImageDims] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [originalFileSize, setOriginalFileSize] = useState<number>(0);

  // Crop configuration (stored in normalized coordinates 0..1)
  const [corners, setCorners] = useState<QuadPoints>({
    topLeft: { x: 0.05, y: 0.05 },
    topRight: { x: 0.95, y: 0.05 },
    bottomRight: { x: 0.95, y: 0.95 },
    bottomLeft: { x: 0.05, y: 0.95 },
  });
  const [activeCorner, setActiveCorner] = useState<keyof QuadPoints | null>(null);
  const [aspectPreset, setAspectPreset] = useState<string>("free");
  const [rotationDegrees, setRotationDegrees] = useState<0 | 90 | 180 | 270>(0);
  const [isProcessing, setIsProcessing] = useState(false);

  // Upload metadata
  const [docName, setDocName] = useState("");
  const [tags, setTags] = useState<string[]>(["receipt"]);
  const [folders, setFolders] = useState<FolderOption[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState(initialFolderId || "");
  const [expiryDate, setExpiryDate] = useState("");
  const [generateAi, setGenerateAi] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cropContainerRef = useRef<HTMLDivElement>(null);
  const imageElementRef = useRef<HTMLImageElement>(null);

  // Fetch folders when modal opens
  useEffect(() => {
    if (isOpen && !targetDocumentId) {
      fetch("/api/folders")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!data) return;
          setFolders(data.folders || []);
          setSelectedFolderId((prev) =>
            !prev && data.folders?.length > 0 ? data.folders[0].id : prev,
          );
        })
        .catch(() => {});
    }
  }, [isOpen, targetDocumentId]);

  const [prevInitialFolderId, setPrevInitialFolderId] = useState(initialFolderId);
  if (initialFolderId !== prevInitialFolderId) {
    setPrevInitialFolderId(initialFolderId);
    if (initialFolderId) {
      setSelectedFolderId(initialFolderId);
    }
  }

  // Auto-trigger camera file picker on initial open if in capture step
  useEffect(() => {
    if (isOpen && step === "capture" && !rawImageSrc) {
      const timer = setTimeout(() => {
        fileInputRef.current?.click();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isOpen, step, rawImageSrc]);

  // Note: previewUrls are now base64 data URLs generated from outputCanvas,
  // ensuring previews never break due to premature URL.revokeObjectURL calls.

  const handleImageFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    if (!selectedFile.type.startsWith("image/")) {
      setError(t(K.documents.scan.errInvalidImage));
      return;
    }

    setOriginalFileSize(selectedFile.size);
    setError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const src = event.target?.result as string;
      const img = new Image();
      img.onload = () => {
        setRawImageSrc(src);
        setRawImageDims({ width: img.naturalWidth, height: img.naturalHeight });
        // Auto-detect document bounding corners like Lens/Google Scan
        autoDetectCornersForImage(img);

        // Set default document name if not already set
        if (!docName) {
          const now = new Date();
          const dateStr = formatDate(now, {
            month: "short",
            day: "numeric",
            year: "numeric",
          });
          const timeStr = formatDateTime(now, {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          });
          setDocName(t(K.documents.scan.defaultDocName, { date: dateStr, time: timeStr }));
        }
        setStep("crop");
      };
      img.onerror = () => {
        setError(t(K.documents.scan.errLoadImage));
      };
      img.src = src;
    };
    reader.onerror = () => {
      setError(t(K.documents.scan.errReadImage));
    };
    reader.readAsDataURL(selectedFile);
  };

  // Dragging corner points
  const handlePointerDown = (corner: keyof QuadPoints, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveCorner(corner);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!activeCorner || !cropContainerRef.current) return;
    const rect = cropContainerRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    setCorners((prev) => ({
      ...prev,
      [activeCorner]: { x, y },
    }));
    setAspectPreset("free");
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (activeCorner) {
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // Ignored
      }
      setActiveCorner(null);
    }
  };

  // Keyboard navigation for corner pins
  const handleKeyDown = (corner: keyof QuadPoints, e: React.KeyboardEvent) => {
    const stepSize = e.shiftKey ? 0.05 : 0.01;
    let dx = 0;
    let dy = 0;

    if (e.key === "ArrowLeft") dx = -stepSize;
    else if (e.key === "ArrowRight") dx = stepSize;
    else if (e.key === "ArrowUp") dy = -stepSize;
    else if (e.key === "ArrowDown") dy = stepSize;
    else return;

    e.preventDefault();
    setCorners((prev) => ({
      ...prev,
      [corner]: {
        x: Math.max(0, Math.min(1, prev[corner].x + dx)),
        y: Math.max(0, Math.min(1, prev[corner].y + dy)),
      },
    }));
    setAspectPreset("free");
  };

  // Reset corners to 5% inset
  const handleResetCorners = () => {
    setCorners({
      topLeft: { x: 0.05, y: 0.05 },
      topRight: { x: 0.95, y: 0.05 },
      bottomRight: { x: 0.95, y: 0.95 },
      bottomLeft: { x: 0.05, y: 0.95 },
    });
    setAspectPreset("free");
  };

  // Apply preset aspect ratio to crop quad in real-time
  const applyAspectPreset = (presetId: string) => {
    setAspectPreset(presetId);
    if (!rawImageDims.width || !rawImageDims.height) return;

    if (presetId === "free") {
      handleResetCorners();
      return;
    }

    const preset = aspectPresets.find((p) => p.id === presetId);
    if (!preset || !preset.ratio) return;

    const nw = rawImageDims.width;
    const nh = rawImageDims.height;
    const targetHOverW = preset.ratio;
    const imageHOverW = nh / nw;

    let normW = 0.84;
    let normH = normW * (targetHOverW / imageHOverW);

    if (normH > 0.9) {
      normH = 0.9;
      normW = normH * (imageHOverW / targetHOverW);
    }
    if (normW > 0.92) {
      normW = 0.92;
      normH = normW * (targetHOverW / imageHOverW);
    }

    const xOffset = Math.max(0.02, (1 - normW) / 2);
    const yOffset = Math.max(0.02, (1 - normH) / 2);

    setCorners({
      topLeft: { x: xOffset, y: yOffset },
      topRight: { x: xOffset + normW, y: yOffset },
      bottomRight: { x: xOffset + normW, y: yOffset + normH },
      bottomLeft: { x: xOffset, y: yOffset + normH },
    });
  };

  // Drag and drop page reordering in Review & Upload
  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedPageIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", index.toString());
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (draggedPageIndex === null || draggedPageIndex === targetIndex) return;

    setPages((prev) => {
      const copy = [...prev];
      const [movedPage] = copy.splice(draggedPageIndex, 1);
      copy.splice(targetIndex, 0, movedPage);
      return copy;
    });

    setActiveReviewPageIndex(targetIndex);
    setDraggedPageIndex(null);
  };

  // Rotate 90 degrees clockwise
  const handleRotate = () => {
    setRotationDegrees((prev) => {
      const next = (prev + 90) % 360;
      return next as 0 | 90 | 180 | 270;
    });
  };

  // Process current page from canvas
  const processCurrentPage = async (): Promise<ScannedPage | null> => {
    if (!rawImageSrc || !imageElementRef.current) return null;

    const img = imageElementRef.current;
    const nw = rawImageDims.width;
    const nh = rawImageDims.height;

    const pixelQuad: QuadPoints = {
      topLeft: { x: corners.topLeft.x * nw, y: corners.topLeft.y * nh },
      topRight: { x: corners.topRight.x * nw, y: corners.topRight.y * nh },
      bottomRight: { x: corners.bottomRight.x * nw, y: corners.bottomRight.y * nh },
      bottomLeft: { x: corners.bottomLeft.x * nw, y: corners.bottomLeft.y * nh },
    };

    const selectedPreset = ASPECT_PRESETS.find((p) => p.id === aspectPreset);
    const ratio = selectedPreset?.ratio ?? null;

    const { width: dstW, height: dstH } = calculateOutputDimensions(pixelQuad, ratio, 2048);

    const srcCanvas = document.createElement("canvas");
    srcCanvas.width = nw;
    srcCanvas.height = nh;
    const srcCtx = srcCanvas.getContext("2d", { willReadFrequently: true });
    if (!srcCtx) throw new Error("Canvas 2D context unavailable");
    srcCtx.drawImage(img, 0, 0, nw, nh);
    const srcData = srcCtx.getImageData(0, 0, nw, nh);

    const warpedData = warpImageData(srcData, pixelQuad, dstW, dstH, filter);

    let outputCanvas = document.createElement("canvas");
    outputCanvas.width = dstW;
    outputCanvas.height = dstH;
    const outputCtx = outputCanvas.getContext("2d");
    if (!outputCtx) throw new Error("Canvas context unavailable");
    outputCtx.putImageData(warpedData, 0, 0);

    if (rotationDegrees !== 0) {
      outputCanvas = rotateCanvas(outputCanvas, rotationDegrees);
    }

    const thumb = generateThumbnailDataUrl(outputCanvas, 200);
    const compressedBlob = await compressCanvasToBlob(outputCanvas, "image/jpeg", 0.85);
    const newPreviewUrl = outputCanvas.toDataURL("image/jpeg", 0.85);

    return {
      id: `page_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      blob: compressedBlob,
      thumbnail: thumb,
      previewUrl: newPreviewUrl,
      size: compressedBlob.size,
      originalSize: originalFileSize || compressedBlob.size,
    };
  };

  // Add next page
  const handleAddNextPage = async () => {
    setIsProcessing(true);
    setError(null);
    try {
      const page = await processCurrentPage();
      if (page) {
        setPages((prev) => [...prev, page]);
        setActiveReviewPageIndex(pages.length);
        setRawImageSrc(null);
        setStep("capture");
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    } catch (err) {
      console.error("Error adding page:", err);
      setError(t(K.documents.scan.errProcessPage));
    } finally {
      setIsProcessing(false);
    }
  };

  // Finish current page and go to review
  const handleFinishAndReview = async () => {
    setIsProcessing(true);
    setError(null);
    try {
      const page = await processCurrentPage();
      if (page) {
        setPages((prev) => {
          const next = [...prev, page];
          setActiveReviewPageIndex(next.length - 1);
          return next;
        });
        setRawImageSrc(null);
        setStep("review");
      }
    } catch (err) {
      console.error("Error processing document:", err);
      setError(t(K.documents.scan.errProcessDoc));
    } finally {
      setIsProcessing(false);
    }
  };

  // Reorder pages in review
  const handleMovePage = (index: number, direction: "left" | "right") => {
    const targetIdx = direction === "left" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= pages.length) return;

    setPages((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIdx];
      copy[targetIdx] = temp;
      return copy;
    });
    setActiveReviewPageIndex(targetIdx);
  };

  // Delete page in review
  const handleDeletePage = (index: number) => {
    if (pages.length <= 1) {
      setPages([]);
      setRawImageSrc(null);
      setStep("capture");
      return;
    }
    const pageToDelete = pages[index];
    if (pageToDelete?.previewUrl) URL.revokeObjectURL(pageToDelete.previewUrl);

    setPages((prev) => prev.filter((_, i) => i !== index));
    setActiveReviewPageIndex((prev) => (prev >= pages.length - 1 ? pages.length - 2 : prev));
  };

  // Upload or append to Google Drive
  const handleUploadOrAppend = async () => {
    if (pages.length === 0) {
      setError(t(K.documents.scan.errNoPages));
      return;
    }

    setIsUploading(true);
    setError(null);

    try {
      // If targetDocumentId is provided: APPEND mode
      if (targetDocumentId) {
        let fileToUpload: File;
        if (pages.length === 1) {
          fileToUpload = new File([pages[0].blob], "appended-page.jpg", {
            type: "image/jpeg",
          });
        } else {
          const pdfBlob = await stitchBlobsToPdf(pages.map((p) => p.blob));
          fileToUpload = new File([pdfBlob], "appended-pages.pdf", {
            type: "application/pdf",
          });
        }

        const formData = new FormData();
        formData.append("file", fileToUpload);

        const res = await fetch(`/api/documents/${targetDocumentId}/append-page`, {
          method: "POST",
          headers: csrfHeaders(),
          body: formData,
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || t(K.documents.scan.errAppendFailed));
        }

        if (onAppendComplete) onAppendComplete();
        handleClose();
        window.dispatchEvent(new CustomEvent("vaulty-document-uploaded"));
        return;
      }

      // NEW DOCUMENT UPLOAD
      if (!selectedFolderId) {
        setError(t(K.documents.scan.errSelectFolder));
        setIsUploading(false);
        return;
      }

      let uploadFile: File;
      const isMultiPage = pages.length > 1;

      if (isMultiPage) {
        const stitchedPdfBlob = await stitchBlobsToPdf(pages.map((p) => p.blob));
        const pdfFileName = `${docName.trim().replace(/[/\\?%*:|"<>]/g, "-") || "Scan"}.pdf`;
        uploadFile = new File([stitchedPdfBlob], pdfFileName, { type: "application/pdf" });
      } else {
        const jpgFileName = `${docName.trim().replace(/[/\\?%*:|"<>]/g, "-") || "Scan"}.jpg`;
        uploadFile = new File([pages[0].blob], jpgFileName, { type: "image/jpeg" });
      }

      if (onScanComplete) {
        onScanComplete(uploadFile);
      }

      const formData = new FormData();
      formData.append("file", uploadFile);
      formData.append("folderId", selectedFolderId);
      formData.append("name", docName || uploadFile.name.replace(/\.[^/.]+$/, ""));
      formData.append("tags", tags.join(","));
      if (expiryDate) formData.append("expiryDate", expiryDate);
      formData.append("generateAi", String(generateAi));
      if (pages[0]?.thumbnail) {
        formData.append("thumbnail", pages[0].thumbnail);
      }

      await new Promise<Record<string, unknown>>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/documents/upload");
        xhr.withCredentials = true;
        xhr.timeout = 5 * 60 * 1000;
        Object.entries(csrfHeaders()).forEach(([k, v]) => xhr.setRequestHeader(k, v));
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            setUploadProgress(Math.round((event.loaded / event.total) * 100));
          }
        };
        xhr.onerror = () => reject(new Error(t(K.documents.scan.errUploadNetwork)));
        xhr.ontimeout = () => reject(new Error(t(K.documents.scan.errUploadTimeout)));
        xhr.onload = () => {
          let payload: Record<string, unknown> = {};
          try {
            payload = JSON.parse(xhr.responseText);
          } catch {
            /* ignore non-json */
          }
          if (xhr.status >= 200 && xhr.status < 300) resolve(payload);
          else
            reject(
              new Error(
                typeof payload.error === "string"
                  ? payload.error
                  : t(K.documents.scan.errUploadFailed),
              ),
            );
        };
        xhr.send(formData);
      });

      handleClose();
      window.dispatchEvent(new CustomEvent("vaulty-document-uploaded"));
    } catch (err) {
      const msg = err instanceof Error ? err.message : t(K.documents.scan.errUploadFailed);
      setError(msg);
    } finally {
      setIsUploading(false);
    }
  };

  const handleClose = () => {
    setStep("capture");
    setRawImageSrc(null);
    pages.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setPages([]);
    setActiveReviewPageIndex(0);
    setOriginalFileSize(0);
    setError(null);
    setRotationDegrees(0);
    setUploadProgress(0);
    onClose();
  };

  const totalSize = useMemo(() => {
    return pages.reduce((sum, p) => sum + p.size, 0);
  }, [pages]);

  const totalOriginalSize = useMemo(() => {
    return pages.reduce((sum, p) => sum + p.originalSize, 0);
  }, [pages]);

  const savingsPct = useMemo(() => {
    if (!totalOriginalSize || !totalSize) return null;
    const diff = totalOriginalSize - totalSize;
    if (diff <= 0) return 0;
    return Math.round((diff / totalOriginalSize) * 100);
  }, [totalOriginalSize, totalSize]);

  return (
    <Blade
      open={isOpen}
      onClose={handleClose}
      size="xl"
      title={
        targetDocumentId
          ? targetDocumentName
            ? t(K.documents.scan.titleAppendNamed, { name: targetDocumentName })
            : t(K.documents.scan.titleAppend)
          : step === "capture"
            ? pages.length > 0
              ? t(K.documents.scan.titleScanPage, { n: pages.length + 1 })
              : t(K.documents.scan.titleScanDoc)
            : step === "crop"
              ? pages.length > 0
                ? t(K.documents.scan.titleCropPage, { n: pages.length + 1 })
                : t(K.documents.scan.titleCropDoc)
              : t(K.documents.scan.titleReview, {
                  n: pages.length,
                  plural:
                    pages.length === 1
                      ? t(K.documents.scan.pageWord)
                      : t(K.documents.scan.pagesWord),
                })
      }
      description={
        targetDocumentId
          ? t(K.documents.scan.descAppend)
          : step === "capture"
            ? t(K.documents.scan.descCapture)
            : step === "crop"
              ? t(K.documents.scan.descCrop)
              : pages.length > 1
                ? t(K.documents.scan.descReviewMulti)
                : t(K.documents.scan.descReviewSingle)
      }
      footer={
        step === "crop" ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-2.5">
            <Button
              variant="secondary"
              type="button"
              onClick={() => {
                setRawImageSrc(null);
                setStep("capture");
              }}
            >
              <ArrowLeft className="w-4 h-4" />
              {t(K.documents.scan.retake)}
            </Button>
            <div className="flex items-center gap-2 ml-auto">
              <Button
                variant="secondary"
                type="button"
                onClick={handleAddNextPage}
                disabled={isProcessing}
                className="gap-1.5"
              >
                <Plus className="w-4 h-4 text-brand" />
                <span>{t(K.documents.scan.addNextPage)}</span>
              </Button>
              <Button type="button" onClick={handleFinishAndReview} disabled={isProcessing}>
                {isProcessing ? (
                  t(K.documents.scan.processing)
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    {t(K.documents.scan.reviewFinish)}
                  </>
                )}
              </Button>
            </div>
          </div>
        ) : step === "review" ? (
          <div className="flex w-full items-center justify-between gap-3">
            <Button
              variant="secondary"
              type="button"
              onClick={() => {
                setRawImageSrc(null);
                setStep("capture");
              }}
              disabled={isUploading}
            >
              <Plus className="w-4 h-4" />
              {t(K.documents.scan.addMorePages)}
            </Button>
            <Button
              type="button"
              onClick={handleUploadOrAppend}
              disabled={isUploading || (!targetDocumentId && !selectedFolderId)}
            >
              {isUploading ? (
                t(K.documents.scan.savingPct, { pct: uploadProgress })
              ) : targetDocumentId ? (
                <>
                  <Upload className="w-4 h-4" />
                  {t(K.documents.scan.appendPages, {
                    n: pages.length,
                    plural:
                      pages.length === 1
                        ? t(K.documents.scan.pageWordCap)
                        : t(K.documents.scan.pagesWordCap),
                  })}
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  {pages.length > 1 ? t(K.documents.scan.uploadPdf) : t(K.documents.scan.uploadDoc)}
                </>
              )}
            </Button>
          </div>
        ) : (
          <Button variant="secondary" type="button" onClick={handleClose}>
            <X className="w-4 h-4" />
            {t(K.documents.scan.cancel)}
          </Button>
        )
      }
    >
      {/* Hidden native camera file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleImageFileSelect}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />

      {error && (
        <Alert variant="danger" className="mb-4">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </Alert>
      )}

      {/* STEP 1: CAPTURE */}
      {step === "capture" && (
        <CameraScanCaptureStep
          targetDocumentId={targetDocumentId}
          targetDocumentName={targetDocumentName}
          pageCount={pages.length}
          onOpenCamera={() => fileInputRef.current?.click()}
          onBackToReview={() => setStep("review")}
        />
      )}

      {/* STEP 2: CROP & PERSPECTIVE ADJUST */}
      {step === "crop" && rawImageSrc && (
        <CameraScanCropStep
          rawImageSrc={rawImageSrc}
          filter={filter}
          onFilterChange={setFilter}
          rotationDegrees={rotationDegrees}
          onRotate={handleRotate}
          onResetCorners={handleResetCorners}
          onAutoDetectCorners={() => {
            if (imageElementRef.current) {
              autoDetectCornersForImage(imageElementRef.current);
            }
          }}
          aspectPresets={aspectPresets}
          aspectPreset={aspectPreset}
          onApplyAspectPreset={applyAspectPreset}
          cropContainerRef={cropContainerRef}
          imageElementRef={imageElementRef}
          corners={corners}
          activeCorner={activeCorner}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerDown={handlePointerDown}
          onKeyDown={handleKeyDown}
          pageCount={pages.length}
        />
      )}

      {/* STEP 3: REVIEW & UPLOAD */}
      {step === "review" && (
        <CameraScanReviewStep
          targetDocumentId={targetDocumentId}
          pages={pages}
          totalSize={totalSize}
          savingsPct={savingsPct}
          draggedPageIndex={draggedPageIndex}
          activeReviewPageIndex={activeReviewPageIndex}
          onSelectPage={setActiveReviewPageIndex}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          onDragEnd={() => setDraggedPageIndex(null)}
          onMovePage={handleMovePage}
          onDeletePage={handleDeletePage}
          onAddPage={() => {
            setRawImageSrc(null);
            setStep("capture");
          }}
          docName={docName}
          onDocNameChange={setDocName}
          folders={folders}
          selectedFolderId={selectedFolderId}
          onSelectFolderId={setSelectedFolderId}
          tagSuggestions={tagSuggestions}
          tags={tags}
          onTagsChange={setTags}
          expiryDate={expiryDate}
          onExpiryDateChange={setExpiryDate}
          generateAi={generateAi}
          onGenerateAiChange={setGenerateAi}
          isUploading={isUploading}
          uploadProgress={uploadProgress}
        />
      )}
    </Blade>
  );
}
