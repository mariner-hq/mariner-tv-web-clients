const titles: Record<string, string> = {
  en: 'Watch Together', es: 'Ver juntos', fr: 'Regarder ensemble',
  pt: 'Assistir juntos', de: 'Gemeinsam ansehen', ar: 'المشاهدة معًا',
}
export const together = () => titles[document.documentElement.lang] ?? titles.en
