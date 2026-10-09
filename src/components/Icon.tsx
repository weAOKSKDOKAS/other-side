import type { ReactNode } from 'react';

export type IconName =
  | 'brief'
  | 'stock'
  | 'method'
  | 'import'
  | 'more'
  | 'play'
  | 'pause'
  | 'prev'
  | 'next'
  | 'tour'
  | 'check'
  | 'thesis'
  | 'assumption'
  | 'expand'
  | 'close'
  | 'mail'
  | 'copy'
  | 'download'
  | 'calendar';

// One 16px stroke grid for every icon in the product, so the rail, the launcher
// and the dialogs share a single visual weight. All icons are decorative; the
// control that carries them keeps its own accessible name.
const PATHS: Record<IconName, ReactNode> = {
  brief: (
    <>
      <path d="M3.5 2.5h6.2l2.8 2.8v8.2H3.5z" />
      <path d="M9.7 2.5v2.8h2.8" />
      <path d="M5.8 8.6h4.4M5.8 11h3" />
    </>
  ),
  stock: (
    <>
      <path d="M2.5 13.5h11" />
      <path d="M5 13.5V8.2M8 13.5V4.2M11 13.5V10" />
    </>
  ),
  method: (
    <>
      <path d="M3 4.5h10M3 8h10M3 11.5h6" />
    </>
  ),
  import: (
    <>
      <path d="M8 10.8V3.2M5.2 6 8 3.2 10.8 6" />
      <path d="M3 11v2h10v-2" />
    </>
  ),
  more: (
    <>
      <circle cx="3.4" cy="8" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="8" cy="8" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="12.6" cy="8" r="1.05" fill="currentColor" stroke="none" />
    </>
  ),
  play: <path d="M5.6 3.8 12 8l-6.4 4.2z" />,
  pause: <path d="M6.2 4.2v7.6M9.8 4.2v7.6" />,
  prev: <path d="M9.8 3.6 5.4 8l4.4 4.4" />,
  next: <path d="M6.2 3.6 10.6 8l-4.4 4.4" />,
  tour: (
    <>
      <path d="M4.2 14V2.8" />
      <path d="M4.2 3.4h7.6l-1.7 2.5 1.7 2.5H4.2z" />
    </>
  ),
  check: <path d="M3.4 8.6 6.4 11.6 12.6 4.6" />,
  thesis: (
    <>
      <path d="M8 3.2v9.6M4.6 12.8h6.8M2.6 6.4h10.8" />
      <path d="M2.6 6.4 1.2 9.8h2.8zM13.4 6.4 12 9.8h2.8z" />
    </>
  ),
  assumption: (
    <>
      <path d="M2.8 5.4h10.4M2.8 10.6h10.4" />
      <path d="M6.2 3.4v4M10.4 8.6v4" />
    </>
  ),
  expand: <path d="M6.2 2.8H2.8v3.4M9.8 13.2h3.4V9.8M2.8 9.8v3.4h3.4M13.2 6.2V2.8H9.8" />,
  close: <path d="M4.2 4.2 11.8 11.8M11.8 4.2 4.2 11.8" />,
  mail: (
    <>
      <path d="M2.5 4.5h11v7h-11z" />
      <path d="m2.9 5 5.1 3.8L13.1 5" />
    </>
  ),
  copy: (
    <>
      <path d="M5.8 5.8h6.9v6.9H5.8z" />
      <path d="M10.2 3.3H3.3v6.9" />
    </>
  ),
  download: <path d="M8 2.8v7.6M5 7.6 8 10.6l3-3M3.2 13.2h9.6" />,
  calendar: (
    <>
      <path d="M2.8 4.8h10.4v8.4H2.8z" />
      <path d="M2.8 7.6h10.4M5.6 2.8v3M10.4 2.8v3" />
    </>
  ),
};

export function Icon({ name, className = 'h-4 w-4' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`}
    >
      {PATHS[name]}
    </svg>
  );
}
