import { formatKoboShort } from '@/lib/money';

interface GoalProgressBarProps {
  /** 0-100 */
  percent: number;
  targetAmount: number;
}

/** "Target: ₦1,500,000 ... 30%" with the striped black track and the glossy knob. */
export function GoalProgressBar({ percent, targetAmount }: GoalProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, percent));
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="text-ink-secondary">Target: {formatKoboShort(targetAmount)}</span>
        <span className="font-semibold text-ink">{clamped}%</span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        aria-label="Goal progress"
        className="relative h-9 py-2.5"
      >
        <div className="h-full w-full rounded-full bg-surface-muted">
          <div
            className="h-full rounded-full"
            style={{
              width: `${clamped}%`,
              backgroundColor: '#101828',
              backgroundImage:
                'repeating-linear-gradient(135deg, rgba(255,255,255,0.14) 0 3px, transparent 3px 7px)',
            }}
          />
        </div>
        <span
          aria-hidden="true"
          className="absolute top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border border-ink shadow-md"
          style={{
            left: `clamp(18px, ${clamped}%, calc(100% - 18px))`,
            background: 'radial-gradient(circle at 70% 50%, #ffffff 0%, #d0d5dd 45%, #101828 100%)',
          }}
        />
      </div>
    </div>
  );
}
