import { describe, expect, it } from "vitest";
import { base64ToBytes, concatBytes } from "./base64";
import { SafError, toSafError } from "./errors";
import { assertFolderFileName, ensurePdfName, folderNameFromUri, isPdfName } from "./names";

describe("pdf names", () => {
  it("recognizes PDFs by extension, in any case", () => {
    expect(isPdfName("Paper.PDF")).toBe(true);
    expect(isPdfName("paper.pdf ")).toBe(true);
    expect(isPdfName("paper.pdf.txt")).toBe(false);
    expect(isPdfName("pdf")).toBe(false);
  });

  it("gives a sent file without an extension a .pdf name", () => {
    expect(ensurePdfName("attachment")).toBe("attachment.pdf");
    expect(ensurePdfName("Report.pdf")).toBe("Report.pdf");
    expect(ensurePdfName("")).toBe("Document.pdf");
    expect(ensurePdfName(undefined)).toBe("Document.pdf");
  });

  it("removes characters that cannot be in a name", () => {
    expect(ensurePdfName("a/b:c*d\ne")).toBe("a b c d e.pdf");
  });
});

describe("sync folder file names", () => {
  it("accepts the names Glimmark writes", () => {
    expect(() => assertFolderFileName("abc123.d-7f.glimmark.json")).not.toThrow();
  });

  it.each(["", "a/b.json", "a\\b.json", ".hidden", "x".repeat(300), "tab\tname"])(
    "rejects %j",
    (name) => {
      expect(() => assertFolderFileName(name)).toThrowError(SafError);
    },
  );
});

describe("folderNameFromUri", () => {
  it("reads the last folder of a local tree", () => {
    expect(
      folderNameFromUri(
        "content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FGlimmark",
      ),
    ).toBe("Glimmark");
  });

  it("does not show Drive's opaque ids", () => {
    expect(
      folderNameFromUri(
        "content://com.google.android.apps.docs.storage/tree/acc%3D1%3Bdoc%3Dencoded%3Dabc",
      ),
    ).toBe("Sync folder");
  });

  it("falls back for anything else", () => {
    expect(folderNameFromUri("content://x/document/1")).toBe("Sync folder");
    expect(folderNameFromUri("content://x/tree/%E0%A4%A", "Mine")).toBe("Mine");
  });
});

describe("base64 helpers", () => {
  it("decodes bytes, including ones above 127", () => {
    expect([...base64ToBytes("AAECgP8=")]).toEqual([0, 1, 2, 128, 255]);
    expect(base64ToBytes("").length).toBe(0);
  });

  it("joins pieces", () => {
    const joined = concatBytes([new Uint8Array([1, 2]), new Uint8Array([]), new Uint8Array([3])]);
    expect([...joined]).toEqual([1, 2, 3]);
    expect(concatBytes([], 0).length).toBe(0);
  });
});

describe("toSafError", () => {
  it("keeps a known code and the message", () => {
    const error = toSafError({ code: "PERMISSION_DENIED", message: "No access" });
    expect(error).toBeInstanceOf(SafError);
    expect(error.code).toBe("PERMISSION_DENIED");
    expect(error.message).toBe("No access");
  });

  it("maps unknown shapes to UNKNOWN with a readable message", () => {
    expect(toSafError(new Error("boom")).code).toBe("UNKNOWN");
    expect(toSafError(undefined).message).toMatch(/could not be used/);
    expect(toSafError({ code: "WEIRD" }).code).toBe("UNKNOWN");
  });

  it("returns a SafError as it is", () => {
    const original = new SafError("IO", "disk");
    expect(toSafError(original)).toBe(original);
  });
});
