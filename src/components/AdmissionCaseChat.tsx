"use client";

import { useEffect, useRef, useState } from "react";
import { Pencil, Send } from "lucide-react";

/**
 * The admission cases as a conversation, the way Caseroom is.
 *
 * The Legend "asks" each case as a message; the applicant answers in a reply
 * box at the foot, and the next case follows the answer. Once every case has an
 * answer the Legend says so and Submit appears. Any answer can be taken back
 * into the box and changed before submitting.
 *
 * Only the presentation is a chat. What is collected is the same as before —
 * one answer per case, in order — so the server, the admin screens and the
 * Legend's review read it exactly as they always have.
 */

export interface AdmissionCase {
  title: string;
  prompt: string;
}

const MAX_ANSWER = 6000;

/** Who the cases come from, as the chat labels them. */
function speakerName(mentorName: string | undefined): string {
  return (mentorName || "").trim() || "Your Legend";
}

export function AdmissionCaseChat({
  cases,
  answers,
  onAnswersChange,
  mentorName,
}: {
  cases: AdmissionCase[];
  answers: string[];
  onAnswersChange: (next: string[]) => void;
  mentorName?: string;
}) {
  const legend = speakerName(mentorName);
  /** The case the reply box is for: the first unanswered one, unless one is being edited. */
  const firstOpen = cases.findIndex((_, i) => !(answers[i] ?? "").trim());
  const [editing, setEditing] = useState<number | null>(null);
  const active = editing ?? (firstOpen === -1 ? null : firstOpen);
  const [draft, setDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  // The newest message stays in view as the conversation grows.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active, answers.length]);

  const send = () => {
    const text = draft.trim();
    if (active === null || !text) return;
    const next = cases.map((_, i) => answers[i] ?? "");
    next[active] = text;
    onAnswersChange(next);
    setDraft("");
    setEditing(null);
  };

  const edit = (i: number) => {
    setEditing(i);
    setDraft(answers[i] ?? "");
    // After the box has the text in it.
    window.setTimeout(() => boxRef.current?.focus(), 0);
  };

  const cancelEdit = () => {
    setEditing(null);
    setDraft("");
  };

  /** Messages in order: each case, then its answer once there is one, up to the case being answered. */
  const shownUpTo = editing !== null ? (firstOpen === -1 ? cases.length - 1 : firstOpen) : active ?? cases.length - 1;
  const allAnswered = firstOpen === -1;

  return (
    <div className="mt-6 flex flex-col rounded-2xl bg-ink-850 ring-1 ring-white/10">
      <div
        className="quiet-scroll max-h-[min(60vh,560px)] min-h-[16rem] overflow-y-auto p-4 sm:p-5"
        aria-live="polite"
      >
        <div className="grid gap-4">
          <Bubble who={legend}>
            Thank you for applying. Before we meet, I&rsquo;d like to see how you think through{" "}
            {cases.length === 1 ? "a case" : `${cases.length} cases`}. Answer as you would in your
            own clinic — there is no single right answer.
          </Bubble>

          {cases.slice(0, shownUpTo + 1).map((c, i) => {
            const answer = (answers[i] ?? "").trim();
            return (
              <div key={`${c.title}-${i}`} className="grid gap-4">
                <Bubble who={legend} heading={c.title || `Case ${i + 1}`} step={`${i + 1} of ${cases.length}`}>
                  {c.prompt}
                </Bubble>
                {answer && editing !== i ? (
                  <Bubble mine who="You">
                    {answer}
                    <button
                      type="button"
                      onClick={() => edit(i)}
                      className="mt-2 flex w-fit items-center gap-1 text-[12px] font-semibold text-accent-soft transition hover:text-white"
                    >
                      <Pencil className="h-3 w-3" aria-hidden /> Edit answer
                    </button>
                  </Bubble>
                ) : null}
              </div>
            );
          })}

          {allAnswered && editing === null ? (
            <Bubble who={legend}>
              Thank you — that&rsquo;s everything I wanted to ask. Submit your answers below and
              you can pick a time for our Dialogue.
            </Bubble>
          ) : null}

          <div ref={bottomRef} />
        </div>
      </div>

      {active !== null ? (
        <div className="border-t border-white/[0.06] p-3 sm:p-4">
          {editing !== null ? (
            <p className="mb-2 flex items-center justify-between gap-3 text-[12px] text-white/50">
              <span>Editing your answer to {cases[editing]?.title || `case ${editing + 1}`}</span>
              <button type="button" onClick={cancelEdit} className="font-semibold text-white/70 hover:text-white">
                Cancel
              </button>
            </p>
          ) : null}
          <div className="flex items-end gap-3">
            <textarea
              ref={boxRef}
              value={draft}
              maxLength={MAX_ANSWER}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                // Enter sends, Shift+Enter breaks the line — as in Caseroom.
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              rows={3}
              aria-label={`Your answer to ${cases[active]?.title || `case ${active + 1}`}`}
              placeholder="Type your answer… (Enter to send, Shift+Enter for a new line)"
              className="max-h-48 min-h-[4.5rem] flex-1 resize-y rounded-2xl bg-ink-800 px-4 py-3 text-[15px] leading-relaxed text-white outline-none ring-1 ring-white/10 transition placeholder:text-white/30 focus:ring-accent/50"
            />
            <button
              type="button"
              onClick={send}
              disabled={!draft.trim()}
              aria-label="Send answer"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent text-white transition hover:bg-accent-soft disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-white/30"
            >
              <Send className="h-4 w-4" strokeWidth={1.8} aria-hidden />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Bubble({
  who,
  mine = false,
  heading,
  step,
  children,
}: {
  who: string;
  mine?: boolean;
  heading?: string;
  step?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`max-w-[88%] rounded-2xl px-4 py-3 ${
        mine ? "ml-auto bg-accent/15 ring-1 ring-accent/25" : "bg-white/[0.04] ring-1 ring-white/[0.06]"
      }`}
    >
      <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/40">
        <span>{who}</span>
        {step ? <span className="font-normal normal-case tracking-normal text-white/30">· Case {step}</span> : null}
      </p>
      {heading ? <p className="mt-1.5 text-sm font-semibold text-white">{heading}</p> : null}
      <div className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-white/85">{children}</div>
    </div>
  );
}
