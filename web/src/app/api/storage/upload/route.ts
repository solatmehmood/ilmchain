import { apiError, apiOk, requireApiAuth } from "@/lib/supabase/apiGuard";
import { matchesMagicBytes } from "@/lib/services/fileType";
import type { Role } from "@/lib/types/domain";

type AllowedBucket = "logos" | "avatars" | "student-photos" | "receipts";

const BUCKET_RULES: Record<
  AllowedBucket,
  {
    maxBytes: number;
    allowedMimes: Set<string>;
    allowedRoles: Role[];
    isPublic: boolean;
  }
> = {
  logos: {
    maxBytes: 300 * 1024, // 300 KB compressed WebP/PNG/JPG
    allowedMimes: new Set(["image/webp", "image/png", "image/jpeg"]),
    allowedRoles: ["superadmin", "group", "admin"],
    isPublic: true,
  },
  avatars: {
    maxBytes: 200 * 1024, // 200 KB compressed WebP/JPG/PNG
    allowedMimes: new Set(["image/webp", "image/jpeg", "image/png"]),
    allowedRoles: ["superadmin", "group", "admin", "accountant", "teacher", "parent"],
    isPublic: true,
  },
  "student-photos": {
    maxBytes: 200 * 1024, // 200 KB compressed WebP/JPG/PNG
    allowedMimes: new Set(["image/webp", "image/jpeg", "image/png"]),
    allowedRoles: ["admin"],
    isPublic: false,
  },
  receipts: {
    maxBytes: 500 * 1024, // 500 KB compressed WebP/JPG/PNG/PDF
    allowedMimes: new Set(["image/webp", "image/jpeg", "image/png", "application/pdf"]),
    allowedRoles: ["accountant", "admin"],
    isPublic: false,
  },
};

const EXT_BY_MIME: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/pdf": "pdf",
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["superadmin", "group", "admin", "accountant", "teacher", "parent"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return apiError("Expected multipart/form-data payload.", 400);
  }

  const bucketRaw = String(formData.get("bucket") ?? "").trim() as AllowedBucket;
  const rule = BUCKET_RULES[bucketRaw];
  if (!rule) {
    return apiError(
      "Invalid bucket. Allowed: logos, avatars, student-photos, receipts.",
      400
    );
  }

  if (!rule.allowedRoles.includes(guard.profile.role)) {
    return apiError(`Forbidden: your role cannot upload to '${bucketRaw}'.`, 403);
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return apiError("A compressed file is required in form field 'file'.", 400);
  }

  if (!rule.allowedMimes.has(file.type)) {
    return apiError(
      `Unsupported MIME type '${file.type}' for '${bucketRaw}'. Compress to WebP before uploading.`,
      400
    );
  }

  if (file.size <= 0 || file.size > rule.maxBytes) {
    return apiError(
      `File exceeds compressed size limit of ${Math.round(rule.maxBytes / 1024)} KB for '${bucketRaw}'.`,
      400
    );
  }

  const ext = EXT_BY_MIME[file.type] ?? "webp";
  const fileName = `${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}.${ext}`;

  let objectPath = "";
  if (bucketRaw === "avatars") {
    objectPath = `${guard.profile.id}/${fileName}`;
  } else if (bucketRaw === "logos") {
    const schoolScope =
      guard.profile.role === "superadmin"
        ? String(formData.get("schoolId") ?? "").trim()
        : guard.profile.school_id ?? "";
    if (!UUID_RE.test(schoolScope)) {
      return apiError("A valid UUID schoolId is required for logo uploads.", 400);
    }
    objectPath = `${schoolScope}/${fileName}`;
  } else {
    // student-photos & receipts require school_id + campus_id
    if (!guard.profile.school_id || !guard.profile.campus_id) {
      return apiError("School and campus scope are required.", 403);
    }
    objectPath = `${guard.profile.school_id}/${guard.profile.campus_id}/${fileName}`;
  }

  const arrayBuffer = await file.arrayBuffer();
  const headerBytes = new Uint8Array(arrayBuffer.slice(0, 16));
  if (!matchesMagicBytes(headerBytes, file.type)) {
    return apiError(
      `File content signature does not match declared MIME type '${file.type}'.`,
      400
    );
  }

  const { error: uploadErr } = await guard.supabase.storage
    .from(bucketRaw)
    .upload(objectPath, arrayBuffer, {
      contentType: file.type,
      cacheControl: "31536000",
      upsert: false,
    });

  if (uploadErr) {
    return apiError(uploadErr.message, 500);
  }

  let url: string | null = null;
  if (rule.isPublic) {
    const { data } = guard.supabase.storage.from(bucketRaw).getPublicUrl(objectPath);
    url = data.publicUrl;
  } else {
    const { data } = await guard.supabase.storage
      .from(bucketRaw)
      .createSignedUrl(objectPath, 60 * 60 * 24 * 7); // 7-day signed URL
    url = data?.signedUrl ?? null;
  }

  return apiOk(
    {
      bucket: bucketRaw,
      path: objectPath,
      url,
      sizeBytes: file.size,
      mimeType: file.type,
    },
    201
  );
}
