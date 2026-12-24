// Minimal transactional email over SMTP (e.g. Gmail). Credentials come from environment
// variables set in the host dashboard (Render), never from the repo:
//   SMTP_USER  the full address that sends (e.g. you@gmail.com)
//   SMTP_PASS  an app password for that account (Gmail: Account > Security > App passwords)
//   SMTP_HOST  optional, default smtp.gmail.com
//   SMTP_PORT  optional, default 465 (implicit TLS); 587 uses STARTTLS
//   SMTP_FROM  optional display From, default "NEXUSFERA <SMTP_USER>"
import nodemailer, { type Transporter } from 'nodemailer';

export const emailConfigured = () => !!(process.env.SMTP_USER && process.env.SMTP_PASS);

let tx: Transporter | undefined;
function transport(): Transporter {
  const port = Number(process.env.SMTP_PORT ?? 465);
  tx ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? 'smtp.gmail.com',
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER!, pass: process.env.SMTP_PASS! },
  });
  return tx;
}

export async function sendEmail(to: string, subject: string, text: string) {
  if (!emailConfigured()) throw new Error('email_not_configured');
  await transport().sendMail({ from: process.env.SMTP_FROM ?? `NEXUSFERA <${process.env.SMTP_USER}>`, to, subject, text });
}
