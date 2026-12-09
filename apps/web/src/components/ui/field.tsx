import type { InputHTMLAttributes } from 'react';

import { Input } from './input';

/** Label + 60px input + error, styled after the Figma auth modals. */
export function Field({
  label,
  error,
  ...props
}: { label: string; error?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-[6px]">
      <label htmlFor={props.id} className="text-[14px] font-medium text-[#344054]">
        {label}
      </label>
      <Input
        className="h-[60px] rounded-[12px] border-[#d0d5dd] text-[16px] placeholder:text-[#667085]"
        {...props}
      />
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
