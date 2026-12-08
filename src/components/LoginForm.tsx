"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Mail, MailWarning, Eye, EyeClosed } from "lucide-react";
import { rememberReturnTo, takeReturnTo } from "@/lib/returnTo";
import { afterLogin } from "@/lib/afterLogin";

type Mode = "login" | "create";
type Status = "idle" | "working" | "signed-in" | "sent" | "error";
type ResendStatus = "idle" | "sending" | "sent" | "failed" | "throttled";

/**
 * How long the resend button stays disabled after a successful send.
 *
 * Long enough that a second click is a considered one rather than impatience
 * with a slow inbox, short enough not to strand somebody whose mail genuinely
 * did not arrive. The server allows three sends per address per fifteen
 * minutes; this only paces the clicks, it is not what enforces the limit.
 */
const RESEND_COOLDOWN_SECONDS = 60;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** The message for each field, or null when it is fine. */
function validateEmail(value: string): string | null {
  const email = value.trim();
  if (!email) return "Please enter your email address.";
  if (!EMAIL_RE.test(email)) return "Please enter a valid email address, like name@example.com.";
  return null;
}

export { afterLogin };

/** The platform's rules for a new password, checked here so the message beats the round trip. */
function newPasswordProblem(password: string): string | null {
  if (password.length < 8) return "use at least 8 characters.";
  if (!/[a-z]/.test(password)) return "include a lowercase letter.";
  if (!/[A-Z]/.test(password)) return "include an uppercase letter.";
  if (!/[0-9]/.test(password)) return "include a number.";
  if (!/[^A-Za-z0-9]/.test(password)) return "include a symbol, such as ! or @.";
  return null;
}

/**
 * Log in and sign up, as one flow.
 *
 * There is no choosing between "Log in" and "Create account" first: everyone
 * enters their email and a password and presses Continue. An address with an
 * account is signed in. An address with none moves straight on to creating
 * one — the email and password they already typed are kept, and only their
 * name is asked for. An address that turns out to be registered while creating
 * goes back to signing in. Fewer pages, and nobody picks the wrong one.
 *
 * Accounts stay inactive until the verification email is clicked, so "not
 * verified yet" gets its own message and a resend button rather than being
 * flattened into "wrong password".
 */
