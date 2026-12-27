import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { consentUrl, setUpDrive, uploadBackup } from "@/lib/google";

type Call = { url: string; headers: Headers; body: string };
let calls: Call[];
let scope: string;

beforeEach(() => {
  calls = [];
  scope = "openid email https://www.googleapis.com/auth/drive.file";
  vi.stubEnv("GOOGLE_CLIENT_ID", "client");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret");
  vi.stubEnv("APP_URL", "https://app.example");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, headers: new Headers(init.headers), body: String(init.body) });
    const id_token = `x.${Buffer.from(JSON.stringify({ email: "boss@example.com" })).toString("base64url")}.x`;
    return Response.json(url.includes("/token") ? { access_token: "access", refresh_token: "refresh", scope, id_token } : { id: `file${calls.length}` });
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("asks only for files the app makes itself, and for lasting access", () => {
  const query = new URL(consentUrl("state")).searchParams;
  expect(query.get("scope")).toBe("openid email https://www.googleapis.com/auth/drive.file");
  expect(query.get("access_type")).toBe("offline");
  expect(query.get("redirect_uri")).toBe("https://app.example/beheer/google/callback");
});

it("makes a folder with a sheet inside it", async () => {
  const connection = await setUpDrive("code", "Schoenen");
  expect(connection).toEqual({ refresh_token: "refresh", account: "boss@example.com", folder_id: "file2", sheet_id: "file3" });
  expect(JSON.parse(calls[2]!.body)).toMatchObject({ parents: ["file2"] });
  expect(calls[3]!.url).toContain("/spreadsheets/file3/values/A1:append?valueInputOption=RAW");
  expect(calls[3]!.headers.get("authorization")).toBe("Bearer access");
});

it("refuses a connection without the Drive permission", async () => {
  scope = "openid email";
  await expect(setUpDrive("code", "Schoenen")).rejects.toThrow("Drive permission");
});

it("uploads a backup as valid multipart into the folder", async () => {
  await uploadBackup({ refresh_token: "r", folder_id: "folder", sheet_id: "s" }, "backup.json", '{"a":"é"}');
  const { headers, body } = calls[1]!;
  const boundary = headers.get("content-type")!.split("boundary=")[1]!;
  const parts = body.split(`--${boundary}`).slice(1, -1).map((p) => p.split("\r\n\r\n")[1]!.trim());
  expect(parts.map((p) => JSON.parse(p))).toEqual([{ name: "backup.json", parents: ["folder"] }, { a: "é" }]);
  expect(body.endsWith(`--${boundary}--`)).toBe(true);
});
