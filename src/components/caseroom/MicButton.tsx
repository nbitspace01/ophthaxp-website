"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";

/**
 * Voice input for a Caseroom text box: tap to speak, the words are written
 * into the box as they are recognised, tap again (or pause) to stop.
 *
 * It only ever *fills the box*. Nothing is sent: speech recognition mishears
 * rare medical terms, so the doctor reads what was heard and sends it
 * themselves.
 *
 * Uses the browser's own speech recognition (Web Speech API) — no cost and no
 * server. Where the browser has none (Firefox), or the page is not on a secure
 * address (https or localhost, which browsers require for the microphone), the
 * button is not drawn at all and the box works as it always did.
 */

/* The parts of the Web Speech API used here. Not in TypeScript's DOM types. */
interface RecognitionResult {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string };
}
interface RecognitionEvent {
  readonly resultIndex: number;
  readonly results: ArrayLike<RecognitionResult>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined" || !window.isSecureContext) return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * The words heard so far, from the recogniser's list of results.
 *
 * Desktop Chrome gives each result as a new piece ("fever for", "three
 * days"), to be joined. Android Chrome often gives results that each repeat
 * everything before them ("fever", "fever for", "fever for three days");
 * joining those would write "fever fever for fever for three days". So a
 * result that already starts with what has been gathered replaces it, and
 * one already contained at its end is skipped.
 */
function gatherSpoken(results: ArrayLike<RecognitionResult>): string {
  let spoken = "";
  for (let i = 0; i < results.length; i += 1) {
    const piece = results[i][0].transcript.trim();
    if (!piece) continue;
    const have = spoken.toLowerCase();
    const got = piece.toLowerCase();
    if (!spoken) spoken = piece;
    else if (got.startsWith(have)) spoken = piece;
    else if (have.endsWith(got)) continue;
    else spoken = `${spoken} ${piece}`;
  }
  return spoken;
}

/** "existing text" + "spoken text", with one space between when both exist. */
function joinText(base: string, spoken: string): string {
  const said = spoken.trim();
  if (!said) return base;
  if (!base.trim()) return said;
  return /\s$/.test(base) ? base + said : `${base} ${said}`;
}

export function MicButton({
  value,
  onChange,
  disabled = false,
  size = "md",
  label = "Speak instead of typing",
  className = "",
}: {
  /** The box's current text; speech is added after it. */
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  /** md: beside the chat's send button. sm: inside a text box's corner. */
  size?: "md" | "sm";
  label?: string;
  className?: string;
}) {
  /* Decided after mount: the server cannot know the browser. */
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [blocked, setBlocked] = useState(false);

  const recognitionRef = useRef<Recognition | null>(null);
  /* The text that was in the box when listening began. */
  const baseRef = useRef("");
  /* Every value this button has written while listening, to tell its own
     writes from the doctor's. A set, not just the last one: two results can
     arrive before React draws the first, and the box then briefly shows an
     older write that is still this button's own. */
  const writtenRef = useRef<Set<string>>(new Set());
  /* Set once listening is cancelled because the box changed under it: any
     result the browser still delivers afterwards is thrown away. */
  const cancelledRef = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    setSupported(recognitionCtor() !== null);
    return () => recognitionRef.current?.abort();
  }, []);

  /* If the box changes under it — the doctor types, or the message is sent and
     the box cleared — stop listening, so late words are not written back over
     what the doctor just did. */
  useEffect(() => {
    if (listening && !writtenRef.current.has(value)) cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, listening]);

  useEffect(() => {
    if (disabled && listening) cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, listening]);

  /* Stop and discard: `abort` rather than `stop`, because `stop` still hands
     over a last result for the audio already heard — which would write the
     spoken words back into a box that was just sent and cleared. */
  function cancel() {
    cancelledRef.current = true;
    recognitionRef.current?.abort();
  }

  function start() {
    const Ctor = recognitionCtor();
    if (!Ctor) return;

    const recognition = new Ctor();
    // Indian English: closer to how the doctors here speak, names included.
    recognition.lang = "en-IN";
    recognition.continuous = true;
    recognition.interimResults = true;

    baseRef.current = value;
    writtenRef.current = new Set([value]);
    cancelledRef.current = false;

    recognition.onresult = (event) => {
      if (cancelledRef.current) return;
      const next = joinText(baseRef.current, gatherSpoken(event.results));
      if (next === baseRef.current) return;
      /* Once words are in the box, the starting text (usually an empty box)
         is no longer this button's own: the box going back to it means the
         message was sent and cleared, and listening must stop — otherwise the
         phone's late words are written back into the cleared box. */
      writtenRef.current.delete(baseRef.current);
      writtenRef.current.add(next);
      onChangeRef.current(next);
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") setBlocked(true);
    };
    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
      writtenRef.current = new Set();
    };

    recognitionRef.current = recognition;
    setBlocked(false);
    try {
      recognition.start();
      setListening(true);
    } catch {
      recognitionRef.current = null;
    }
  }

  function toggle() {
    if (listening) recognitionRef.current?.stop();
    else start();
  }

  if (!supported) return null;

  const title = blocked
    ? "Microphone blocked — allow it in the browser's site settings"
    : listening
      ? "Listening… tap to stop"
      : label;

  const box = size === "md" ? "h-10 w-10 lg:h-11 lg:w-11" : "h-8 w-8";
  const icon = size === "md" ? "h-4 w-4" : "h-3.5 w-3.5";
  const Icon = blocked ? MicOff : Mic;

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={disabled && !listening}
      aria-label={title}
      aria-pressed={listening}
      title={title}
      className={`relative grid ${box} shrink-0 place-items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-not-allowed disabled:opacity-40 ${
        listening
          ? "bg-accent text-white"
          : blocked
            ? "bg-white/[0.06] text-[#E0A49D] ring-1 ring-[#CF7A70]/30"
            : "bg-white/[0.06] text-white/70 ring-1 ring-white/10 hover:text-white"
      } ${className}`}
    >
      {/* A soft ring that pulses while it is listening. */}
      {listening ? (
        <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-accent/40" />
      ) : null}
      <Icon className={`relative ${icon}`} strokeWidth={1.8} aria-hidden />
    </button>
  );
}
