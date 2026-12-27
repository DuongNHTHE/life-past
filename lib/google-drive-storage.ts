import { createHash, randomUUID } from "node:crypto";
const DRIVE = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
let cached: { token: string; expires: number } | undefined;
export function driveConfigured() {
  return [
    "GOOGLE_DRIVE_CLIENT_ID",
    "GOOGLE_DRIVE_CLIENT_SECRET",
    "GOOGLE_DRIVE_REFRESH_TOKEN",
    "GOOGLE_DRIVE_ROOT_FOLDER",
  ].every((k) => !!process.env[k]);
}
export function driveEnabled() {
  return process.env.STORAGE_DRIVER !== "local";
}
export class DriveOAuthError extends Error {
  constructor(public readonly status: number, public readonly code: string) {
    super("Drive OAuth refresh failed (HTTP " + status + ", " + code + ").");
  }
}

async function accessToken(force = false) {
  if (!driveConfigured())
    throw Error("Google Drive storage credentials are incomplete.");
  if (!force && cached && cached.expires > Date.now() + 60_000)
    return cached.token;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_DRIVE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_DRIVE_CLIENT_SECRET!,
      refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN!,
      grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!r.ok) {
    const data = await r.json().catch(() => null);
    const code = ["invalid_client", "invalid_grant", "unauthorized_client", "invalid_request"]
      .includes(data?.error) ? data.error : "unknown";
    throw new DriveOAuthError(r.status, code);
  }
  const data = await r.json();
  if (!data.access_token)
    throw Error("Drive OAuth response did not contain a token.");
  cached = {
    token: data.access_token,
    expires: Date.now() + Number(data.expires_in || 3600) * 1000,
  };
  return cached.token;
}
export type DriveHealth = {
  status: "unconfigured" | "healthy" | "warning" | "error";
  reason: string;
  checkedAt: string;
  quota: {
    used: number;
    limit: number | null;
    remaining: number | null;
  } | null;
  sharedDrive: boolean;
};

let healthCache: DriveHealth | undefined;
let healthInFlight: Promise<DriveHealth> | undefined;

export function parseDriveQuota(value: unknown): DriveHealth["quota"] {
  if (!value || typeof value !== "object") return null;
  const q = value as { usage?: string; limit?: string };
  function bytes(v?: string) {
    if (typeof v !== "string" || !/^\d+$/.test(v)) return null;
    const n = Number(v);
    return Number.isSafeInteger(n) && n >= 0 ? n : null;
  }
  const used = bytes(q.usage),
    limit = bytes(q.limit);
  if (used === null) return null;
  return {
    used,
    limit,
    remaining: limit === null ? null : Math.max(0, limit - used),
  };
}

