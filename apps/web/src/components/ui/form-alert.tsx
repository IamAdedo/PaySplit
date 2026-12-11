import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

interface FormAlertProps {
  /** Any thrown value (usually a mutation's `error`); renders nothing when empty. */
  error: unknown;
  /** Shown when the server gives no usable message. */
  fallback?: string;
  className?: string;
}

function errorMessages(error: unknown, fallback?: string): string[] {
  if (error instanceof ApiError && error.message) {
    return [error.message];
  }
  if (error instanceof Error && error.message) {
    return [error.message];
  }
  return [fallback ?? 'Something went wrong. Please try again.'];
}

export function FormAlert({ error, fallback, className }: FormAlertProps) {
  if (!error) return null;
  const messages = errorMessages(error, fallback);
  return (
    <div
      role="alert"
      className={cn(
        'animate-fade-in rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger-strong',
        className,
      )}
    >
      {messages.length === 1 ? (
        messages[0]
      ) : (
        <ul className="list-disc space-y-0.5 pl-4">
          {messages.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
