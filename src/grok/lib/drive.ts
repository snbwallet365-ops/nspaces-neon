// @ts-nocheck
/**
 * Google Drive client for the workspace.
 *
 * A Drive file list belongs to a person, so this needs OAuth consent — a Google
 * API key alone cannot read private Drive files. The token lives in this browser
 * (localStorage) and every call is proxied through /api/drive so the token is
 * never put in a URL that gets logged.
 */

const TOKEN_KEY = "nspaces.drive.token.v1";

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  iconLink?: string;
}

export function getDriveToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setDriveToken(token: string) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage blocked */
  }
}

export function driveConnected(): boolean {
  return !!getDriveToken();
}

/** OAuth client id from build env — set VITE_GOOGLE_CLIENT_ID in Lovable secrets. */
export const GOOGLE_CLIENT_ID: string = String((import.meta as any).env?.VITE_GOOGLE_CLIENT_ID || "");

/**
 * Ask Google for a short-lived Drive token using the implicit flow.
 * Requires an OAuth client with the Drive scope allowed for this origin.
 */
export function connectDrive(): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!GOOGLE_CLIENT_ID) {
      reject(new Error("Set VITE_GOOGLE_CLIENT_ID first: a Google OAuth client id is required for Drive access."));
      return;
    }
    const redirect = window.location.origin;
    const scope = "https://www.googleapis.com/auth/drive.file";
    const url =
      "https://accounts.google.com/o/oauth2/v2/auth" +
      `?client_id=${encodeURIComponent(GOOGLE_CLIENT_ID)}` +
      `&redirect_uri=${encodeURIComponent(redirect)}` +
      "&response_type=token&include_granted_scopes=true" +
      `&scope=${encodeURIComponent(scope)}` +
      "&prompt=consent";

    const popup = window.open(url, "drive-connect", "width=520,height=640");
    if (!popup) {
      reject(new Error("Popup blocked. Allow popups for this site and try again."));
      return;
    }
    const started = Date.now();
    const timer = setInterval(() => {
      try {
        const href = popup.location.href;
        if (href && href.includes("access_token=")) {
          const hash = popup.location.hash || "";
          const token = new URLSearchParams(hash.replace(/^#/, "")).get("access_token") || "";
          clearInterval(timer);
          popup.close();
          if (token) {
            setDriveToken(token);
            resolve(token);
          } else reject(new Error("Google did not return a token."));
        }
      } catch {
        /* still on Google's origin */
      }
      if (Date.now() - started > 180000) {
        clearInterval(timer);
        popup.close();
        reject(new Error("Drive sign-in timed out."));
      }
    }, 500);
  });
}

async function call(path: string, init: RequestInit = {}) {
  const token = getDriveToken();
  const res = await fetch(`/api/drive/${path}`, {
    ...init,
    headers: {
      ...(init.headers || {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) throw new Error(json.error || `Drive ${res.status}`);
  return json;
}

export async function listDriveFiles(query = ""): Promise<{ files: DriveFile[]; mode: "oauth" | "api-key" }> {
  const q = query ? `&q=${encodeURIComponent(query)}` : "";
  return call(`list?limit=30${q}`);
}

export async function uploadToDrive(file: File, folderId?: string): Promise<DriveFile> {
  const form = new FormData();
  form.append("file", file);
  if (folderId) form.append("folderId", folderId);
  const json = await call("upload", { method: "POST", body: form });
  return json.file as DriveFile;
}

export async function downloadFromDrive(fileId: string, name: string) {
  const token = getDriveToken();
  const res = await fetch(`/api/drive/download?fileId=${encodeURIComponent(fileId)}`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw new Error(j.error || `Download failed (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name || "drive-file";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function createDoc(title: string, content: string): Promise<{ fileId: string; url: string }> {
  const r = await fetch("/api/drive/doc-create", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${getDriveToken()}` },
    body: JSON.stringify({ title, content }),
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || `Create failed (${r.status})`);
  return { fileId: j.fileId, url: j.url };
}

export async function readDoc(fileId: string): Promise<{ title: string; text: string }> {
  const r = await fetch(`/api/drive/doc?fileId=${encodeURIComponent(fileId)}`, { headers: { authorization: `Bearer ${getDriveToken()}` } });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || `Read failed (${r.status})`);
  return { title: j.title || "", text: j.text || "" };
}

export async function updateDoc(fileId: string, content: string): Promise<{ url: string }> {
  const r = await fetch("/api/drive/doc-update", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${getDriveToken()}` },
    body: JSON.stringify({ fileId, content }),
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || `Update failed (${r.status})`);
  return { url: j.url };
}

export const isGoogleDoc = (f: { mimeType?: string }) => (f.mimeType || "") === "application/vnd.google-apps.document";

export async function cloneDriveFile(fileId: string, name?: string): Promise<{ fileId: string; name: string; url: string }> {
  const r = await fetch("/api/drive/clone", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${getDriveToken()}` },
    body: JSON.stringify({ fileId, name }),
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || `Clone failed (${r.status})`);
  return { fileId: j.fileId, name: j.name || "", url: j.url || "" };
}
