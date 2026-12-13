import { describe, expect, it } from "vitest";
import { badFileName, badPdfCopyName, badReadName, badWriteName } from "./names";

// The same cases as the tests in src-tauri/src/names.rs: the two sides must agree.

describe("file names sent to the shell", () => {
  it("accepts real sync file names", () => {
    const name =
      "a1b2c3d4e5f60718293a4b5c6d7e8f90.7f3e9d52-aaaa-4bbb-8ccc-0123456789ab.glimmark.json";
    expect(badWriteName(name)).toBeUndefined();
    expect(badReadName(name)).toBeUndefined();
  });

  it.each([
    "../x.glimmark.json",
    "..\\x.glimmark.json",
    "a/b.glimmark.json",
    "a\\b.glimmark.json",
    "..",
    ".",
    "/abs.glimmark.json",
    "C:\\x.glimmark.json",
    "C:x.glimmark.json",
  ])("rejects the path %s", (name) => {
    expect(badFileName(name)).toBeDefined();
    expect(badWriteName(name)).toBeDefined();
    expect(badReadName(name)).toBeDefined();
  });

  it.each([
    "a.glimmark.json:stream",
    "a*.glimmark.json",
    "a?.glimmark.json",
    "a|b",
    "a\0b",
    "a\nb",
  ])("rejects the character in %j", (name) => {
    expect(badFileName(name)).toMatch(/not allowed/);
  });

  it.each(["CON", "con", "NUL.glimmark.json", "com1.json", "LPT9", "Aux.txt"])(
    "rejects the Windows device name %s",
    (name) => {
      expect(badFileName(name)).toMatch(/reserved/);
    },
  );

  it("does not mistake similar names for device names", () => {
    expect(badFileName("CONSOLE.glimmark.json")).toBeUndefined();
    expect(badFileName("COM10.glimmark.json")).toBeUndefined();
  });

  it("rejects empty, overlong and trailing-dot names", () => {
    expect(badFileName("")).toBeDefined();
    expect(badFileName("a".repeat(201))).toBeDefined();
    expect(badFileName("a.glimmark.json.")).toBeDefined();
    expect(badFileName("a.glimmark.json ")).toBeDefined();
  });

  it("writes only Glimmark's own files", () => {
    expect(badWriteName("notes.txt")).toBeDefined();
    expect(badWriteName("x.glimmark.json.bak")).toBeDefined();
    expect(badWriteName(".glimmark.json")).toBeDefined();
    expect(badWriteName(".hidden.glimmark.json")).toBeDefined();
    expect(badWriteName("a.b.glimmark.json")).toBeUndefined();
  });

  it("reads conflict copies but not unrelated files", () => {
    expect(badReadName("fp.dev.glimmark (1).json")).toBeUndefined();
    expect(badReadName("holiday.pdf")).toBeDefined();
  });
});

describe("PDF copy names", () => {
  it("accepts pdf.<fingerprint>.glimmark.pdf", () => {
    expect(badPdfCopyName("pdf.a1b2c3d4e5f60718293a4b5c6d7e8f90.glimmark.pdf")).toBeUndefined();
  });

  // The same cases as accepts_only_pdf_copy_names_for_pdfs in src-tauri/src/names.rs.
  it.each([
    "pdf..glimmark.pdf",
    "pdf.a.b.glimmark.pdf",
    "pdf.a b.glimmark.pdf",
    "holiday.pdf",
    "a.dev.glimmark.json",
    "pdf.abc.glimmark.pdf.exe",
    "x/pdf.abc.glimmark.pdf",
  ])("rejects %s", (name) => {
    expect(badPdfCopyName(name)).toBeDefined();
  });
});
