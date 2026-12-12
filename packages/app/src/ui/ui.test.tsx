import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "./ErrorBoundary";
import { MenuItem, Popover } from "./Popover";
import { ToastView, useToast } from "./Toast";

afterEach(cleanup);

describe("ErrorBoundary", () => {
  function Bomb({ armed }: { armed: boolean }) {
    if (armed) throw new Error("boom");
    return <p>all good</p>;
  }

  it("shows the fallback instead of crashing, and recovers on retry", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const seen: string[] = [];
    function Harness() {
      const [armed, setArmed] = useState(true);
      return (
        <ErrorBoundary
          onError={(e) => seen.push(e.message)}
          fallback={(error, retry) => (
            <div role="alert">
              {error.message}
              <button
                onClick={() => {
                  setArmed(false);
                  retry();
                }}
              >
                Retry
              </button>
            </div>
          )}
        >
          <Bomb armed={armed} />
        </ErrorBoundary>
      );
    }
    render(<Harness />);
    expect(screen.getByRole("alert").textContent).toContain("boom");
    expect(seen).toEqual(["boom"]);
    fireEvent.click(screen.getByText("Retry"));
    expect(screen.getByText("all good")).toBeTruthy();
    vi.restoreAllMocks();
  });
});

describe("Popover", () => {
  function Menu({ onPick }: { onPick: (what: string) => void }) {
    return (
      <Popover label="Actions">
        {(close) => (
          <>
            <MenuItem
              onClick={() => {
                close();
                onPick("first");
              }}
            >
              First
            </MenuItem>
            <MenuItem disabled onClick={() => onPick("skipped")}>
              Skipped
            </MenuItem>
            <MenuItem onClick={() => onPick("last")}>Last</MenuItem>
          </>
        )}
      </Popover>
    );
  }

  it("opens with the down arrow and puts focus on the first item", () => {
    render(<Menu onPick={() => undefined} />);
    const button = screen.getByRole("button", { name: "Actions" });
    button.focus();
    fireEvent.keyDown(button, { key: "ArrowDown" });
    expect(screen.getByRole("menu")).toBeTruthy();
    expect(document.activeElement?.textContent).toBe("First");
  });

  it("moves with the arrows (skipping disabled items), wraps, and jumps with Home and End", () => {
    render(<Menu onPick={() => undefined} />);
    fireEvent.click(screen.getByRole("button", { name: "Actions" }));
    const menu = screen.getByRole("menu");
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement?.textContent).toBe("Last");
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement?.textContent).toBe("First");
    fireEvent.keyDown(menu, { key: "ArrowUp" });
    expect(document.activeElement?.textContent).toBe("Last");
    fireEvent.keyDown(menu, { key: "Home" });
    expect(document.activeElement?.textContent).toBe("First");
    fireEvent.keyDown(menu, { key: "End" });
    expect(document.activeElement?.textContent).toBe("Last");
  });

  it("closes on Escape and gives focus back to its button", () => {
    render(<Menu onPick={() => undefined} />);
    const button = screen.getByRole("button", { name: "Actions" });
    fireEvent.click(button);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("runs an item, closes, and returns focus", () => {
    const picked: string[] = [];
    render(<Menu onPick={(w) => picked.push(w)} />);
    const button = screen.getByRole("button", { name: "Actions" });
    fireEvent.click(button);
    fireEvent.click(screen.getByRole("menuitem", { name: "First" }));
    expect(picked).toEqual(["first"]);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button);
  });
});

describe("toasts", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("disappears after its time and runs its leaving hook once", () => {
    const { result } = renderHook(() => useToast());
    const expire = vi.fn();
    act(() => result.current.api.show("Removed", { onExpire: expire }));
    expect(result.current.toast?.text).toBe("Removed");
    act(() => void vi.advanceTimersByTime(4000));
    expect(result.current.toast).toBeDefined();
    act(() => void vi.advanceTimersByTime(1500));
    expect(result.current.toast).toBeUndefined();
    expect(expire).toHaveBeenCalledTimes(1);
  });

  it("settles the old message when a new one replaces it", () => {
    const { result } = renderHook(() => useToast());
    const first = vi.fn();
    act(() => result.current.api.show("one", { onExpire: first }));
    act(() => result.current.api.show("two"));
    expect(first).toHaveBeenCalledTimes(1);
    expect(result.current.toast?.text).toBe("two");
  });

  it("stays while hovered and goes after it is left", () => {
    const { result } = renderHook(() => useToast());
    act(() => result.current.api.show("Saved"));
    act(() => void vi.advanceTimersByTime(3000));
    act(() => result.current.pause());
    act(() => void vi.advanceTimersByTime(60_000));
    expect(result.current.toast).toBeDefined();
    act(() => result.current.resume());
    act(() => void vi.advanceTimersByTime(2100));
    expect(result.current.toast).toBeUndefined();
  });

  it("runs the action, dismisses, and announces errors as alerts", () => {
    const run = vi.fn();
    function Harness() {
      const state = useToast();
      return (
        <>
          <button
            onClick={() => state.api.show("Oops", { tone: "error", action: { label: "Fix", run } })}
          >
            go
          </button>
          <ToastView state={state} />
        </>
      );
    }
    render(<Harness />);
    fireEvent.click(screen.getByText("go"));
    expect(screen.getByRole("alert").textContent).toContain("Oops");
    fireEvent.click(screen.getByText("Fix"));
    expect(run).toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
