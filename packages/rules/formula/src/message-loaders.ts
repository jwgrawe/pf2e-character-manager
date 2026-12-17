import en from './i18n/en.json';

type Messages = typeof en.formula;

async function german(): Promise<Messages> {
  const { default: messages } = await import('./i18n/de.json');

  return messages.formula;
}

async function french(): Promise<Messages> {
  const { default: messages } = await import('./i18n/fr.json');

  return messages.formula;
}

/** How to fetch the `formula` messages per locale; `de` and `fr` are their own chunks, fetched when the viewer reads them. */
export const formulaMessageLoaders = {
  en: async (): Promise<Messages> => en.formula,
  de: german,
  fr: french,
};
