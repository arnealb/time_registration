import { appUrl } from "./invites";

// drive.file only gives access to files this app created itself.
const SCOPE = "openid email https://www.googleapis.com/auth/drive.file";
const redirectUri = () => `${appUrl()}/beheer/google/callback`;

export const googleConfigured = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export const consentUrl = (state: string) =>
  `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(), response_type: "code",
    scope: SCOPE, access_type: "offline", prompt: "consent", state,
  })}`;

type Tokens = { access_token: string; refresh_token?: string; id_token?: string; scope?: string };

async function requestTokens(params: Record<string, string>): Promise<Tokens> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, ...params }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Google login ${response.status}: ${(await response.text()).slice(0, 200)}`);
  return (await response.json()) as Tokens;
}

async function call(accessToken: string, url: string, body: string, contentType = "application/json") {
  const response = await fetch(url, {
    method: "POST", body, headers: { "content-type": contentType, authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Google ${response.status}: ${(await response.text()).slice(0, 300)}`);
  return (await response.json()) as { id: string };
}

const append = (accessToken: string, sheetId: string, rows: string[][]) =>
  // RAW keeps names and reasons as text, so they can never run as a formula.
  call(accessToken, `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    JSON.stringify({ values: rows }));

const SHEET_HEADER = ["Id", "Medewerker", "Winkel", "Type", "Tijdstip", "Geregistreerd op", "Bron", "Door", "Vervangt", "Geannuleerd", "Reden"];

/** Finishes the consent flow and makes a folder with an empty sheet in the boss's Drive. */
export async function setUpDrive(code: string, companyName: string) {
  const tokens = await requestTokens({ grant_type: "authorization_code", code, redirect_uri: redirectUri() });
  // Google lets people untick the Drive permission.
  if (!tokens.refresh_token || !tokens.scope?.includes("drive.file")) throw new Error("Drive permission was not given");
  const create = (file: object) => call(tokens.access_token, "https://www.googleapis.com/drive/v3/files", JSON.stringify(file));
  const folder = await create({ name: `Tijdsregistratie ${companyName}`, mimeType: "application/vnd.google-apps.folder" });
  const sheet = await create({ name: "Registraties", mimeType: "application/vnd.google-apps.spreadsheet", parents: [folder.id] });
  await append(tokens.access_token, sheet.id, [SHEET_HEADER]);
  // Straight from Google over TLS, so the token's signature needs no check.
  const claims = JSON.parse(Buffer.from(tokens.id_token?.split(".")[1] ?? "e30", "base64url").toString()) as { email?: string };
  return { refresh_token: tokens.refresh_token, account: claims.email ?? null, folder_id: folder.id, sheet_id: sheet.id };
}

export type Connection = { refresh_token: string; folder_id: string; sheet_id: string };
const accessToken = async (c: Connection) =>
  (await requestTokens({ grant_type: "refresh_token", refresh_token: c.refresh_token })).access_token;

export async function appendRows(connection: Connection, rows: string[][]) {
  await append(await accessToken(connection), connection.sheet_id, rows);
}

export async function uploadBackup(connection: Connection, name: string, content: string) {
  const boundary = `b${crypto.randomUUID()}`;
  const part = (json: string) => `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${json}\r\n`;
  await call(await accessToken(connection), "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
    `${part(JSON.stringify({ name, parents: [connection.folder_id] }))}${part(content)}--${boundary}--`,
    `multipart/related; boundary=${boundary}`);
}

export const revoke = (refreshToken: string) =>
  fetch("https://oauth2.googleapis.com/revoke", { method: "POST", body: new URLSearchParams({ token: refreshToken }), signal: AbortSignal.timeout(10_000) });
