import { describe, expect, it } from 'vitest';

import { renderNotification } from './index';
import type { NotificationTemplate } from './index';

const TEMPLATES: NotificationTemplate[] = [
  'otp_signup',
  'otp_reset',
  'otp_step_up',
  'cycle_upcoming',
  'salary_detected',
  'cycle_completed',
  'payout_failed',
  'mandate_issue',
  'mandate_revoked',
  'payout_reversed',
];

describe('renderNotification', () => {
  it('renders every template for email with a subject', () => {
    for (const template of TEMPLATES) {
      const rendered = renderNotification(template, 'email', { code: '123456' });
      expect(rendered.subject).toBeTruthy();
      expect(rendered.body.length).toBeGreaterThan(0);
    }
  });

  it('renders every template for sms without a subject', () => {
    for (const template of TEMPLATES) {
      const rendered = renderNotification(template, 'sms', { code: '123456' });
      expect(rendered.subject).toBeUndefined();
      expect(rendered.body.length).toBeGreaterThan(0);
    }
  });

  it('interpolates provided data and blanks missing values', () => {
    expect(renderNotification('otp_signup', 'email', { code: '654321' }).body).toContain('654321');
    expect(renderNotification('otp_signup', 'sms', {}).body).not.toContain('{code}');
  });

  it('rejects unknown templates', () => {
    expect(() => renderNotification('nope' as NotificationTemplate, 'email')).toThrow(
      /unknown notification template/,
    );
  });
});
