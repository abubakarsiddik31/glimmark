import { getPageText, type LoadedPdf } from "@glimmark/viewer";
import { useCallback, useEffect, useRef, useState } from "react";

export type ReadAloudState = "idle" | "speaking" | "paused";

/** Split text into pieces short enough for every speech engine to handle reliably. */
export function chunkText(text: string, max = 220): string[] {
  const sentences = text.match(/[^.!?]+[.!?]*\s*/g) ?? [text];
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    if (current && current.length + sentence.length > max) {
      chunks.push(current.trim());
      current = "";
    }
    current += sentence;
    while (current.length > max * 2) {
      const cut = current.lastIndexOf(" ", max) > 0 ? current.lastIndexOf(" ", max) : max;
      chunks.push(current.slice(0, cut).trim());
      current = current.slice(cut);
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.filter(Boolean);
}

/**
 * Read the document aloud with the browser's speech voices, page after page, from `startPage`.
 * `onPage` is told which page is being read so the view can follow along.
 */
export function useReadAloud(pdf: LoadedPdf, onPage: (page: number) => void) {
  const supported = typeof speechSynthesis !== "undefined";
  const [state, setState] = useState<ReadAloudState>("idle");
  const [rate, setRate] = useState(1);
  const [voiceUri, setVoiceUri] = useState<string>();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const token = useRef(0);
  const settings = useRef({ rate, voiceUri });

  useEffect(() => {
    settings.current = { rate, voiceUri };
  }, [rate, voiceUri]);

  useEffect(() => {
    if (!supported) return;
    const load = () => setVoices(speechSynthesis.getVoices());
    load();
    speechSynthesis.addEventListener("voiceschanged", load);
    return () => speechSynthesis.removeEventListener("voiceschanged", load);
  }, [supported]);

  const stop = useCallback(() => {
    token.current++;
    if (supported) speechSynthesis.cancel();
    setState("idle");
  }, [supported]);

  useEffect(() => stop, [stop]);

  const speak = useCallback((text: string) => {
    return new Promise<void>((resolve) => {
      const u = new SpeechSynthesisUtterance(text);
      u.rate = settings.current.rate;
      const voice = speechSynthesis
        .getVoices()
        .find((v) => v.voiceURI === settings.current.voiceUri);
      if (voice) u.voice = voice;
      u.onend = () => resolve();
      u.onerror = () => resolve();
      speechSynthesis.speak(u);
    });
  }, []);

  const start = useCallback(
    async (startPage: number) => {
      if (!supported) return;
      const mine = ++token.current;
      speechSynthesis.cancel();
      setState("speaking");
      for (let page = startPage; page <= pdf.numPages && token.current === mine; page++) {
        onPage(page);
        const text = await getPageText(pdf, page);
        for (const chunk of chunkText(text)) {
          if (token.current !== mine) return;
          await speak(chunk);
        }
      }
      if (token.current === mine) setState("idle");
    },
    [supported, pdf, onPage, speak],
  );

  const pause = useCallback(() => {
    if (!supported) return;
    speechSynthesis.pause();
    setState("paused");
  }, [supported]);

  const resume = useCallback(() => {
    if (!supported) return;
    speechSynthesis.resume();
    setState("speaking");
  }, [supported]);

  return {
    supported,
    state,
    start,
    stop,
    pause,
    resume,
    rate,
    setRate,
    voices,
    voiceUri,
    setVoiceUri,
  };
}
