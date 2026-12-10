/** Outgoing mail, through whatever SMTP server `.env.production` names. Without those settings there is no email. */
import nodemailer from "nodemailer";

export function mailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function transport() {
  const port = Number(process.env.SMTP_PORT || 587);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    tls: { rejectUnauthorized: process.env.SMTP_SELF_SIGNED !== "1" },
    connectionTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

/** A plain-text note to an admin (new store reviews). */
export async function sendAdminEmail(to: string, subject: string, text: string): Promise<void> {
  await transport().sendMail({ from: process.env.MAIL_FROM || "Dungeon Crawler <alerts@civops.io>", to, subject, text });
}

export async function sendResetEmail(to: string, link: string): Promise<void> {
  const port = Number(process.env.SMTP_PORT || 587);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    // The relay is on the private network and presents its own certificate.
    tls: { rejectUnauthorized: process.env.SMTP_SELF_SIGNED !== "1" },
    connectionTimeout: 10_000,
    socketTimeout: 20_000,
  });
  await transport.sendMail({
    from: process.env.MAIL_FROM || "Dungeon Crawler <alerts@civops.io>",
    to,
    subject: "Reset your Dungeon Crawler password",
    text: [
      "Someone asked to reset the Dungeon Crawler password for this email address.",
      "",
      "Choose a new password here (the link works once, for 24 hours):",
      link,
      "",
      "Your saved characters are not touched. If this was not you, ignore this email and nothing changes.",
    ].join("\n"),
  });
}
