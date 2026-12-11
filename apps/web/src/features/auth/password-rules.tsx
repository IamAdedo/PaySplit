import { cn } from '@/lib/utils';

function getPasswordChecks(password: string) {
  return [
    { label: 'At least 8 characters', met: password.length >= 8 },
    { label: 'One uppercase letter', met: /[A-Z]/.test(password) },
    { label: 'One lowercase letter', met: /[a-z]/.test(password) },
    { label: 'One number', met: /\d/.test(password) },
    { label: 'One special character', met: /[^A-Za-z0-9]/.test(password) },
  ];
}

export function PasswordRules({ password }: { password: string }) {
  const checks = getPasswordChecks(password);

  return (
    <ul className="grid grid-cols-1 gap-1.5 pt-1 sm:grid-cols-2">
      {checks.map((check) => (
        <li
          key={check.label}
          className={cn(
            'flex items-center gap-1.5 text-xs transition-colors',
            check.met ? 'font-medium text-success' : 'text-ink-muted',
          )}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0"
            aria-hidden="true"
          >
            {check.met ? (
              <polyline points="20 6 9 17 4 12" />
            ) : (
              <circle cx="12" cy="12" r="9" opacity="0.4" />
            )}
          </svg>
          <span>{check.label}</span>
        </li>
      ))}
    </ul>
  );
}
