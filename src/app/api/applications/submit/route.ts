import { findCourseByIdOrSlug, hasCaseroom, usesAutoCases } from "@/lib/courses";
import { NextResponse } from "next/server";
import {
  createLead,
  getApplicationById,
  getCaseroomCases,
  STEP,
  updateApplication,
} from "@/lib/applyApi";
import { sendApplyWhatsApp } from "@/lib/whatsapp";
import { getSessionUser } from "@/lib/session";

/**
 * Finishing the application form.
 *
 * Two things happen. The application is marked submitted and moved on to
 * picking a slot, and a lead row is raised — the lead is what the business
 * already runs on, so the pipeline, the Legend's selected/rejected buttons and
 * enrollment reconcile keep working untouched.
 *
 * What no longer happens is the welcome email. That mail carried a payment
 * link, and payment has moved into the flow at checkout; sending it here would
 * offer a second, competing way to pay. So the lead row is written directly
 * rather than through `/api/leads`, which always sends it. The WhatsApp
 * acknowledgement is kept — being told the application landed is worth having
 * whatever way the fee is collected.
 */
export async function POST(req: Request) {
  // A crash below (the platform down, a lead it refuses) used to come back as
  // an error page, which the form could only show as "Submission failed".
  // Now it is logged with its reason and the applicant gets a clear message.
  try {
    return await submit(req);
  } catch (error) {
    console.error("[applications] submit crashed:", error);
    return NextResponse.json(
      { error: "We could not submit your application just now. Please try again in a moment." },
      { status: 502 },
    );
  }
}

async function submit(req: Request) {
  const user = getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const id = Number(body?.id);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "id is required" }, { status: 422 });
  }

  const application = await getApplicationById(id, user.email);
  if (!application) {
    return NextResponse.json({ error: "Application not found" }, { status: 404 });
  }

  // Submitting twice would put a duplicate in the pipeline, so the second
  // attempt just reports what already happened.
  if (application.status === "submitted") {
    return NextResponse.json({
      ok: true,
      alreadySubmitted: true,
      applicationId: id,
      leadId: application.lead_id ?? null,
    });
  }

  const firstName = (application.first_name ?? "").trim();
  const lastName = (application.last_name ?? "").trim();

  // Name and email are always there (the account has them). Mobile and
  // qualification may not be: an applicant signed in with Google goes straight
  // on without them. The lead module still requires those fields, so they are
  // written as "Not provided" rather than left empty.
  if (!firstName || !application.email) {
    return NextResponse.json(
      { error: "This application is missing details from step 1." },
      { status: 422 },
    );
  }
  const NOT_PROVIDED = "Not provided";
  const phone = (application.phone ?? "").trim();

  // PDF 1.2: Caseroom comes next only when this course's Legend requires it.
  const course = await findCourseByIdOrSlug(application.course_id).catch(() => null);
  const caseroomRequired = hasCaseroom(course);

  const leadId = await createLead({
    firstName,
    lastName: lastName || "-",
    fullName: `${firstName} ${lastName}`.trim(),
    email: application.email,
    phone: phone || NOT_PROVIDED,
    qualification: application.qualification || NOT_PROVIDED,
    state: application.state ?? "",
    city: application.city ?? "",
    pincode: application.pincode ?? "",
    courseId: application.course_id ?? "",
    courseName: application.course_name ?? "",
    mentorName: application.mentor_name ?? "",
    sopAnswers: application.sop_answers || undefined,
    caseroomStatus: caseroomRequired ? "pending" : "skipped",
  });

  if (leadId == null) {
    console.error(`[applications] lead could not be raised for application ${id}`);
    return NextResponse.json(
      { error: "We could not submit your application just now. Please try again." },
      { status: 502 },
    );
  }

  // The lead exists, so this application is in the pipeline either way. If the
  // marking fails they could submit again and appear twice, which is worth
  // saying loudly in the log.
  const marked = await updateApplication(
    id,
    {
      status: "submitted",
      lead_id: leadId,
      // Next: the Legend's cases when Caseroom is required, otherwise the slot.
      current_step: caseroomRequired ? STEP.cases : STEP.booking,
      submitted_at: new Date().toISOString(),
      last_seen_at: new Date().toISOString(),
    },
  );

  if (!marked) {
    console.error(
      `[applications] application ${id} could not be marked submitted although lead ${leadId} was raised`,
    );
  }

  // Cases written for this applicant: start writing them now, so they are
  // (nearly) ready by the time the Caseroom screen opens. The platform answers
  // at once ("pending") and writes in the background; a failure here costs
  // nothing — the Caseroom screen asks again.
  if (caseroomRequired && usesAutoCases(course)) {
    await getCaseroomCases(leadId).catch(() => null);
  }

  // Awaited, not fired and forgotten: a serverless function is frozen the
  // moment it responds, and anything still running is killed with it.
  // No mobile number (signed in with Google and skipped it): nothing to send to.
  const whatsapp = phone
    ? await sendApplyWhatsApp({
        phone,
        firstName,
        courseName: application.course_name ?? "",
      })
    : { attempted: false, ok: false, reason: "No phone number on the application" };

  return NextResponse.json({
    ok: true,
    applicationId: id,
    leadId,
    nextStep: caseroomRequired ? STEP.cases : STEP.booking,
    whatsapp,
  });
}