/** Read-only probe: no uploads, deletions, or credential values returned. */
export async function probeDriveHealth(): Promise<DriveHealth> {
  const result: DriveHealth = {
    status: "unconfigured",
    reason: "credentials_missing",
    checkedAt: new Date().toISOString(),
    quota: null,
    sharedDrive: false,
  };
  if (!driveConfigured()) return result;
  let token: string;
  try {
    token = await accessToken(true);
  } catch {
    return { ...result, status: "error", reason: "oauth_failed" };
  }
  const get = (url: string) =>
    fetch(url, {
      headers: { Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  const [folder, about] = await Promise.allSettled([
    get(
      DRIVE +
        "/files/" +
        encodeURIComponent(process.env.GOOGLE_DRIVE_ROOT_FOLDER!) +
        "?supportsAllDrives=true&fields=mimeType,trashed,driveId,capabilities(canAddChildren)",
    ),
    get(DRIVE + "/about?fields=storageQuota"),
  ]);
  if (about.status === "fulfilled" && about.value.ok) {
    try {
      result.quota = parseDriveQuota((await about.value.json()).storageQuota);
    } catch {}
  }
  if (folder.status === "rejected")
    return { ...result, status: "error", reason: "network_failed" };
  if (!folder.value.ok) {
    if (folder.value.status === 401) cached = undefined;
    return {
      ...result,
      status: "error",
      reason:
        folder.value.status === 401
          ? "oauth_failed"
          : [403, 404].includes(folder.value.status)
            ? "folder_inaccessible"
            : "drive_failed",
    };
  }
  try {
    const f = await folder.value.json();
    result.sharedDrive = typeof f.driveId === "string" && !!f.driveId;
    if (f.trashed || f.mimeType !== "application/vnd.google-apps.folder")
      return { ...result, status: "error", reason: "folder_invalid" };
    if (f.capabilities?.canAddChildren !== true)
      return { ...result, status: "error", reason: "folder_readonly" };
  } catch {
    return { ...result, status: "error", reason: "drive_failed" };
  }
  if (!result.sharedDrive && result.quota?.remaining === 0)
    return { ...result, status: "warning", reason: "quota_full" };
  if (
    !result.sharedDrive &&
    result.quota?.limit &&
    result.quota.used / result.quota.limit >= 0.9
  )
    return { ...result, status: "warning", reason: "quota_low" };
  if (!result.quota)
    return { ...result, status: "warning", reason: "quota_unavailable" };
  return { ...result, status: "healthy", reason: "connected" };
}

export async function getDriveHealth() {
  if (!driveConfigured()) return probeDriveHealth();
  if (healthCache && Date.now() - Date.parse(healthCache.checkedAt) < 60_000)
    return healthCache;
  if (!healthInFlight) {
    healthInFlight = probeDriveHealth()
      .then((value) => (healthCache = value))
      .finally(() => {
        healthInFlight = undefined;
      });
  }
  return healthInFlight;
}
async function request(url: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + (await accessToken()));
  const response = await fetch(url, {
    ...init,
    headers,
    signal: AbortSignal.timeout(120_000),
  });
  if (response.status === 401) cached = undefined;
  return response;
}
export async function allocateDriveIds(count: number): Promise<string[]> {
  const r = await request(
    DRIVE + "/files/generateIds?space=drive&count=" + count,
  );
  if (!r.ok) throw Error("Drive ID allocation failed (HTTP " + r.status + ").");
  const data = await r.json();
  if (!Array.isArray(data.ids) || data.ids.length !== count)
    throw Error("Invalid Drive IDs.");
  return data.ids;
}
export function verifyDriveFile(
  data: {
    id?: string;
    size?: string | number;
    md5Checksum?: string;
    trashed?: boolean;
  },
  id: string,
  bytes: Buffer,
) {
  const md5 = createHash("md5").update(bytes).digest("hex");
  if (
    data.id !== id ||
    data.trashed ||
    Number(data.size) !== bytes.length ||
    data.md5Checksum?.toLowerCase() !== md5
  )
    throw Error("Drive file checksum or size did not match the local file.");
}
export async function uploadVerified(
  id: string,
  name: string,
  mimeType: string,
  bytes: Buffer,
) {
  const boundary = "our-story-" + randomUUID();
  const metadata = {
    id,
    name,
    mimeType,
    parents: [process.env.GOOGLE_DRIVE_ROOT_FOLDER],
  };
  const body = Buffer.concat([
    Buffer.from(
      "--" +
        boundary +
        "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" +
        JSON.stringify(metadata) +
        "\r\n--" +
        boundary +
        "\r\nContent-Type: " +
        mimeType +
        "\r\n\r\n",
    ),
    bytes,
    Buffer.from("\r\n--" + boundary + "--\r\n"),
  ]);
  const r = await request(
    UPLOAD +
      "/files?uploadType=multipart&supportsAllDrives=true&fields=id,size,md5Checksum,trashed",
    {
      method: "POST",
      headers: { "Content-Type": "multipart/related; boundary=" + boundary },
      body: new Uint8Array(body),
    },
  );
  // A generated ID is persisted before the first attempt. A conflict can mean
  // the earlier upload succeeded but its response was lost.
  if (r.status !== 409 && !r.ok)
    throw Error("Drive upload failed (HTTP " + r.status + ").");
  const check = await request(
    DRIVE +
      "/files/" +
      encodeURIComponent(id) +
      "?supportsAllDrives=true&fields=id,size,md5Checksum,trashed",
  );
  if (!check.ok)
    throw Error("Drive verification failed (HTTP " + check.status + ").");
  verifyDriveFile(await check.json(), id, bytes);
}
export async function downloadDriveFile(id: string) {
  const r = await request(
    DRIVE +
      "/files/" +
      encodeURIComponent(id) +
      "?alt=media&supportsAllDrives=true",
  );
  if (!r.ok) throw Error("Drive download failed (HTTP " + r.status + ").");
  return Buffer.from(await r.arrayBuffer());
}
export async function trashDriveFile(id: string) {
  const r = await request(
    DRIVE + "/files/" + encodeURIComponent(id) + "?supportsAllDrives=true",
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trashed: true }),
    },
  );
  if (r.status !== 404 && !r.ok)
    throw Error("Drive trash failed (HTTP " + r.status + ").");
}
