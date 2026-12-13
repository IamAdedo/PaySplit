import { DEFAULT_OTP_MINUTES, renderNotification } from './notifications';
import type { NotificationData, NotificationTemplate } from './notifications';

export type RenderedEmail = { subject: string; html: string; text: string };

const FOOTER = 'You are receiving this because you have a PaySplit account.';

type OtpCopy = { title: string; intro: string };

const OTP_COPY: Partial<Record<NotificationTemplate, OtpCopy>> = {
  otp_signup: {
    title: 'Confirm your email',
    intro: 'Enter this code in PaySplit to confirm your email address.',
  },
  otp_reset: {
    title: 'Reset your password',
    intro: 'Enter this code in PaySplit to reset your password.',
  },
  otp_step_up: {
    title: 'Confirm it is you',
    intro: 'Enter this code in PaySplit to confirm this change.',
  },
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

type Layout = {
  title: string;
  greeting: string;
  paragraphs: string[];
  code?: string;
  action?: { label: string; url: string };
  closing?: string;
  preheader: string;
};

function renderHtml(layout: Layout): string {
  const paragraph = (text: string) =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:24px;color:#475467;">${escapeHtml(text)}</p>`;
  const code = layout.code
    ? `<div style="margin:24px 0;padding:20px 16px;background:#eff8ff;border:1px solid #b2ddff;border-radius:12px;text-align:center;">
<span style="font-family:'SFMono-Regular',Menlo,Consolas,monospace;font-size:36px;line-height:44px;font-weight:700;letter-spacing:10px;color:#101828;">${escapeHtml(layout.code)}</span></div>`
    : '';
  const action = layout.action
    ? `<div style="margin:24px 0;">
<a href="${escapeHtml(layout.action.url)}" style="display:inline-block;padding:14px 28px;background:#26a4ff;color:#ffffff;border-radius:12px;font-size:16px;font-weight:600;text-decoration:none;">${escapeHtml(layout.action.label)}</a></div>
<p style="margin:0 0 16px;font-size:13px;line-height:20px;color:#667085;word-break:break-all;">Or open this link: ${escapeHtml(layout.action.url)}</p>`
    : '';
  const closing = layout.closing ? paragraph(layout.closing) : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(layout.title)}</title>
</head>
<body style="margin:0;padding:0;background:#f2f4f7;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(layout.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f4f7;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;border:1px solid #eaecf0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<tr><td style="padding:28px 32px 0;">
<div style="font-size:22px;line-height:28px;font-weight:700;color:#26a4ff;letter-spacing:-0.3px;">PaySplit</div>
<div style="height:3px;width:40px;margin-top:12px;background:#26a4ff;border-radius:2px;"></div>
</td></tr>
<tr><td style="padding:24px 32px 8px;">
<h1 style="margin:0 0 16px;font-size:24px;line-height:32px;font-weight:700;color:#101828;">${escapeHtml(layout.title)}</h1>
${paragraph(layout.greeting)}
${layout.paragraphs.map(paragraph).join('\n')}
${code}
${action}
${closing}
</td></tr>
<tr><td style="padding:16px 32px 28px;border-top:1px solid #eaecf0;">
<p style="margin:16px 0 0;font-size:13px;line-height:20px;color:#667085;">${FOOTER}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

function renderText(layout: Layout): string {
  return [
    'PaySplit',
    layout.title,
    '',
    layout.greeting,
    '',
    ...layout.paragraphs.flatMap((text) => [text, '']),
    ...(layout.code ? [layout.code, ''] : []),
    ...(layout.action ? [`${layout.action.label}: ${layout.action.url}`, ''] : []),
    ...(layout.closing ? [layout.closing, ''] : []),
    FOOTER,
  ].join('\n');
}

/**
 * Renders a notification as a complete email: branded table layout with inline
 * styles (no remote images), a hidden preheader, and a plain-text alternative.
 */
export function renderEmail(
  template: NotificationTemplate,
  data: NotificationData = {},
): RenderedEmail {
  const rendered = renderNotification(template, 'email', data);
  const subject = String(rendered.subject);
  const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'there';
  const greeting = `Hi ${name},`;
  const otp = OTP_COPY[template];

  const layout: Layout = otp
    ? {
        title: otp.title,
        greeting,
        paragraphs: [otp.intro],
        code: String(data.code ?? ''),
        action:
          typeof data.link === 'string' && data.link
            ? { label: 'Verify email', url: data.link }
            : undefined,
        closing: `It expires in ${data.minutes ?? DEFAULT_OTP_MINUTES} minutes. If you did not ask for it, you can ignore this email.`,
        preheader: `Your PaySplit code is ${String(data.code ?? '')}`,
      }
    : {
        title: subject,
        greeting,
        paragraphs: [rendered.body],
        preheader: rendered.body,
      };

  return { subject, html: renderHtml(layout), text: renderText(layout) };
}
