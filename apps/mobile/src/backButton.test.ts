import { afterEach, describe, expect, it, vi } from "vitest";
import { handleBack } from "./backButton";

afterEach(() => {
  document.body.innerHTML = "";
});

/** Stands in for the shared app's single document-level key handler in the reader. */
function readerListens(onEscape: () => void) {
  const listener = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.key !== "Escape") return;
    e.preventDefault();
    onEscape();
  };
  document.addEventListener("keydown", listener);
  return () => document.removeEventListener("keydown", listener);
}

describe("handleBack", () => {
  it("exits when nothing is left to close", () => {
    expect(handleBack()).toBe("exit");
  });

  it("asks an open dialog to cancel, and does not exit", () => {
    document.body.innerHTML = "<dialog open><button>Close</button></dialog>";
    const dialog = document.querySelector("dialog")!;
    const onCancel = vi.fn((e: Event) => e.preventDefault());
    dialog.addEventListener("cancel", onCancel);
    const reader = vi.fn();
    const stop = readerListens(reader);
    expect(handleBack()).toBe("handled");
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(reader).not.toHaveBeenCalled();
    stop();
  });

  it("lets the reader close its own state first (Escape), and then leave", () => {
    const state = { panel: true };
    const stop = readerListens(() => {
      state.panel = false;
    });
    expect(handleBack()).toBe("handled");
    expect(state.panel).toBe(false);
    stop();
  });

  it("is handled when an open menu stops the key before it reaches the page", () => {
    document.body.innerHTML = '<button id="menu">Menu</button>';
    const menu = document.getElementById("menu")!;
    menu.focus();
    const close = vi.fn();
    // A popover listens in the capture phase on the document and stops the key.
    const capture = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener("keydown", capture, true);
    expect(handleBack()).toBe("handled");
    expect(close).toHaveBeenCalledTimes(1);
    document.removeEventListener("keydown", capture, true);
  });

  it("lets a text field handle Escape itself", () => {
    document.body.innerHTML = '<input id="find" />';
    const input = document.getElementById("find") as HTMLInputElement;
    input.focus();
    const onEscape = vi.fn((e: KeyboardEvent) => e.stopPropagation());
    input.addEventListener("keydown", onEscape);
    expect(handleBack()).toBe("handled");
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it("first leaves a text field that ignores Escape", () => {
    document.body.innerHTML = '<input id="search" />';
    const input = document.getElementById("search") as HTMLInputElement;
    input.focus();
    expect(document.activeElement).toBe(input);
    expect(handleBack()).toBe("handled");
    expect(document.activeElement).not.toBe(input);
    expect(handleBack()).toBe("exit");
  });

  it("does not leave a listener behind", () => {
    const before = vi.spyOn(document, "removeEventListener");
    handleBack();
    expect(before).toHaveBeenCalledWith("keydown", expect.any(Function));
    before.mockRestore();
  });
});
