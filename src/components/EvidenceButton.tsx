import type { MouseEvent, ReactNode } from 'react';
import { useTranslation } from '../i18n';

interface EvidenceButtonProps {
  factId: string;
  children: ReactNode;
  className?: string;
  onActivate?: (factId: string, trigger: HTMLButtonElement) => void;
}

export function EvidenceButton({ factId, children, className, onActivate }: EvidenceButtonProps) {
  const { t } = useTranslation();
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    onActivate?.(factId, event.currentTarget);
  };
  return (
    <button
      type="button"
      data-fact-id={factId}
      aria-label={t('stock.evidenceAria', { id: factId })}
      title={t('stock.evidenceAria', { id: factId })}
      onClick={handleClick}
      className={`rounded px-1 text-inherit underline decoration-dotted decoration-lineStrong underline-offset-4 transition-colors hover:bg-brand/10 hover:decoration-brand ${className ?? ''}`}
    >
      {children}
    </button>
  );
}
