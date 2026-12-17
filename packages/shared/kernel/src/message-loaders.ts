import en from './i18n/en.json';

type Messages = typeof en;

async function german(): Promise<Messages> {
  const { default: messages } = await import('./i18n/de.json');

  return messages;
}

async function french(): Promise<Messages> {
  const { default: messages } = await import('./i18n/fr.json');

  return messages;
}

/** How to fetch the `kernel` messages per locale; `de` and `fr` are their own chunks, fetched when the viewer reads them. */
export const kernelMessageLoaders = {
  en: async (): Promise<Messages> => en,
  de: german,
  fr: french,
};
