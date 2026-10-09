import { StateBlock } from '../components/StateBlock';
import { useTranslation } from '../i18n';

export function ImportScreen() {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="import-title">
      <h1 id="import-title" className="text-xl font-semibold">
        {t('import.title')}
      </h1>
      <div className="mt-6">
        <StateBlock title={t('states.unavailable')} body={<p>{t('import.pending')}</p>} />
      </div>
      <p className="mt-4 text-sm text-muted">{t('import.note')}</p>
    </section>
  );
}
