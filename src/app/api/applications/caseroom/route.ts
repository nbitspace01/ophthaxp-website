import { NextResponse } from "next/server";
import { findCourseByIdOrSlug, hasCaseroom, usesAutoCases } from "@/lib/courses";
import {
  getApplicationById,
  getCaseroomCases,
  getLeadSummary,
  parseCaseAnswers,
  STEP,
  updateApplication,
  updateLeadFields,
} from "@/lib/applyApi";
import { getSessionUser } from "@/lib/session";

/**
 * PDF 1.2 — the Prospect submits the case(s) their Legend assigned.
 *
 * Only for a submitted application whose course requires Caseroom. Every
 * assigned case needs an answer; the answers go on the lead (where the Legend
 * reviews them) and Caseroom becomes `complete`, which is what opens slot
 * booking. Submitting again replaces the answers until a slot is booked.
 */
const MAX_ANSWER = 6000;

/**
 * GET ?id=<application> — the cases this applicant is to answer.
 *
 * Hand-written cases come from the course. Automatic ones are written for this
 * applicant on the platform: the first ask starts the writing and answers
 * `pending`, and the page asks again until they are `ready`. `retry=1`
 * starts again after a failure.
 */
export async function GET(req: Request) {
  const user = getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const url = new URL(req.url);
  const id = Number(url.searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "id is required" }, { status: 422 });
  }
  const application = await getApplicationById(id, user.email);
  if (!application) {
    return NextResponse.json({ error: "Application not found" }, { status: 404 });
  }
  const leadId = Number(application.lead_id);
  if (application.status !== "submitted" || !Number.isInteger(leadId) || leadId <= 0) {
    return NextResponse.json({ error: "Please submit your application first." }, { status: 409 });
  }

  const course = await findCourseByIdOrSlug(application.course_id).catch(() => null);
  if (!hasCaseroom(course)) return NextResponse.json({ status: "none", cases: [] });

  // Answers already sent come back with the cases, so returning to Caseroom
  // (Back from the next step, another device) shows them instead of empty boxes.
  // Read alongside the cases rather than after them, so Caseroom opens sooner.
  const leadPromise = getLeadSummary(leadId).catch(() => null);
  const withAnswers = async (cases: Array<{ title: string; prompt: string }>) => {
    const lead = await leadPromise;
    return parseCaseAnswers(lead?.caseroomAnswers, cases.length);
  };

  if (!usesAutoCases(course)) {
    const cases = course?.caseroomCases ?? [];
    return NextResponse.json({ status: "ready", cases, answers: await withAnswers(cases) });
  }

  const result = await getCaseroomCases(leadId, url.searchParams.get("retry") === "1").catch(() => ({
    status: "failed" as const,
    cases: [],
    error: "We could not prepare your cases just now.",
  }));
  if (result.status === "ready") {
    return NextResponse.json({ ...result, answers: await withAnswers(result.cases) });
  }
  return NextResponse.json(result);
}

export async function POST(req: Request) {
  const user = getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { id?: unknown; answers?: unknown } | null;
  const id = Number(body?.id);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "id is required" }, { status: 422 });
  }

  const application = await getApplicationById(id, user.email);
  if (!application) {
    return NextResponse.json({ error: "Application not found" }, { status: 404 });
  }
  const leadId = Number(application.lead_id);
  if (application.status !== "submitted" || !Number.isInteger(leadId) || leadId <= 0) {
    return NextResponse.json({ error: "Please submit your application first." }, { status: 409 });
  }

  const course = await findCourseByIdOrSlug(application.course_id).catch(() => null);
  if (!hasCaseroom(course)) {
    return NextResponse.json({ ok: true, skipped: true, nextStep: STEP.booking });
  }
  // The cases answered are the ones this applicant was given: written for them
  // (kept on their application), or the course's own.
  // Both reads at once (they don't depend on each other) to keep Submit quick.
  const auto = usesAutoCases(course);
  const [given, existingLead] = await Promise.all([
    auto ? getCaseroomCases(leadId).catch(() => null) : Promise.resolve(null),
    getLeadSummary(leadId).catch(() => null),
  ]);

  // Already booked: the answers sent before stay as they are (locked), and the
  // applicant simply moves on instead of being stopped with an error.
  if (existingLead?.status && existingLead.status !== "new") {
    return NextResponse.json({ ok: true, locked: true, nextStep: STEP.booking });
  }

  let cases = course?.caseroomCases ?? [];
  if (auto) {
    if (given?.status !== "ready" || !given.cases.length) {
      return NextResponse.json(
        { error: "Your cases are still being prepared. Please wait a moment and try again." },
        { status: 409 },
      );
    }
    cases = given.cases;
  }

  const answers = Array.isArray(body?.answers) ? body!.answers.map((a) => String(a ?? "").trim()) : [];
  const missing = cases.findIndex((_, i) => !answers[i]);
  if (missing >= 0) {
    return NextResponse.json(
      { error: `Please answer ${cases[missing].title || `case ${missing + 1}`} before continuing.` },
      { status: 422 },
    );
  }

  const text = cases
    .map((c, i) => `${c.title}\n${c.prompt}\n\nAnswer:\n${answers[i].slice(0, MAX_ANSWER)}`)
    .join("\n\n────────\n\n");

  const ok = await updateLeadFields(leadId, { caseroom_answers: text, caseroom_status: "complete" });
  if (!ok) {
    return NextResponse.json(
      { error: "We could not save your cases just now. Please try again." },
      { status: 502 },
    );
  }

  await updateApplication(id, { current_step: STEP.booking, last_seen_at: new Date().toISOString() });
  return NextResponse.json({ ok: true, nextStep: STEP.booking });
}
