import type { Annotation } from "@glimmark/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HighlightsPanel } from "./HighlightsPanel";

afterEach(cleanup);

const annotation = (over: Partial<Annotation> = {}): Annotation => ({
  id: "a1",
  kind: "highlight",
  page: 3,
  rects: [{ x: 0.1, y: 0.1, w: 0.3, h: 0.02 }],
  color: "yellow",
  quote: "Deep work is a superpower",
  tags: [],
  createdAt: 1,
  updatedAt: 1,
  deviceId: "d",
  ...over,
});

function setup(annotations: Annotation[]) {
  const handlers = {
    onSelect: vi.fn(),
    onNote: vi.fn(),
    onColor: vi.fn(),
    onDelete: vi.fn(),
    onClose: vi.fn(),
  };
  render(<HighlightsPanel annotations={annotations} {...handlers} />);
  return handlers;
}

describe("HighlightsPanel", () => {
  it("invites the reader to highlight when empty", () => {
    setup([]);
    expect(screen.getByText("No highlights yet")).toBeTruthy();
  });

  it("shows the quote with its page and jumps to it on click", () => {
    const h = setup([annotation()]);
    expect(screen.getByText("Page 3")).toBeTruthy();
    fireEvent.click(screen.getByText("Deep work is a superpower"));
    expect(h.onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "a1" }));
  });

  it("saves a note when the field loses focus, and only if it changed", () => {
    const h = setup([annotation()]);
    const field = screen.getByLabelText("Note for highlight on page 3");
    fireEvent.blur(field);
    expect(h.onNote).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: "use in talk" } });
    fireEvent.blur(field);
    expect(h.onNote).toHaveBeenCalledWith("a1", "use in talk");
  });

  it("changes color and deletes", () => {
    const h = setup([annotation()]);
    fireEvent.click(screen.getByLabelText("Change to blue"));
    expect(h.onColor).toHaveBeenCalledWith("a1", "blue");
    fireEvent.click(screen.getByLabelText("Delete highlight"));
    expect(h.onDelete).toHaveBeenCalledWith("a1");
  });

  it("marks the current color as pressed", () => {
    setup([annotation({ color: "green" })]);
    expect(screen.getByLabelText("Change to green").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByLabelText("Change to yellow").getAttribute("aria-pressed")).toBe("false");
  });
});
