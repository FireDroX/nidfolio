import { createRequire } from 'node:module';

type DomElements = Iterable<DomElement> & ArrayLike<DomElement>;

export interface DomElement {
  tagName: string;
  textContent: string;
  children: DomElements;
  attributes: ArrayLike<{ name: string; value: string }>;
  outerHTML: string;
  getAttribute(name: string): string | null;
  hasAttribute(name: string): boolean;
  querySelector(selector: string): DomElement | null;
  closest(selector: string): DomElement | null;
  getElementsByTagName(name: string): DomElements;
  getElementsByTagNameNS(namespace: string, name: string): DomElements;
}

export interface DomDocument {
  title: string;
  documentElement: DomElement;
  getElementsByTagName(name: string): DomElements;
  querySelector(selector: string): DomElement | null;
  querySelectorAll(selector: string): DomElements;
}

interface JsdomModule {
  JSDOM: new (
    source: string,
    options: { contentType: string },
  ) => { window: { document: DomDocument } };
}

const { JSDOM } = createRequire(import.meta.url)('jsdom') as JsdomModule;

export function parseDocument(
  source: string,
  contentType: 'text/html' | 'application/xml',
): DomDocument {
  return new JSDOM(source, { contentType }).window.document;
}
