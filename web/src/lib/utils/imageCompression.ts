export type ImageCompressionPreset =
  | "student-photo"
  | "avatar"
  | "school-logo"
  | "voucher-receipt"
  | "general" | "payment-proof";

export interface CompressedImageResult {
  dataUrl: string;
  mimeType: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  savingsPct: number;
}

const PRESET_CONFIG: Record<
  ImageCompressionPreset,
  { maxDim: number; quality: number }
> = {
  "payment-proof": { maxDim: 1400, quality: 0.8 }, // text must stay readable
  "student-photo": { maxDim: 400, quality: 0.8 },
  avatar: { maxDim: 400, quality: 0.8 },
  "school-logo": { maxDim: 512, quality: 0.82 },
  "voucher-receipt": { maxDim: 1024, quality: 0.78 },
  general: { maxDim: 1200, quality: 0.8 },
};

const MAX_RAW_BYTES = 10 * 1024 * 1024; // 10 MB safety ceiling before compression

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  return Math.round((base64.length * 3) / 4);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Compresses an uploaded image File in the browser using an offscreen Canvas
 * into a compact WebP (preserving transparency for school logos), keeping
 * Supabase Storage usage ultra-low (~15-45 KB per image).
 */
export async function compressImageFile(
  file: File,
  preset: ImageCompressionPreset = "student-photo"
): Promise<CompressedImageResult> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a valid image file (PNG, JPG, or WebP).");
  }
  if (file.size > MAX_RAW_BYTES) {
    throw new Error("Image is too large (max 10 MB before compression).");
  }

  const { maxDim, quality } = PRESET_CONFIG[preset];

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read this image file."));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width || maxDim;
    const srcH = img.naturalHeight || img.height || maxDim;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Browser canvas compression is unavailable.");
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, width, height);

    // Prefer WebP (supports transparency for school logos + best compression)
    let mimeType = "image/webp";
    let dataUrl = canvas.toDataURL("image/webp", quality);
    if (!dataUrl.startsWith("data:image/webp")) {
      mimeType = preset === "school-logo" ? "image/png" : "image/jpeg";
      dataUrl = canvas.toDataURL(mimeType, quality);
    }

    const compressedBytes = estimateDataUrlBytes(dataUrl);
    const savingsPct =
      file.size > 0
        ? Math.max(0, Math.round(((file.size - compressedBytes) / file.size) * 100))
        : 0;

    return {
      dataUrl,
      mimeType,
      originalBytes: file.size,
      compressedBytes,
      width,
      height,
      savingsPct,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
