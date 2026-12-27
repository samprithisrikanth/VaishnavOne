import nodemailer from 'nodemailer';

const smtpConfig = () => {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
  const port = Number(process.env.SMTP_PORT || 587);
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  return {
    host: SMTP_HOST,
    port,
    secure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true',
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    auth: { user: SMTP_USER, pass: SMTP_PASS.replace(/\s/g, '') },
  };
};

export function isEmailConfigured() {
  return Boolean(smtpConfig());
}

export async function sendPasswordResetEmail({ to, resetUrl }) {
  const config = smtpConfig();
  if (!config) throw new Error('SMTP email configuration is incomplete.');
  const transporter = nodemailer.createTransport(config);
  const from = process.env.SMTP_FROM || config.auth.user;
  await transporter.sendMail({
    from,
    to,
    subject: 'Reset your VaishnavOne password',
    text: `We received a request to reset your VaishnavOne password. Use this link within 30 minutes: ${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>We received a request to reset your VaishnavOne password.</p><p><a href="${resetUrl}">Reset your password</a></p><p>This link expires in 30 minutes. If you did not request this, you can ignore this email.</p>`,
  });
}
