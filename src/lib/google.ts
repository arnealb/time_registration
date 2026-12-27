import { createSign } from "node:crypto";

const SCOPES = "https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive";
const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

export const googleConfigured = () =>
  Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_PRIVATE_KEY);

async function accessToken() {
  const now = Math.floor(Date.now() / 1000);
  const claim = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL, scope: SCOPES,
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  })}`;
  const key = process.env.GOOGLE_PRIVATE_KEY!.replace(/\\n/g, "\n");
  const assertion = `${claim}.${createSign("RSA-SHA256").update(claim).sign(key, "base64url")}`;
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Google login: ${response.status}`);
  return ((await response.json()) as { access_token: string }).access_token;
}

async function call(url: string, init: RequestInit) {
  const response = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", authorization: `Bearer ${await accessToken()}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Google ${response.status}: ${(await response.text()).slice(0, 300)}`);
}

/** RAW keeps names and reasons as text, so they can never run as a formula. */
export const appendRows = (sheetId: string, rows: string[][]) =>
  call(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: "POST", body: JSON.stringify({ values: rows }) });

/** Writes a new revision of a file the owner shared with the service account. */
export const updateDriveFile = (fileId: string, content: string) =>
  call(`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media&supportsAllDrives=true`,
    { method: "PATCH", body: content });
