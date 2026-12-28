import { findExternalUrls } from './external-urls.js';

const URL_A = 'https://cdn.example/a';

describe('findExternalUrls', () => {
  it.each([
    `<script src="${URL_A}"></script>`,
    `<SCRIPT SRC='${URL_A}'></SCRIPT>`,
    `<img src=${URL_A}>`,
    `<img/src="${URL_A}">`,
    `<img\n  alt="x"\n  src = " ${URL_A} ">`,
    `<image href="${URL_A}" />`,
    `<image xlink:href="${URL_A}" />`,
    `<video poster="${URL_A}"></video>`,
    `<video src="${URL_A}"></video>`,
    `<audio src="${URL_A}"></audio>`,
    `<source srcset="local.png 1x, ${URL_A} 2x">`,
    `<img srcset="${URL_A} 480w">`,
    `<link rel="stylesheet" href="${URL_A}">`,
    `<link href="${URL_A}" rel="shortcut icon">`,
    `<link rel="preload" href="${URL_A}" as="font">`,
    `<link rel="modulepreload" href="${URL_A}">`,
    `<link rel="manifest" href="${URL_A}">`,
    `<style>body { background: url(${URL_A}) }</style>`,
    `<div style="background: url('${URL_A}')"></div>`,
    `<style>@import "${URL_A}";</style>`,
    `<script type="module">import x from "${URL_A}";</script>`,
    `<script type="module">import '${URL_A}';</script>`,
    `<script type="module">export * from "${URL_A}";</script>`,
    `<script>await import ( "${URL_A}" )</script>`,
    `<script type="importmap">{"imports":{"lib":"${URL_A}"}}</script>`,
    `<!-- <img src="x"> --><img src="${URL_A}">`,
    `<img alt="a > b" src="${URL_A}">`,
    `<img alt = '>' data-x="<b>" src="${URL_A}">`,
    `<link title="a>b" rel="stylesheet" href="${URL_A}">`,
    `<script data-x=">" type="importmap">{"imports":{"lib":"${URL_A}"}}</script>`,
    `<img alt=it's src="${URL_A}">`,
    `<img alt="never closed><img src=${URL_A}>`,
  ])('finds the address in %j', (html) => {
    expect(findExternalUrls(html, 'html')).toEqual([URL_A]);
  });

  it.each([
    `url(${URL_A})`,
    `URL( "${URL_A}" )`,
    `@import '${URL_A}';`,
    `@import url(${URL_A});`,
    `/* url(https://old.example) */ a { b: url(${URL_A}) }`,
  ])('finds the address in the style %j', (css) => {
    expect(findExternalUrls(css, 'css')).toEqual([URL_A]);
  });

  it('accepts addresses without a protocol and with http', () => {
    expect(
      findExternalUrls(
        '<img src="//cdn.example/a"><img src="HTTP://cdn.example/b">',
        'html',
      ),
    ).toEqual(['//cdn.example/a', 'HTTP://cdn.example/b']);
  });

  it.each([
    `<a href="${URL_A}">link</a>`,
    `<area href="${URL_A}">`,
    `<form action="${URL_A}"></form>`,
    `<link rel="canonical" href="${URL_A}">`,
    `<link rel="preconnect" href="${URL_A}">`,
    `<link rel="alternate" href="${URL_A}">`,
    `<!-- <script src="${URL_A}"></script> -->`,
    `<!-- never closed <img src="${URL_A}">`,
    '<img src="images/a.png"><img src="/a.png"><img src="data:image/png;base64,">',
    `<div data-from="${URL_A}">${URL_A}</div>`,
    `<script>fetch("${URL_A}")</script>`,
    `<script type="application/ld+json">{"url":"${URL_A}"}</script>`,
  ])('reports nothing in %j', (html) => {
    expect(findExternalUrls(html, 'html')).toEqual([]);
  });

  it('reports each address once and cuts long ones', () => {
    const long = `https://cdn.example/${'a'.repeat(1000)}`;
    expect(
      findExternalUrls(
        `<img src="${URL_A}"><img src="${URL_A}"><img src="${long}">`,
        'html',
      ),
    ).toEqual([URL_A, long.slice(0, 500)]);
  });

  const SIZE = 512 * 1024;
  const GROWTH = 8;
  const TOLERANCE = 3;
  const NEGLIGIBLE_MS = 5;
  const ATTEMPTS = 3;
  type Content = (size: number) => string;

  const fill =
    (unit: string, start = '', end = ''): Content =>
    (size) =>
      `${start}${unit.repeat(Math.ceil(size / unit.length)).slice(0, size)}${end}`;

  function scanTime(content: string, kind: 'html' | 'css'): number {
    const started = performance.now();
    findExternalUrls(content, kind);
    return performance.now() - started;
  }

  function growsWithSize(content: Content, kind: 'html' | 'css'): boolean {
    const short = content(SIZE / GROWTH);
    const long = content(SIZE);
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const reference = Math.max(scanTime(short, kind), NEGLIGIBLE_MS);
      if (scanTime(long, kind) < reference * GROWTH * TOLERANCE) {
        return true;
      }
    }
    return false;
  }

  it.each([
    ['unfinished tags', fill('<img ')],
    ['unfinished comments', fill('<!--')],
    ['unfinished style comments', fill('/*')],
    ['spaces after url(', fill(' ', 'url(')],
    ['many url(', fill('url( ')],
    ['one unclosed double quote', fill('a ', '<img src="')],
    ['one unclosed single quote', fill('a', "url('")],
    ['unclosed quotes', fill('<img src="')],
    ['unclosed addresses', fill('from "//')],
    ['spaces after from', fill(' ', 'from')],
    ['spaces after an attribute', fill(' ', '<img a')],
    ['many import maps', fill('<script type=importmap>')],
    ['many attributes', fill('a ', '<img ', '>')],
    ['many equal signs', fill('=', '<img ')],
    ['spaces after an equal sign', fill(' ', '<img a=')],
    ['many unclosed values', fill('a="', '<img ')],
    ['tags inside quoted values', fill('<img a="')],
    ['tags inside quoted values ending in >', fill(`<img a=">" b='<img c="`)],
  ])(
    'reads %s in a time proportional to its size',
    (_, content) => {
      expect(growsWithSize(content, 'html')).toBe(true);
      expect(growsWithSize(content, 'css')).toBe(true);
    },
    60000,
  );
});
