import en from './i18n/en.json';

type Messages = typeof en.dice;

async function german(): Promise<Messages> {
  const { default: messages } = await import('./i18n/de.json');

  return messages.dice;
}

async function french(): Promise<Messages> {
  const { default: messages } = await import('./i18n/fr.json');

  return messages.dice;
}

/** How to fetch the `dice` messages per locale; `de` and `fr` are their own chunks, fetched when the viewer reads them. */
export const diceMessageLoaders = {
  en: async (): Promise<Messages> => en.dice,
  de: german,
  fr: french,
};
