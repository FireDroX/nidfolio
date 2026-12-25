import type {
  LegalBlock,
  LegalDetails,
  LegalFact,
} from '../interfaces/legal.interface.js';

export const text = (content: string): LegalBlock => ({
  kind: 'text',
  text: content,
});

export const list = (...items: string[]): LegalBlock => ({
  kind: 'list',
  items,
});

export const facts = (...entries: LegalFact[]): LegalBlock => ({
  kind: 'facts',
  facts: entries,
});

export const contactFact = ({
  contact,
  contactUrl,
}: LegalDetails): LegalFact => ({
  label: 'Contact',
  text: contact,
  url: contactUrl,
});