export function LoginForm({
  next,
  linkError,
  passwordReset,
  googleEnabled,
  googleError,
}: {
  next?: string;
  linkError?: boolean;
  /** They have just come back through the reset flow. */
  passwordReset?: boolean;
  /** Show "Continue with Google" (see lib/googleSignIn.ts). */
  googleEnabled?: boolean;
  /** They came back from Google without being signed in. */
  googleError?: "google" | "google_cancelled";
}) {
  const [mode, setMode] = useState<Mode>("login");
  const [status, setStatus] = useState<Status>("idle");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resend, setResend] = useState<ResendStatus>("idle");
  const [cooldown, setCooldown] = useState(0);
  const firstNameRef = useRef<HTMLInputElement>(null);

  // Ticks the countdown down to zero, which re-enables the button.
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((left) => left - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  // Moving on to "create" puts the cursor where the next thing to type is.
  useEffect(() => {
    if (mode === "create") firstNameRef.current?.focus();
  }, [mode]);

  const fail = (message: string, verification = false) => {
    setStatus("error");
    setErrorMsg(message);
    setNeedsVerification(verification);
  };

  /** Back to the first step, e.g. to fix a mistyped email. */
  const changeEmail = () => {
    setMode("login");
    setStatus("idle");
    setErrorMsg(null);
    setNeedsVerification(false);
  };

  /**
   * Send a fresh verification link.
   *
   * The reply says nothing about the address — "sent" here means the request
   * was accepted, not that an email definitely went out. A 429 means the
   * server's own limit caught up, and its `retry-after` is a better countdown
   * than ours.
   */
  const handleResend = async () => {
    if (cooldown > 0 || resend === "sending") return;
    setResend("sending");

    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });

      if (res.status === 429) {
        const retryAfter = Number(res.headers.get("retry-after"));
        setCooldown(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 900);
        setResend("throttled");
        return;
      }
      if (!res.ok) {
        setResend("failed");
        return;
      }
      setResend("sent");
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch {
      setResend("failed");
    }
  };

  const logIn = async () => {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const body = await res.json().catch(() => ({}));

    if (res.ok) {
      // A full navigation rather than a router push: every server component on
      // the next page has to render with the new cookie. Back to where they
      // decided to sign up, when that was kept across the verification email.
      const kept = takeReturnTo();
      // The next page can take a few seconds to open; say that it worked, so
      // the form never looks stuck on "Checking…" meanwhile.
      setStatus("signed-in");
      window.location.href = afterLogin(next, kept);
      return;
    }

    // No account with this email: carry straight on to creating one, keeping
    // what they typed. Only their name is still needed.
    if (body?.noAccount) {
      setMode("create");
      setStatus("idle");
      setErrorMsg(null);
      setNeedsVerification(false);
      return;
    }

    fail(body?.error ?? "Could not sign you in", Boolean(body?.needsVerification));
  };

  const createAccount = async () => {
    if (!firstName.trim() || !lastName.trim()) return fail("Please enter your first and last name.");
    const problem = newPasswordProblem(password);
    if (problem) return fail(`Password: ${problem}`);

    const res = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
      }),
    });
    const body = await res.json().catch(() => ({}));

    if (res.ok) {
      // The verify link opens a new tab without `next`; keep the page for the
      // log-in that follows it.
      rememberReturnTo(next);
      setStatus("sent");
      return;
    }

    // Registered after all (e.g. created in another tab): back to signing in.
    if (body?.alreadyRegistered) {
      setMode("login");
      return fail("This email already has an account. Enter your password to log in.");
    }

    fail(body?.error ?? "Could not create your account");
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const emailIssue = validateEmail(email);
    if (emailIssue) return fail(emailIssue);
    if (!password) return fail("Please enter your password.");

    setStatus("working");
    setErrorMsg(null);
    setNeedsVerification(false);
    setResend("idle");

    try {
      if (mode === "login") await logIn();
      else await createAccount();
    } catch (err) {
      fail(err instanceof Error ? err.message : "Something went wrong");
    }
  };

  if (status === "signed-in") {
    return (
      <div className="success-pop text-center" role="status" aria-live="polite">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 ring-1 ring-emerald-400/40">
          <span
            aria-hidden
            className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-400/30 border-t-emerald-400"
          />
        </div>
        <h2 className="mt-5 text-[22px] font-extrabold leading-[1.25] tracking-[-0.015em] text-white">
          You&rsquo;re logged in
        </h2>
        <p className="mt-3 text-sm text-white/70">Opening your account…</p>
      </div>
    );
  }

  if (status === "sent") {
    return (
      <div className="success-pop text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 ring-1 ring-emerald-400/40">
          <Mail className="h-6 w-6 text-emerald-400" aria-hidden />
        </div>
        <h2 className="mt-5 text-[22px] font-extrabold leading-[1.25] tracking-[-0.015em] text-white">
          Check your inbox
        </h2>
        <p className="mt-3 text-sm text-white/80">
          We&rsquo;ve emailed <span className="text-white">{email.trim()}</span> a link to
          verify your address. Click it, then log in here.
        </p>
        <button
          type="button"
          onClick={() => {
            setMode("login");
            setStatus("idle");
          }}
          className="mt-6 inline-flex rounded-full bg-accent px-6 py-3 text-[15px] font-semibold text-white transition hover:bg-accent-deep"
        >
          Back to log in
        </button>
      </div>
    );
  }

  const creating = mode === "create";
  const working = status === "working";

  return (
    <>
      <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-accent-soft">
        Account
      </p>
      <h1 className="mt-2 font-display text-[clamp(1.875rem,4vw,2.5rem)] uppercase leading-[1.02] tracking-[-0.01em] text-white">
        {creating ? "Create your account" : "Log in or sign up"}
      </h1>
      <p className="mt-3 text-sm text-white/70">
        {creating ? (
          <>
            There&rsquo;s no account for <span className="text-white">{email.trim()}</span> yet.
            Add your name and we&rsquo;ll create one.
          </>
        ) : (
          "Enter your email and password. New here? We'll set up your account in the next step."
        )}
      </p>

      {linkError ? (
        <p className="mt-5 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-200 ring-1 ring-amber-500/30">
          That link has expired or was already used. Log in below instead.
        </p>
      ) : null}

      {/* The reset flow ends here rather than signing them in, so this is the
          only thing telling them it worked. */}
      {passwordReset ? (
        <p className="mt-5 rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200 ring-1 ring-emerald-500/30">
          Password updated. Log in with your new one.
        </p>
      ) : null}

      {googleError ? (
        <p role="alert" className="mt-5 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-200 ring-1 ring-amber-500/30">
          {googleError === "google_cancelled"
            ? "Google sign-in was cancelled. Try again, or use your email below."
            : "Google sign-in didn't complete. Please try again, or use your email below."}
        </p>
      ) : null}

      {/* Log-in and sign-up in one click: an existing account is signed in, a
          new email gets its account made. First on the card, so on a phone it is
          the first thing seen rather than something found by scrolling past the
          email form. Hidden while creating an account with email. */}
      {googleEnabled && !creating ? (
        <>
          <button
            type="button"
            disabled={working}
            onClick={() => {
              // Same destination rule as the email log-in, including the page
              // kept across a verification email.
              const target = afterLogin(next, takeReturnTo());
              window.location.href = `/api/auth/google/start?next=${encodeURIComponent(target)}`;
            }}
            className="mt-6 flex w-full items-center justify-center gap-3 rounded-full bg-ink-850 px-6 py-3 text-[15px] font-semibold text-white ring-1 ring-white/15 transition hover:bg-ink-800 hover:ring-white/30 disabled:opacity-60"
          >
            <GoogleMark />
            Continue with Google
          </button>
          <div className="mt-6 flex items-center gap-3 text-xs uppercase tracking-[0.18em] text-white/40" aria-hidden>
            <span className="h-px flex-1 bg-white/10" />
            or
            <span className="h-px flex-1 bg-white/10" />
          </div>
        </>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="mt-6 grid gap-4">
        {creating ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First Name" required>
              <input
                ref={firstNameRef}
                name="firstName"
                type="text"
                required
                autoComplete="given-name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Last Name" required>
              <input
                name="lastName"
                type="text"
                required
                autoComplete="family-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className={inputCls}
              />
            </Field>
          </div>
        ) : null}

        <Field label="Email Address" required>
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            autoFocus={!creating}
            readOnly={creating}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="doctor@example.com"
            className={`${inputCls} ${creating ? "text-white/60" : ""}`}
          />
        </Field>

        {/* Not wrapped in a <label>: a link inside a label is a click the label
            also wants, and the two fight. The label points at the input by id. */}
        <div>
          <div className="mb-1.5 flex items-baseline justify-between gap-3">
            <label htmlFor="login-password" className="text-xs font-semibold text-white/70">
              {creating ? "Choose a Password" : "Password"}
              <span className="ml-1 text-accent">*</span>
            </label>
            {creating ? null : (
              <Link
                href="/forgot-password"
                className="relative text-xs text-accent-soft underline-offset-4 transition after:absolute after:-inset-x-1 after:-inset-y-3 after:content-[''] hover:text-white hover:underline"
              >
                Forgot password?
              </Link>
            )}
          </div>
          <div className="relative">
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete={creating ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputCls}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 after:absolute after:-inset-3 after:content-[''] hover:text-white/80"
              tabIndex={-1}
            >
              {showPassword ? <Eye size={16} /> : <EyeClosed size={16} />}
            </button>
          </div>
          {creating ? (
            <span className="mt-1 block text-[11px] text-white/40">
              At least 8 characters, with an uppercase letter, a number and a symbol.
            </span>
          ) : null}
        </div>

        {status === "error" && errorMsg ? (
          <div
            role="alert"
            className={`rounded-xl px-3 py-2 text-sm ring-1 ${
              needsVerification
                ? "bg-amber-500/10 text-amber-200 ring-amber-500/30"
                : "bg-red-500/10 text-red-300 ring-red-500/30"
            }`}
          >
            <p className="flex items-start gap-2">
              {needsVerification ? <MailWarning className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : null}
              <span>{errorMsg}</span>
            </p>

            {/* The original mail's link expires quickly, so by the time somebody
                reaches this message theirs has usually died. A new one is the way out. */}
            {needsVerification ? (
              <div className="mt-2 space-y-1 pl-6">
                {resend === "sent" ? (
                  <p className="text-[13px] text-amber-100/90">Link sent. Check your inbox.</p>
                ) : null}
                {resend === "throttled" ? (
                  <p className="text-[13px] text-amber-100/90">Too many requests. Use the latest link.</p>
                ) : null}
                {resend === "failed" ? (
                  <p className="text-[13px] text-amber-100/80">Could not send. Try again.</p>
                ) : null}
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resend === "sending" || cooldown > 0}
                  className="text-[13px] font-semibold text-amber-100 underline underline-offset-4 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60"
                >
                  {resend === "sending"
                    ? "Sending…"
                    : cooldown > 0
                      ? `Resend in ${cooldown}s`
                      : "Resend link"}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={working}
          className="mt-2 inline-flex items-center justify-center gap-2 rounded-full bg-accent px-6 py-3.5 text-[15px] font-semibold text-white transition hover:bg-accent-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:cursor-not-allowed disabled:opacity-60"
        >
          {working ? (
            <>
              <span
                aria-hidden
                className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
              />
              {creating ? "Creating…" : "Checking…"}
            </>
          ) : creating ? (
            "Create account"
          ) : (
            "Continue"
          )}
        </button>

        {creating ? (
          <p className="text-center text-xs leading-relaxed text-white/40">
            Creating an account accepts our{" "}
            <a href="/terms" target="_blank" className="underline underline-offset-2 hover:text-white/70">
              Terms
            </a>{" "}
            and{" "}
            <a href="/privacy" target="_blank" className="underline underline-offset-2 hover:text-white/70">
              Privacy Policy
            </a>
            .
          </p>
        ) : null}
      </form>


      {creating ? (
        <p className="mt-6 text-center text-xs text-white/50">
          Not your email?{" "}
          <button
            type="button"
            onClick={changeEmail}
            className="relative text-accent-soft underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-3 after:content-[''] hover:underline"
          >
            Use a different one
          </button>
        </p>
      ) : (
        <p className="mt-6 text-center text-xs text-white/50">
          Applying to a programme? Just hit Apply Now on it and we&rsquo;ll set up your account as
          you go.
        </p>
      )}
    </>
  );
}

const inputCls =
  "w-full rounded-xl border border-transparent bg-ink-800 px-4 py-3 text-[15px] text-white outline-none transition placeholder:text-white/35 hover:bg-ink-700 focus:border-accent focus:bg-ink-800";

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-white/70">
        {label}
        {required ? <span className="ml-1 text-accent">*</span> : null}
      </span>
      {children}
    </label>
  );
}

/** Google's "G", in its own colours (Google's sign-in branding asks for it). */
export function GoogleMark() {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 48 48">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
