const MAX_URL_LENGTH = 500;
const EXTERNAL = /^(?:https?:)?\/\//i;
const TAG = /<(script|img|image|source|video|audio|link)(?=[\s/>])/gi;
const TAG_PART = /[^<>=]+|=(?:\s*(?:"[^"]*"|'[^']*'))?/y;
const ATTRIBUTE =
  /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+)))?/g;
const CSS_URL =
  /(?<![\w-])url\(\s*(?:"([^"\n]*)"|'([^'\n]*)'|([^\s"'()<>]+))/gi;
const CSS_IMPORT = /@import\s*(?:"([^"\n]*)"|'([^'\n]*)')/gi;
const SCRIPT_IMPORT =
  /(?<![\w$.-])(?:from|import)\s*(?:\(\s*)?(?:"((?:https?:)?\/\/[^"\n]*)"|'((?:https?:)?\/\/[^'\n]*)')/gi;
const QUOTED_ADDRESS = /"((?:https?:)?\/\/[^"\n]*)"/gi;
const SCRIPT_END = /<\/script/gi;
const URL_ATTRIBUTES = ['src', 'href', 'xlink:href', 'poster'];
const LOADING_RELATIONS = new Set([
  'stylesheet',
  'icon',
  'preload',
  'modulepreload',
  'manifest',
]);

function stripComments(text: string, start: string, end: string): string {
  const [head, ...rest] = text.split(start);
  const kept = rest.map((part) => {
    const close = part.indexOf(end);
    return close === -1 ? '' : part.slice(close + end.length);
  });
  return [head, ...kept].join(' ');
}

function captures(text: string, pattern: RegExp): string[] {
  return Array.from(text.matchAll(pattern), (match) =>
    match.slice(1).find((group) => group !== undefined),
  ).filter((value) => value !== undefined);
}

function tagEnd(html: string, start: number): number {
  let end = start;
  TAG_PART.lastIndex = start;
  while (TAG_PART.test(html)) {
    end = TAG_PART.lastIndex;
  }
  return end;
}

function readAttributes(body: string): Map<string, string> {
  return new Map(
    Array.from(body.matchAll(ATTRIBUTE), ([, name, ...values]) => [
      name.toLowerCase(),
      values.find((value) => value !== undefined) ?? '',
    ]),
  );
}

function tagAddresses(tag: string, attributes: Map<string, string>): string[] {
  if (tag === 'link') {
    const relations = (attributes.get('rel') ?? '').toLowerCase().split(/\s+/);
    return relations.some((relation) => LOADING_RELATIONS.has(relation))
      ? [attributes.get('href') ?? '']
      : [];
  }
  const candidates = (attributes.get('srcset') ?? '')
    .split(',')
    .map((candidate) => candidate.trim().split(/\s+/)[0]);
  return [
    ...URL_ATTRIBUTES.map((name) => attributes.get(name) ?? ''),
    ...candidates,
  ];
}

function htmlAddresses(html: string): string[] {
  const found: string[][] = [];
  let importMapEnd = 0;
  let previousEnd = 0;
  for (const match of html.matchAll(TAG)) {
    if (match.index < previousEnd) {
      continue;
    }
    const bodyStart = match.index + match[0].length;
    previousEnd = tagEnd(html, bodyStart);
    const tag = match[1].toLowerCase();
    const attributes = readAttributes(html.slice(bodyStart, previousEnd));
    found.push(tagAddresses(tag, attributes));
    const isImportMap =
      tag === 'script' &&
      attributes.get('type')?.trim().toLowerCase() === 'importmap';
    if (isImportMap && match.index >= importMapEnd) {
      const start = previousEnd;
      SCRIPT_END.lastIndex = start;
      importMapEnd = SCRIPT_END.exec(html)?.index ?? html.length;
      found.push(captures(html.slice(start, importMapEnd), QUOTED_ADDRESS));
    }
  }
  found.push(captures(html, SCRIPT_IMPORT));
  return found.flat();
}

export function findExternalUrls(
  content: string,
  kind: 'html' | 'css',
): string[] {
  const text =
    kind === 'html'
      ? stripComments(content, '<!--', '-->')
      : stripComments(content, '/*', '*/');
  const addresses = [
    ...(kind === 'html' ? htmlAddresses(text) : []),
    ...captures(text, CSS_URL),
    ...captures(text, CSS_IMPORT),
  ];
  const external = addresses
    .map((address) => address.trim())
    .filter((address) => EXTERNAL.test(address))
    .map((address) => address.slice(0, MAX_URL_LENGTH));
  return [...new Set(external)];
}
