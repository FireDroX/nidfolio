export const LOCALES = ['fr', 'en'] as const;

export type Locale = (typeof LOCALES)[number];

export type LocalizedText = Partial<Record<Locale, string>>;
