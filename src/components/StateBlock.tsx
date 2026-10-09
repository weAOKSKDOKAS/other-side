import type { ReactNode } from 'react';

export function StateBlock({ title, body }: { title: string; body?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-white/15 bg-surface/60 px-5 py-10 text-center">
      <p className="text-sm font-semibold text-muted">{title}</p>
      {body ? <div className="mt-2 text-sm text-muted/80">{body}</div> : null}
    </div>
  );
}
