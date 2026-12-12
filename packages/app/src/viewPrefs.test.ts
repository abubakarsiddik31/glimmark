import { beforeEach, describe, expect, it } from "vitest";
import { lastUsedView, sanitizeView, viewKey, type ViewPrefs } from "./viewPrefs";

const base: ViewPrefs = {
  zoom: { mode: "fit-width" },
  layout: "single",
  cover: false,
  rotation: 0,
};

describe("sanitizeView", () => {
  it("keeps good values", () => {
    const good: ViewPrefs = {
      zoom: { mode: "custom", scale: 1.5 },
      layout: "two",
      cover: true,
      rotation: 90,
    };
    expect(sanitizeView(good, base)).toEqual(good);
  });

  it("replaces anything unusable with the fallback, field by field", () => {
    const messy = {
      zoom: { mode: "custom", scale: -3 },
      layout: "sideways",
      cover: "yes",
      rotation: 450,
    } as unknown as Partial<ViewPrefs>;
    expect(sanitizeView(messy, base)).toEqual({ ...base, rotation: 90 });
    expect(sanitizeView(null, base)).toEqual(base);
  });
});

describe("lastUsedView", () => {
  beforeEach(() => localStorage.clear());

  it("starts with fit to width, one page", () => {
    expect(lastUsedView()).toEqual(base);
  });

  it("follows what was used last, without carrying a rotation over", () => {
    localStorage.setItem("glimmark:zoom", JSON.stringify({ mode: "fit-page" }));
    localStorage.setItem("glimmark:layout", JSON.stringify("two"));
    expect(lastUsedView()).toEqual({ ...base, zoom: { mode: "fit-page" }, layout: "two" });
  });

  it("ignores corrupt stored values", () => {
    localStorage.setItem("glimmark:zoom", "{not json");
    localStorage.setItem("glimmark:layout", JSON.stringify(42));
    expect(lastUsedView()).toEqual(base);
  });
});

describe("viewKey", () => {
  it("is specific to the document", () => {
    expect(viewKey("abc")).not.toBe(viewKey("abd"));
  });
});
