import "server-only";
import nodemailer from "nodemailer";

/**
 * Optional email sending (guest confirmations + owner alerts).
 * Works with any SMTP service — e.g. Gmail with an App Password,
 * Zoho, Brevo, Mailgun. Does nothing until SMTP_* variables are set.
 */
let transport: ReturnType<typeof nodemailer.createTransport> | null | undefined;

function getTransport() {
  if (transport !== undefined) return transport;
  const host = process.env.SMTP_HOST;
  if (!host || !process.env.SMTP_USER || !process.env.SMTP_PASS) return (transport = null);
  const port = Number(process.env.SMTP_PORT || 465);
  transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  return transport;
}

export function emailEnabled() {
  return Boolean(getTransport());
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function sendEmail(to: string, subject: string, lines: (string | [string, string])[]) {
  const t = getTransport();
  if (!t || !to) return false;
  const text = lines.map((l) => (Array.isArray(l) ? `${l[0]}: ${l[1]}` : l)).join("\n");
  const html = `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.55;color:#10241f;max-width:560px">${lines
    .map((l) =>
      Array.isArray(l)
        ? `<p style="margin:0"><span style="color:#5b6b66">${esc(l[0])}:</span> <b>${esc(l[1])}</b></p>`
        : l === ""
          ? "<br>"
          : `<p style="margin:0 0 8px">${esc(l).replace(/\n/g, "<br>")}</p>`,
    )
    .join("")}</div>`;
  try {
    await t.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, text, html });
    return true;
  } catch (e) {
    console.error("[mail] failed:", (e as Error).message);
    return false;
  }
}
