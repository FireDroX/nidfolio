import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import {
  ACCESS_TOKEN_COOKIE,
  OAUTH_STATE_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from '../src/auth/session-cookies.js';
import { PREVIEW_LIFETIME_MS } from '../src/previews/services/preview-store.service.js';
import type { LegalPage } from '../src/rendering/interfaces/legal.interface.js';
import { formatDay } from '../src/rendering/mappers/site-dates.js';
import {
  CV_IMPORT_UPDATED_ON,
  LEGAL_UPDATED_ON,
} from '../src/rendering/rendering.constants.js';
import { createTestApp } from './support/create-test-app.js';
import { FAKE_BUGSINK_DSN } from './support/fake-bugsink.js';
import { FAKE_WORKERS_AI } from './support/fake-workers-ai.js';

const ORIGINS = {
  appName: 'Atelier',
  app: new URL('http://dashboard.atelier.test:8443'),
  site: new URL('http://pages.atelier.test:8080'),
};

const LEGAL = {
  publisher: 'Camille <b>Exemple</b>',
  contactEmail: 'contact@example.org',
  host: 'Exemple Hébergement, Paris, France',
};

const PAGES = ['legal', 'privacy', 'terms'];

const TITLES = {
  legal: { fr: 'Mentions légales', en: 'Legal notice' },
  privacy: { fr: 'Confidentialité', en: 'Privacy' },
  terms: { fr: 'Conditions d’utilisation', en: 'Terms of use' },
};

const CASES = Object.entries(TITLES).flatMap(([page, titles]) =>
  Object.entries(titles).map(([locale, title]) => ({
    page: page as LegalPage,
    locale: locale as 'fr' | 'en',
    title,
  })),
);

describe('legal pages', () => {
  let app: NestExpressApplication;
  let relayed: NestExpressApplication;
  let unconfigured: NestExpressApplication;
  let tracked: NestExpressApplication;
  let importing: NestExpressApplication;
  let halfImporting: NestExpressApplication;

  function visit(url: string, target = app) {
    return request(target.getHttpServer())
      .get(url)
      .set('Host', ORIGINS.site.host);
  }

  beforeAll(async () => {
    app = await createTestApp({ origins: ORIGINS, legal: LEGAL });
    relayed = await createTestApp({
      origins: ORIGINS,
      legal: { ...LEGAL, networkProvider: 'Exemple Réseau' },
    });
    unconfigured = await createTestApp({ origins: ORIGINS });
    tracked = await createTestApp({
      origins: ORIGINS,
      legal: LEGAL,
      bugsinkDsn: FAKE_BUGSINK_DSN,
    });
    importing = await createTestApp({ origins: ORIGINS, legal: LEGAL });
    for (const [key, value] of Object.entries(FAKE_WORKERS_AI)) {
      importing.get(ConfigService).set(key, value);
    }
    halfImporting = await createTestApp({ origins: ORIGINS, legal: LEGAL });
    halfImporting
      .get(ConfigService)
      .set('CLOUDFLARE_AI_MODEL', FAKE_WORKERS_AI.CLOUDFLARE_AI_MODEL);
  });

  afterAll(async () => {
    await app.close();
    await relayed.close();
    await unconfigured.close();
    await tracked.close();
    await importing.close();
    await halfImporting.close();
  });

  it.each(CASES)(
    'shows /$page in $locale without a session',
    async ({ page, locale, title }) => {
      const { status, type, headers, text } = await visit(
        `/${page}?lang=${locale}`,
      );
      expect(status).toBe(200);
      expect(type).toBe('text/html');
      expect(headers['content-language']).toBe(locale);
      expect(text).toContain(`<html lang="${locale}">`);
      expect(text).toContain(`<title>${title} · Atelier</title>`);
      expect(text).toContain(`<h1>${title}</h1>`);
      expect(text).toContain('<main id="content" tabindex="-1">');
      expect(text).toContain('<a class="skip" href="#content">');
      const updatedOn = LEGAL_UPDATED_ON[page];
      expect(text).toContain(
        `<time datetime="${updatedOn}">${formatDay(updatedOn, locale)}</time>`,
      );
      expect(text.split('French version prevails')).toHaveLength(
        locale === 'fr' ? 1 : 2,
      );
      expect(text).toContain(
        `href="/${page}?lang=${locale}" aria-current="page"`,
      );
      expect(text.match(/aria-current="page"/g)).toHaveLength(1);
      expect(text).toContain('href="http://dashboard.atelier.test:8443/login"');
      expect(text).toContain(`href="/?lang=${locale}">Atelier</a>`);
    },
  );

  it.each(CASES)(
    'lists every section of /$page in its contents in $locale',
    async ({ page, locale }) => {
      const { text } = await visit(`/${page}?lang=${locale}`);
      const label = locale === 'fr' ? 'Dans cette page' : 'On this page';
      expect(text).toContain(`<p id="contents-title">${label}</p>`);
      const sections = [
        ...text.matchAll(/<section id="([^"]+)">\s*<h2>([^<]+)<\/h2>/g),
      ].map(([, id, title]) => [id, title]);
      const links = [
        ...text.matchAll(/<li><a href="#([^"]+)">([^<]+)<\/a>/g),
      ].map(([, id, title]) => [id, title]);
      expect(sections.length).toBeGreaterThan(5);
      expect(links).toEqual(sections);
      expect(new Set(sections.map(([id]) => id)).size).toBe(sections.length);
    },
  );

  it.each(PAGES)(
    'follows the language and addresses of the home page on /%s',
    async (page) => {
      const guessed = await visit(`/${page}`).set('Accept-Language', 'en');
      expect(guessed.headers['content-language']).toBe('en');
      expect(guessed.text).toContain(
        `<link rel="canonical" href="http://pages.atelier.test:8080/${page}">`,
      );
      for (const [hreflang, path] of [
        ['fr', `/${page}?lang=fr`],
        ['en', `/${page}?lang=en`],
        ['x-default', `/${page}`],
      ]) {
        expect(guessed.text).toContain(
          `hreflang="${hreflang}" href="http://pages.atelier.test:8080${path}"`,
        );
      }
      const french = await visit(`/${page}?lang=de`);
      expect(french.headers['content-language']).toBe('fr');
      const explicit = await visit(`/${page}?lang=en`);
      expect(explicit.text).toContain(
        `<link rel="canonical" href="http://pages.atelier.test:8080/${page}?lang=en">`,
      );
    },
  );

  it.each(PAGES)(
    'has the headers of the home page and no script on /%s',
    async (page) => {
      const { headers, text } = await visit(`/${page}`);
      const home = await visit('/');
      expect(headers['content-security-policy']).toBe(
        home.headers['content-security-policy'].replace(
          "frame-src 'self'",
          "frame-src 'none'",
        ),
      );
      for (const name of [
        'cache-control',
        'vary',
        'referrer-policy',
        'x-content-type-options',
      ]) {
        expect(headers[name], name).toBe(home.headers[name]);
      }
      expect(headers['cache-control']).toBe('no-cache');
      expect(headers.vary).toContain('Accept-Language');
      expect(headers['content-security-policy']).not.toContain('nonce');
      expect(headers['set-cookie']).toBeUndefined();
      expect(text).not.toMatch(/<script|<style|<iframe|\sstyle=|\son\w+=/i);
    },
  );

  it.each(PAGES)('only loads available files on /%s', async (page) => {
    const { text } = await visit(`/${page}`);
    const sources = [
      ...text.matchAll(/<link rel="(?:stylesheet|icon)"[^>]* href="([^"]*)"/g),
    ].map(([, url]) => url);
    expect(sources).toHaveLength(5);
    for (const url of sources) {
      expect(url).toMatch(/^\/assets\/platform\//);
      expect((await visit(url)).status, url).toBe(200);
    }
  });

  it.each(PAGES)(
    'takes its name and domains from the configuration on /%s',
    async (page) => {
      const { text } = await visit(`/${page}`);
      expect(text).toContain('Atelier');
      expect(text).not.toContain('Nidfolio');
      expect(text).not.toContain('localhost');
    },
  );

  it.each(['fr', 'en'])(
    'shows the configured publisher, contact and host, escaped, in %s',
    async (locale) => {
      const { text } = await visit(`/legal?lang=${locale}`);
      expect(text).toContain('pages.atelier.test:8080');
      expect(text).toContain('Camille &lt;b&gt;Exemple&lt;/b&gt;');
      expect(text).not.toContain('<b>Exemple');
      expect(text).toContain(
        '<a href="mailto:contact@example.org">contact@example.org</a>',
      );
      expect(text).toContain('Exemple Hébergement, Paris, France');
      expect(text).not.toContain('Exemple Réseau');
    },
  );

  it.each(['legal', 'privacy'])(
    'names the network provider on /%s only when configured',
    async (page) => {
      expect((await visit(`/${page}`, relayed)).text).toContain(
        'Exemple Réseau',
      );
      expect((await visit(`/${page}`)).text).not.toContain('Exemple Réseau');
    },
  );

  it.each(CASES)(
    'still answers /$page in $locale when nothing is configured',
    async ({ page, locale }) => {
      const { status, text } = await visit(
        `/${page}?lang=${locale}`,
        unconfigured,
      );
      expect(status).toBe(200);
      expect(text).toContain(
        locale === 'fr'
          ? 'non configuré (LEGAL_CONTACT_EMAIL)'
          : 'not configured (LEGAL_CONTACT_EMAIL)',
      );
      expect(text).not.toContain('mailto:');
    },
  );

  it('states what the privacy page is about', async () => {
    const { text } = await visit('/privacy?lang=fr');
    for (const fact of [
      'jusqu’à 30 jours dans les sauvegardes',
      `accessToken</dt>\n<dd>Vous garde connecté. Durée : ${ACCESS_TOKEN_COOKIE.lifetimeSeconds / 60} minutes.`,
      `refreshToken</dt>\n<dd>Renouvelle la connexion. Durée : ${REFRESH_TOKEN_COOKIE.lifetimeSeconds / 86_400} jours.`,
      `oauthState</dt>\n<dd>Protège la connexion avec GitHub. Durée : ${OAUTH_STATE_COOKIE.lifetimeSeconds / 60} minutes.`,
      `aperçu privé, valable ${PREVIEW_LIFETIME_MS / 60_000} minutes`,
      'La progression des achievements reste dans votre navigateur',
      'pl-achievements:&lt;pseudo&gt;',
      'pl-save:&lt;identifiant&gt;',
      'Télécharger mes données',
      'Supprimer mon compte',
      'www.cnil.fr',
    ]) {
      expect(text).toContain(fact);
    }
  });

  it.each([
    [
      'fr',
      [
        'la date à laquelle vous avez confirmé avoir au moins 15 ans et accepté les conditions d’utilisation, à la création de votre portfolio',
        'gérer votre compte et garder une trace de votre accord.',
      ],
    ],
    [
      'en',
      [
        'the date you confirmed that you are at least 15 years old and accepted the terms of use, when you created your portfolio',
        'to manage your account and to keep a record of your agreement.',
      ],
    ],
  ])(
    'says the acceptance of the terms is recorded in %s',
    async (locale, facts) => {
      const { text } = await visit(`/privacy?lang=${locale}`);
      for (const fact of facts) {
        expect(text).toContain(fact);
      }
    },
  );

  it.each([
    [
      'fr',
      'une fois l’espace de stockage reconnu comme celui du service. Tant qu’il ne l’est pas, ces fichiers restent jusqu’à ce que l’éditeur les efface.',
      'Les e-mails envoyés au contact servent à vous répondre et à traiter les signalements.',
    ],
    [
      'en',
      'once the storage is recognised as belonging to the service. Until then, these files stay until the publisher erases them.',
      'E-mails sent to the contact are used to answer you and to handle reports.',
    ],
  ])(
    'states when files are cleaned up and what contact e-mails are for in %s',
    async (locale, cleanup, emails) => {
      const { text } = await visit(`/privacy?lang=${locale}`);
      expect(text).toContain(cleanup);
      expect(text).toContain(emails);
    },
  );

  it.each([
    [
      'fr',
      [
        'type, origine (fichiers envoyés, lien ou dépôt GitHub), taille des fichiers, technologies',
        'Cette ligne sert à garder une trace des décisions.',
        'le journal du serveur garde l’identifiant public de ce projet',
        'Les images de partage de votre portfolio sont gardées en mémoire seulement',
        'le fournisseur de la boîte du contact',
        'Sécurité, journaux, modération et e-mails reçus',
      ],
    ],
    [
      'en',
      [
        'type, source (uploaded files, link or GitHub repository), size of the files, technologies',
        'This line serves to keep a record of the decisions.',
        'the server log keeps the public identifier of that project',
        'The sharing images of your portfolio are kept in memory only',
        'the provider of the contact mailbox',
        'Security, logs, moderation and e-mails received',
      ],
    ],
  ])(
    'lists the data that is stored and who gets it in %s',
    async (locale, facts) => {
      const { text } = await visit(`/privacy?lang=${locale}`);
      for (const fact of facts) {
        expect(text).toContain(fact);
      }
    },
  );

  it.each([
    [
      'fr',
      'gardée 6 mois au plus',
      'gardés 6 mois au plus après le dernier message',
      'GitHub, pour la connexion et l’import de vos dépôts publics',
      'Transferts hors de l’Union européenne',
      'Exemple Réseau peut aussi traiter hors de l’Union européenne',
      'Le journal de ce relais',
      'Le logiciel ne fixe aucune durée',
    ],
    [
      'en',
      'kept for 6 months at most.',
      'kept for 6 months at most after the last message',
      'GitHub, for signing in and importing your public repositories',
      'Transfers outside the European Union',
      'Exemple Réseau can also process outside the European Union',
      'The log of this relay',
      'The software sets no duration',
    ],
  ])(
    'states how long logs and e-mails are kept and which data leaves the EU in %s',
    async (
      locale,
      logs,
      emails,
      github,
      transfers,
      relay,
      relayLog,
      noDuration,
    ) => {
      const direct = (await visit(`/privacy?lang=${locale}`)).text;
      const through = (await visit(`/privacy?lang=${locale}`, relayed)).text;
      for (const fact of [logs, emails, github, `<h2>${transfers}</h2>`]) {
        expect(direct).toContain(fact);
      }
      expect(direct).not.toContain(noDuration);
      expect(direct).not.toContain(relayLog);
      expect(through).toContain(relay);
      expect(through).toContain(relayLog);
    },
  );

  it.each([
    [
      'fr',
      [
        '<h2>Signalements</h2>',
        'une copie du pseudo, de l’adresse de la page et du titre du projet signalé',
        'n’est jamais montrée à la personne signalée',
        'Jusqu’à 30 jours après le traitement du signalement.',
        'le service Turnstile de la société Cloudflare',
        'Cloudflare, pour le contrôle anti-robot de la page de signalement',
        'Cloudflare est une société américaine.',
        'Signalements et contrôle anti-robot',
      ],
    ],
    [
      'en',
      [
        '<h2>Reports</h2>',
        'a copy of the username, page address and title of the reported project',
        'is never shown to the person reported',
        'Until 30 days after the report is handled.',
        'the Turnstile service of the company Cloudflare',
        'Cloudflare, for the robot check of the report page',
        'Cloudflare is an American company.',
        'Reports and robot check',
      ],
    ],
  ])(
    'says what a report stores and who checks the visitor in %s',
    async (locale, facts) => {
      const { text } = await visit(`/privacy?lang=${locale}`);
      for (const fact of facts) {
        expect(text).toContain(fact);
      }
    },
  );

  it.each([
    [
      'fr',
      [
        'Les erreurs inattendues du serveur sont enregistrées dans Bugsink, un outil de suivi que l’éditeur héberge sur le serveur du service.',
        'son numéro et son motif, sans son message ni l’adresse e-mail de son auteur.',
        'Type et code de l’erreur, endroit du programme, modèle de l’adresse demandée sans ce qu’elle contient, date et version du service. Ni cookie, ni jeton, ni adresse e-mail, ni adresse IP, ni contenu saisi.',
        '10 000 événements au plus sont gardés.',
        'Discord, qui transmet à l’éditeur les alertes de suivi, sans donnée personnelle',
      ],
    ],
    [
      'en',
      [
        'Unexpected server errors are recorded in Bugsink, a tracking tool that the publisher hosts on the server of the service.',
        'its number and reason there, without its message or the e-mail address of its author.',
        'Type and code of the error, place in the program, pattern of the requested address without what it contains, date and version of the service. No cookie, token, e-mail address, IP address or typed content.',
        '10,000 events at most are kept.',
        'Discord, which passes the tracking alerts on to the publisher, with no personal data',
      ],
    ],
  ])(
    'describes error tracking in %s only when it is on',
    async (locale, facts) => {
      const on = (await visit(`/privacy?lang=${locale}`, tracked)).text;
      const off = (await visit(`/privacy?lang=${locale}`)).text;
      for (const fact of facts) {
        expect(on).toContain(fact);
        expect(off).not.toContain(fact);
      }
      expect(off).not.toMatch(/Bugsink|Discord/);
    },
  );

  it.each([
    [
      'fr',
      [
        '<h2>Import de CV</h2>',
        'Le serveur lit le fichier PDF, puis le supprime. Le PDF n’est ni conservé ni transmis à un tiers.',
        'Le texte du CV est envoyé à Cloudflare Workers AI',
        `où le modèle ${FAKE_WORKERS_AI.CLOUDFLARE_AI_MODEL} le traite.`,
        'Le serveur en retire avant l’envoi l’adresse e-mail, le numéro de téléphone et les liens qu’il reconnaît.',
        'Une adresse de site écrite sans https:// ni www. peut rester dans le texte envoyé.',
        'la proposition obtenue',
        'la version d’avant : le contenu de votre portfolio',
        'la date de votre dernier import, pour appliquer la limite d’usage',
        'Durée de la proposition et de la date</dt>\n<dd>24 heures environ, ou jusqu’à l’import suivant.',
        'Durée de la version d’avant</dt>\n<dd>7 jours, ou jusqu’à l’import suivant.',
        'La suppression du compte efface aussi ces données.',
        'La proposition ne figure pas dans l’export de vos données',
        'comptés par jour, pour tout le service, sans lien avec vous. Ces totaux restent après la suppression du compte.',
        'Cloudflare, pour l’analyse du texte des CV importés',
        'Cloudflare peut traiter son texte hors de l’Union européenne',
        'Import de CV</dt>\n<dd>Votre consentement, demandé avant chaque import.',
      ],
    ],
    [
      'en',
      [
        '<h2>CV import</h2>',
        'The server reads the PDF file, then deletes it. The PDF is neither kept nor passed on to a third party.',
        'The text of the CV is sent to Cloudflare Workers AI',
        `where the model ${FAKE_WORKERS_AI.CLOUDFLARE_AI_MODEL} processes it.`,
        'Before sending it, the server removes the e-mail address, the phone number and the links it recognises.',
        'A site address written without https:// or www. can remain in the text sent.',
        'the proposal obtained',
        'the previous version: the content of your portfolio',
        'the date of your last import, to apply the usage limit',
        'Proposal and date kept</dt>\n<dd>About 24 hours, or until the next import.',
        'Previous version kept</dt>\n<dd>7 days, or until the next import.',
        'Deleting the account also erases this data.',
        'The proposal is not in the export of your data',
        'counted per day, for the whole service, not linked to you. These totals remain after the account is deleted.',
        'Cloudflare, for the analysis of the text of imported CVs',
        'Cloudflare can process its text outside the European Union',
        'CV import</dt>\n<dd>Your consent, asked before each import.',
      ],
    ],
  ])(
    'describes CV import in %s only when it is configured',
    async (locale, facts) => {
      const on = (await visit(`/privacy?lang=${locale}`, importing)).text;
      const off = (await visit(`/privacy?lang=${locale}`)).text;
      for (const fact of facts) {
        expect(on).toContain(fact);
        expect(off).not.toContain(fact);
      }
      expect(off).not.toContain('Workers AI');
    },
  );

  it.each(['fr', 'en'] as const)(
    'dates the privacy page in %s from its latest change, CV import included when it is configured',
    async (locale) => {
      const time = (date: string) =>
        `<time datetime="${date}">${formatDay(date, locale)}</time>`;
      const on = (await visit(`/privacy?lang=${locale}`, importing)).text;
      const off = (await visit(`/privacy?lang=${locale}`)).text;
      expect(on).toContain(
        time([LEGAL_UPDATED_ON.privacy, CV_IMPORT_UPDATED_ON].sort()[1]),
      );
      expect(off).toContain(time(LEGAL_UPDATED_ON.privacy));
    },
  );

  it.each(CASES.filter(({ page }) => page !== 'privacy'))(
    'leaves /$page in $locale unchanged when CV import is configured',
    async ({ page, locale }) => {
      const url = `/${page}?lang=${locale}`;
      expect((await visit(url, importing)).text).toBe((await visit(url)).text);
    },
  );

  it.each(['fr', 'en'])(
    'leaves the privacy page in %s unchanged when CV import is only partly configured',
    async (locale) => {
      const url = `/privacy?lang=${locale}`;
      expect((await visit(url, halfImporting)).text).toBe(
        (await visit(url)).text,
      );
    },
  );

  it.each([
    [
      'fr',
      [
        '<h2>Messages de retour</h2>',
        'Depuis le tableau de bord, vous pouvez envoyer un message à l’éditeur.',
        'la page du tableau de bord concernée',
        'le navigateur, avec sa version, et le système avec lesquels il a été envoyé',
        'la date du message, son état et la date de son traitement',
        'Comprendre ce qui vous bloque et corriger le service.',
        'Jusqu’à la suppression du compte.',
        'Seul l’administrateur lit ces messages, avec votre pseudo, si vous avez un portfolio, et votre adresse e-mail.',
        'les données du compte, vos messages de retour, le portfolio et ses fichiers',
        'Messages de retour</dt>\n<dd>L’intérêt légitime.',
      ],
    ],
    [
      'en',
      [
        '<h2>Feedback messages</h2>',
        'From the dashboard, you can send the publisher a message.',
        'the dashboard page concerned',
        'the browser, with its version, and the system it was sent with',
        'the date of the message, its state and the date it was handled',
        'To understand what blocks you and to fix the service.',
        'Until the account is deleted.',
        'Only the administrator reads these messages, with your username, if you have a portfolio, and your e-mail address.',
        'the account data, your feedback messages, the portfolio and its files',
        'Feedback messages</dt>\n<dd>Legitimate interest.',
      ],
    ],
  ])(
    'says what a feedback message stores and who reads it in %s',
    async (locale, facts) => {
      const { text } = await visit(`/privacy?lang=${locale}`);
      for (const fact of facts) {
        expect(text).toContain(fact);
      }
    },
  );

  it.each([
    [
      'fr',
      [
        'les réglages du CV en PDF : titre, téléphone et projets choisis',
        'fabriquer votre CV en PDF',
        'Il n’apparaît jamais sur le portfolio ni sur un aperçu privé. Le PDF est fabriqué à votre demande et n’est pas conservé.',
        'Les réglages du CV figurent avec le portfolio.',
      ],
    ],
    [
      'en',
      [
        'the settings of the CV in PDF: title, phone number and chosen projects',
        'to make your CV in PDF',
        'It never appears on the portfolio or on a private preview. The PDF is made when you ask for it and is not kept.',
        'The CV settings are listed with the portfolio.',
      ],
    ],
  ])(
    'says what is kept for the CV in PDF in %s, CV import or not',
    async (locale, facts) => {
      const { text } = await visit(`/privacy?lang=${locale}`);
      for (const fact of facts) {
        expect(text).toContain(fact);
      }
    },
  );

  it.each([
    ['fr', 'Utilisez le lien « Signaler » en bas de chaque portfolio'],
    ['en', 'Use the “Report” link at the bottom of each portfolio'],
  ])('points to the report link in %s', async (locale, sentence) => {
    for (const page of ['legal', 'terms']) {
      const { text } = await visit(`/${page}?lang=${locale}`);
      expect(text, page).toContain(sentence);
      expect(text, page).toContain('mailto:contact@example.org');
    }
  });

  it('covers forbidden content, reports and suspension in the terms', async () => {
    const { text } = await visit('/terms?lang=fr');
    for (const title of [
      'Contenu interdit',
      'Signaler un contenu',
      'Suspension',
    ]) {
      expect(text).toContain(`<h2>${title}</h2>`);
    }
    expect(text).toContain('au moins 15 ans');
  });

  it.each(PAGES)('has no page under /%s', async (page) => {
    expect((await visit(`/${page}/about`)).status).toBe(404);
  });
});
