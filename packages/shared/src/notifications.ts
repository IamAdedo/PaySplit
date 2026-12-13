export type NotificationChannel = 'email' | 'sms';

export type NotificationTemplate =
  | 'otp_signup'
  | 'otp_reset'
  | 'otp_step_up'
  | 'cycle_upcoming'
  | 'salary_detected'
  | 'cycle_completed'
  | 'payout_failed'
  | 'mandate_issue'
  | 'mandate_revoked'
  | 'payout_reversed';

export type NotificationData = Record<string, string | number | undefined>;

export type RenderedNotification = { subject?: string; body: string };

type TemplateDefinition = { emailSubject: string; emailBody: string; smsBody: string };

const TEMPLATES: Record<NotificationTemplate, TemplateDefinition> = {
  otp_signup: {
    emailSubject: 'Confirm your PaySplit email',
    emailBody: 'Your verification code is {code}. It expires in {minutes} minutes.',
    smsBody: 'PaySplit code: {code}. Expires in {minutes} minutes.',
  },
  otp_reset: {
    emailSubject: 'Reset your PaySplit password',
    emailBody: 'Use code {code} to reset your password. It expires in {minutes} minutes.',
    smsBody: 'PaySplit reset code: {code}.',
  },
  otp_step_up: {
    emailSubject: 'Confirm it is you',
    emailBody: 'Use code {code} to confirm this change. It expires in {minutes} minutes.',
    smsBody: 'PaySplit confirmation code: {code}.',
  },
  cycle_upcoming: {
    emailSubject: 'Your PaySplit cycle is coming up',
    emailBody: 'Your {amount} split runs on {date}. Review it before it executes.',
    smsBody: 'PaySplit: your {amount} split runs on {date}.',
  },
  salary_detected: {
    emailSubject: 'Salary detected',
    emailBody: 'We spotted a {amount} credit (confidence {score}).',
    smsBody: 'PaySplit: salary of {amount} detected.',
  },
  cycle_completed: {
    emailSubject: 'Your PaySplit cycle completed',
    emailBody: 'Debited {debit} and paid out {payout} across {count} destinations.',
    smsBody: 'PaySplit cycle done: {payout} paid out.',
  },
  payout_failed: {
    emailSubject: 'A payout needs attention',
    emailBody:
      'A {amount} payout failed and is being retried. We will refund it if it cannot complete.',
    smsBody: 'PaySplit: {amount} payout failed, retrying.',
  },
  mandate_issue: {
    emailSubject: 'Action needed on your bank mandate',
    emailBody: 'Your direct debit mandate needs attention: {reason}.',
    smsBody: 'PaySplit mandate issue: {reason}.',
  },
  mandate_revoked: {
    emailSubject: 'Your PaySplit mandate was revoked',
    emailBody: 'Your direct debit mandate was revoked. Future cycles have been canceled.',
    smsBody: 'PaySplit mandate revoked; future cycles canceled.',
  },
  payout_reversed: {
    emailSubject: 'A payout was reversed',
    emailBody: 'A {amount} payout was reversed by your bank. Our team is reviewing it.',
    smsBody: 'PaySplit: {amount} payout reversed.',
  },
};

/** Minutes a one-time code stays valid when the caller does not say otherwise. */
export const DEFAULT_OTP_MINUTES = 10;

function fill(template: string, data: NotificationData): string {
  const values = { minutes: DEFAULT_OTP_MINUTES, ...data };
  return template.replace(/\{(\w+)\}/g, (_match, key: string) =>
    String((values as NotificationData)[key] ?? ''),
  );
}

/** Renders a notification template for one delivery channel. */
export function renderNotification(
  template: NotificationTemplate,
  channel: NotificationChannel,
  data: NotificationData = {},
): RenderedNotification {
  const definition = TEMPLATES[template];
  if (!definition) {
    throw new Error(`unknown notification template: ${String(template)}`);
  }
  return channel === 'sms'
    ? { body: fill(definition.smsBody, data) }
    : { subject: definition.emailSubject, body: fill(definition.emailBody, data) };
}
