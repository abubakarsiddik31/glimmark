import { describe, expect, it } from "vitest";
import { externalHref, shortcutFor } from "./shell";

const key = (
  k: string,
  mods: Partial<Record<"ctrlKey" | "metaKey" | "altKey" | "shiftKey", boolean>> = {},
) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
});

describe("desktop shortcuts", () => {
  it("maps Ctrl+O, Ctrl+W and F11", () => {
    expect(shortcutFor(key("o", { ctrlKey: true }))).toBe("open");
    expect(shortcutFor(key("O", { ctrlKey: true }))).toBe("open");
    expect(shortcutFor(key("w", { ctrlKey: true }))).toBe("close-document");
    expect(shortcutFor(key("F11"))).toBe("fullscreen");
  });

  it("leaves the reader's own shortcuts alone", () => {
    for (const k of ["f", "p", "s", "g", "=", "-", "0", "[", "]"]) {
      expect(shortcutFor(key(k, { ctrlKey: true }))).toBeUndefined();
    }
    expect(shortcutFor(key("o"))).toBeUndefined();
    expect(shortcutFor(key("w"))).toBeUndefined();
  });

  it("ignores variants that mean something else", () => {
    expect(shortcutFor(key("w", { ctrlKey: true, shiftKey: true }))).toBeUndefined();
    expect(shortcutFor(key("o", { ctrlKey: true, altKey: true }))).toBeUndefined();
    expect(shortcutFor(key("F11", { ctrlKey: true }))).toBeUndefined();
  });
});

describe("links that leave the app", () => {
  const origin = "http://tauri.localhost";

  it("sends web and mail links outside", () => {
    expect(externalHref("https://example.com/a?b=1", origin)).toBe("https://example.com/a?b=1");
    expect(externalHref("http://example.com", origin)).toBe("http://example.com/");
    expect(externalHref("mailto:hi@example.com", origin)).toBe("mailto:hi@example.com");
  });

  it("keeps links to the app itself inside", () => {
    expect(externalHref("/", origin)).toBeUndefined();
    expect(externalHref("#page=2", origin)).toBeUndefined();
    expect(externalHref("http://tauri.localhost/ocr/x", origin)).toBeUndefined();
  });

  it("never hands anything else to the system", () => {
    expect(externalHref("file:///C:/Windows/notepad.exe", origin)).toBeUndefined();
    expect(externalHref("javascript:alert(1)", origin)).toBeUndefined();
    expect(externalHref("ms-msdt:/id", origin)).toBeUndefined();
    expect(externalHref("blob:http://tauri.localhost/1234", origin)).toBeUndefined();
  });

  it("treats a look-alike host as outside", () => {
    expect(externalHref("http://tauri.localhost.evil.com/", origin)).toBe(
      "http://tauri.localhost.evil.com/",
    );
  });
});
