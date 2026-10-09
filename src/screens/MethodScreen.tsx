import { useTranslation } from '../i18n';

export function MethodScreen() {
  const { t } = useTranslation();
  const sections = [
    { title: t('method.sourceTitle'), body: t('method.sourceBody') },
    { title: t('method.windowTitle'), body: t('method.windowBody') },
    { title: t('method.replayTitle'), body: t('method.replayBody') },
    { title: t('method.priceTitle'), body: t('method.priceBody') },
  ];

  return (
    <section aria-labelledby="method-title">
      <h1 id="method-title" className="text-xl font-semibold">
        {t('method.title')}
      </h1>
      <div className="mt-6 space-y-4">
        {sections.map((section) => (
          <article key={section.title} className="rounded-xl bg-surface px-5 py-4">
            <h2 className="text-sm font-semibold text-ink">{section.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{section.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
