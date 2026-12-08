import nodemailer from "nodemailer";

/**
 * A short email to the admissions team (APPLY_CONTACT_EMAIL), sent with the
 * site's own SMTP settings (SMTP_HOST / PORT / USER / PASS / FROM).
 *
 * Never throws: an alert that could not be sent must not fail what the
 * applicant just did. Resolves false (and logs why) when it could not send.
 */
export async function sendTeamEmail(input: { subject: string; text: string; html?: string }): Promise<boolean> {
  const to = (process.env.APPLY_CONTACT_EMAIL || process.env.LEGAL_SUPPORT_EMAIL || "").trim();
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!to || !host || !user || !pass) {
    console.warn("[teamMail] not sent — APPLY_CONTACT_EMAIL or SMTP settings missing");
    return false;
  }
  try {
    const port = Number(process.env.SMTP_PORT) || 587;
    const transport = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
    await transport.sendMail({
      from: process.env.SMTP_FROM || user,
      to,
      subject: input.subject,
      text: input.text,
      ...(input.html ? { html: input.html } : {}),
    });
    return true;
  } catch (error) {
    console.error("[teamMail] could not send:", error instanceof Error ? error.message : error);
    return false;
  }
}

/** Text made safe to put inside HTML. */
export function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
