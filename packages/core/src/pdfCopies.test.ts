import { describe, expect, it } from "vitest";
import { FolderCatalog, catalogFileName } from "./catalog";
import { FolderRemoteStore, type FolderAdapter } from "./folder";
import {
  MAX_PDF_COPY_BYTES,
  ORPHAN_GRACE_MS,
  canHoldPdfs,
  maxCopyBytes,
  orphanedCopies,
  isPdfCopyName,
  pdfCopyName,
  uploadMissingPdfs,
  type BinaryFolder,
} from "./pdfCopies";

class Mem implements BinaryFolder {
  files = new Map<string, string>();
  bytes = new Map<string, Uint8Array>();
  writes: string[] = [];
  failFor = new Set<string>();
  async list() {
    return [...this.files.keys(), ...this.bytes.keys()];
  }
  async read(n: string) {
    return this.files.get(n);
  }
  async write(n: string, c: string) {
    this.files.set(n, c);
  }
  async readBytes(n: string) {
    return this.bytes.get(n);
  }
  async writeBytes(n: string, d: Uint8Array) {
    if (this.failFor.has(n)) throw new Error("full");
    this.writes.push(n);
    this.bytes.set(n, d);
  }
}

const FP = "a1b2c3d4e5f60718293a4b5c6d7e8f90";

describe("PDF copy names", () => {
  it("are built from the fingerprint and recognised again", () => {
    const name = pdfCopyName(FP)!;
    expect(name).toBe(`pdf.${FP}.glimmark.pdf`);
    expect(isPdfCopyName(name)).toBe(true);
    expect(name.includes(".glimmark")).toBe(true);
  });

  it("refuse fingerprints that could be read as a path", () => {
    expect(pdfCopyName("../x")).toBeUndefined();
    expect(pdfCopyName("a/b")).toBeUndefined();
    expect(pdfCopyName("")).toBeUndefined();
    expect(isPdfCopyName("pdf.../x.glimmark.pdf")).toBe(false);
    expect(isPdfCopyName("holiday.pdf")).toBe(false);
    expect(isPdfCopyName(`${FP}.dev.glimmark.json`)).toBe(false);
  });

  it("are never read as highlights or as a catalog", async () => {
    const folder = new Mem();
    folder.files.set(`pdf.${FP}.glimmark.pdf`, "not json");
    expect(await new FolderRemoteStore(folder, "dev").get(FP)).toBeUndefined();
    expect(await new FolderRemoteStore(folder, "dev").get("pdf")).toBeUndefined();
    expect((await new FolderCatalog(folder, "dev").read()).size).toBe(0);
  });
});

describe("canHoldPdfs", () => {
  it("needs both binary methods", () => {
    const text: FolderAdapter = {
      list: async () => [],
      read: async () => "",
      write: async () => {},
    };
    expect(canHoldPdfs(text)).toBe(false);
    expect(canHoldPdfs(undefined)).toBe(false);
    expect(canHoldPdfs(new Mem())).toBe(true);
  });
});

describe("uploadMissingPdfs", () => {
  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46]);

  it("uploads what is missing, once, and reports every copy", async () => {
    const folder = new Mem();
    const read = async () => pdf;
    const first = await uploadMissingPdfs(folder, [FP, "bb"], read);
    expect(first.uploaded).toBe(2);
    expect(first.copies.get(FP)).toBe(`pdf.${FP}.glimmark.pdf`);
    const again = await uploadMissingPdfs(folder, [FP, "bb"], read);
    expect(again.uploaded).toBe(0);
    expect(again.copies.size).toBe(2);
    expect(folder.writes).toHaveLength(2);
  });

  it("does not upload a copy another device already put there", async () => {
    const folder = new Mem();
    folder.bytes.set(`pdf.${FP}.glimmark.pdf`, pdf);
    let reads = 0;
    const result = await uploadMissingPdfs(folder, [FP], async () => {
      reads++;
      return pdf;
    });
    expect(reads).toBe(0);
    expect(result.copies.get(FP)).toBe(`pdf.${FP}.glimmark.pdf`);
  });

  it("skips PDFs that aren't on this device, are empty, or are too big", async () => {
    const folder = new Mem();
    const big = { length: MAX_PDF_COPY_BYTES + 1 } as Uint8Array;
    const result = await uploadMissingPdfs(folder, ["gone", "empty", "big"], async (fp) =>
      fp === "gone" ? undefined : fp === "empty" ? new Uint8Array() : big,
    );
    expect(result.uploaded).toBe(0);
    expect(result.copies.size).toBe(0);
    expect(result.error).toBeUndefined();
  });

  it("keeps going after a failed upload and reports the first failure", async () => {
    const folder = new Mem();
    folder.failFor.add("pdf.aa.glimmark.pdf");
    const result = await uploadMissingPdfs(folder, ["aa", "bb"], async () => pdf);
    expect(result.error).toBeInstanceOf(Error);
    expect([...result.copies.keys()]).toEqual(["bb"]);
  });

  it("leaves the catalog file name rules alone", () => {
    expect(isPdfCopyName(catalogFileName("dev"))).toBe(false);
  });

  it("reports progress and respects the host's lower size limit", async () => {
    const folder = Object.assign(new Mem(), { maxBinaryBytes: 3 });
    expect(maxCopyBytes(folder)).toBe(3);
    const seen: string[] = [];
    const result = await uploadMissingPdfs(
      folder,
      ["aa", "bb"],
      async (fp) => (fp === "aa" ? new Uint8Array(2) : new Uint8Array(4)),
      { onProgress: (done, total) => seen.push(`${done}/${total}`) },
    );
    expect(seen).toEqual(["0/2", "1/2", "2/2"]);
    expect([...result.copies.keys()]).toEqual(["aa"]);
  });

  it("stops between uploads when cancelled", async () => {
    const folder = new Mem();
    let stop = false;
    const result = await uploadMissingPdfs(
      folder,
      ["aa", "bb"],
      async () => {
        stop = true;
        return pdf;
      },
      { cancelled: () => stop },
    );
    expect(result.uploaded).toBe(1);
  });
});

describe("orphanedCopies", () => {
  const copies = new Map([
    ["aa", "pdf.aa.glimmark.pdf"],
    ["bb", "pdf.bb.glimmark.pdf"],
  ]);

  it("waits out the grace period before calling a copy orphaned", () => {
    const seen: Record<string, number> = {};
    expect(orphanedCopies(copies, new Set(["aa"]), seen, 0)).toEqual([]);
    expect(seen).toEqual({ bb: 0 });
    expect(orphanedCopies(copies, new Set(["aa"]), seen, ORPHAN_GRACE_MS - 1)).toEqual([]);
    expect(orphanedCopies(copies, new Set(["aa"]), seen, ORPHAN_GRACE_MS)).toEqual([
      "pdf.bb.glimmark.pdf",
    ]);
  });

  it("forgets a copy as soon as a device lists it again", () => {
    const seen: Record<string, number> = { bb: 0, gone: 0 };
    orphanedCopies(copies, new Set(["aa", "bb"]), seen, ORPHAN_GRACE_MS * 2);
    expect(seen).toEqual({});
  });
});
