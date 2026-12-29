import nodemailer from 'nodemailer';

const settings = () => ({ host: process.env.SMTP_HOST, from: process.env.MAIL_FROM, site: process.env.SITE_URL?.replace(/\/+$/, '') });
export const emailEnabled = () => { const { host, from, site } = settings(); return Boolean(host && from && /^https?:\/\//.test(site || '')); };
// Links in emails use SITE_URL, never the address in the request, which a visitor could fake.
export const siteLink = (path) => `${settings().site}${path}`;

let transport;
export const useTransport = (t) => { transport = t; }; // for tests
const mailer = () => {
  const port = Number(process.env.SMTP_PORT) || 587;
  return transport ||= nodemailer.createTransport({ host: settings().host, port, secure: port === 465, requireTLS: port !== 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    connectionTimeout: 6000, greetingTimeout: 6000, socketTimeout: 8000 });
};

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// `lines` are paragraphs of plain text; `button` is { text, url }. A failed email is logged and never stops an order.
export async function sendEmail({ to, subject, lines, button }) {
  if (!emailEnabled()) return false;
  const text = [...lines, ...(button ? [`${button.text}: ${button.url}`] : []), 'Northstore'].join('\n\n');
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#222;max-width:560px;margin:0 auto">
<div style="background:#000;color:#fff;padding:18px 24px;font-size:20px;letter-spacing:1px">Northstore</div><div style="padding:24px">
${lines.map((l) => `<p style="margin:0 0 14px">${escape(l).replace(/\n/g, '<br>')}</p>`).join('\n')}
${button ? `<p style="margin:22px 0"><a href="${escape(button.url)}" style="background:#000;color:#fff;padding:12px 20px;text-decoration:none">${escape(button.text)}</a></p>` : ''}</div></div>`;
  try { await mailer().sendMail({ from: settings().from, replyTo: process.env.SUPPORT_EMAIL || undefined, to, subject, text, html }); return true; }
  catch (e) { console.error(`Could not send the email "${subject}":`, e.message); return false; }
}
