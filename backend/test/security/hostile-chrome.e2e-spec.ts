import {
  type HostileSite,
  openHostileSite,
  TEMPLATES,
  WITNESS,
} from './support/hostile-site.js';

const VISITS_PER_BROWSER = 3;
const ONLY = process.env.E2E_TEMPLATE;

if (ONLY && !TEMPLATES.includes(ONLY)) {
  throw new Error(`E2E_TEMPLATE names no template: ${ONLY}`);
}

describe('hostile content in Chrome', () => {
  let hostile: HostileSite;
  let site: string;
  let email: string;
  let visitsOf: HostileSite['visitsOf'];
  let open: HostileSite['open'];
  let explore: HostileSite['explore'];
  let expectNothingRan: HostileSite['expectNothingRan'];

  beforeAll(async () => {
    hostile = await openHostileSite();
    ({ site, email, visitsOf, open, explore, expectNothingRan } = hostile);
  }, 60_000);

  afterEach(() => hostile.closeBrowsers());

  afterAll(() => hostile?.close());

  it.each(
    (ONLY ? [ONLY] : TEMPLATES).flatMap((template) => [
      { template, policy: 'with', bypassCSP: false },
      { template, policy: 'without', bypassCSP: true },
    ]),
  )(
    'executes nothing in Chrome on any page of $template, $policy the policy',
    async ({ template, bypassCSP }) => {
      const visits = await visitsOf(template);
      const visited: string[] = [];
      const skipped: string[] = [];
      const clicked: string[] = [];
      for (let first = 0; first < visits.length; first += VISITS_PER_BROWSER) {
        const group = visits.slice(first, first + VISITS_PER_BROWSER);
        const browser = await open(bypassCSP);
        for (const { url, status } of group) {
          expect(await explore(browser, `${site}${url}`), url).toBe(status);
          expectNothingRan(browser, url);
          visited.push(url);
        }
        await browser.context.close();
        expectNothingRan(browser, group.at(-1)!.url);
        skipped.push(...browser.seen.skipped);
        clicked.push(...browser.seen.clicked);
      }
      expect(visited).toEqual(visits.map(({ url }) => url));
      expect([...new Set(skipped)]).toEqual([`mailto:${email}`]);
      expect(clicked).not.toEqual([]);
      expect(
        clicked.filter(
          (url) => !url.startsWith('https://') || new URL(url).host === WITNESS,
        ),
      ).toEqual([]);
    },
    180_000,
  );
});
