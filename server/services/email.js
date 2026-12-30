import nodemailer from 'nodemailer';

export const RESET_MINUTES = 30;

export function passwordResetUrl(token) {
  const candidates = [process.env.APP_URL, ...(process.env.CLIENT_ORIGIN || '').split(',')];
  for (const value of candidates) {
    if (!value?.trim()) continue;
    let url;
    try { url = new URL(value.trim()); } catch { continue; }
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.hostname.endsWith('.localhost');
    if (url.username || url.password || (local && process.env.NODE_ENV === 'production')) continue;
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) continue;
    const link = new URL('/workspace', url.origin);
    // A fragment stays out of HTTP requests and web server access logs.
    link.hash = new URLSearchParams({ resetToken: token }).toString();
    return link.href;
  }
  throw new Error('Configure APP_URL with the HTTPS frontend address.');
}

export function passwordResetMessage(resetUrl) {
  const safeUrl = resetUrl.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const subject = 'Reset your VaishnavOne password';
  const text = `We received a request to reset your VaishnavOne password.

Choose a new password using this link:
${resetUrl}

This link works once and expires in ${RESET_MINUTES} minutes. Keep it private.

If you didn't request a reset, you can ignore this email. Your password will stay the same.

VaishnavOne · Campus workspace`;
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background:#f5f3fa;color:#271d39;font-family:Arial,Helvetica,sans-serif">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all">Your one-time link expires in ${RESET_MINUTES} minutes.</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f3fa">
    <tr><td align="center" style="padding:32px 12px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;table-layout:fixed;background:#fff;border:1px solid #e3ddec;border-radius:18px">
        <tr><td style="padding:23px 28px;border-radius:17px 17px 0 0;background:#35214f;color:#fff;font-size:23px;font-weight:bold;letter-spacing:-.5px">Vaishnav<span style="color:#d7bafa">One</span></td></tr>
        <tr><td style="padding:30px 28px 24px">
          <h1 style="margin:0 0 14px;font-size:26px;line-height:34px;color:#271d39">Reset your password</h1>
          <p style="margin:0 0 20px;font-size:16px;line-height:25px;color:#514760">We received a request to reset your VaishnavOne password. Use the button below to choose a new one.</p>
          <table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="#694299" style="border-radius:9px;mso-padding-alt:15px 24px">
            <a href="${safeUrl}" style="display:inline-block;padding:15px 24px;font-size:16px;font-weight:bold;line-height:20px;color:#fff;text-decoration:none">Reset password</a>
          </td></tr></table>
          <p style="margin:18px 0 24px;color:#514760;font-size:14px;line-height:22px">This link works once and expires in <strong>${RESET_MINUTES} minutes</strong>. Keep it private.</p>
          <div style="border-top:1px solid #e8e2f0;padding-top:20px">
            <p style="margin:0 0 8px;font-size:14px;line-height:21px;color:#514760">If the button doesn’t work, copy this link into your browser.</p>
            <a href="${safeUrl}" style="color:#603a91;font-size:13px;line-height:20px;word-break:break-all;overflow-wrap:anywhere">${safeUrl}</a>
          </div>
        </td></tr>
        <tr><td style="background:#faf8fd;border-radius:0 0 17px 17px;padding:18px 28px;font-size:14px;line-height:22px;color:#514760"><strong>Didn’t request a reset?</strong> You can ignore this email. Your password will stay the same.</td></tr>
      </table>
      <p style="color:#736882;font-size:12px;margin:20px 0 0">VaishnavOne &nbsp;·&nbsp; Campus workspace</p>
    </td></tr>
  </table>
</body>
</html>`;
  return { subject, text, html };
}

function mailConfig() {
  const { RESEND_API_KEY, RESEND_FROM, SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
  if (RESEND_API_KEY?.trim() || RESEND_FROM?.trim()) {
    if (!RESEND_API_KEY?.trim() || !RESEND_FROM?.trim()) return null;
    return { provider: 'resend', from: RESEND_FROM.trim(), key: RESEND_API_KEY.trim() };
  }
  if (process.env.NODE_ENV === 'production') return null;
  const port = Number(process.env.SMTP_PORT || 587);
  if (!SMTP_HOST?.trim() || !SMTP_USER?.trim() || !SMTP_PASS?.trim() || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  const host = SMTP_HOST.trim().toLowerCase();
  return {
    provider: 'smtp',
    from: process.env.SMTP_FROM?.trim() || SMTP_USER.trim(),
    transport: {
      host, port, secure: port === 465 || process.env.SMTP_SECURE?.toLowerCase() === 'true',
      requireTLS: true, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
      auth: { user: SMTP_USER.trim(), pass: host === 'smtp.gmail.com' ? SMTP_PASS.replace(/\s/g, '') : SMTP_PASS },
    },
  };
}

export function isEmailConfigured() {
  return Boolean(mailConfig());
}

export async function sendPasswordResetEmail({ to, resetUrl }) {
  const config = mailConfig();
  if (!config) throw new Error('Incomplete email settings.');
  const message = { from: config.from, to: [to], ...passwordResetMessage(resetUrl) };
  if (config.provider === 'resend') {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(15000),
    });
    let result;
    try { result = await response.json(); } catch { result = {}; }
    if (!response.ok || !result?.id) {
      const detail = String(result?.message || result?.name || result?.error || '').slice(0, 240);
      throw Object.assign(new Error(detail || 'Email provider rejected the message.'), {
        code: result?.name || result?.error || 'RESEND', responseCode: response.status,
      });
    }
    return;
  }
  const transporter = nodemailer.createTransport(config.transport);
  try {
    const info = await transporter.sendMail(message);
    if (info.accepted?.length !== 1 || info.rejected?.length) {
      throw Object.assign(new Error('SMTP recipient was not accepted.'), { code: 'ERECIPIENT' });
    }
  } finally {
    transporter.close();
  }
}
