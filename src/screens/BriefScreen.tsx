import { StateBlock } from '../components/StateBlock';
import { useTranslation } from '../i18n';

export function BriefScreen() {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="brief-title">
      <h1 id="brief-title" className="text-xl font-semibold">
        {t('brief.title')}
      </h1>
      <div className="mt-6">
        <StateBlock title={t('states.empty')} body={<p>{t('brief.emptyHint')}</p>} />
      </div>
    </section>
  );
}
