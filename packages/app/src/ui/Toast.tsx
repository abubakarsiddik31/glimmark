import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export interface ToastAction {
  label: string;
  run(): void;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone?: "error";
  action?: ToastAction;
}

export interface ToastOptions {
  tone?: "error";
  action?: ToastAction;
  /**
   * Called when the message goes away for any reason (timeout, replaced, dismissed), including
   * after its action ran. For work that should only happen once the chance to undo has passed.
   */
  onExpire?: () => void;
  /** How long it stays, in milliseconds. */
  duration?: number;
}

export interface ToastApi {
  show(text: string, options?: ToastOptions): void;
  dismiss(): void;
}

export interface ToastState {
  toast: ToastMessage | undefined;
  api: ToastApi;
  pause(): void;
  resume(): void;
}

/** One message at a time, with the same look and timing everywhere. */
export function useToast(): ToastState {
  const [toast, setToast] = useState<ToastMessage>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const remaining = useRef(0);
  const started = useRef(0);
  const counter = useRef(0);
  const expire = useRef<(() => void) | undefined>(undefined);

  /** Run the current message's leaving hook exactly once. */
  const settle = useCallback(() => {
    const hook = expire.current;
    expire.current = undefined;
    hook?.();
  }, []);

  const dismiss = useCallback(() => {
    clearTimeout(timer.current);
    setToast(undefined);
    settle();
  }, [settle]);

  const arm = useCallback(
    (ms: number) => {
      clearTimeout(timer.current);
      remaining.current = ms;
      started.current = Date.now();
      timer.current = setTimeout(() => {
        setToast(undefined);
        settle();
      }, ms);
    },
    [settle],
  );

  const show = useCallback(
    (text: string, options: ToastOptions = {}) => {
      settle(); // the message being replaced is gone
      counter.current += 1;
      expire.current = options.onExpire;
      setToast({ id: counter.current, text, tone: options.tone, action: options.action });
      arm(options.duration ?? (options.action || options.tone === "error" ? 8000 : 5000));
    },
    [arm, settle],
  );

  // Hovering or focusing the message holds it, so it never vanishes under the pointer.
  const pause = useCallback(() => {
    clearTimeout(timer.current);
    remaining.current = Math.max(2000, remaining.current - (Date.now() - started.current));
  }, []);
  const resume = useCallback(() => arm(remaining.current), [arm]);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      settle();
    },
    [settle],
  );

  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);
  return { toast, api, pause, resume };
}

export function ToastView({ state }: { state: ToastState }) {
  const { toast, api, pause, resume } = state;
  const error = toast?.tone === "error";
  return (
    <>
      {/*
        A live region only announces changes to something already on the page, so this one is
        always rendered and the message is written into it. Errors announce themselves as alerts.
      */}
      <div className="gm-sr" role="status" aria-live="polite">
        {toast && !error ? toast.text : ""}
      </div>
      {toast && (
        <div
          key={toast.id}
          className="gm-toast"
          data-tone={toast.tone}
          role={error ? "alert" : undefined}
          onMouseEnter={pause}
          onMouseLeave={resume}
          onFocus={pause}
          onBlur={resume}
        >
          <span>{toast.text}</span>
          {toast.action && (
            <button
              className="gm-ghost"
              onClick={() => {
                toast.action?.run();
                api.dismiss();
              }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </>
  );
}
