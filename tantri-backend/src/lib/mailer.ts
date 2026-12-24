import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { Setting } from '../models';
import type { EmailConfig } from '../types';

export const DEFAULT_EMAIL_CONFIG: EmailConfig = {
  enabled: 0,
  host: 'smtp.zoho.com',
  port: 587,
  secure: 0,
  user: '',
  pass: '',
  from_name: 'Tantri',
  from_email: '',
};

const toFlag = (v: unknown, fallback: boolean | number): number => {
  if (v === undefined || v === null) return fallback ? 1 : 0;
  return v ? 1 : 0;
};

export function sanitizeEmailConfig(input: unknown): EmailConfig {
  const b = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const rawPort = Number(b.port);
  const port = Number.isFinite(rawPort) && rawPort > 0 ? Math.min(Math.round(rawPort), 65535) : 587;
  return {
    enabled: toFlag(b.enabled, DEFAULT_EMAIL_CONFIG.enabled),
    host: (b.host === undefined ? DEFAULT_EMAIL_CONFIG.host : String(b.host || '')).trim().slice(0, 200),
    port,
    secure: toFlag(b.secure, DEFAULT_EMAIL_CONFIG.secure),
    user: String(b.user || '').trim().slice(0, 200),
    pass: String(b.pass || '').trim().slice(0, 300),
    from_name: String(b.from_name || DEFAULT_EMAIL_CONFIG.from_name).trim().slice(0, 80),
    from_email: String(b.from_email || '').trim().slice(0, 200),
  };
}

export async function getEmailConfig(): Promise<EmailConfig> {
  const row = await Setting.findOne({ key: 'email' }).lean();
  return sanitizeEmailConfig(row?.value);
}

function buildSmtpTransport(host: string, port: number, secure: boolean, user: string, pass: string) {
  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
}

function formatFrom(fromName: string, fromEmail: string) {
  const name = (fromName || 'Tantri').replace(/"/g, '');
  return `"${name}" <${fromEmail}>`;
}

type Mailer = {
  resend: Resend | null;
  transporter: ReturnType<typeof buildSmtpTransport> | null;
  from: string;
};

async function getMailer(): Promise<Mailer> {
  const cfg = await getEmailConfig();
  if (cfg.enabled && cfg.host && cfg.user && cfg.pass) {
    const port = cfg.port || 587;
    const secure = Boolean(cfg.secure) || port === 465;
    return {
      resend: null,
      transporter: buildSmtpTransport(cfg.host, port, secure, cfg.user, cfg.pass),
      from: formatFrom(cfg.from_name, cfg.from_email || cfg.user),
    };
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  const resend = resendKey ? new Resend(resendKey) : null;

  const port = Number(process.env.SMTP_PORT || 587);
  const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
  const transporter = smtpConfigured
    ? buildSmtpTransport(
        process.env.SMTP_HOST!,
        port,
        port === 465,
        process.env.SMTP_USER!,
        process.env.SMTP_PASS!
      )
    : null;

  const from = process.env.MAIL_FROM || (resend ? 'Tantri <onboarding@resend.dev>' : process.env.SMTP_USER || '');
  return { resend, transporter, from };
}

async function deliver(mailer: Mailer, opts: { to: string; subject: string; html: string }) {
  if (mailer.resend) {
    const { error } = await mailer.resend.emails.send({
      from: mailer.from,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
    });
    if (error) {
      throw new Error(error.message || 'Failed to send email via Resend');
    }
    return;
  }

  if (mailer.transporter) {
    await mailer.transporter.sendMail({
      from: mailer.from,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
    });
    return;
  }

  console.log(`\n📧 [DEV MAIL] To: ${opts.to} | Subject: ${opts.subject}\n`);
}

export async function sendMail(opts: { to: string; subject: string; html: string }) {
  const mailer = await getMailer();
  await deliver(mailer, opts);
}

export async function sendOtpEmail(email: string, code: string, lang: 'bn' | 'en' = 'bn') {
  const mailer = await getMailer();
  if (!mailer.resend && !mailer.transporter) {
    console.log(`\n🔑 [DEV OTP] ${email} → ${code} (expires in 10 min)\n`);
    return;
  }
  const subject = lang === 'bn' ? `তন্ত্রী লগইন কোড: ${code}` : `Your Tantri login code: ${code}`;
  const html =
    lang === 'bn'
      ? `<p>আপনার ৬ সংখ্যার লগইন কোড: <b style="font-size:22px;letter-spacing:4px">${code}</b></p><p>কোডটি ১০ মিনিট পর্যন্ত কার্যকর থাকবে।</p>`
      : `<p>Your 6-digit login code is: <b style="font-size:22px;letter-spacing:4px">${code}</b></p><p>It expires in 10 minutes.</p>`;
  await deliver(mailer, { to: email, subject, html });
}

export async function sendTestEmail(to: string): Promise<void> {
  const cfg = await getEmailConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    throw new Error('Enter Zoho SMTP host/IP, email and password first');
  }
  const port = cfg.port || 587;
  const secure = Boolean(cfg.secure) || port === 465;
  const transporter = buildSmtpTransport(cfg.host, port, secure, cfg.user, cfg.pass);
  await transporter.sendMail({
    from: formatFrom(cfg.from_name, cfg.from_email || cfg.user),
    to,
    subject: 'Tantri: Zoho SMTP test email',
    html: '<p>Your Zoho SMTP connection is working. Email verification codes will use this gateway.</p>',
  });
}
