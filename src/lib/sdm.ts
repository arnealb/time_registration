// NTAG 424 DNA Secure Dynamic Messaging, AES mode, encrypted UID + counter and
// a CMAC over an empty message (NXP AN12196).
import { createCipheriv, createDecipheriv, timingSafeEqual } from "node:crypto";

export type SdmKeys = { meta: Buffer; file: Buffer };

const ZERO_IV = Buffer.alloc(16);

function aesBlock(key: Buffer, block: Buffer) {
  const cipher = createCipheriv("aes-128-ecb", key, null).setAutoPadding(false);
  return Buffer.concat([cipher.update(block), cipher.final()]);
}

function shiftLeft(block: Buffer) {
  const out = Buffer.alloc(16);
  for (let i = 0; i < 16; i++) out[i] = ((block[i]! << 1) | ((block[i + 1] ?? 0) >> 7)) & 0xff;
  if (block[0]! & 0x80) out[15]! ^= 0x87;
  return out;
}

/** AES-CMAC (RFC 4493). */
export function cmac(key: Buffer, message: Buffer) {
  const k1 = shiftLeft(aesBlock(key, ZERO_IV));
  const blocks = Math.max(1, Math.ceil(message.length / 16));
  const complete = message.length > 0 && message.length % 16 === 0;
  const padded = Buffer.alloc(blocks * 16);
  message.copy(padded);
  if (!complete) padded[message.length] = 0x80;
  const subkey = complete ? k1 : shiftLeft(k1);
  for (let i = 0; i < 16; i++) padded[(blocks - 1) * 16 + i]! ^= subkey[i]!;

  let state: Buffer = Buffer.alloc(16);
  for (let b = 0; b < blocks; b++) {
    for (let i = 0; i < 16; i++) state[i]! ^= padded[b * 16 + i]!;
    state = aesBlock(key, state);
  }
  return state;
}

function tagMac(fileKey: Buffer, uidAndCounter: Buffer) {
  const sessionKey = cmac(fileKey, Buffer.concat([Buffer.from("3cc300010080", "hex"), uidAndCounter]));
  return cmac(sessionKey, Buffer.alloc(0)).filter((_, i) => i % 2 === 1);
}

/** Returns the tag's UID and tap counter, or null when the link is not genuine. */
export function verifyTagLink(picc: string, mac: string, keys: SdmKeys) {
  if (!/^[0-9a-f]{32}$/i.test(picc) || !/^[0-9a-f]{16}$/i.test(mac)) return null;
  const decipher = createDecipheriv("aes-128-cbc", keys.meta, ZERO_IV).setAutoPadding(false);
  const plain = Buffer.concat([decipher.update(Buffer.from(picc, "hex")), decipher.final()]);
  if (plain[0] !== 0xc7) return null; // UID and counter mirrored, 7-byte UID
  const uidAndCounter = plain.subarray(1, 11);
  if (!timingSafeEqual(Buffer.from(tagMac(keys.file, uidAndCounter)), Buffer.from(mac, "hex"))) return null;
  return { uid: uidAndCounter.toString("hex", 0, 7), counter: uidAndCounter.readUIntLE(7, 3) };
}

/** Does what the tag does. For tests and `npm run tap`. */
export function simulateTag(uid: string, counter: number, keys: SdmKeys) {
  const plain = Buffer.alloc(16);
  plain[0] = 0xc7;
  plain.write(uid, 1, "hex");
  plain.writeUIntLE(counter, 8, 3);
  const cipher = createCipheriv("aes-128-cbc", keys.meta, ZERO_IV).setAutoPadding(false);
  return {
    e: Buffer.concat([cipher.update(plain), cipher.final()]).toString("hex").toUpperCase(),
    c: Buffer.from(tagMac(keys.file, plain.subarray(1, 11))).toString("hex").toUpperCase(),
  };
}

export function keysFromEnv(): SdmKeys | null {
  const { NTAG_META_KEY: meta = "", NTAG_FILE_KEY: file = "" } = process.env;
  const valid = /^[0-9a-f]{32}$/i;
  if (!valid.test(meta) || !valid.test(file)) return null;
  return { meta: Buffer.from(meta, "hex"), file: Buffer.from(file, "hex") };
}
