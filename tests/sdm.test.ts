import { describe, expect, it } from "vitest";
import { cmac, simulateTag, verifyTagLink } from "@/lib/sdm";

const zero = { meta: Buffer.alloc(16), file: Buffer.alloc(16) };
const e = "EF963FF7828658A599F3041510671E88";
const c = "94EED9EE65337086";

describe("tag links", () => {
  it("accepts NXP's AN12196 example", () => {
    expect(verifyTagLink(e, c, zero)).toEqual({ uid: "04de5f1eacc040", counter: 61 });
  });
  it("matches RFC 4493 CMAC examples", () => {
    const key = Buffer.from("2b7e151628aed2a6abf7158809cf4f3c", "hex");
    expect(cmac(key, Buffer.alloc(0)).toString("hex")).toBe("bb1d6929e95937287fa37d129b756746");
    expect(cmac(key, Buffer.from("6bc1bee22e409f96e93d7e117393172a", "hex")).toString("hex")).toBe("070a16b46b4d4144f79bdd9dd04a287c");
    expect(cmac(key, Buffer.from("6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e5130c81c46a35ce411", "hex")).toString("hex")).toBe("dfa66747de9ae63030ca32611497c827");
  });
  it("rejects a changed signature, changed data and malformed input", () => {
    expect(verifyTagLink(e, "94EED9EE65337087", zero)).toBeNull();
    expect(verifyTagLink("FF" + e.slice(2), c, zero)).toBeNull();
    expect(verifyTagLink("", "", zero)).toBeNull();
    expect(verifyTagLink(e + "00", c, zero)).toBeNull();
  });
  it("round-trips with two different keys, and not when they are swapped", () => {
    const keys = { meta: Buffer.alloc(16, 1), file: Buffer.alloc(16, 2) };
    const link = simulateTag("04a1b2c3d4e5f6", 70000, keys);
    expect(verifyTagLink(link.e, link.c, keys)).toEqual({ uid: "04a1b2c3d4e5f6", counter: 70000 });
    expect(verifyTagLink(link.e, link.c, { meta: keys.file, file: keys.meta })).toBeNull();
  });
});
