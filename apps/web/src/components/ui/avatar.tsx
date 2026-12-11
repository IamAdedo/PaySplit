import { useState } from 'react';
import { cn } from '@/lib/utils';

interface AvatarProps {
  src?: string | null;
  initials: string;
  /** Size and text size, e.g. "h-10 w-10 text-sm". */
  className?: string;
}

/** Profile photo, or the user's initials when there is none (or it fails to load). */
export function Avatar({ src, initials, className }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand/15 font-semibold text-brand',
        className,
      )}
    >
      {showImage ? (
        <img
          src={src ?? undefined}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setFailedSrc(src ?? null)}
        />
      ) : (
        initials
      )}
    </span>
  );
}
