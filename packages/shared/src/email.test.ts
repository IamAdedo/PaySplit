import { describe, expect, it } from 'vitest';

import { renderEmail } from './index';
import type { NotificationTemplate } from './index';

describe('renderEmail', () => {
  it('renders the signup OTP email with the requested copy', () => {
    const email = renderEmail('otp_signup', { name: 'Ada', code: '482913', minutes: 15 });

    expect(email.subject).toBe('Confirm your PaySplit email');
    for (const part of [
      'Confirm your email',
      'Hi Ada,',
      'Enter this code in PaySplit to confirm your email address.',
      'It expires in 15 minutes. If you did not ask for it, you can ignore this email.',
      '482913',
      'You are receiving this because you have a PaySplit account.',
    ]) {
      expect(email.html).toContain(part);
      expect(email.text).toContain(part);
    }
  });

  it('renders the click-through verification link when provided', () => {
    const link = 'https://app.example.test/verify-email/signed-token';
    const email = renderEmail('otp_signup', { code: '482913', link });

    expect(email.html).toContain(`href="${link}"`);
    expect(email.text).toContain(`Verify email: ${link}`);
  });

  it('produces a well-formed html document with a preheader and no remote images', () => {
    const { html } = renderEmail('otp_signup', { name: 'Ada', code: '482913' });
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('color-scheme');
    expect(html).toContain('Your PaySplit code is 482913');
    expect(html).not.toMatch(/<img/i);
  });

  it('defaults the greeting and expiry when data is missing', () => {
    const email = renderEmail('otp_signup', { code: '111111' });
    expect(email.text).toContain('Hi there,');
    expect(email.text).toContain('It expires in 10 minutes.');
  });

  it('tolerates a missing code and a non-string or blank name', () => {
    expect(renderEmail('otp_signup', {}).text).toContain('Hi there,');
    expect(renderEmail('otp_signup', { name: 42, code: '1' }).text).toContain('Hi there,');
    expect(renderEmail('otp_signup', { name: '   ', code: '1' }).text).toContain('Hi there,');
    expect(renderEmail('otp_signup', {}).html).toContain('Your PaySplit code is </');
  });

  it('has distinct copy for password reset and step-up codes', () => {
    const reset = renderEmail('otp_reset', { code: '222222' });
    expect(reset.subject).toBe('Reset your PaySplit password');
    expect(reset.text).toContain('Enter this code in PaySplit to reset your password.');
    const stepUp = renderEmail('otp_step_up', { code: '333333' });
    expect(stepUp.subject).toBe('Confirm it is you');
    expect(stepUp.text).toContain('Enter this code in PaySplit to confirm this change.');
  });

  it('escapes html in user supplied values', () => {
    const email = renderEmail('otp_signup', { name: '<script>alert(1)</script>', code: '1' });
    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain('&lt;script&gt;');
    expect(email.text).toContain('<script>alert(1)</script>');
  });

  it('wraps non-OTP notifications in the same branded layout', () => {
    const email = renderEmail('payout_failed', { name: 'Ada', amount: '₦50,000.00' });
    expect(email.subject).toBe('A payout needs attention');
    expect(email.html).toContain('A ₦50,000.00 payout failed');
    expect(email.html).toContain('You are receiving this because you have a PaySplit account.');
    expect(email.text).toContain('Hi Ada,');
  });

  it('renders every template', () => {
    const templates: NotificationTemplate[] = [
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
    for (const template of templates) {
      const email = renderEmail(template, { code: '123456' });
      expect(email.subject).toBeTruthy();
      expect(email.html).toContain('PaySplit');
      expect(email.text.length).toBeGreaterThan(20);
    }
  });
});
