import { cn } from '@/lib/utils';

export type KycStepId = 'profile' | 'identity' | 'liveness';

interface KycStepperSidebarProps {
  activeStep: KycStepId;
  completedSteps: Record<KycStepId, boolean>;
  onSelectStep?: (step: KycStepId) => void;
}

const STEPS: Array<{ id: KycStepId; label: string }> = [
  { id: 'profile', label: 'Profile Basics' },
  { id: 'identity', label: 'Identity Verification' },
  { id: 'liveness', label: 'Biometrics Liveness' },
];

export function KycStepperSidebar({
  activeStep,
  completedSteps,
  onSelectStep,
}: KycStepperSidebarProps) {
  return (
    <aside className="flex flex-col justify-between rounded-2xl bg-gradient-to-b from-[#EAF5FF] via-[#F2F9FF] to-[#F8FBFF] p-6 sm:p-8 lg:min-h-[540px]">
      <div className="flex flex-col items-center pt-4 text-center">
        {/* Document Stack Icon */}
        <div className="mb-8 flex h-16 w-14 flex-col items-center justify-center rounded-xl border border-border/70 bg-gradient-to-b from-surface-subtle to-[#E4E7EC] shadow-sm">
          <div className="h-4 w-4 rounded-full bg-ink-faint" />
          <div className="mt-1.5 h-1.5 w-8 rounded-full bg-ink-faint" />
          <div className="mt-1 h-1.5 w-6 rounded-full bg-ink-faint/70" />
        </div>

        {/* Vertical Stepper */}
        <ol className="w-full max-w-[220px] space-y-6">
          {STEPS.map((step) => {
            const isActive = activeStep === step.id;
            const isDone = completedSteps[step.id];

            return (
              <li key={step.id}>
                <button
                  type="button"
                  onClick={() => onSelectStep?.(step.id)}
                  className="group flex w-full flex-col items-center gap-1.5 text-center"
                >
                  <span
                    className={cn(
                      'flex h-6 w-6 items-center justify-center rounded-full transition-colors',
                      isActive && 'bg-brand text-white',
                      !isActive && isDone && 'bg-ink text-white',
                      !isActive && !isDone && 'border border-ink-faint bg-white/70 text-ink-muted',
                    )}
                  >
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>
                  <span
                    className={cn(
                      'text-sm font-medium transition-colors',
                      isActive ? 'text-brand' : isDone ? 'text-ink-secondary' : 'text-ink-muted',
                    )}
                  >
                    {step.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <p className="mt-8 text-center text-xs leading-relaxed text-ink-label">
        We&apos;ll use this number for verification and messages about your account.
      </p>
    </aside>
  );
}
