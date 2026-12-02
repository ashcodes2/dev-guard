import type { ReactNode } from 'react';

type BadgeTone = 'neutral' | 'healthy' | 'degraded' | 'critical' | 'paused';

interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-[#272727] text-[#E5E5E5] border-[#313131]',
  healthy: 'bg-[#0D221A] text-[#6EE7B7] border-[#1B4332]',
  degraded: 'bg-[#261D0D] text-[#FCD34D] border-[#4A3817]',
  critical: 'bg-[#2B1215] text-[#FCA5A5] border-[#5C1F24]',
  paused: 'bg-[#1F1F1F] text-[#9B9B9B] border-[#313131]',
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-[#9B9B9B]',
  healthy: 'bg-[#10B981]',
  degraded: 'bg-[#F59E0B]',
  critical: 'bg-[#EF4444]',
  paused: 'bg-[#737373]',
};

export function Badge({ tone = 'neutral', children }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 caption-4 capitalize ${TONE_CLASSES[tone]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[tone]}`} aria-hidden="true" />
      {children}
    </span>
  );
}
