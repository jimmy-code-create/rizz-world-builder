import { useEffect, useRef, useState } from "react";

type SpeechAlternative = { transcript: string };
type SpeechResult = { isFinal: boolean; 0: SpeechAlternative };
type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<SpeechResult>;
};
type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getRecognitionConstructor(): SpeechRecognitionConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  const browserWindow = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return browserWindow.SpeechRecognition ?? browserWindow.webkitSpeechRecognition;
}

/**
 * Optional voice notes for a video date.
 *
 * While switched on, the browser transcribes the user's own spoken words into
 * short text snippets. They stay in memory for this date only, then go once to
 * Rizz AI inside the date report request. Nothing is saved. If the browser has
 * no speech recognition, `supported` stays false and the chat + call signals
 * still power the report.
 */
export function useDateVoiceNotes({
  enabled,
  active,
}: {
  enabled: boolean;
  active: boolean;
}) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);

  const enabledRef = useRef(enabled);
  const activeRef = useRef(active);
  const failedRef = useRef(false);
  const restartRef = useRef<number | null>(null);
  enabledRef.current = enabled;
  activeRef.current = active;

  useEffect(() => {
    setSupported(Boolean(getRecognitionConstructor()));
  }, []);

  useEffect(() => {
    setError(null);
    failedRef.current = false;
    if (!enabled || !active) {
      setListening(false);
      return;
    }
    const Recognition = getRecognitionConstructor();
    if (!Recognition) {
      setSupported(false);
      setError("Voice notes are not supported in this browser. Rizz AI still reads your chat and call signals.");
      setListening(false);
      return;
    }

    const recognition = new Recognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    let cancelled = false;

    const start = () => {
      if (cancelled || failedRef.current || !enabledRef.current || !activeRef.current) return;
      try {
        recognition.start();
      } catch (startError) {
        if (!(startError instanceof DOMException && startError.name === "InvalidStateError")) {
          console.debug("Voice notes could not start", startError);
        }
      }
    };

    recognition.onresult = (event) => {
      let finalText = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) finalText += ` ${result[0]?.transcript ?? ""}`;
      }
      const clean = finalText.replace(/\s+/g, " ").trim().slice(0, 300);
      if (!clean || cancelled) return;
      setNotes((previous) => {
        const last = previous[previous.length - 1];
        if (last === clean) return previous;
        return [...previous, clean].slice(-30);
      });
    };
    recognition.onend = () => {
      if (cancelled) return;
      if (enabledRef.current && activeRef.current && !failedRef.current) {
        restartRef.current = window.setTimeout(() => {
          restartRef.current = null;
          setListening(false);
          start();
        }, 260);
      } else {
        setListening(false);
      }
    };
    recognition.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        failedRef.current = true;
        setListening(false);
        setError("Mic access is needed for voice notes. Your chat and call signals still count.");
        return;
      }
      if (event.error === "network") {
        failedRef.current = true;
        setListening(false);
        setError("Voice notes lost their connection. Your chat and call signals still count.");
      }
    };

    try {
      start();
      setListening(true);
    } catch (startError) {
      console.debug("Voice notes failed to start", startError);
    }

    return () => {
      cancelled = true;
      if (restartRef.current !== null) {
        window.clearTimeout(restartRef.current);
        restartRef.current = null;
      }
      recognition.onresult = null;
      recognition.onend = null;
      recognition.onerror = null;
      try {
        recognition.abort();
      } catch {
        // The page or effect is already closing.
      }
      setListening(false);
    };
  }, [enabled, active]);

  return { supported, listening, error, notes };
}
