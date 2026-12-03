import { useEffect, useRef, useState } from 'react';

interface TaglineRevealProps {
  lines: string[];
}

export function TaglineReveal({ lines }: TaglineRevealProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [revealedCount, setRevealedCount] = useState<number>(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return Number.MAX_SAFE_INTEGER;
    }
    return 0;
  });

  const allWords = lines.flatMap((line, lineIdx) =>
    line
      .split(' ')
      .filter(Boolean)
      .map((word, wordIdx) => ({ word, lineIdx, wordIdx }))
  );

  useEffect(() => {
    if (revealedCount >= allWords.length) return;

    let rafId = 0;

    const updateProgress = () => {
      rafId = 0;
      const el = containerRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const start = vh * 0.85;
      const end = vh * 0.35;
      const progress = Math.min(1, Math.max(0, (start - rect.top) / (start - end)));
      const targetCount = Math.round(progress * allWords.length);

      setRevealedCount((prev) => Math.max(prev, targetCount));
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(updateProgress);
      }
    };

    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [allWords.length, revealedCount]);

  let globalWordIdx = 0;

  return (
    <section
      ref={containerRef}
      aria-label="Core philosophy"
      className="mx-auto max-w-[1200px] px-4 py-20 md:px-8 md:py-24"
    >
      <div className="max-w-[680px]">
        <p className="heading-3 text-white">
          {lines.map((line, lineIdx) => {
            const words = line.split(' ').filter(Boolean);
            return (
              <span key={lineIdx} className="block">
                {words.map((word, idx) => {
                  const currentIdx = globalWordIdx++;
                  const active = currentIdx < revealedCount;
                  return (
                    <span
                      key={`${lineIdx}-${idx}`}
                      className={`inline-block transition-[opacity,color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        active ? 'opacity-100 text-white' : 'opacity-30 text-[#9B9B9B]'
                      }`}
                    >
                      {word}
                      {idx < words.length - 1 ? '\u00A0' : ''}
                    </span>
                  );
                })}
              </span>
            );
          })}
        </p>
      </div>
    </section>
  );
}
