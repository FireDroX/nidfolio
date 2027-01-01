export interface TestReference {
  file: string;
  name: string;
}

export interface Rule {
  rule: string;
  tests: TestReference[];
}

export interface Exemption {
  text: string;
  reason: string;
}

const at = (file: string, name: string): TestReference => ({ file, name });

const headers = 'backend/test/security/headers.e2e-spec.ts';
const writes = 'backend/test/security/write-routes.e2e-spec.ts';
const hostile = 'backend/test/security/hostile-content.e2e-spec.ts';
const hostileChrome = 'backend/test/security/hostile-chrome.e2e-spec.ts';
const sessionSibling = 'backend/test/security/session-cookies.e2e-spec.ts';
const suspension = 'backend/test/security/suspension.e2e-spec.ts';
const trapped = 'backend/test/security/archives.e2e-spec.ts';
const limits = 'backend/test/security/limits.e2e-spec.ts';
const rateLimits = 'backend/test/rate-limits.e2e-spec.ts';
const thresholds = 'backend/src/common/rate-limits/rate-limits.spec.ts';
const counter = 'backend/src/common/rate-limits/rate-limit-counter.spec.ts';
const guards = 'backend/src/common/guards/rate-limit.guard.spec.ts';
const requestSessions =
  'backend/src/auth/services/request-sessions.service.spec.ts';
const isolation = 'backend/test/project-isolation.e2e-spec.ts';
const auth = 'backend/test/auth.e2e-spec.ts';
const account = 'backend/test/account.e2e-spec.ts';
const admin = 'backend/test/admin.e2e-spec.ts';
const appearance = 'backend/test/appearance.e2e-spec.ts';
const avatar = 'backend/test/avatar.e2e-spec.ts';
const imports = 'backend/test/github-imports.e2e-spec.ts';
const indexing = 'backend/test/indexing.e2e-spec.ts';
const previews = 'backend/test/previews.e2e-spec.ts';
const bundles = 'backend/test/project-bundles.e2e-spec.ts';
const projectFiles = 'backend/test/project-files.e2e-spec.ts';
const projectImages = 'backend/test/project-images.e2e-spec.ts';
const projects = 'backend/test/projects.e2e-spec.ts';
const reports = 'backend/test/reports.e2e-spec.ts';
const feedback = 'backend/test/feedback.e2e-spec.ts';
const shareImages = 'backend/test/share-images.e2e-spec.ts';
const landingExample = 'backend/test/landing-example.e2e-spec.ts';
const site = 'backend/test/site.e2e-spec.ts';
const storedArchives = 'backend/test/archives.e2e-spec.ts';
const views = 'backend/test/views.e2e-spec.ts';
const renderer =
  'backend/src/rendering/services/liquid-renderer.service.spec.ts';
const sitePolicy = 'backend/src/rendering/site-security.spec.ts';
const player = 'backend/src/rendering/project-player-script.spec.ts';
const storage = 'backend/src/projects/project-storage-script.spec.ts';
const projectHeaders = 'backend/src/projects/project-security.spec.ts';
const projectPage = 'backend/src/projects/project-page.spec.ts';
const projectController =
  'backend/src/projects/project-files.controller.spec.ts';
const hostRouter = 'backend/src/origins/host-router.spec.ts';
const previewStore =
  'backend/src/previews/services/preview-store.service.spec.ts';
const previewService = 'backend/src/previews/services/previews.service.spec.ts';
const moderation =
  'backend/src/admin/services/portfolio-moderation.service.spec.ts';
const githubClient = 'backend/src/auth/services/github-client.service.spec.ts';
const repositories =
  'backend/src/auth/services/github-repositories-client.service.spec.ts';
const cookies = 'backend/src/auth/services/session-cookies.service.spec.ts';
const tokens = 'backend/src/auth/services/session-tokens.service.spec.ts';
const states = 'backend/src/auth/services/consumed-states.service.spec.ts';
const redirect = 'backend/src/auth/safe-redirect.spec.ts';
const usersService = 'backend/src/users/services/users.service.spec.ts';
const originGuard = 'backend/src/common/guards/origin.guard.spec.ts';
const sessionGuard = 'backend/src/common/guards/session.guard.spec.ts';
const env = 'backend/src/config/env.validation.spec.ts';
const workersAi = 'backend/src/cv-imports/services/workers-ai.service.spec.ts';
const cvAnalysis =
  'backend/src/cv-imports/services/cv-analysis.service.spec.ts';
const cvPrompt = 'backend/src/cv-imports/cv-prompt.spec.ts';
const cvProposal = 'backend/src/cv-imports/cv-proposal.spec.ts';
const cvSource = 'backend/src/cv-imports/cv-source.spec.ts';
const cvImports = 'backend/test/cv-imports.e2e-spec.ts';
const cvImportsService =
  'backend/src/cv-imports/services/cv-imports.service.spec.ts';
const cvVersions = 'backend/test/cv-import-versions.e2e-spec.ts';
const cvGenerator =
  'backend/src/cv-documents/services/cv-generator.service.spec.ts';
const cvSettings = 'backend/test/cv-settings.e2e-spec.ts';
const cvSettingsService =
  'backend/src/cv-settings/services/cv-settings.service.spec.ts';
const turnstile = 'backend/src/reports/services/turnstile.service.spec.ts';
const reportsService = 'backend/src/reports/services/reports.service.spec.ts';
const monitoring = 'backend/test/monitoring.e2e-spec.ts';
const errorEvents = 'backend/src/monitoring/error-event.spec.ts';
const errorTracker =
  'backend/src/monitoring/services/error-tracker.service.spec.ts';
const bugsinkClient =
  'backend/src/monitoring/services/bugsink-client.service.spec.ts';
const crashReporter = 'backend/src/monitoring/crash-reporter.spec.ts';
const archives = 'backend/src/archives/services/archives.service.spec.ts';
const externalUrls = 'backend/src/archives/external-urls.spec.ts';
const deletion =
  'backend/src/account/services/account-deletion.service.spec.ts';
const exportMapper =
  'backend/src/account/mappers/account-export.mapper.spec.ts';
const cleanup =
  'backend/src/storage/cleanup/services/storage-cleanup.service.spec.ts';
const shareSvg = 'backend/src/images/share-image-svg.spec.ts';
const imageEncoder =
  'backend/src/images/services/image-encoder.service.spec.ts';
const templates = 'templates/test/templates.spec.js';
const app = 'frontend/src/App.test.tsx';
const gate = 'frontend/src/portfolio/PortfolioGate.test.tsx';
const client = 'frontend/src/api/client.test.ts';
const authApi = 'frontend/src/api/auth.test.ts';
const safeRedirect = 'frontend/src/lib/safe-redirect.test.ts';
const login = 'frontend/src/pages/LoginPage.test.tsx';
const onboarding = 'frontend/src/pages/OnboardingPage.test.tsx';
const accountPage = 'frontend/src/pages/AccountPage.test.tsx';
const adminPage = 'frontend/src/pages/AdminPage.test.tsx';
const feedbackSection =
  'frontend/src/components/admin/FeedbackSection.test.tsx';
const homePage = 'frontend/src/pages/HomePage.test.tsx';
const guideSteps = 'frontend/src/lib/guide-steps.test.ts';
const cvImport = 'frontend/src/components/home/CvImportDialog.test.tsx';
const cvImportPage = 'frontend/src/pages/CvImportPage.test.tsx';
const sitePreview = 'frontend/src/components/preview/SitePreview.test.tsx';
const profilePage = 'frontend/src/pages/ProfilePage.test.tsx';
const avatarSection = 'frontend/src/components/profile/AvatarSection.test.tsx';
const pathPage = 'frontend/src/pages/PathPage.test.tsx';
const skillsPage = 'frontend/src/pages/SkillsPage.test.tsx';
const projectsPage = 'frontend/src/pages/ProjectsPage.test.tsx';
const bundlesPage = 'frontend/src/pages/ProjectBundles.test.tsx';
const importPage = 'frontend/src/pages/GithubImportPage.test.tsx';
const appearancePage = 'frontend/src/pages/AppearancePage.test.tsx';
const reportPage = 'frontend/src/pages/ReportPage.test.tsx';

export const RULES: Rule[] = [
  {
    rule: "`outputEscape: 'escape'`, `ownPropertyOnly: true`, `strictFilters: true`, et des valeurs pour `parseLimit`, `renderLimit` et `memoryLimit`.",
    tests: [
      at(renderer, 'LiquidRendererService > escapes every output'),
      at(
        renderer,
        'LiquidRendererService > reads the own properties of its values only',
      ),
      at(renderer, 'LiquidRendererService > refuses an unknown filter'),
      at(renderer, 'LiquidRendererService > stops at its limit of %s'),
    ],
  },
  {
    rule: "Le filtre `raw` désactive l'échappement : un test échoue s'il apparaît dans `templates/`.",
    tests: [at(templates, 'template %s > contains no %s')],
  },
  {
    rule: '`about` et les descriptions sont du texte simple avec retours à la ligne.',
    tests: [
      at(
        hostile,
        'hostile content > keeps about and descriptions as plain text with their paragraphs on %s',
      ),
      at(
        hostile,
        'hostile content > writes hostile values as text on every page of %s',
      ),
    ],
  },
  {
    rule: 'Pas de Markdown ni de HTML avant la bêta.',
    tests: [
      at(
        hostile,
        'hostile content > keeps about and descriptions as plain text with their paragraphs on %s',
      ),
    ],
  },
  {
    rule: "Deux exceptions : l'accueil du produit porte `frame-src 'self'` et les pages de l'[exemple](#exemple-de-laccueil) qu'il affiche portent `frame-ancestors 'self'`.",
    tests: [
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
      at(
        landingExample,
        'framed example of the product home page > serves %j in the asked template, even in production',
      ),
    ],
  },
  {
    rule: '**Portfolios** : une CSP stricte.',
    tests: [
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
      at(sitePolicy, 'writePagePolicy > follows the specification'),
    ],
  },
  {
    rule: "default-src 'none'; script-src 'self'; style-src 'self' 'nonce-…';\nimg-src 'self' <origine des médias>; font-src 'self'; connect-src 'self';\nframe-src <origine exacte du projet affiché, sinon 'none'>; form-action 'none'; base-uri 'none';\nframe-ancestors <origine de l'application>",
    tests: [
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
      at(sitePolicy, 'writePagePolicy > follows the specification'),
      at(
        sitePolicy,
        'writePagePolicy > allows no frame and no inline style by default',
      ),
    ],
  },
  {
    rule: "Le nonce ne sert qu'au bloc de variables CSS écrit par la plateforme.",
    tests: [
      at(
        site,
        'portfolio pages > sends a strict policy with a nonce for the variables only',
      ),
      at(
        hostile,
        'hostile content > writes hostile values as text on every page of %s',
      ),
    ],
  },
  {
    rule: 'Aucun cookie de session sur cette origine.',
    tests: [
      at(
        headers,
        'security headers > sets no cookie from the portfolios or projects origins, even to a signed-in browser',
      ),
      at(
        sessionSibling,
        'session cookies against a sibling subdomain > sets no cookie from the site or a playable project',
      ),
    ],
  },
  {
    rule: '**Aperçu privé** : un contenu non publié, montré à qui détient son adresse.',
    tests: [
      at(
        previews,
        'private preview > shows the pages, images and projects of a draft, and only there',
      ),
      at(
        previews,
        'private preview > gives an address on the site, for 15 minutes',
      ),
    ],
  },
  {
    rule: 'Le jeton est tiré au hasard sur 256 bits.',
    tests: [
      at(
        previewStore,
        'PreviewStore > draws an unguessable token for each preview',
      ),
    ],
  },
  {
    rule: 'Il est valable 15 minutes à partir de sa création, sans prolongation, et gardé en mémoire : un redémarrage le fait disparaître.',
    tests: [
      at(
        previewStore,
        'PreviewStore > forgets a preview after 15 minutes, however much it is used',
      ),
      at(
        previews,
        'private preview > answers the same 404 to every address that no longer works',
      ),
      at(
        previews,
        'private preview > never writes the preview address in the database',
      ),
    ],
  },
  {
    rule: '5 aperçus par compte et 1 000 en tout : au-delà, le plus ancien est supprimé.',
    tests: [
      at(
        previewStore,
        'PreviewStore > evicts the oldest preview of an account and its projects',
      ),
      at(
        previewStore,
        'PreviewStore > evicts the oldest preview of all over the total limit',
      ),
      at(previews, 'private preview > keeps five previews per account'),
    ],
  },
  {
    rule: 'Le portfolio est relu en base à chaque requête.',
    tests: [
      at(
        suspension,
        'a suspended portfolio > closes a live preview as soon as the database says suspended',
      ),
    ],
  },
  {
    rule: 'Jeton mal formé, inconnu ou expiré, compte supprimé ou portfolio suspendu : la même 404, sans le jeton dans la page.',
    tests: [
      at(
        previews,
        'private preview > answers the same 404 to every address that no longer works',
      ),
      at(previews, 'private preview > answers a private 404 to %s'),
      at(
        previewService,
        'PreviewsService > does not look up a malformed token',
      ),
    ],
  },
  {
    rule: "Un aperçu d'un portfolio suspendu est supprimé et ne revient pas si la suspension est levée.",
    tests: [
      at(
        suspension,
        'a suspended portfolio > comes back as a draft once lifted, still offline and without its old previews',
      ),
      at(
        moderation,
        'PortfolioModerationService > suspends, revokes the previews of the owner and journals',
      ),
    ],
  },
  {
    rule: "Toutes les réponses sous `/_preview` portent `Cache-Control: no-store`, `Referrer-Policy: no-referrer` et `X-Robots-Tag: noindex, nofollow`, sauf le 400 d'une adresse mal encodée (`%` invalide), refusée avant d'atteindre l'aperçu et sans contenu privé.",
    tests: [
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
      at(
        headers,
        'security headers > refuses a badly encoded preview address without private content',
      ),
    ],
  },
  {
    rule: 'La CSP des pages est celle des pages publiques.',
    tests: [
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
      at(
        previews,
        'private preview > renders the same pages as the published portfolio',
      ),
    ],
  },
  {
    rule: "Un identifiant temporaire de projet ne donne accès qu'aux fichiers de ce projet, tant que l'aperçu vit, et ne révèle pas le jeton.",
    tests: [
      at(
        previews,
        'private preview > shows the pages, images and projects of a draft, and only there',
      ),
      at(
        previews,
        'private preview > answers the same 404 to every address that no longer works',
      ),
      at(
        previewStore,
        'PreviewStore > gives each project a stable temporary id of the public format',
      ),
    ],
  },
  {
    rule: "Pour lui seul, `frame-ancestors` ajoute l'origine de l'application à celle du site, avec `Cache-Control: no-store`.",
    tests: [
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
      at(
        projectController,
        'ProjectFilesController > lets the application frame a temporary project, uncached',
      ),
    ],
  },
  {
    rule: 'La politique des projets publiés ne change pas.',
    tests: [
      at(
        previews,
        'private preview > leaves the policy of published projects unchanged',
      ),
    ],
  },
  {
    rule: "Comme toute réponse de l'origine des projets, il porte `X-Robots-Tag: noindex, nofollow` (voir [Indexation](#indexation)).",
    tests: [
      at(indexing, 'indexing > X-Robots-Tag > is on %s of a project'),
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
    ],
  },
  {
    rule: 'Connexion par GitHub uniquement (`user:email`).',
    tests: [
      at(
        auth,
        'authentication > signing in > sends the browser to GitHub with a state and PKCE',
      ),
    ],
  },
  {
    rule: '`GET /api/auth/github?redirect=<chemin>` envoie vers GitHub avec un `state` à usage unique et PKCE (S256), gardés 10 minutes dans un cookie signé.',
    tests: [
      at(
        auth,
        'authentication > signing in > sends the browser to GitHub with a state and PKCE',
      ),
      at(
        auth,
        'authentication > session > keeps the session in cookies limited to the application',
      ),
      at(
        auth,
        'authentication > refused sign-ins > refuses a replayed state, even with its cookie',
      ),
      at(states, 'ConsumedStatesService > accepts a state only once'),
      at(
        sessionSibling,
        'session cookies against a sibling subdomain > finishes no sign-in with a planted oauthState',
      ),
    ],
  },
  {
    rule: "L'adresse de retour de l'application OAuth est `<APP_ORIGIN>/api/auth/github/callback`.",
    tests: [
      at(
        auth,
        'authentication > signing in > sends the browser to GitHub with a state and PKCE',
      ),
    ],
  },
  {
    rule: "Le compte est retrouvé par l'identifiant numérique GitHub.",
    tests: [
      at(
        auth,
        'authentication > signing in > finds the same account after the login and e-mail changed',
      ),
      at(
        usersService,
        'UsersService.signInWithGithub > finds it again by GitHub id, whatever the login and e-mail',
      ),
    ],
  },
  {
    rule: "À la première connexion, il est créé avec l'e-mail principal et vérifié.",
    tests: [
      at(
        auth,
        'authentication > signing in > creates the account on the first sign-in',
      ),
      at(auth, 'authentication > signing in > creates no account with %s'),
      at(
        githubClient,
        'GithubClient > takes no e-mail but the primary verified one (%j)',
      ),
    ],
  },
  {
    rule: 'Un e-mail déjà pris est refusé, jamais rattaché automatiquement.',
    tests: [
      at(
        auth,
        'authentication > signing in > never attaches a second GitHub account to a known e-mail',
      ),
    ],
  },
  {
    rule: "L'inscription est ouverte à toute personne qui a un compte GitHub et une adresse e-mail vérifiée, sans code ni action d'un administrateur.",
    tests: [
      at(
        auth,
        'authentication > signing in > creates the account on the first sign-in',
      ),
      at(auth, 'authentication > signing in > creates no account with %s'),
    ],
  },
  {
    rule: 'La variable `REGISTRATION` vaut `open` (le défaut, quand elle est absente ou vide) ou `closed` ; avec toute autre valeur, le serveur refuse de démarrer.',
    tests: [
      at(env, 'validateEnvironment > accepts %j as the registration state'),
      at(
        env,
        'validateEnvironment > refuses %s as the registration state without printing it',
      ),
    ],
  },
  {
    rule: "Inscriptions fermées, aucun compte n'est créé.",
    tests: [
      at(
        auth,
        'authentication > closed registration > creates no account, and says so back on the sign-in page',
      ),
      at(
        usersService,
        'UsersService.signInWithGithub > creates no account when registration is closed',
      ),
    ],
  },
  {
    rule: 'Un compte existant se connecte toujours.',
    tests: [
      at(
        auth,
        'authentication > closed registration > still signs in an account created while it was open',
      ),
      at(
        usersService,
        'UsersService.signInWithGithub > still signs an account in when registration is closed',
      ),
    ],
  },
  {
    rule: "Aucun jeton GitHub n'est conservé, journalisé ni renvoyé.",
    tests: [
      at(
        auth,
        'authentication > keeps the GitHub token out of responses, database and logs',
      ),
    ],
  },
  {
    rule: "Les dépôts publics sont lus avec les identifiants de l'application, côté serveur seulement : le secret n'est jamais journalisé ni renvoyé, et aucune adresse reçue de GitHub n'est appelée.",
    tests: [
      at(
        imports,
        'importing repositories from GitHub > keeps the client secret out of responses and logs',
      ),
      at(
        repositories,
        'GithubRepositoriesClient > reports %s, without any secret',
      ),
      at(
        repositories,
        'GithubRepositoriesClient > lists the repositories with the credentials of the application',
      ),
      at(
        repositories,
        'GithubRepositoriesClient > site folders and archive > does not build an address from %s',
      ),
    ],
  },
  {
    rule: "Le seul autre hôte appelé est `codeload.github.com`, à une adresse construite par le serveur, pour l'archive d'un [dépôt](#dossier-dun-dépôt).",
    tests: [
      at(
        repositories,
        'GithubRepositoriesClient > site folders and archive > downloads from an address of its own, without credentials',
      ),
    ],
  },
  {
    rule: "Après connexion, la redirection ne mène qu'à une page du dashboard, sinon à `/`.",
    tests: [
      at(
        auth,
        'authentication > signing in > redirects %s only inside the dashboard',
      ),
      at(redirect, 'safeRedirect > sends %j to the home page'),
    ],
  },
  {
    rule: 'Un échec renvoie vers `<APP_ORIGIN>/login?error=<code>` : `invalid_state`, `access_denied`, `invalid_code`, `github_unavailable`, `email_unverified`, `email_taken`, `registration_closed`, `rate_limited`, `server_error`.',
    tests: [
      at(
        auth,
        'authentication > refused sign-ins > opens no session without a state, or with a wrong one',
      ),
      at(
        auth,
        'authentication > refused sign-ins > reports a refusal by the user and consumes the state',
      ),
      at(auth, 'authentication > refused sign-ins > refuses a code that is %s'),
      at(
        auth,
        'authentication > refused sign-ins > comes back to the sign-in page on a GitHub %s failure',
      ),
      at(
        auth,
        'authentication > refused sign-ins > hides an unexpected failure behind server_error',
      ),
      at(auth, 'authentication > signing in > creates no account with %s'),
      at(
        auth,
        'authentication > signing in > never attaches a second GitHub account to a known e-mail',
      ),
      at(
        auth,
        'authentication > closed registration > creates no account, and says so back on the sign-in page',
      ),
      at(
        auth,
        'authentication > rate limits > allows only 60 sign-in requests a minute',
      ),
    ],
  },
  {
    rule: 'Cookies `httpOnly`, `SameSite=Lax`, chemin `/`, sans attribut `Domain` : `accessToken` (15 minutes), `refreshToken` (7 jours) et `oauthState` (10 minutes).',
    tests: [
      at(
        auth,
        'authentication > session > keeps the session in cookies limited to the application',
      ),
    ],
  },
  {
    rule: 'En production, ou dès que `APP_ORIGIN` est en https, ils sont `Secure` et leur nom est préfixé par `__Host-` ; un cookie de même nom sans ce préfixe est ignoré : un sous-domaine ne peut pas imposer une session.',
    tests: [
      at(
        cookies,
        'SessionCookiesService > with production=%s on %s, prefixes and secures together: %s',
      ),
      at(
        auth,
        'authentication > in production > prefixes and secures the three cookies, set or cleared',
      ),
      at(
        auth,
        'authentication > in production > ignores valid tokens sent under the unprefixed names',
      ),
      at(
        auth,
        'authentication > in production > counts only the prefixed cookie when both names are sent',
      ),
      at(
        sessionSibling,
        'session cookies against a sibling subdomain > lets a sibling plant unprefixed cookies on the domain, never __Host- ones',
      ),
      at(
        sessionSibling,
        'session cookies against a sibling subdomain > keeps, renews and closes the session of the victim despite planted cookies',
      ),
      at(
        sessionSibling,
        'session cookies against a sibling subdomain > never signs a visitor into the account of the planted cookies',
      ),
    ],
  },
  {
    rule: "Les cookies de session ne contiennent que l'identifiant du compte et son numéro de version de session.",
    tests: [
      at(
        tokens,
        'SessionTokensService > reads back its own session tokens, with the account id and session version only',
      ),
      at(
        auth,
        'authentication > session > keeps the session in cookies limited to the application',
      ),
    ],
  },
  {
    rule: "`GET /api/auth/me` décrit le compte (`id`, `email`, `role`, `plan`, `signInMethods` : `provider` et `login` de chaque connexion liée, sans l'identifiant numérique du fournisseur), `POST /api/auth/refresh` renouvelle l'accès, `POST /api/auth/logout` ferme toutes les sessions du compte, sur tous les appareils : le numéro `users.session_version` augmente et il est comparé à chaque requête, sans requête SQL en plus.",
    tests: [
      at(
        auth,
        'authentication > signing in > creates the account on the first sign-in',
      ),
      at(
        auth,
        'authentication > session > renews the access token alone from the refresh token',
      ),
      at(
        auth,
        'authentication > signing out > closes every session of the account',
      ),
      at(
        auth,
        'authentication > signing out > refuses copies of both tokens afterwards',
      ),
      at(
        auth,
        'authentication > signing out > checks a session with a single SQL query',
      ),
    ],
  },
  {
    rule: 'Un jeton déjà révoqué, falsifié ou expiré ne ferme rien.',
    tests: [
      at(auth, 'authentication > signing out > closes no session with %s'),
      at(
        auth,
        'authentication > signing out > closes no session with a cookie already revoked',
      ),
    ],
  },
  {
    rule: "Le compte est relu en base à chaque requête : supprimé, il reçoit 401 ; un changement de rôle s'applique aussitôt.",
    tests: [
      at(
        auth,
        'authentication > session > reads the account again on every request',
      ),
      at(
        admin,
        'administration > access > reads the role again at every request',
      ),
    ],
  },
  {
    rule: 'Une panne de la base répond 500 : la session reste ouverte et les cookies sont gardés, à la déconnexion aussi, pour pouvoir réessayer.',
    tests: [
      at(
        auth,
        'authentication > signing out > keeps the cookies when the database fails, to try again',
      ),
      at(
        sessionGuard,
        'SessionGuard > does not turn a database failure into a signed-out session',
      ),
    ],
  },
  {
    rule: 'Un jeton volé sans déconnexion sert au plus 7 jours après la connexion, durée jamais prolongée.',
    tests: [
      at(
        auth,
        'authentication > session > renews the access token alone from the refresh token',
      ),
      at(
        auth,
        'authentication > session > keeps the session in cookies limited to the application',
      ),
      at(tokens, 'SessionTokensService > expires the %s token'),
    ],
  },
  {
    rule: "Toute requête d'écriture sur `/api` exige un en-tête `Origin` exactement égal à `APP_ORIGIN` : absent, `null` ou différent, y compris depuis un autre sous-domaine, elle reçoit 403.",
    tests: [
      at(
        writes,
        'write routes > %s > is refused with 403 from any origin but its own, changing nothing',
      ),
      at(
        originGuard,
        'OriginGuard > requires the origin of the application on %s',
      ),
    ],
  },
  {
    rule: 'Aucune route `GET` ne modifie de données, sauf le retour de GitHub, protégé par `state`.',
    tests: [
      at(
        writes,
        'write routes > read routes > change nothing, the GitHub callback protected by its state being the only exception',
      ),
    ],
  },
  {
    rule: 'Au-delà d\'une limite, la réponse est 429 avec `Retry-After`, le nombre de secondes à attendre, et le corps `{error: "Too many requests"}` (le même message en texte pour un fichier de projet).',
    tests: [
      at(rateLimits, 'rate limits > limits %s to %i per account'),
      at(rateLimits, 'rate limits > limits %s to %i per address'),
      at(
        rateLimits,
        'rate limits > playable projects > beyond their limit > refuses every method with a plain text that is not kept',
      ),
    ],
  },
  {
    rule: 'Les deux routes de la connexion GitHub, le départ et le retour, font exception : un refus y répond 302 vers `<APP_ORIGIN>/login?error=rate_limited`, jamais en JSON, sans `Retry-After` ni cookie.',
    tests: [
      at(
        auth,
        'authentication > rate limits > allows only 60 sign-in requests a minute',
      ),
      at(
        auth,
        'authentication > rate limits > allows 300 requests a minute across the whole API',
      ),
      at(
        rateLimits,
        'rate limits > the sign-in > goes back to the sign-in page beyond 60 requests a minute',
      ),
    ],
  },
  {
    rule: "Les seuils se changent dans `backend/src/common/rate-limits/rate-limits.ts` ; ce tableau est identique au code, ce qu'un test vérifie.",
    tests: [
      at(
        thresholds,
        'rate limits > are the ones of the table of the specification',
      ),
    ],
  },
  {
    rule: [
      '| Usage | Limite | Par | Code |',
      '|---|---|---|---|',
      '| API avec session | 300 par minute | compte | `apiAccount` |',
      '| API sans session | 300 par minute | adresse | `apiAddress` |',
      '| Connexion | 60 par minute | adresse | `signIn` |',
      '| Vérification de pseudo | 60 par minute | compte | `usernameCheck` |',
      '| Suppression du compte | 5 par minute | compte | `accountDeletion` |',
      "| Envoi de ZIP ou d'un dossier de dépôt (création et remplacement) | 10 par heure | compte | `projectUpload` |",
      '| Import GitHub | 30 par heure | compte | `githubImport` |',
      "| Dossiers d'un dépôt GitHub | 30 par minute | compte | `githubFolders` |",
      "| Envoi d'images (avatar et vignettes) | 30 par heure | compte | `imageUpload` |",
      '| Aperçus | 30 par minute | compte | `preview` |',
      '| Signalements | 10 par heure | adresse | `report` |',
      '| Messages de retour | 10 par heure | compte | `feedback` |',
      '| Import de CV | 30 par heure | compte | `cvImport` |',
      '| Génération du CV en PDF | 30 par heure | compte | `cvGeneration` |',
      '| Vues | 120 par minute | adresse | `view` |',
      '| Fichiers de projet | 6 000 par minute | adresse | `projectFiles` |',
    ].join('\n'),
    tests: [
      at(
        thresholds,
        'rate limits > are the ones of the table of the specification',
      ),
      at(rateLimits, 'rate limits > limits %s to %i per account'),
      at(rateLimits, 'rate limits > limits %s to %i per address'),
      at(
        rateLimits,
        'rate limits > the sign-in > goes back to the sign-in page beyond 60 requests a minute',
      ),
      at(
        rateLimits,
        'rate limits > the sign-in > lets thirty students of one school sign up in the same minute',
      ),
    ],
  },
  {
    rule: 'Les deux premières lignes couvrent tout `/api` : une route qui exige une session est comptée par compte, une route publique par adresse, même si un cookie de session est envoyé.',
    tests: [
      at(
        guards,
        'rate limit guards > counts %s by account, whatever the address',
      ),
      at(
        guards,
        'rate limit guards > counts %s by address, session cookie or not',
      ),
      at(
        auth,
        'authentication > rate limits > allows 300 requests a minute across the whole API',
      ),
    ],
  },
  {
    rule: "Les autres lignes s'y ajoutent pour leur usage, et une requête refusée par la limite de `/api` n'entame pas celle de l'usage.",
    tests: [
      at(
        guards,
        'rate limit guards > adds the limit of the usage to the one of the API',
      ),
      at(
        guards,
        'rate limit guards > does not spend the usage on a request the API limit refuses',
      ),
      at(
        limits,
        'limits of the API > limits the listing of the folders of a repository on its own',
      ),
    ],
  },
  {
    rule: "Les [vues](#vues) et les fichiers de projet sont hors de `/api` et n'ont que leur propre limite.",
    tests: [
      at(
        guards,
        'rate limit guards > counts a usage outside the API, and nothing else there',
      ),
      at(
        views,
        'views of a portfolio > allows 120 views a minute per address, apart from the API',
      ),
    ],
  },
  {
    rule: "Une requête est d'abord comptée par la limite de `/api`, puis son `Origin` est vérifié, puis elle est comptée par la limite de son usage.",
    tests: [
      at(
        rateLimits,
        'rate limits > writes refused for their origin > leave the report quota alone and end on the API limit',
      ),
      at(
        guards,
        'rate limit guards > counts a write refused for its origin on the API address limit only',
      ),
    ],
  },
  {
    rule: "Une écriture refusée pour son `Origin` (403) n'entame donc aucune limite d'usage ; sur `/api`, elle est toujours comptée par adresse, même avec un cookie de session, qui n'est pas lu.",
    tests: [
      at(
        rateLimits,
        'rate limits > writes refused for their origin > leave the report quota alone and end on the API limit',
      ),
      at(
        rateLimits,
        'rate limits > writes refused for their origin > count on the address even with a session',
      ),
      at(
        guards,
        'rate limit guards > does not read the session of a write refused for its origin',
      ),
    ],
  },
  {
    rule: "Sur une route à session, une session absente, falsifiée, expirée, révoquée ou d'un compte supprimé est comptée par adresse et n'entame jamais le quota du compte.",
    tests: [
      at(
        rateLimits,
        'rate limits > invalid sessions > counts a forged token on the address',
      ),
      at(
        rateLimits,
        'rate limits > invalid sessions > counts an expired token on the address',
      ),
      at(
        rateLimits,
        'rate limits > invalid sessions > counts a revoked session on the address',
      ),
      at(
        rateLimits,
        'rate limits > invalid sessions > counts a deleted account on the address',
      ),
      at(
        rateLimits,
        'rate limits > invalid sessions > refuses them beyond the limit of the address',
      ),
      at(
        guards,
        'rate limit guards > counts %s by address and leaves the account alone',
      ),
    ],
  },
  {
    rule: "Une session refusée parce qu'elle est révoquée ou que son compte est supprimé est retenue en mémoire (identifiant du compte et version de session) pendant 15 minutes, la durée d'un jeton d'accès, 10 000 au plus : la base n'est plus relue pour elle.",
    tests: [
      at(
        rateLimits,
        'rate limits > invalid sessions > reads the database once for %s, even over the limit',
      ),
      at(
        requestSessions,
        'RequestSessionsService > forgets a refusal once its token has expired',
      ),
      at(
        requestSessions,
        'RequestSessionsService > keeps a bounded number of refusals, dropping the oldest',
      ),
    ],
  },
  {
    rule: "Une nouvelle connexion a une autre version et n'est pas concernée.",
    tests: [
      at(
        rateLimits,
        'rate limits > invalid sessions > accepts a new sign-in after a revocation',
      ),
      at(
        requestSessions,
        'RequestSessionsService > lets a new sign-in and another account through',
      ),
    ],
  },
  {
    rule: 'La fenêtre est fixe : elle commence à la première requête et les suivantes ne la prolongent pas.',
    tests: [
      at(
        counter,
        'RateLimitCounter > starts a window at the first request and ends it on time',
      ),
    ],
  },
  {
    rule: "Le serveur garde l'adresse IP en mémoire seulement, le temps de la limite (une heure environ au plus), sans l'écrire ni la journaliser.",
    tests: [
      at(
        limits,
        'limits of the API > keeps the address of a limited visitor out of the database and of the server output',
      ),
      at(
        rateLimits,
        'rate limits > writes no address in the database or in the logs',
      ),
      at(
        counter,
        'RateLimitCounter > sweeps the expired keys of an idle server',
      ),
    ],
  },
  {
    rule: 'Les adresses IPv6 sont regroupées par préfixe `/64`.',
    tests: [
      at(guards, 'rate limit guards > groups the IPv6 addresses of a network'),
    ],
  },
  {
    rule: 'Chaque limite retient 20 000 clés au plus, puis oublie la plus ancienne.',
    tests: [
      at(
        counter,
        'RateLimitCounter > keeps 20 000 keys at most and forgets the oldest',
      ),
    ],
  },
  {
    rule: "`TRUST_PROXY_HOPS` donne le nombre de proxys devant le serveur (0 par défaut, 1 derrière un Cloudflare Tunnel) : seule l'adresse écrite par le proxy compte.",
    tests: [
      at(
        auth,
        'authentication > rate limits > ignores X-Forwarded-For without a proxy',
      ),
      at(
        auth,
        'authentication > rate limits > counts the address written by the proxy, and only that one',
      ),
      at(
        views,
        'views of a portfolio > does not give a new quota to a forged address',
      ),
      at(
        rateLimits,
        'rate limits > gives no new quota to a forged address on %s',
      ),
    ],
  },
  {
    rule: "Le nginx de l'image du dashboard transmet `X-Forwarded-For` sans y ajouter d'adresse et ne compte pas : la valeur est la même pour `/api` et pour les portfolios, qui ne passent pas par lui.",
    tests: [
      at(
        limits,
        'limits of the API > forwards the visitor address through the dashboard proxy without adding to it',
      ),
    ],
  },
  {
    rule: "Quand les trois origines sont en `https`, toute réponse des portfolios, des projets, d'un hôte inconnu et de l'application porte `Strict-Transport-Security: max-age=31536000`, avec `includeSubDomains` en plus pour la seule API de l'application.",
    tests: [
      at(
        hostRouter,
        'createHostRouter and HTTPS > asks browsers to stay on HTTPS for %s',
      ),
      at(
        hostRouter,
        'createHostRouter and HTTPS > leaves the application API its own policy',
      ),
    ],
  },
  {
    rule: "En `http`, comme en développement, les portfolios, les projets et un hôte inconnu n'envoient pas cet en-tête.",
    tests: [
      at(
        hostRouter,
        'createHostRouter and HTTPS > asks nothing over HTTP for %s',
      ),
    ],
  },
  {
    rule: 'Les pages et les fichiers du dashboard le portent quand le proxy devant leur nginx annonce `https` dans `X-Forwarded-Proto`, et jamais sinon.',
    tests: [
      at(
        headers,
        'headers of the dashboard image > asks browsers to stay on HTTPS only behind an HTTPS proxy',
      ),
    ],
  },
  {
    rule: `Le nginx de l'image du dashboard limite ses pages et ses fichiers au dashboard lui-même, à l'aperçu et à Turnstile, avec cette CSP :
\`\`\`
default-src 'none'; script-src 'self' https://challenges.cloudflare.com;
style-src 'self' 'unsafe-inline'; img-src 'self' blob:; font-src 'self'; connect-src 'self';
frame-src <origine des portfolios> https://challenges.cloudflare.com; form-action 'none';
base-uri 'none'; object-src 'none'; frame-ancestors 'none'
\`\`\`
\`'unsafe-inline'\` ne vaut que pour les styles, que les boîtes de dialogue insèrent dans la page.`,
    tests: [
      at(
        headers,
        'headers of the dashboard image > limits its pages to itself, the preview and Turnstile',
      ),
    ],
  },
  {
    rule: 'Deux écritures sont publiques.',
    tests: [
      at(
        writes,
        'write routes > coverage > has exactly two public writes, the views and the reports',
      ),
    ],
  },
  {
    rule: '`POST <SITE_ORIGIN>/_views/<pseudo>` exige un en-tête `Origin` exactement égal à `SITE_ORIGIN` : absent, `null` ou différent, elle reçoit 403 sans rien lire en base ni compter dans la [limite](#sécurité) des vues.',
    tests: [
      at(
        rateLimits,
        'rate limits > writes refused for their origin > leave the view quota alone and record nothing',
      ),
      at(views, 'views of a portfolio > refuses a request from %s'),
      at(
        writes,
        'write routes > %s > is refused with 403 from any origin but its own, changing nothing',
      ),
    ],
  },
  {
    rule: "Une requête venue d'un autre site ne compte donc pas.",
    tests: [at(views, 'views of a portfolio > refuses a request from %s')],
  },
  {
    rule: '`POST /api/reports` suit la règle de `/api` et demande en plus un jeton Turnstile.',
    tests: [
      at(
        reports,
        'reporting a portfolio or a project > the challenge > refuses %s token',
      ),
      at(reports, 'reporting a portfolio or a project > refuses the origin %s'),
    ],
  },
  {
    rule: "**Turnstile** : le serveur envoie à Cloudflare la clé secrète et le jeton, sans l'adresse IP du visiteur, et attend 10 secondes au plus.",
    tests: [
      at(
        turnstile,
        'TurnstileService > accepts a verified token, sending only the secret and the token',
      ),
    ],
  },
  {
    rule: "Tout ce qui n'est pas un succès refuse le signalement (panne, réponse illisible, secret refusé compris) ; le journal ne garde que les codes d'erreur, jamais le jeton, le secret ni la saisie.",
    tests: [
      at(turnstile, 'TurnstileService > fails closed on %s'),
      at(turnstile, 'TurnstileService > refuses a token answered with %s'),
      at(
        reports,
        'reporting a portfolio or a project > the challenge > refuses the report when the service has a %s outage',
      ),
    ],
  },
  {
    rule: 'En production, le serveur refuse de démarrer sans `TURNSTILE_SITE_KEY` et `TURNSTILE_SECRET_KEY`, ou avec une clé de test de Cloudflare ; ailleurs, deux clés vides valent les clés de test.',
    tests: [
      at(
        env,
        'validateEnvironment > requires %s in production, and outside it once the other is set',
      ),
      at(
        env,
        'validateEnvironment > refuses in production only the test %s %s, without printing it',
      ),
      at(
        env,
        'validateEnvironment > accepts no Turnstile key at all outside production only',
      ),
      at(
        turnstile,
        'TurnstileService > gives the configured keys, or the test keys without them',
      ),
    ],
  },
  {
    rule: 'Dashboard : `/login` et [`/report`](#signaler) sont les seules pages publiques ; `/`, `/profile`, `/path`, `/skills`, `/projects`, `/projects/import`, `/cv-import`, `/appearance`, `/account`, `/admin` et la page 404 du dashboard, affichée pour toute autre adresse, demandent une session.',
    tests: [
      at(app, 'App > asks to sign in before showing %s'),
      at(app, 'App > shows a dashboard 404 for an unknown page'),
      at(login, 'LoginPage > links the legal pages without a session'),
      at(reportPage, 'ReportPage > works for %s'),
    ],
  },
  {
    rule: "Dashboard : `/onboarding` (choix du pseudo, puis du modèle) demande une session. Sans portfolio, toute page du dashboard y mène, sauf la page du compte `/account` et, pour un administrateur, `/admin`, et la navigation ne propose que ces pages ; avec un portfolio, elle n'est plus accessible et mène à `/`.",
    tests: [
      at(
        gate,
        'PortfolioGate > leads %s to the onboarding without a portfolio',
      ),
      at(gate, 'PortfolioGate > shows the account page without a portfolio'),
      at(gate, 'PortfolioGate > makes %s unreachable with a portfolio'),
    ],
  },
  {
    rule: "Au choix du pseudo, la case « J'ai au moins 15 ans et j'accepte les conditions d'utilisation », jamais précochée et suivie d'un lien vers les conditions, est obligatoire pour continuer.",
    tests: [
      at(
        onboarding,
        'OnboardingPage > terms of use > are never accepted in advance, and linked beside the box',
      ),
      at(
        onboarding,
        'OnboardingPage > terms of use > block the next step until they are accepted',
      ),
    ],
  },
  {
    rule: "Page de connexion `/login` : elle dit que l'inscription est ouverte à tous et que la première connexion crée le compte, et qu'un compte GitHub est nécessaire, avec un lien pour en créer un. Après un refus parce que les inscriptions sont fermées, elle ne les annonce plus ouvertes.",
    tests: [
      at(
        login,
        'LoginPage > says registration is open and that a GitHub account is needed',
      ),
      at(
        login,
        'LoginPage > does not call registration open after it was refused as closed',
      ),
    ],
  },
  {
    rule: "Sans session, une page du dashboard mène à `/login?redirect=<chemin>`, validé comme par le serveur ; `/login` y est en plus refusé, pour éviter une boucle. Après une déconnexion volontaire, l'adresse est `/login` seule.",
    tests: [
      at(app, 'App > asks to sign in before showing %s'),
      at(safeRedirect, 'safeRedirect > sends %j to the home page'),
      at(login, 'LoginPage > ignores an external address'),
    ],
  },
  {
    rule: "Sur un 401, le dashboard renouvelle l'accès une fois puis rejoue la requête. Si la session est finie, il revient à `/login?redirect=<chemin>` avec un message ; une panne pendant le renouvellement ne déconnecte pas. Pendant une déconnexion, aucun renouvellement n'est lancé.",
    tests: [
      at(
        client,
        'apiRequest > refreshes the session on a 401, then replays the request',
      ),
      at(client, 'apiRequest > replays only once'),
      at(
        client,
        'apiRequest > declares the session lost when the refresh answers 401',
      ),
      at(client, 'apiRequest > keeps the session when the refresh meets %s'),
      at(
        authApi,
        'auth API > starts no refresh for a 401 that arrives while signing out',
      ),
    ],
  },
  {
    rule: "À chaque changement de page et au retour sur l'onglet, le dashboard revérifie le compte sans masquer la page ; une panne pendant cette vérification est ignorée.",
    tests: [
      at(
        app,
        'App > notices an expired session when the tab becomes visible again',
      ),
      at(app, 'App > keeps the page when the background check meets %s'),
    ],
  },
  {
    rule: "Page du compte : elle affiche l'e-mail, l'offre et le compte GitHub lié, permet de télécharger ses données (quantité reçue affichée, sans pourcentage ; après un échec, ou 70 secondes sans rien recevoir, nouvel essai) et de supprimer le compte. La suppression se fait dans une boîte de dialogue qui liste ce qui sera effacé, propose d'abord l'export et n'active le bouton que si la confirmation est exacte. Après la suppression, le dashboard revient à `/login` avec un message final, et le bouton « retour » ne montre aucune donnée.",
    tests: [
      at(accountPage, 'AccountPage deletion > stays inactive for %j'),
      at(accountPage, 'AccountPage deletion > sends the exact confirmation'),
      at(
        accountPage,
        'AccountPage deletion > closes the session and shows no data on going back',
      ),
    ],
  },
  {
    rule: "Page d'administration `/admin` (avec ou sans portfolio), « Administration » dans la navigation d'un compte de rôle `admin` seulement. Pour un compte normal, l'adresse affiche la page 404 du dashboard et aucune route d'administration n'est appelée ; ce n'est qu'un affichage, seul le [serveur](#api-dadministration) décide. Un accès expiré donne aussi 404 sur ces routes, et non 401 : à chaque 404, le dashboard vérifie le compte, ce qui renouvelle l'accès, et rejoue la requête une seule fois si le rôle est toujours `admin`. Si la vérification échoue, l'erreur est affichée et la saisie reste en place. Un rôle retiré pendant la session (vu à une vérification du compte) ramène au dashboard normal.",
    tests: [
      at(
        adminPage,
        'AdminPage > access > is absent from the menu and not found for a normal account',
      ),
      at(
        adminPage,
        'AdminPage > access > goes back to the dashboard once the role is withdrawn',
      ),
    ],
  },
  {
    rule: "File : les signalements ouverts par défaut, filtrés par état (`?status=actioned`, `dismissed` ou `all`) et paginés (`&page=n`) dans l'adresse ; une valeur inconnue revient aux ouverts et à la page 1, changer de filtre aussi à la page 1, et une page vidée ou hors limites mène à la dernière qui existe. Chaque signalement montre son motif, sa date, sa cible, le nombre de signalements sur la même cible et l'état du portfolio ; son détail montre le message et, quand l'API la donne, l'adresse e-mail saisie.",
    tests: [
      at(
        adminPage,
        'AdminPage > queue > shows the open reports by default, whatever the address says',
      ),
    ],
  },
  {
    rule: "Messages de retour : sous la file, les [messages](#retours) à traiter par défaut, filtrés (à traiter, traités, tous) et paginés sans que le filtre ni la page n'entrent dans l'adresse, qui reste celle de la file. Chaque message montre son auteur (le pseudo, sinon l'e-mail), l'e-mail, la date, la page concernée, le navigateur et le système quand ils sont connus, et le texte en entier. Le texte, la page, le pseudo et l'e-mail sont affichés comme du texte, isolés des caractères bidirectionnels, sans aucun lien. « Marquer comme traité » agit sans confirmation, met la liste à jour, y compris quand le message avait déjà été traité ailleurs, et se relance sans risque après une coupure réseau. Sans message, un état vide ; après un échec, un nouvel essai sans gêner la file.",
    tests: [
      at(
        feedbackSection,
        'FeedbackSection > lists the messages to handle with their date, page and author',
      ),
      at(
        feedbackSection,
        'FeedbackSection > filters the list, showing how a message was handled',
      ),
      at(
        feedbackSection,
        'FeedbackSection > shows what was written as text only',
      ),
      at(
        feedbackSection,
        'FeedbackSection > updates the list for a message handled %s',
      ),
      at(
        feedbackSection,
        'FeedbackSection > can be sent again after a network error',
      ),
      at(
        feedbackSection,
        'FeedbackSection > says when there is nothing to handle',
      ),
      at(
        feedbackSection,
        'FeedbackSection > offers to load again after a failure, leaving the reports usable',
      ),
    ],
  },
  {
    rule: "Étapes : sous les messages de retour, le nombre de comptes à l'« Inscription », à la « Première publication » et au « Lien partagé » (l'écran indique qu'il s'agit d'un clic sur « Copier mon lien »), avec pour les deux dernières le délai médian depuis l'inscription, ou « Aucun délai à calculer ». Les comptes publiés sans date, absents du délai, sont signalés. Sans aucun compte, un état vide ; après un échec, un nouvel essai sans gêner la file.",
    tests: [
      at(
        adminPage,
        'AdminPage > milestones > counts the accounts of each step with the median delays',
      ),
      at(
        adminPage,
        'AdminPage > milestones > says when there is no delay to compute, without any undated line',
      ),
      at(
        adminPage,
        'AdminPage > milestones > shows an empty state without any account',
      ),
      at(
        adminPage,
        'AdminPage > milestones > offers to retry after a failure, leaving the queue usable',
      ),
    ],
  },
  {
    rule: "Consommation de l'IA : sous les étapes, quand l'import de CV est configuré, « Imports aujourd'hui : n / 100 » et « n / 10 000 neurones », remis à zéro à 00:00 UTC ; la page dit que les chiffres ne comptent que les appels de ce serveur, échecs compris, et que les neurones d'un appel en échec peuvent être estimés. Sans import configuré, le bloc est absent ; après un échec, un nouvel essai sans gêner la file.",
    tests: [
      at(
        adminPage,
        'AdminPage > AI usage > shows the imports and neurons of the day with their limits',
      ),
      at(
        adminPage,
        'AdminPage > AI usage > is absent when CV import is not configured',
      ),
      at(
        adminPage,
        'AdminPage > AI usage > offers to retry after a failure, keeping the focus on its heading',
      ),
      at(
        cvImports,
        'CV imports > AI usage of the administration > counts the imports that succeed and those that fail, with their neurons',
      ),
      at(
        cvImports,
        'CV imports > AI usage of the administration > keeps the totals when an account that imported is deleted',
      ),
      at(
        cvImports,
        'CV imports > AI usage of the administration > starts again from zero at 00:00 UTC, keeping the previous day',
      ),
      at(
        admin,
        'administration > AI usage > gives nothing when CV import is not configured, without caching',
      ),
    ],
  },
  {
    rule: 'Contenu hostile : le message, l\'e-mail, le titre et le pseudo sont affichés comme du texte, isolés des caractères bidirectionnels, sans aucun lien cliquable, et le navigateur ne doit pas en créer (`format-detection`). Les seuls liens sont construits à partir de `SITE_ORIGIN`, ouverts dans un nouvel onglet avec `rel="noopener noreferrer"`, et seulement quand le portfolio est publié.',
    tests: [
      at(
        adminPage,
        'AdminPage > hostile content > shows what a visitor or an owner wrote as text only',
      ),
      at(
        adminPage,
        'AdminPage > reported content > opens in a new tab without access to the dashboard',
      ),
      at(adminPage, 'AdminPage > reported content > has no link while %s'),
    ],
  },
  {
    rule: "Cible supprimée : un portfolio supprimé n'a ni lien, ni suspension, ni levée, car son pseudo a pu être repris ; un projet supprimé d'un portfolio existant n'a pas de lien. Le signalement se classe toujours.",
    tests: [
      at(
        adminPage,
        'AdminPage > reported content > gives no link and no suspension for a deleted portfolio, which can be classified',
      ),
    ],
  },
  {
    rule: "Actions : « Classer sans suite » et « Marquer comme traité » agissent sans confirmation, et ne suspendent rien. La suspension se confirme avec le pseudo et un motif obligatoire, la levée avec le rappel du retour en brouillon. Après une action, la file est relue et un message donne le résultat, y compris quand le signalement avait déjà été traité ailleurs. Après une coupure réseau, l'action se relance sans double effet. La page s'utilise au clavier et sur un écran étroit.",
    tests: [
      at(
        adminPage,
        'AdminPage > suspension > asks for a confirmation naming the portfolio and its consequences',
      ),
      at(adminPage, 'AdminPage > suspension > sends nothing for the reason %j'),
    ],
  },
  {
    rule: "Page d'accueil `/` (avec un portfolio) : en brouillon, le guide, à côté de l'aperçu du site (au-dessus de lui sur un écran étroit).",
    tests: [
      at(
        homePage,
        'HomePage guide > lists the six steps of a new portfolio, each leading to its screen',
      ),
      at(
        homePage,
        'HomePage guide > shows a loading status, keeping the title and the preview',
      ),
    ],
  },
  {
    rule: "Étapes : six, chacune menant à son écran et notée « Fait » ou « À faire » : Profil (`/profile`, fait quand l'accroche dans la langue par défaut n'est ni vide ni celle d'un nouveau portfolio, « Bienvenue sur mon portfolio » ; le nom, pseudo compris, n'est pas signalé), Parcours (`/path`, au moins une étape), Compétences (`/skills`, au moins une), Projets (`/projects`, au moins un projet publié), Apparence (`/appearance`, toujours faite : le modèle est choisi à l'inscription) et Publication (`/appearance`).",
    tests: [
      at(
        homePage,
        'HomePage guide > lists the six steps of a new portfolio, each leading to its screen',
      ),
      at(
        homePage,
        'HomePage guide > shows the filled steps as done, counting published projects only',
      ),
      at(homePage, 'HomePage guide > leads to the screen of a step'),
      at(guideSteps, 'hasOwnHeadline > reads a headline that is %s'),
      at(
        guideSteps,
        'hasOwnHeadline > knows the headline the server gives to a new portfolio',
      ),
    ],
  },
  {
    rule: "Une seule action est mise en avant, celle de la première étape à faire : un lien vers son écran ou, pour la publication, un bouton qui publie depuis l'accueil. Dès que l'accroche est personnelle, « Publier sans attendre » est aussi proposé ; le serveur accepte toujours de publier avec l'accroche par défaut. La page dit que seuls le nom et l'accroche sont obligatoires pour publier, et donne la future adresse. Pendant la publication, un message l'indique ; ce qui manque est listé avec un lien vers `/profile`. Le total des vues d'un portfolio déjà publié une fois reste affiché sous le guide.",
    tests: [
      at(homePage, 'HomePage guide > puts one action forward with %s'),
      at(
        homePage,
        'HomePage guide > offers to publish from here once everything is filled',
      ),
      at(
        homePage,
        'HomePage guide > offers to publish without waiting only with an own headline',
      ),
      at(
        homePage,
        'HomePage guide > says that only the name and the headline are mandatory',
      ),
      at(homePage, 'HomePage guide > tells the future address of a draft'),
      at(
        homePage,
        'HomePage guide > publishes, shows the online view and focuses its title',
      ),
      at(homePage, 'HomePage guide > lists what the server finds missing'),
      at(
        homePage,
        'HomePage guide > keeps the past total of a portfolio put back to draft',
      ),
    ],
  },
  {
    rule: "Publié : le guide laisse la place à l'adresse, à « Copier mon lien » (le clic [note la première copie](#apparence-et-publication), sans l'attendre), à « Voir mon portfolio » dans un nouvel onglet et aux vues, à côté de l'aperçu.",
    tests: [
      at(
        homePage,
        'HomePage online > shows the address, one action and no step once everything is filled',
      ),
      at(
        homePage,
        'HomePage online > keeps the steps that are still to do on a published portfolio',
      ),
      at(homePage, 'HomePage online > copies the link and records every click'),
      at(
        homePage,
        'HomePage online > copies the link when recording the copy %s',
      ),
      at(
        homePage,
        'HomePage online > says when the link cannot be copied, and still records the click',
      ),
    ],
  },
  {
    rule: "Suspendu : l'état, le motif quand l'API le donne et les vues, sans aperçu ni action.",
    tests: [
      at(
        homePage,
        'HomePage suspended > gives the reason, without preview or main action',
      ),
      at(
        homePage,
        'HomePage suspended > is learned from the preview, and focused',
      ),
    ],
  },
  {
    rule: "Vues : le total des [vues](#vues) des 30 derniers jours, en rappelant que les visites de l'étudiant sont comprises et que rien n'est enregistré sur les visiteurs. Sans vue, un portfolio publié invite à partager son adresse ; un brouillon et un portfolio suspendu disent pourquoi rien n'est compté, sous le total s'il y en a un.",
    tests: [
      at(homePage, 'HomePage views > shows a total of %i'),
      at(
        homePage,
        'HomePage views > invites to share the address of a published portfolio without views',
      ),
      at(homePage, 'HomePage views > explains why a %s portfolio has no view'),
      at(homePage, 'HomePage views > keeps the total of a %s portfolio'),
    ],
  },
  {
    rule: 'La lecture des étapes et celle des vues ont chacune leur chargement et, après un échec, un nouvel essai sans bloquer le reste de la page.',
    tests: [
      at(
        homePage,
        'HomePage guide > reports a failure of %s, keeps the preview, then retries',
      ),
      at(
        homePage,
        'HomePage views > reports %s without blocking the page, then retries',
      ),
    ],
  },
  {
    rule: "Import de CV : quand l'import est [configuré](#import-de-cv), un brouillon et un portfolio publié proposent « Importer un CV ». Rien n'est envoyé avant d'avoir coché un accord, jamais coché d'avance, qui nomme Cloudflare Workers AI et le modèle configuré, ni pour un fichier vide, de plus de 5 Mo ou qui n'est pas un PDF. L'attente, jusqu'à une minute, est annoncée, le dialogue ne se ferme pas pendant l'envoi, qui s'annule, chaque échec a son message et le portfolio n'est pas modifié. L'envoi réussi mène à `/cv-import`. Une proposition en attente est signalée avec son échéance et un lien vers cette page ; avec la seule version d'avant, un lien y mène pour revenir en arrière ; l'un comme l'autre restent quand l'import est désactivé.",
    tests: [
      at(cvImport, 'CV import on the home page > has no button when %s'),
      at(
        cvImport,
        'CV import on the home page > has no button, and no error, when the availability %s',
      ),
      at(
        cvImport,
        'CV import on the home page > has no button on a suspended portfolio',
      ),
      at(
        cvImport,
        'CV import on the home page > offers the import on a %s portfolio, without adding a second main action',
      ),
      at(
        cvImport,
        'CV import dialog > names Cloudflare Workers AI and the model before anything is sent',
      ),
      at(
        cvImport,
        'CV import dialog > asks for a file and for the consent, and sends nothing',
      ),
      at(cvImport, 'CV import dialog > sends nothing without the consent'),
      at(cvImport, 'CV import dialog > refuses %s before sending anything'),
      at(
        cvImport,
        'CV import dialog > sends the consent then the file, announces the wait and confirms',
      ),
      at(
        cvImport,
        'CV import dialog > cannot be closed while sending, and sends once',
      ),
      at(cvImport, 'CV import dialog > cancels %s'),
      at(
        cvImport,
        'CV import dialog > explains %s and leaves the portfolio alone',
      ),
      at(
        cvImport,
        'CV import dialog > reports %s during the analysis as an interruption',
      ),
      at(
        cvImport,
        'CV import on the home page > leads to the comparison screen for %s, import off',
      ),
      at(
        cvImport,
        'CV import on the home page > says nothing of an expired proposal or of a failed reading',
      ),
    ],
  },
  {
    rule: "Page de comparaison `/cv-import` (avec un portfolio), ouverte depuis l'accueil, sans entrée dans la navigation : elle relit la [proposition en attente](#import-de-cv), la [version d'avant](#version-davant) et le contenu actuel, sans renvoyer le CV. Elle avertit que les informations proposées peuvent être fausses, dit jusqu'à quand la proposition est gardée et marque « À relire » chaque valeur de `toReview`. Rien n'est choisi d'avance : le profil, le parcours et les compétences se gardent ou se remplacent, le contenu actuel à côté de la proposition (l'un sous l'autre sur un écran étroit) ; les liens et les projets se cochent et s'ajoutent. La page montre ce que le serveur écrira : le texte copié dans la langue par défaut, la langue qui sera effacée, la valeur gardée. Les textes de la proposition sont affichés comme du texte, isolés des caractères bidirectionnels, et les adresses en entier, sans lien cliquable. Un lien déjà présent ne se coche pas, et les limites des liens et des projets sont expliquées. Un projet sans adresse n'est ajouté que si l'étudiant la saisit, avec un lien vers l'import GitHub. Tant qu'une étape n'a pas de lieu, le parcours ne peut pas être remplacé, la page dit pourquoi et le reste peut s'appliquer. Sur un portfolio publié, appliquer ou revenir en arrière demande une confirmation qui dit que le site change aussitôt ; annuler n'envoie rien. « Revenir à la version d'avant » demande toujours confirmation et prévient quand des modifications faites depuis seront perdues. Une proposition expirée ou déjà appliquée est dite. Un refus laisse les choix en place, et quitter la page avec des choix demande confirmation.",
    tests: [
      at(
        cvImportPage,
        'CvImportPage > warns that the proposal may be wrong and chooses nothing',
      ),
      at(
        cvImportPage,
        'CvImportPage > marks every value to read again, beside it',
      ),
      at(cvImportPage, 'CvImportPage > shows addresses in full as plain text'),
      at(
        cvImportPage,
        'CvImportPage > shows what the server will write in each language',
      ),
      at(
        cvImportPage,
        'CvImportPage > adds neither a link already there nor more than ten links',
      ),
      at(
        cvImportPage,
        'CvImportPage > adds no more projects than the plan allows',
      ),
      at(
        cvImportPage,
        'CvImportPage > keeps a project whose typed address is %s',
      ),
      at(
        cvImportPage,
        'CvImportPage > replaces the path only once every step has a place',
      ),
      at(
        cvImportPage,
        'CvImportPage > says that a published site changes at once, and sends nothing when cancelled',
      ),
      at(cvImportPage, 'CvImportPage > keeps the choices after %s'),
      at(cvImportPage, 'CvImportPage > says when the proposal is %s'),
      at(cvImportPage, 'CvImportPage > asks before leaving with choices'),
      at(
        cvImportPage,
        'going back to the previous version > always asks first, and sends nothing when cancelled',
      ),
      at(
        cvImportPage,
        'going back to the previous version > goes back when %s',
      ),
    ],
  },
  {
    rule: "Page du profil `/profile` (avec un portfolio) : l'avatar vient en premier. L'image choisie est prévisualisée, recadrée au carré, puis envoyée avec « Enregistrer » ou abandonnée avec « Annuler » ; un fichier vide, de plus de 10 Mio ou que le navigateur ne sait pas afficher n'est pas envoyé. Le retrait demande confirmation. Le profil, la disponibilité et les liens s'enregistrent séparément, avec les seuls champs modifiés pour le profil. Les champs français et anglais sont séparés, l'anglais étant annoncé comme facultatif quand la langue par défaut est le français. Les longueurs sont affichées et vérifiées avant l'envoi, les refus du serveur apparaissent sur leur champ, et après une panne la saisie reste en place. Les liens s'ajoutent, se suppriment et se réordonnent avec des boutons, et seules les adresses `https` sont acceptées. Quitter la page, fermer l'onglet ou se déconnecter avec des modifications non enregistrées demande confirmation ; une session finie redirige sans attendre. Sur un portfolio publié, la page rappelle que chaque enregistrement change le site tout de suite.",
    tests: [
      at(
        profilePage,
        'ProfilePage links section > explains why %s is refused, without a request',
      ),
      at(avatarSection, 'AvatarSection > refuses %s without sending it'),
    ],
  },
  {
    rule: "Page du parcours `/path` (avec un portfolio) : les étapes (formation, expérience ou objectif) s'ajoutent, se modifient dans la liste et se suppriment après confirmation. « En cours » (« Sans date de fin » pour un objectif) masque la date de fin ; les technologies se saisissent une par ligne. Les dates incomplètes ou incohérentes, les longueurs et la limite d'étapes sont signalées sur la saisie, qui reste en place. Les boutons « Monter » et « Descendre » enregistrent l'ordre tout de suite, à la souris comme au clavier, et l'annoncent aux lecteurs d'écran ; en cas d'échec, l'ordre précédent revient avec un message. Un élément déjà supprimé ailleurs met la liste à jour, sans erreur bloquante.",
    tests: [at(pathPage, 'PathPage form > refuses %s before sending')],
  },
  {
    rule: "Page des compétences `/skills` (avec un portfolio) : les compétences sont groupées par catégorie, comme sur le site, avec les mêmes comportements que la page du parcours. Une compétence se déplace dans sa catégorie, et une catégorie se déplace en entier ; l'ordre envoyé est celui des catégories mises bout à bout. Un doublon dans une catégorie est signalé sur le nom.",
    tests: [
      at(
        skillsPage,
        'SkillsPage form > refuses a duplicate before sending, whatever the case and the accents',
      ),
    ],
  },
  {
    rule: "Page des projets `/projects` (avec un portfolio) : à côté de la liste, l'aperçu du site montre la page Projets (l'accueil du portfolio si elle est masquée), en largeur téléphone, mis à jour à chaque enregistrement ; sous 760 px de large, il est derrière un bouton, au-dessus de la liste. La liste dit pour chaque projet s'il est jouable ou n'est qu'un lien. Les projets s'ajoutent (un projet déjà en ligne, avec son nom et l'adresse de sa démo, ou un projet à rendre jouable ici, avec son nom et son ZIP ou un dossier d'un dépôt GitHub), se modifient dans la liste et se suppriment après une confirmation qui les nomme. La limite de l'offre est affichée (« 3 projets sur 5 ») ; une fois atteinte, l'ajout est désactivé avec une explication, et un refus du serveur laisse la saisie en place. La description se saisit en français et en anglais, les technologies et les contributeurs un par ligne. La [vignette](#vignette) s'ajoute depuis le formulaire de modification, une fois le projet créé : l'image choisie est prévisualisée, puis envoyée avec « Enregistrer », avant les autres changements, ou abandonnée avec « Annuler » ; un fichier vide, de plus de 10 Mio ou que le navigateur ne sait pas afficher n'est pas envoyé, et une image refusée n'enregistre rien. La liste montre la vignette entière, et son retrait demande confirmation. L'adresse de la page peut rester vide à la création ; la changer sur un projet publié prévient que l'ancien lien ne marchera plus. Les refus du serveur apparaissent sur leur champ, et une adresse sans `https` est expliquée. L'ordre se change comme sur la page du parcours, avec des flèches « Monter » et « Descendre » nommées d'après le projet ; la publication et la mise en avant s'enregistrent tout de suite depuis la liste, et l'état précédent revient avec un message en cas d'échec. Chaque projet publié mène à sa page publique, ou à son aperçu dans un nouvel onglet tant que le portfolio est un brouillon ; un projet masqué, une page Projets masquée ou un portfolio suspendu sont signalés à la place du lien. À la création d'un projet, les fichiers sont facultatifs : « Aucun fichier, seulement un lien » (par défaut, l'adresse de la démo est alors obligatoire), « Un dossier d'un dépôt GitHub » ou « Un fichier ZIP ». Un projet de la liste se rend jouable, ou remplace ses fichiers, avec l'un des deux derniers ; le dossier est proposé d'abord si son adresse de dépôt est sur GitHub, et son dépôt est alors déjà choisi. Le premier dossier proposé est présélectionné. Sans dossier possible, c'est expliqué et le ZIP reste proposé, comme après un échec de GitHub, qu'on peut réessayer. Une adresse de dépôt vide est remplie avec celle du dépôt choisi, et les fichiers ignorés sont listés avec le résultat. Un ZIP s'envoie avec le sélecteur de fichier ou en le déposant sur sa zone ; un fichier qui n'est pas un ZIP, vide ou trop lourd pour l'offre n'est pas envoyé. Un fichier modifié, déplacé ou devenu illisible depuis qu'il a été choisi n'est pas envoyé non plus : la page demande de le choisir à nouveau, et dit la même chose si l'envoi échoue pour cette raison avant que tout soit parti. La progression puis la vérification des fichiers sont affichées, l'envoi s'annule, et la version actuelle reste en ligne tant que la nouvelle n'est pas prête. Un refus dit quoi corriger et le fichier reste choisi ; les ressources externes qui seront bloquées sont listées, et une aide explique comment préparer le ZIP d'un projet compilé. Après une annulation ou une coupure une fois le fichier entièrement parti, la page relit les projets. À la création, le projet enregistré malgré une coupure est repris sans second envoi, et celui enregistré malgré une annulation est supprimé. Sur un projet de la liste, elle n'affirme que la nouvelle version est enregistrée que si le projet est devenu jouable ; sinon elle dit que la version est peut-être déjà en ligne, à vérifier, et qu'un nouvel envoi est sans risque, et le redit si un envoi suivant vers un projet toujours pas jouable est annulé. Sur un projet sans page (masqué, page Projets masquée, portfolio suspendu), ces messages ne parlent ni de page à essayer ni de mise en ligne. L'espace utilisé et la limite de l'offre sont affichés.",
    tests: [
      at(
        projectsPage,
        'ProjectsPage form > refuses %s as a demo, without a request',
      ),
      at(bundlesPage, 'choosing a ZIP > refuses %s before sending anything'),
      at(
        bundlesPage,
        'replacing the files of a project > lists the external resources as text, the upload being done',
      ),
    ],
  },
  {
    rule: "Page d'import GitHub `/projects/import` (avec un portfolio), ouverte par « Importer depuis GitHub » sur la page des projets : les [dépôts](#import-github) sont listés avec leur nom, leur description, leur langage et leur date de dernier envoi, et se cherchent par nom, sans tenir compte des accents ni de la casse. Un dépôt se coche en cliquant n'importe où sur sa ligne ; un dépôt déjà importé est signalé et ne se coche pas. La sélection s'arrête aux places restantes de l'offre, et à 30 dépôts par import, avec une explication. Sans aucun dépôt public, la page l'explique et propose d'ajouter un projet à la main. Après l'import, le dashboard revient à `/projects`, qui affiche le résultat de chaque dépôt : importé, déjà présent ou refusé, avec la raison. La page reste affichée, avec ces résultats, si GitHub a interrompu l'import ou si aucun projet n'en ressort : seuls les dépôts à réessayer restent cochés. Après une coupure ou une limite de débit, toute la sélection reste cochée pour un nouvel essai, un dépôt n'étant jamais importé deux fois. La page s'utilise au clavier et sur un écran étroit.",
    tests: [
      at(
        importPage,
        'GithubImportPage > marks an imported repository and refuses to select it',
      ),
    ],
  },
  {
    rule: "Page « Apparence et publication » `/appearance` (avec un portfolio), « Apparence » dans la navigation : la page relit le portfolio avant d'afficher quoi que ce soit, puis réunit la publication, les réglages et l'aperçu sur un seul écran.",
    tests: [
      at(appearancePage, 'AppearancePage > is reached from the navigation'),
    ],
  },
  {
    rule: "Réglages : modèle, mode, polices, couleurs claires et sombres, pages masquées et achievements (désactivés par défaut, avec ce qu'en verra un recruteur). `config` ne contient que les écarts au modèle : ce qui n'est pas touché suit le modèle, et changer de modèle puis revenir ne perd rien. « Revenir aux valeurs du modèle » retire le mode, les couleurs et les polices, pas les pages ni les achievements. Rien n'est envoyé avant l'enregistrement ; un code couleur invalide l'empêche et reçoit le focus.",
    tests: [
      at(
        appearancePage,
        'AppearancePage > sends every setting in one complete configuration',
      ),
    ],
  },
  {
    rule: "Contraste : un avertissement, qui n'empêche jamais d'enregistrer, nomme chaque paire sous 4,5:1 (WCAG 2) : texte, texte secondaire et accent sur le fond et sur le fond des cartes. Une paire dont les deux couleurs ont les valeurs par défaut du modèle actuel n'est pas signalée, l'étudiant n'ayant choisi ni l'une ni l'autre ; dès que l'une des deux diffère, elle est vérifiée. Seules les palettes que le mode affiche sont vérifiées.",
    tests: [
      at(
        appearancePage,
        'AppearancePage > warns about an insufficient contrast without preventing to save',
      ),
    ],
  },
  {
    rule: 'Aperçu : le [vrai rendu](#aperçu-privé) des réglages non enregistrés, en largeur ordinateur (1280 × 800) ou téléphone (390 × 844, choisie par défaut sous 760 px de large), réduit à la place disponible, sous une barre qui donne l\'adresse du portfolio. Ce composant est le même sur la page d\'accueil, où il montre les réglages enregistrés. Sur cette page, sous 760 px, il est replié en haut, derrière « Voir l’aperçu de mon portfolio ». Il dit si le portfolio est en ligne, se recharge avec « Recharger l’aperçu » et s\'ouvre dans un nouvel onglet avec « Ouvrir en grand ». Il est recréé 600 ms après le dernier changement, pas après un simple enregistrement, et suspendu tant qu\'un code couleur est invalide. Expiré ou en échec, il se recharge sans perdre les réglages. L\'iframe est sur l\'origine des portfolios, donc sans accès au dashboard, avec `referrerpolicy="no-referrer"`, `allow="fullscreen; gamepad; autoplay"` et `sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-downloads"` : le lecteur des projets jouables ne peut pas avoir plus de droits que la page qui le contient. Jamais `allow-top-navigation`.',
    tests: [
      at(
        appearancePage,
        'AppearancePage preview > shows the unsaved settings in an isolated frame',
      ),
      at(
        appearancePage,
        'AppearancePage preview > waits behind its button at the top of a narrow screen',
      ),
      at(
        appearancePage,
        'AppearancePage preview > offers to reload a preview that failed, keeping the settings',
      ),
      at(
        sitePreview,
        'SitePreview > starts on a phone on a narrow screen, until the user chooses',
      ),
      at(
        sitePreview,
        'SitePreview > opens the page asked for, in the frame, in a new tab and in the address bar',
      ),
      at(
        sitePreview,
        'SitePreview > tells that a %s portfolio follows %s changes',
      ),
    ],
  },
  {
    rule: "Publication : en brouillon, la future adresse et « Publier », indisponible tant que des réglages ne sont pas enregistrés ; ce qui manque est listé avec un lien vers `/profile`. Un brouillon dont l'accroche dans la langue par défaut est encore celle par défaut le dit, avec un lien vers `/profile`, sans empêcher de publier. Publié, l'adresse, « Copier mon lien » et « Dépublier » après confirmation. Le clic sur « Copier mon lien » [note la première copie](#apparence-et-publication), sans l'attendre : son échec ne change ni la copie ni son message. Suspendu : l'état est affiché, avec le motif quand l'API le donne, sans publication, dépublication ni aperçu ; les réglages restent modifiables.",
    tests: [
      at(
        appearancePage,
        'AppearancePage publication > points out a headline left by default without preventing to publish',
      ),
      at(
        appearancePage,
        'AppearancePage publication > says nothing about the headline of a portfolio with %s',
      ),
      at(
        appearancePage,
        'AppearancePage publication > unpublishes only after a confirmation',
      ),
      at(
        appearancePage,
        'AppearancePage publication > copies the link and records the copy',
      ),
      at(
        appearancePage,
        'AppearancePage publication > copies the link when recording the copy %s',
      ),
      at(
        appearancePage,
        'AppearancePage publication > shows a suspension without any preview or publication',
      ),
      at(
        appearancePage,
        'AppearancePage publication > gives the reason of a suspension as plain text',
      ),
    ],
  },
  {
    rule: 'Il est isolé par le bac à sable du navigateur et par les en-têtes de ses fichiers, pas par son nom de domaine : il peut partager celui des portfolios.',
    tests: [
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > on %s > cannot use the session of the application',
      ),
      at(
        hostRouter,
        'createHostRouter with a single domain > serves the site, the application and projects of the same domain',
      ),
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
    ],
  },
  {
    rule: '**Origine opaque** : le lecteur charge le projet dans une iframe `sandbox="allow-scripts allow-forms allow-modals allow-pointer-lock"`, avec `referrerpolicy="no-referrer"` et, sur la page du projet, `allow="fullscreen; gamepad; autoplay"`.',
    tests: [
      at(
        projectHeaders,
        'writeProjectHeaders > is the sandbox of the player on %s',
      ),
      at(
        projectHeaders,
        'writeProjectHeaders > gives the player of the project page three permissions',
      ),
    ],
  },
  {
    rule: 'En pleine page, `allow="gamepad; autoplay"` : le projet ne peut pas passer lui-même en plein écran, où il cacherait le bandeau et montrerait une fausse page.',
    tests: [
      at(
        projectHeaders,
        'writeProjectHeaders > does not let a project go full screen by itself on the full page',
      ),
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > cannot go full screen by itself on the full page, nor reach the page around it',
      ),
    ],
  },
  {
    rule: 'Le bouton « Plein écran » du bandeau y met le bandeau et le projet ensemble.',
    tests: [
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > keeps the banner on screen in the full screen of the platform',
      ),
    ],
  },
  {
    rule: 'Les deux lecteurs sont écrits par un seul code (`platform/project-frame`).',
    tests: [
      at(
        projectHeaders,
        'writeProjectHeaders > has one frame for both players, and one for the home page example',
      ),
    ],
  },
  {
    rule: 'Le bandeau appartient à la page de la plateforme : le projet ne peut ni le cacher, ni le modifier, ni couvrir son contenu.',
    tests: [
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > cannot go full screen by itself on the full page, nor reach the page around it',
      ),
    ],
  },
  {
    rule: 'La CSP des fichiers répète la directive `sandbox`, qui vaut donc aussi quand le fichier est ouvert hors du lecteur.',
    tests: [
      at(
        projectHeaders,
        'writeProjectHeaders > only lets a project reach itself, data: and blob:',
      ),
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
    ],
  },
  {
    rule: "Sans `allow-same-origin`, le projet n'a ni cookie, ni IndexedDB, ni service worker, ni accès au stockage du domaine.",
    tests: [
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > on %s > is refused cookies, databases, workers, devices and the clipboard',
      ),
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > on %s > cannot use the session of the application',
      ),
    ],
  },
  {
    rule: 'Jamais `allow-same-origin`, `allow-popups`, `allow-downloads` ni `allow-top-navigation`.',
    tests: [
      at(
        projectHeaders,
        'writeProjectHeaders > never gives a project its own origin back',
      ),
      at(
        projectHeaders,
        'writeProjectHeaders > is the sandbox of the player on %s',
      ),
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > on %s > opens no window, downloads nothing and leaves its page alone',
      ),
    ],
  },
  {
    rule: "**Internet bloqué** : chaque fichier d'un projet, quel que soit son type, porte cette CSP, où `<projet>` est l'origine exacte du projet :",
    tests: [
      at(
        projectHeaders,
        'writeProjectHeaders > only lets a project reach itself, data: and blob:',
      ),
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > on %s > sends nothing outside its own files',
      ),
    ],
  },
  {
    rule: "  default-src <projet> data: blob: 'unsafe-inline' 'unsafe-eval'; object-src 'none';\n  base-uri <projet>; form-action <projet>; frame-ancestors <origine des portfolios>;\n  sandbox allow-scripts allow-forms allow-modals allow-pointer-lock",
    tests: [
      at(
        projectHeaders,
        'writeProjectHeaders > only lets a project reach itself, data: and blob:',
      ),
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
    ],
  },
  {
    rule: "  La page du portfolio n'autorise dans ses iframes que cette origine (`frame-src`) : le projet ne peut pas envoyer son cadre vers un autre site.",
    tests: [
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > on %s > cannot move its frame to %s',
      ),
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
    ],
  },
  {
    rule: '**Appareil** : `Permissions-Policy` refuse `camera`, `microphone`, `geolocation`, `clipboard-read`, `clipboard-write`, `display-capture`, `usb`, `serial`, `hid`, `bluetooth`, `midi` et `payment`.',
    tests: [
      at(
        projectHeaders,
        'writeProjectHeaders > denies the devices and the clipboard',
      ),
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > on %s > is refused cookies, databases, workers, devices and the clipboard',
      ),
    ],
  },
  {
    rule: '**Connexions** : `Connection-Allowlist: (response-origin)` limite les connexions du projet à sa propre origine, `preconnect` et WebRTC compris, dans les navigateurs qui appliquent cet en-tête.',
    tests: [
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > blocks preconnect and WebRTC from %s, but not every way out',
      ),
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
    ],
  },
  {
    rule: "Il accompagne la CSP seulement quand la requête porte `Sec-Fetch-Dest` : sans cet en-tête de requête, c'est le script de la page qui renvoie vers la pleine page du projet (voir « Ouverture directe »), un changement d'origine que la liste bloquerait.",
    tests: [
      at(
        projectFiles,
        'playable projects > sends the connection allowlist of %s only with Sec-Fetch-Dest',
      ),
      at(
        projectHeaders,
        'writeProjectHeaders > leaves the connection allowlist out without fetch metadata',
      ),
    ],
  },
  {
    rule: '**Autres en-têtes** : `Access-Control-Allow-Origin: *` sans identifiants (une origine opaque en a besoin pour ses modules, ses `fetch`, ses polices et son WebAssembly), `X-DNS-Prefetch-Control: off`, `Origin-Agent-Cluster: ?1`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`.',
    tests: [
      at(
        projectHeaders,
        'writeProjectHeaders > opens its files to the opaque origin only, without credentials',
      ),
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
    ],
  },
  {
    rule: 'Une requête `OPTIONS` reçoit 204 sans rien lire en base.',
    tests: [
      at(
        projectController,
        'ProjectFilesController > answers a preflight without looking anything up',
      ),
    ],
  },
  {
    rule: "Aucune autre réponse du serveur ne porte d'en-tête CORS.",
    tests: [
      at(
        headers,
        'security headers > gives CORS headers from the projects origin only, whatever the asking origin',
      ),
    ],
  },
  {
    rule: '**Cache** : fichiers servis en flux depuis le S3 par le backend, avec `Cache-Control: no-cache` (revalidation à chaque requête), `no-store` pour un aperçu.',
    tests: [
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
      at(
        projectFiles,
        'playable projects > answers 304 to a file that has not changed',
      ),
    ],
  },
  {
    rule: 'Un projet masqué, suspendu ou supprimé répond 404 dès la requête suivante.',
    tests: [
      at(
        projects,
        'the projects of an account > hides the page, image and files of a project on the next request',
      ),
      at(
        projectFiles,
        'playable projects > hides every file when the portfolio is %s',
      ),
      at(
        isolation,
        'isolation of playable projects in Chrome > addresses of projects > answers 404 at the next request for %s',
      ),
    ],
  },
  {
    rule: 'Les fichiers et les redirections portent `Vary: Sec-Fetch-Dest`.',
    tests: [
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
      at(
        projectFiles,
        'playable projects > sends a direct visit of %s to the full page',
      ),
    ],
  },
  {
    rule: "**Ouverture directe** : une requête `Sec-Fetch-Dest: document` sur un fichier publié reçoit 302 (`no-store`) vers `<SITE_ORIGIN>/<pseudo>/projects/<slug>/play`, où se trouve le signalement ; sur un identifiant temporaire d'aperçu, 404.",
    tests: [
      at(
        projectFiles,
        'playable projects > sends a direct visit of %s to the full page',
      ),
      at(
        projectController,
        'ProjectFilesController > hides a temporary address opened directly',
      ),
    ],
  },
  {
    rule: "L'adresse de la redirection vient de la base, jamais de la requête.",
    tests: [
      at(
        projectController,
        'ProjectFilesController > sends a direct visit to the full page of the project',
      ),
    ],
  },
  {
    rule: "Un navigateur sans en-têtes `Sec-Fetch-*` reçoit le fichier, et c'est le script de sauvegarde qui renvoie vers cette pleine page.",
    tests: [
      at(
        isolation,
        'isolation of playable projects in Chrome > addresses of projects > leads a direct visit to the full page, %s Sec-Fetch headers',
      ),
      at(
        storage,
        'project storage script > leaves the top level for the portfolio page',
      ),
    ],
  },
  {
    rule: "**Sauvegarde locale des projets.** Une origine opaque n'a pas de `localStorage` : la plateforme le remplace.",
    tests: [
      at(
        storage,
        'project storage script > leaves only the two storages behind',
      ),
      at(
        isolation,
        'isolation of playable projects in Chrome > friendly project > keeps its saves through restarts, navigation and reloads',
      ),
    ],
  },
  {
    rule: 'Le serveur insère son script (`platform/project/project-storage.js`) avant tout code, dans chaque page HTML servie à une iframe (`Sec-Fetch-Dest` égal à `iframe` ou `frame`, ou absent).',
    tests: [
      at(
        projectFiles,
        'playable projects > puts the storage script first in a framed page, without a length',
      ),
      at(
        projectController,
        'ProjectFilesController > prepares a page asked for by %s',
      ),
      at(projectPage, 'insertIntoPage > places the script right after %j%j'),
    ],
  },
  {
    rule: 'Un `fetch` du projet sur ses propres pages reçoit le fichier tel quel.',
    tests: [
      at(
        projectFiles,
        'playable projects > hands a page fetched by the project over untouched',
      ),
    ],
  },
  {
    rule: '`localStorage` et `sessionStorage` sont des objets en mémoire avec le comportement de `Storage`.',
    tests: [at(storage, 'project storage script > behaves like a Storage')],
  },
  {
    rule: 'Le lecteur garde la sauvegarde `localStorage` dans le `localStorage` du site, sous `pl-save:<public_id>`, et celle de `sessionStorage` en mémoire, le temps de la page.',
    tests: [
      at(
        player,
        'project player script > writes the text of its project as it is, a little later',
      ),
      at(
        player,
        'project player script > keeps the session saves in memory only',
      ),
    ],
  },
  {
    rule: 'Un projet ne reçoit que la sienne.',
    tests: [
      at(
        player,
        'project player script > serves each player of a page its own frame',
      ),
    ],
  },
  {
    rule: 'La page du projet et la pleine page partagent la même sauvegarde `localStorage`.',
    tests: [
      at(
        isolation,
        'isolation of playable projects in Chrome > friendly project > finds on the full page the save of the project page, and the reverse',
      ),
    ],
  },
  {
    rule: "Au retour sur l'une d'elles par le bouton « Précédent » du navigateur, le projet repart avec la sauvegarde la plus récente.",
    tests: [
      at(
        player,
        'project player script > restarts with the newer save when the page comes back',
      ),
      at(
        isolation,
        'isolation of playable projects in Chrome > friendly project > keeps the newer save when the browser goes back to the project page',
      ),
    ],
  },
  {
    rule: "256 000 caractères au plus par zone, comptés sur la sauvegarde sérialisée : au-delà, `setItem` lève `QuotaExceededError` et garde l'ancienne valeur.",
    tests: [
      at(
        storage,
        'project storage script > refuses to grow past the limit and keeps the old value',
      ),
    ],
  },
  {
    rule: 'Le lecteur applique la même limite.',
    tests: [
      at(
        player,
        'project player script > ignores anything but its own frame and a well formed save',
      ),
      at(player, 'project player script > starts empty without a usable save'),
    ],
  },
  {
    rule: "À l'ouverture, la sauvegarde arrive dans le fragment de l'adresse (`#pl-save=<base64url>`), retiré avant les scripts du projet.",
    tests: [
      at(
        storage,
        'project storage script > restores the saves and removes them from the address',
      ),
    ],
  },
  {
    rule: 'Ensuite, trois messages `postMessage` : `pl-storage-request` (le projet demande sa sauvegarde après une navigation interne), `pl-storage-restore` (`local`, `session`) et `pl-storage-save` (`area`, `text`).',
    tests: [
      at(
        storage,
        'project storage script > asks for the saves and runs nothing when it has none',
      ),
      at(
        storage,
        'project storage script > reloads with the saves answered by its parent only',
      ),
      at(
        player,
        'project player script > answers a request with the current saves',
      ),
    ],
  },
  {
    rule: "Le lecteur n'accepte que les messages de sa propre iframe, d'origine `\"null\"`, et ne stocke que du texte, sans jamais l'interpréter.",
    tests: [
      at(
        player,
        'project player script > ignores anything but its own frame and a well formed save',
      ),
      at(
        player,
        'project player script > writes the text of its project as it is, a little later',
      ),
    ],
  },
  {
    rule: 'Dans un aperçu privé, la sauvegarde reste en mémoire et ne touche pas à celle de la version publique.',
    tests: [
      at(player, 'project player script > writes nothing for a preview'),
      at(
        isolation,
        'isolation of playable projects in Chrome > addresses of projects > plays a private preview without keeping anything',
      ),
    ],
  },
  {
    rule: "WebRTC est bloqué dans Chrome 159, depuis la page du projet comme depuis les cadres `srcdoc` et `blob:` qu'elle crée.",
    tests: [
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > blocks preconnect and WebRTC from %s, but not every way out',
      ),
    ],
  },
  {
    rule: 'De même, `<link rel="preconnect">` est bloqué dans Chrome 159, cadres compris, mais dans un navigateur qui n\'applique pas cet en-tête il ouvre une connexion vers n\'importe quel hôte.',
    tests: [
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > blocks preconnect and WebRTC from %s, but not every way out',
      ),
    ],
  },
  {
    rule: "Le projet n'a accès à aucun compte ni cookie.",
    tests: [
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > on %s > cannot use the session of the application',
      ),
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > on %s > is refused cookies, databases, workers, devices and the clipboard',
      ),
    ],
  },
  {
    rule: "L'API `navigator.clipboard` est refusée.",
    tests: [
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > on %s > is refused cookies, databases, workers, devices and the clipboard',
      ),
    ],
  },
  {
    rule: "Ne marchent pas : bibliothèques chargées depuis un CDN, polices Google, API externes, IndexedDB, `new Worker('fichier.js')` (un worker créé depuis un `blob:` marche), lecture des pixels d'une image chargée sans `crossorigin`, `<audio>` ou `<video>` passés dans Web Audio sans `crossorigin`.",
    tests: [
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > on %s > sends nothing outside its own files',
      ),
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > on %s > is refused cookies, databases, workers, devices and the clipboard',
      ),
    ],
  },
  {
    rule: "Les liens externes et les nouvelles fenêtres ne s'ouvrent pas.",
    tests: [
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > on %s > opens no window, downloads nothing and leaves its page alone',
      ),
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > on %s > cannot move its frame to %s',
      ),
    ],
  },
  {
    rule: "Rien ne se télécharge : un lien `download` vers un fichier du projet l'ouvre à la place de la page.",
    tests: [
      at(
        isolation,
        'isolation of playable projects in Chrome > hostile project > on %s > opens no window, downloads nothing and leaves its page alone',
      ),
    ],
  },
  {
    rule: "**ZIP (bêta)** : l'archive d'un site statique est vérifiée et décompressée en entier avant le premier envoi vers le S3.",
    tests: [
      at(
        trapped,
        'trapped archives sent through the upload routes > refuses the trapped archives (%s) on creation and replacement, keeping nothing',
      ),
      at(
        archives,
        'ArchivesService > a valid archive > stores every file with its type under a new random folder',
      ),
    ],
  },
  {
    rule: '**Chemins refusés** : absolus, lettre de lecteur, `..`, `.`, segment vide, antislash, caractère de contrôle ou non-caractère Unicode.',
    tests: [
      at(archives, 'ArchivesService > paths > refuses $name'),
      at(
        trapped,
        'trapped archives sent through the upload routes > refuses the trapped archives (%s) on creation and replacement, keeping nothing',
      ),
    ],
  },
  {
    rule: 'Les noms sont lus en UTF-8 (sinon CP437), puis normalisés en NFC.',
    tests: [
      at(
        archives,
        'ArchivesService > a valid archive > reads UTF-8 names without the flag and cp437 names',
      ),
      at(archives, 'ArchivesService > names used twice > refuses $name'),
    ],
  },
  {
    rule: '**Entrées refusées** : liens symboliques et fichiers spéciaux, entrées chiffrées, noms en double (casse et forme Unicode comprises), dossier et fichier du même nom, fichiers cachés (même règle que le service des fichiers).',
    tests: [
      at(archives, 'ArchivesService > entry types > refuses $name'),
      at(archives, 'ArchivesService > names used twice > refuses $name'),
      at(
        trapped,
        'trapped archives sent through the upload routes > refuses the trapped archives (%s) on creation and replacement, keeping nothing',
      ),
    ],
  },
  {
    rule: '`__MACOSX` et `.DS_Store` sont ignorés.',
    tests: [
      at(
        archives,
        'ArchivesService > a valid archive > ignores the files added by macOS',
      ),
    ],
  },
  {
    rule: '**Extensions acceptées** (liste fermée, sans tenir compte de la casse) : `html htm css js mjs map` ; `png jpg jpeg gif webp avif apng svg ico bmp` ; `mp3 ogg oga opus wav m4a aac flac weba mid` ; `mp4 m4v webm ogv mov` ; `woff woff2 ttf otf eot` ; `json geojson webmanifest xml txt md csv tsv yaml yml vtt srt` ; `wasm` ; `bin data mem pck unityweb glb gltf obj mtl hdr ktx2 fnt atlas tmx tmj tsj glsl vert frag wgsl`.',
    tests: [
      at(
        archives,
        'ArchivesService > a valid archive > accepts every extension of the list, whatever its case',
      ),
      at(archives, 'ArchivesService > file types > refuses $name'),
      at(
        archives,
        'ArchivesService > file types > allows exactly the extensions of the specification',
      ),
    ],
  },
  {
    rule: 'Tout autre fichier est refusé avec son nom.',
    tests: [at(archives, 'ArchivesService > file types > refuses $name')],
  },
  {
    rule: "Le type MIME est déduit de l'extension par le serveur.",
    tests: [
      at(
        archives,
        'ArchivesService > a valid archive > stores every file with its type under a new random folder',
      ),
      at(
        storedArchives,
        'archives on the real storage > stores a valid archive with its types',
      ),
    ],
  },
  {
    rule: '**`index.html`** est obligatoire à la racine.',
    tests: [
      at(archives, 'ArchivesService > index.html > is required with $name'),
    ],
  },
  {
    rule: "Si tout est dans un seul dossier, l'erreur le nomme et demande de compresser son contenu.",
    tests: [at(archives, 'ArchivesService > index.html > explains $name')],
  },
  {
    rule: "**Limites** : taille de l'archive et taille **réellement décompressée** (comptée pendant l'extraction, arrêt au premier dépassement, sans croire les tailles annoncées), toutes deux égales à `plans.max_bundle_bytes` ; 2 000 fichiers (et quatre fois plus d'entrées au total) ; chemins de 255 octets au plus ; 32 dossiers de profondeur au plus.",
    tests: [
      at(
        archives,
        'ArchivesService > limits > does not believe a small announced size',
      ),
      at(archives, 'ArchivesService > limits > refuses too many files'),
      at(
        archives,
        'ArchivesService > limits > refuses too many entries, folders included',
      ),
      at(
        archives,
        'ArchivesService > paths > refuses a path over the length limit',
      ),
      at(archives, 'ArchivesService > paths > accepts 32 folders'),
      at(archives, 'ArchivesService > paths > refuses $name'),
      at(
        trapped,
        'trapped archives sent through the upload routes > stops a decompression bomb at the unpacked size of the plan',
      ),
      at(
        trapped,
        'trapped archives sent through the upload routes > refuses an archive over the size allowed by the plan',
      ),
      at(
        trapped,
        'trapped archives sent through the upload routes > refuses more than 2000 files',
      ),
      at(
        trapped,
        'trapped archives sent through the upload routes > refuses a path over 255 bytes',
      ),
    ],
  },
  {
    rule: "**Archive invalide** : illisible, tronquée, compression autre que « stocké » ou « deflate », taille ou CRC-32 différents de ceux annoncés, entrées dont les tailles compressées additionnées dépassent la taille de l'archive, champ supplémentaire ou commentaire d'une entrée de plus de 1 024 octets.",
    tests: [
      at(
        archives,
        'ArchivesService > damaged or hostile archives > refuses $name',
      ),
      at(archives, 'ArchivesService > entry metadata > refuses $name'),
    ],
  },
  {
    rule: "**Avertissements**, jamais de refus : les adresses externes chargées par les fichiers HTML et CSS (script, style, image, police, média), bloquées à l'exécution.",
    tests: [
      at(externalUrls, 'findExternalUrls > finds the address in %j'),
      at(
        archives,
        'ArchivesService > a valid archive > returns the external addresses as warnings',
      ),
    ],
  },
  {
    rule: 'Seuls les 2 premiers Mio de chaque fichier sont lus, 100 avertissements au plus.',
    tests: [
      at(
        archives,
        'ArchivesService > a valid archive > returns at most 100 warnings and scans the first 2 MiB',
      ),
    ],
  },
  {
    rule: "**Écriture** : uniquement dans un dossier temporaire, sous des noms générés, effacé même en cas d'erreur.",
    tests: [
      at(
        archives,
        'ArchivesService > a valid archive > works in a temporary folder with generated file names',
      ),
      at(
        trapped,
        'trapped archives sent through the upload routes > refuses the trapped archives (%s) on creation and replacement, keeping nothing',
      ),
    ],
  },
  {
    rule: "Chaque envoi va dans un nouveau dossier `bundle-<aléatoire>` ; si un fichier échoue, tous ceux de l'archive sont supprimés du S3.",
    tests: [
      at(
        archives,
        'ArchivesService > a valid archive > stores every file with its type under a new random folder',
      ),
      at(
        storedArchives,
        'archives on the real storage > leaves no file when an upload fails',
      ),
    ],
  },
  {
    rule: '**Quotas** : la base ne les bloque pas.',
    tests: [
      at(
        bundles,
        'playable project uploads > quotas > lets only one of two simultaneous uploads through',
      ),
      at(
        projects,
        'the projects of an account > plan limit > lets only one of simultaneous creations take the last place',
      ),
    ],
  },
  {
    rule: 'Dans une transaction, verrouiller la ligne du portfolio (`SELECT … FOR UPDATE`), puis compter, puis insérer ou remplacer.',
    tests: [
      at(
        bundles,
        'playable project uploads > quotas > lets only one of two simultaneous uploads through',
      ),
      at(
        projects,
        'the projects of an account > plan limit > lets only one of simultaneous creations take the last place',
      ),
      at(
        imports,
        'importing repositories from GitHub > never goes past the quota with simultaneous additions',
      ),
    ],
  },
  {
    rule: "Une vérification faite avant la réception d'un fichier n'est qu'un confort.",
    tests: [
      at(
        bundles,
        'playable project uploads > failure > keeps the old version when the quota is refused late',
      ),
    ],
  },
  {
    rule: "**Vie privée** : pas d'IP, de user-agent ni de cookie dans les statistiques.",
    tests: [
      at(
        views,
        'views of a portfolio > stores and logs nothing about the visitor',
      ),
    ],
  },
  {
    rule: 'Pour les [vues](#vues), seuls un portfolio, un jour et un nombre sont enregistrés, sans identifiant de visiteur.',
    tests: [
      at(
        views,
        'views of a portfolio > stores and logs nothing about the visitor',
      ),
      at(
        views,
        'views of a portfolio > loses no view sent at the same time, in a single row',
      ),
    ],
  },
  {
    rule: "Les [messages de retour](#messages-de-retour) ne sont montrés qu'à leur auteur, dans son export, et aux administrateurs, ne sont jamais journalisés ni envoyés à Bugsink, et sont effacés avec le compte.",
    tests: [
      at(
        account,
        'account export and deletion > export > holds its own feedback messages, without a portfolio too',
      ),
      at(
        admin,
        'administration > access > answers as an unknown route without a session or the role',
      ),
      at(
        feedback,
        'feedback messages > says that a message was not saved, without logging it',
      ),
      at(
        monitoring,
        'error tracking > an unexpected error > on a feedback message is sent without the message or the e-mail',
      ),
      at(
        account,
        'account export and deletion > deletion > erases the feedback messages with the account',
      ),
    ],
  },
  {
    rule: "Les signalements gardent une copie du pseudo, de l'adresse et du titre du projet signalé, et l'e-mail du signaleur s'il le donne, qui ne sert qu'à lui répondre et n'est jamais montré au propriétaire signalé ; Turnstile, sur la seule page de signalement, fait traiter à Cloudflare l'adresse IP et des informations sur le navigateur du visiteur ; ils survivent à la suppression de leur cible et sont [effacés 30 jours après leur traitement](#signalements).",
    tests: [
      at(
        reports,
        'reporting a portfolio or a project > an accepted report > keeps a copy of the reported portfolio',
      ),
      at(
        reports,
        'reporting a portfolio or a project > an accepted report > keeps a copy of the reported project',
      ),
      at(
        reports,
        'reporting a portfolio or a project > an accepted report > is erased with its e-mail address 30 days after it is handled',
      ),
      at(
        admin,
        'administration > reports > hides the reporter e-mail from the administrator who is reported',
      ),
      at(
        admin,
        'administration > reports > keeps the reports of a deleted project and account',
      ),
      at(
        sitePolicy,
        'writePagePolicy > opens the portfolios to no challenge provider',
      ),
    ],
  },
  {
    rule: 'Supprimer un compte efface ses autres lignes en cascade puis, une fois cette suppression validée en base, tous les fichiers S3 sous `portfolios/<id>/`.',
    tests: [
      at(
        account,
        'account export and deletion > deletion > erases the rows, the session, the pages and the files',
      ),
      at(
        deletion,
        'AccountDeletionService > deletes the rows, then the files of that portfolio only',
      ),
      at(
        deletion,
        'AccountDeletionService > deletes no file when the account is not deleted',
      ),
    ],
  },
  {
    rule: "Si le stockage est en panne, le compte est supprimé quand même et l'échec est journalisé sans donnée personnelle ; les fichiers restants, qu'aucune ligne ne désigne plus, sont effacés par le [nettoyage périodique](#fichiers-jouables).",
    tests: [
      at(
        account,
        'account export and deletion > deletion > deletes the account even when %s fails',
      ),
      at(
        deletion,
        'AccountDeletionService > succeeds when %s fails, logs the reason only and alerts',
      ),
      at(
        cleanup,
        'StorageCleanupService > deletes old orphans and nothing else, twice over',
      ),
    ],
  },
  {
    rule: "Les images d'un portfolio sont servies avec `Cache-Control: no-cache` : le navigateur les revalide à chaque affichage.",
    tests: [
      at(
        headers,
        'security headers > %s > answers %s with exactly its headers',
      ),
      at(
        projectImages,
        'project images > shows a new image at once, on the page and the share image',
      ),
    ],
  },
  {
    rule: 'Le SVG ne contient aucun `<text>` : le texte est transformé en tracés avec les polices de la plateforme',
    tests: [
      at(
        shareSvg,
        'writeShareImageSvg > never lets a text of the user into the markup',
      ),
    ],
  },
  {
    rule: "Aucune saisie n'entre dans le balisage et aucune ressource externe n'est chargée.",
    tests: [
      at(
        hostile,
        'hostile content > draws the share images of %s without any markup of the content',
      ),
      at(
        shareImages,
        'share images > draws hostile content as text and loads nothing it names',
      ),
    ],
  },
  {
    rule: 'Brouillon, portfolio suspendu, pseudo inconnu, projet masqué ou inconnu, page `projects` masquée : la même 404, comme pour les pages.',
    tests: [
      at(
        shareImages,
        'share images > answers the same 404 for every image it does not show',
      ),
    ],
  },
  {
    rule: "Ne comptent pas : les robots d'aperçu de lien, l'aperçu privé, un brouillon, un portfolio suspendu, la 404 et l'accueil du produit.",
    tests: [
      at(
        views,
        'views of a portfolio > counts nothing when pages are only loaded',
      ),
      at(
        views,
        'views of a portfolio > leaves the home page, the 404 and a private preview without the script',
      ),
      at(
        views,
        'views of a portfolio > answers the same and counts nothing when there is nothing to count',
      ),
      at(
        suspension,
        'a suspended portfolio > counts no view of the suspended portfolio',
      ),
    ],
  },
  {
    rule: "401 sans session, 404 sans portfolio. Aucun identifiant n'est accepté",
    tests: [
      at(
        views,
        'views of a portfolio > on the dashboard > requires a session and a portfolio',
      ),
      at(
        views,
        'views of a portfolio > on the dashboard > totals the last 30 days of the own portfolio only',
      ),
    ],
  },
  {
    rule: "la CSP des portfolios ne s'ouvre pas à Turnstile",
    tests: [
      at(
        sitePolicy,
        'writePagePolicy > opens the portfolios to no challenge provider',
      ),
    ],
  },
  {
    rule: "La limite de débit, la validation puis la vérification du jeton précèdent l'écriture : la cible n'est lue qu'ensuite.",
    tests: [
      at(
        reportsService,
        'ReportsService > submission > records nothing when the challenge is refused',
      ),
      at(
        reportsService,
        'ReportsService > submission > refuses the address %j before the challenge',
      ),
    ],
  },
  {
    rule: "même réponse 204, et rien n'est enregistré",
    tests: [
      at(
        reports,
        'reporting a portfolio or a project > answers an unknown or hidden target like an accepted report',
      ),
    ],
  },
  {
    rule: "Rien d'autre : ni brouillon, ni portfolio suspendu, ni page ou projet masqué, ni achievements, ni aperçu",
    tests: [
      at(indexing, 'indexing > sitemap > leaves out a %s portfolio'),
      at(
        indexing,
        'indexing > sitemap > leaves out hidden pages and hidden projects',
      ),
      at(
        suspension,
        'a suspended portfolio > leaves the sitemap within the hour, another portfolio staying listed',
      ),
    ],
  },
  {
    rule: "`X-Robots-Tag: noindex, nofollow` est sur toutes les réponses de l'origine de l'application",
    tests: [
      at(indexing, 'indexing > X-Robots-Tag > is on %s of the application'),
      at(indexing, 'indexing > X-Robots-Tag > is on %s of a project'),
      at(indexing, 'indexing > X-Robots-Tag > is on %s outside production'),
      at(indexing, 'indexing > X-Robots-Tag > is not on %s in production'),
    ],
  },
  {
    rule: 'reconnu à son contenu : ni son nom ni le type annoncé ne comptent',
    tests: [
      at(
        avatar,
        'avatar > judges the content, not the name or the announced type',
      ),
    ],
  },
  {
    rule: 'Il pèse 10 Mio au plus, limite appliquée pendant la réception, et fait 25 millions de pixels',
    tests: [
      at(
        avatar,
        'avatar > refuses a file too heavy, announced or while receiving it',
      ),
      at(avatar, 'avatar > refuses too many pixels, however small the file'),
    ],
  },
  {
    rule: "Aucune métadonnée n'est conservée (position GPS comprise).",
    tests: [
      at(
        imageEncoder,
        'ImageEncoderService > keeps no metadata of a %s, position included',
      ),
    ],
  },
  {
    rule: "L'adresse publique ne répond que pour un portfolio publié, sinon 404.",
    tests: [
      at(avatar, 'avatar > shows the avatar of a draft to its owner only'),
    ],
  },
  {
    rule: 'mêmes formats reconnus au contenu, mêmes limites de poids, de pixels et de temps, mêmes refus, SVG compris',
    tests: [
      at(
        projectImages,
        'project images > judges the content and refuses what is not a readable image',
      ),
      at(
        projectImages,
        'project images > refuses a file too heavy or of too many pixels',
      ),
      at(
        projectImages,
        'project images > keeps no metadata, position included',
      ),
    ],
  },
  {
    rule: "L'adresse publique ne répond que pour un projet publié d'un portfolio publié.",
    tests: [
      at(
        projectImages,
        'project images > keeps the image of a draft or hidden project for its owner',
      ),
    ],
  },
  {
    rule: "privé, supprimé, bloqué ou d'un autre propriétaire, sans distinction",
    tests: [
      at(
        imports,
        'importing repositories from GitHub > refuses what is private, deleted, blocked or someone else’s',
      ),
    ],
  },
  {
    rule: "échappés à l'affichage comme les autres",
    tests: [
      at(
        imports,
        'importing repositories from GitHub > shows the HTML of GitHub as text on the public page',
      ),
    ],
  },
  {
    rule: "L'adresse de démo du dépôt devient `demoUrl` seulement si elle respecte la règle des adresses",
    tests: [
      at(
        imports,
        'importing repositories from GitHub > takes no demo address from %j',
      ),
    ],
  },
  {
    rule: 'Seul un dépôt public dont le compte GitHub lié est propriétaire est accepté, relu auprès de GitHub à chaque requête',
    tests: [
      at(
        bundles,
        'playable project uploads > from a GitHub repository > refuses what is not a public repository of the account',
      ),
    ],
  },
  {
    rule: "l'adresse est construite par le serveur, sans identifiants et sans suivre de redirection",
    tests: [
      at(
        repositories,
        'GithubRepositoriesClient > site folders and archive > downloads from an address of its own, without credentials',
      ),
    ],
  },
  {
    rule: "Les deux routes exigent une session, sinon 401, et portent toujours sur le compte de la session : aucune n'accepte d'identifiant.",
    tests: [
      at(account, 'account export and deletion > requires a session on %s %s'),
      at(
        account,
        'account export and deletion > export > holds no storage key and nothing of another account',
      ),
    ],
  },
  {
    rule: "L'archive ne contient ni clé de stockage, ni identifiant numérique interne.",
    tests: [
      at(
        account,
        'account export and deletion > export > holds no storage key and nothing of another account',
      ),
      at(
        exportMapper,
        'toAccountExport > leaves out storage keys, numeric ids and the session version',
      ),
    ],
  },
  {
    rule: "`confirmation` est le pseudo exact, ou l'e-mail du compte s'il n'a pas de portfolio, casse comprise.",
    tests: [
      at(
        account,
        'account export and deletion > deletion > refuses anything but the exact username',
      ),
      at(
        account,
        'account export and deletion > deletion > takes the exact e-mail of an account without a portfolio',
      ),
    ],
  },
  {
    rule: "Comme toute écriture, la route exige l'en-tête `Origin` (403).",
    tests: [
      at(
        account,
        'account export and deletion > deletion > refuses the Origin %s',
      ),
    ],
  },
  {
    rule: "relu en base à chaque requête : un rôle donné ou retiré s'applique à la requête suivante",
    tests: [
      at(
        admin,
        'administration > access > reads the role again at every request',
      ),
    ],
  },
  {
    rule: "chacune répond 404 avec le même statut et le même corps qu'une route inconnue de `/api`",
    tests: [
      at(
        admin,
        'administration > access > answers as an unknown route without a session or the role',
      ),
    ],
  },
  {
    rule: "Une écriture sans en-tête `Origin` valide reçoit d'abord le 403 commun à toute l'API",
    tests: [
      at(
        admin,
        'administration > access > refuses a write without the origin of the application first',
      ),
    ],
  },
  {
    rule: 'Il est nommé par une commande sur le serveur, jamais par une route',
    tests: [
      at(
        admin,
        'administration > grant command > names an existing account an administrator, once',
      ),
      at(
        writes,
        'write routes > coverage > covers every write route of the running application',
      ),
    ],
  },
  {
    rule: "Champ absent quand le signalement vise le portfolio de l'administrateur connecté",
    tests: [
      at(
        admin,
        'administration > reports > hides the reporter e-mail from the administrator who is reported',
      ),
    ],
  },
  {
    rule: "Un signalement classé est effacé, avec l'e-mail du signaleur, 30 jours après son traitement",
    tests: [
      at(
        admin,
        'administration > reports > purges what was resolved more than 30 days ago, and nothing else',
      ),
    ],
  },
  {
    rule: 'Dès la requête suivante, les pages, les images (images de partage comprises), les aperçus et les projets jouables du portfolio répondent 404',
    tests: [
      at(
        suspension,
        'a suspended portfolio > answers every page, image, preview and project file as an unknown address, revealing nothing',
      ),
      at(
        admin,
        'administration > suspension > cuts pages, images, previews and projects at the next request',
      ),
    ],
  },
  {
    rule: 'Un administrateur ne peut pas suspendre son propre portfolio',
    tests: [
      at(
        admin,
        'administration > suspension > refuses the portfolio of the administrator',
      ),
    ],
  },
  {
    rule: "il ne peut ni publier ni créer d'aperçu",
    tests: [
      at(
        suspension,
        'a suspended portfolio > lets its owner neither publish, unpublish nor preview it',
      ),
    ],
  },
  {
    rule: 'Le portfolio repasse en brouillon, sans motif',
    tests: [
      at(
        suspension,
        'a suspended portfolio > comes back as a draft once lifted, still offline and without its old previews',
      ),
    ],
  },
  {
    rule: 'le motif (celui qui est levé, pour une levée), sans e-mail',
    tests: [
      at(
        admin,
        'administration > suspension > journals the administrator, the date and the reason, without e-mail',
      ),
    ],
  },
  {
    rule: "**Jamais de JavaScript**, de gestionnaire `onclick`, d'attribut `style`, ni de ressource externe.",
    tests: [
      at(templates, 'template %s > contains no %s'),
      at(templates, 'template %s > only loads its own files from its styles'),
      at(templates, 'template %s > only has inert images'),
      at(
        hostileChrome,
        'hostile content in Chrome > executes nothing in Chrome on any page of $template, $policy the policy',
      ),
    ],
  },
  {
    rule: "Le schéma n'accepte que des couleurs `#rrggbb` en minuscules et des valeurs prises dans des listes fermées : aucun réglage ne peut sortir de ce bloc de variables.",
    tests: [
      at(hostile, 'hostile content > refuses an appearance with a hostile %s'),
      at(
        appearance,
        'appearance and publication > settings > refuses a hostile document',
      ),
    ],
  },
  {
    rule: "Avec `BUGSINK_DSN`, le serveur envoie à Bugsink ses erreurs inattendues, avec la version du service : celles qui répondent 5xx, et les pannes qu'il absorbe à la connexion, au comptage d'une vue, au chargement du portfolio d'exemple de l'accueil ou de celui d'une page introuvable, à l'effacement des fichiers d'un compte supprimé, à la purge des signalements, à celle des propositions de CV, au nettoyage du stockage et pendant un export.",
    tests: [
      at(
        monitoring,
        'error tracking > an unexpected error > on an API route is sent without anything of the request',
      ),
      at(
        monitoring,
        'error tracking > an unexpected error > absorbed by the server is sent, database errors included',
      ),
      at(
        monitoring,
        'error tracking > an unexpected error > at sign-in is sent from the pattern of the callback',
      ),
      at(
        monitoring,
        'error tracking > an unexpected error > on the example of the home page is sent',
      ),
      at(
        monitoring,
        'error tracking > an unexpected error > on a missing page is sent when its portfolio cannot be read',
      ),
      at(
        'backend/src/account/services/account-deletion.service.spec.ts',
        'AccountDeletionService > succeeds when %s fails, logs the reason only and alerts',
      ),
      at(
        'backend/src/reports/services/report-purge.service.spec.ts',
        'ReportPurgeService > logs a failure without data and retries at the next run',
      ),
      at(
        'backend/src/cv-imports/services/cv-import-purge.service.spec.ts',
        'CvImportPurgeService > logs and tracks a failure without data, and retries at the next run',
      ),
      at(
        'backend/src/storage/cleanup/services/storage-cleanup.service.spec.ts',
        'StorageCleanupService > deletes nothing when query %s fails',
      ),
      at(
        'backend/src/account/services/account-export.service.spec.ts',
        'AccountExportService > breaks the download when a file %s',
      ),
    ],
  },
  {
    rule: "Une réponse 4xx et un refus volontaire du serveur, 503 compris, n'envoient rien.",
    tests: [
      at(
        monitoring,
        'error tracking > an expected answer > with the status %i sends nothing',
      ),
      at(
        monitoring,
        'error tracking > an expected answer > with the status 429 sends nothing',
      ),
      at(
        monitoring,
        'error tracking > an expected answer > with a deliberate 503 sends nothing',
      ),
      at(
        errorTracker,
        'ErrorTrackerService > ignores the deliberate answer %s',
      ),
    ],
  },
  {
    rule: "Un événement d'erreur ne contient que le type et le code de l'erreur, les lignes de la pile situées dans le dépôt ou dans Node, le modèle de la route (`GET /_site/:username`, jamais l'adresse demandée), l'environnement, la version et la date.",
    tests: [
      at(errorEvents, 'buildErrorEvent > has only the allowed fields'),
      at(
        errorEvents,
        'describeError > reads each kind of frame, oldest first, and drops the others',
      ),
      at(
        monitoring,
        'error tracking > an unexpected error > on a portfolio page is sent with the pattern of the address',
      ),
    ],
  },
  {
    rule: "Le message de l'erreur n'est jamais envoyé, ni l'adresse, les en-têtes, le corps, l'utilisateur ou le nom de la machine : ni cookie, ni jeton, ni e-mail, ni adresse IP, ni contenu saisi ne partent.",
    tests: [
      at(
        errorEvents,
        'buildErrorEvent > sends nothing that was typed or that identifies someone',
      ),
      at(
        monitoring,
        'error tracking > an unexpected error > on an API route is sent without anything of the request',
      ),
    ],
  },
  {
    rule: "Si le message a changé depuis la création de la pile, aucune de ses lignes n'est envoyée. La lecture de la pile s'arrête à la première ligne qui n'en décrit pas un appel, comme le message d'une erreur imbriquée.",
    tests: [
      at(
        errorEvents,
        'describeError > sends no frame when the message changed after creation',
      ),
      at(errorEvents, 'describeError > stops at the message of a nested error'),
    ],
  },
  {
    rule: "Par minute, 5 événements au plus partent pour une même erreur et 60 en tout, avec 10 envois d'erreurs en attente au plus ; le reste est abandonné.",
    tests: [
      at(
        errorTracker,
        'ErrorTrackerService > limits one repeated error, then starts over the next minute',
      ),
      at(
        errorTracker,
        'ErrorTrackerService > limits all errors of a minute, but no report',
      ),
      at(
        errorTracker,
        'ErrorTrackerService > drops errors while too many are still being sent',
      ),
    ],
  },
  {
    rule: "Aucune requête n'attend Bugsink : un envoi est abandonné après 5 secondes, et le journal signale une panne une seule fois, sans le DSN.",
    tests: [
      at(
        monitoring,
        'error tracking > when Bugsink is down > stores the report without waiting for it: %s',
      ),
      at(bugsinkClient, 'BugsinkClientService > gives up after the time limit'),
      at(
        bugsinkClient,
        'BugsinkClientService > warns once with %s until a success, without the DSN',
      ),
    ],
  },
  {
    rule: "Sans `BUGSINK_DSN`, le suivi est coupé. Avec une valeur mal formée, il l'est aussi, le journal nomme la variable sans sa valeur et l'application démarre.",
    tests: [
      at(
        monitoring,
        'error tracking > when it is off > starts and works with the DSN %j, and sends nothing',
      ),
      at(
        bugsinkClient,
        'BugsinkClientService > is off with a malformed DSN, without repeating it',
      ),
    ],
  },
  {
    rule: "Avec le suivi, une erreur qui arrête le serveur une fois démarré est écrite dans le journal et envoyée avant l'arrêt, sans compter dans les limites par minute ; l'arrêt n'attend pas plus de 2 secondes.",
    tests: [
      at(
        crashReporter,
        'installCrashReporter > prints and sends a crash, then exits once it is sent',
      ),
      at(
        errorTracker,
        'ErrorTrackerService > sends a crash whatever the limits and the kind of error',
      ),
      at(
        bugsinkClient,
        'BugsinkClientService > waits for the pending sends, but not for long',
      ),
    ],
  },
  {
    rule: "Le dashboard, les portfolios et les projets n'envoient rien depuis le navigateur : leurs CSP ne changent pas avec le suivi.",
    tests: [
      at(
        monitoring,
        'error tracking > leaves the content security policies unchanged',
      ),
    ],
  },
  {
    rule: "Rien n'est envoyé à Cloudflare sans session ni sans accord explicite (`consent` égal à `true`) : sans lui, le PDF n'est pas même lu.",
    tests: [
      at(
        cvImports,
        'CV imports > requires a session, and sends nothing without one',
      ),
      at(cvImports, 'CV imports > sends and records nothing with %s'),
      at(
        cvImportsService,
        'CvImportsService > sends nothing with a consent of %s',
      ),
      at(
        'backend/src/cv-imports/services/cv-extraction.service.spec.ts',
        'CvExtractionService > without an explicit consent > refuses %j, without reading the PDF',
      ),
    ],
  },
  {
    rule: "Les limites d'1 import par heure et par compte et de 100 par jour sont gardées en base et vérifiées à la réservation de l'appel, en une transaction, avant l'envoi : des requêtes simultanées n'en font pas passer davantage, et un redémarrage ne les efface pas.",
    tests: [
      at(
        cvImports,
        'CV imports > takes one import per hour, and says when to retry',
      ),
      at(
        cvImports,
        'CV imports > takes 100 calls a day, whatever was done the day before',
      ),
      at(
        cvImports,
        'CV imports > never goes over the calls of the day with accounts sending together',
      ),
      at(
        cvImports,
        'CV imports > sends one request for two imports of an account sent together',
      ),
      at(cvImports, 'CV imports > keeps the limit of the hour after a restart'),
    ],
  },
  {
    rule: "Le texte d'un CV est l'écrit d'un inconnu : le serveur fait un seul appel à Cloudflare Workers AI, sans outil et sans secret dans la conversation, sans nouvel essai, avec ce texte, débarrassé de ses caractères invisibles et de contrôle (une tabulation devient une espace, les retours à la ligne sont gardés), entre deux marques tirées au hasard à chaque appel.",
    tests: [
      at(
        workersAi,
        'WorkersAiService > sends one request with thinking off, a token limit and a time limit',
      ),
      at(
        workersAi,
        'WorkersAiService > consumes nothing when Cloudflare answers %d, without asking again',
      ),
      at(
        cvPrompt,
        'toMessages > sends the hardened prompt, then the CV between two marks',
      ),
      at(cvPrompt, 'toMessages > draws a new mark at every call'),
      at(
        cvPrompt,
        'toMessages > removes invisible and control characters, keeping line breaks',
      ),
      at(
        cvPrompt,
        'toMessages > turns blank characters into spaces and every return into a line break',
      ),
      at(cvPrompt, 'toMessages > cannot have its mark closed by the CV'),
    ],
  },
  {
    rule: 'La réflexion du modèle est désactivée et la réponse est bornée : 8 000 jetons, 120 secondes, 8 Mio reçus, 64 Ki caractères par ligne et 100 000 caractères de texte.',
    tests: [
      at(
        workersAi,
        'WorkersAiService > sends one request with thinking off, a token limit and a time limit',
      ),
      at(
        workersAi,
        'WorkersAiService > gives up after the time limit on a %s service',
      ),
      at(workersAi, 'WorkersAiService > stops reading %s and cancels it'),
      at(workersAi, 'WorkersAiService > refuses a whole line over the limit'),
      at(
        workersAi,
        'WorkersAiService > accepts an answer at the limit and refuses one character more',
      ),
    ],
  },
  {
    rule: "Au-delà d'une borne de réception, la lecture s'arrête et la connexion est coupée.",
    tests: [
      at(workersAi, 'WorkersAiService > stops reading %s and cancels it'),
    ],
  },
  {
    rule: "La réponse est une entrée non fiable : seuls les champs connus sont lus, avec les limites de l'API du portfolio, sans nom affiché ni e-mail de contact, et les textes restent du texte simple.",
    tests: [
      at(cvProposal, 'readProposal > reads %j as an empty proposal'),
      at(
        cvProposal,
        'readProposal > drops a value over the limit of the API instead of cutting it',
      ),
      at(
        cvAnalysis,
        'CvAnalysisService > gives a proposal the API accepts for $name, marked for review',
      ),
      at(
        cvAnalysis,
        'CvAnalysisService > against a trapped CV and a model that obeys it > ignores the name a fake system message asks for',
      ),
      at(
        cvAnalysis,
        'CvAnalysisService > against a trapped CV and a model that obeys it > drops every added field',
      ),
      at(
        cvAnalysis,
        'CvAnalysisService > against a trapped CV and a model that obeys it > keeps vandalism and HTML as plain text in their own field',
      ),
    ],
  },
  {
    rule: "Un lien proposé est toujours l'un de ceux que le serveur a trouvés dans le CV, tel qu'il l'a lu, en `https` ; tout autre lien est rejeté.",
    tests: [
      at(cvSource, 'CvSource > proposes %j as the server read it'),
      at(cvSource, 'CvSource > never proposes %j'),
      at(
        cvAnalysis,
        'CvAnalysisService > against a trapped CV and a model that obeys it > rejects a link that is not in the CV, even one imitating it',
      ),
    ],
  },
  {
    rule: "Un lien écrit dans le CV par un tiers est donc proposé : c'est l'étudiant qui décide.",
    tests: [
      at(
        cvAnalysis,
        'CvAnalysisService > against a trapped CV and a model that obeys it > keeps a link written in the CV, for the student to decide',
      ),
    ],
  },
  {
    rule: 'Ni le texte du CV, ni la réponse, ni le jeton ne sont journalisés : un échec écrit une seule ligne, avec une raison fixe.',
    tests: [
      at(
        workersAi,
        'WorkersAiService > consumes nothing when Cloudflare answers %d, without asking again',
      ),
      at(
        workersAi,
        'WorkersAiService > estimates what was sent after a network failure, without its message',
      ),
      at(
        workersAi,
        'WorkersAiService > gives up after the time limit on a %s service',
      ),
      at(workersAi, 'WorkersAiService > refuses %s'),
      at(
        cvAnalysis,
        'CvAnalysisService > refuses the answer %j and keeps its cost',
      ),
    ],
  },
  {
    rule: "[Appliquer un import](#appliquer-une-proposition) et revenir en arrière exigent la session du propriétaire et ne portent que sur son compte : le navigateur n'envoie que des choix, des lieux d'étape et des adresses de démo, le reste venant de la proposition gardée par le serveur, et chacun s'écrit en une seule transaction, qu'un refus ou une panne ne laisse jamais à moitié faite.",
    tests: [
      at(
        cvVersions,
        'CV import: apply and restore > requires a session and a portfolio on the three routes',
      ),
      at(
        cvVersions,
        'CV import: apply and restore > never shows nor restores the version of another account',
      ),
      at(
        cvVersions,
        'CV import: apply and restore > refuses %s and changes nothing',
      ),
      at(
        cvVersions,
        'CV import: apply and restore > writes everything in one transaction: a failed last write leaves nothing',
      ),
      at(
        cvVersions,
        'CV import: apply and restore > restores in one transaction: a failed last write leaves nothing',
      ),
    ],
  },
  {
    rule: "La [proposition en attente](#import-de-cv) n'est rendue qu'à la session de son compte.",
    tests: [
      at(
        cvImports,
        'CV imports > returns the pending proposal to its account only, without a new call',
      ),
    ],
  },
  {
    rule: "Le contenu d'un portfolio est l'écrit d'un inconnu : il est mis en page dans un thread séparé, sans variable d'environnement, une génération à la fois, avec une durée et une mémoire bornées.",
    tests: [
      at(
        cvGenerator,
        'CvGeneratorService > gives its thread no environment variable and a bounded heap',
      ),
      at(
        cvGenerator,
        'CvGeneratorService > holds the most a portfolio accepts in %s on two pages, and says what it left out',
      ),
      at(
        cvGenerator,
        'CvGeneratorService > refuses a generation once enough are waiting, then accepts again',
      ),
      at(
        cvGenerator,
        'CvGeneratorService > stops a generation that takes too long, then generates the next',
      ),
    ],
  },
  {
    rule: 'Les textes sont écrits comme du texte dans le PDF, jamais interprétés ; les caractères invisibles et de contrôle en sont retirés.',
    tests: [
      at(
        cvGenerator,
        'CvGeneratorService > writes a hostile content as plain text, without its hidden characters nor its unsafe addresses',
      ),
    ],
  },
  {
    rule: 'Seules des adresses `https`, `mailto:` et `tel:` sont cliquables, plus la propre adresse du portfolio.',
    tests: [
      at(
        cvGenerator,
        'CvGeneratorService > writes a hostile content as plain text, without its hidden characters nor its unsafe addresses',
      ),
      at(
        cvGenerator,
        'CvGeneratorService > tags the document and keeps everything visible in one column',
      ),
    ],
  },
  {
    rule: "Ni le CV ni son contenu ne sont journalisés : un échec ne donne qu'une raison fixe.",
    tests: [
      at(
        cvGenerator,
        'CvGeneratorService > reports a failure of the generator without any content of the CV',
      ),
    ],
  },
  {
    rule: "Les réglages et le PDF exigent la session du propriétaire et ne portent que sur son compte : un autre compte n'y accède pas, et ses projets ne peuvent pas être choisis.",
    tests: [
      at(cvSettings, 'CV settings and PDF > requires a session on %s %s'),
      at(
        cvSettings,
        'CV settings and PDF > gives each account its own settings and CV, never a project of another',
      ),
    ],
  },
  {
    rule: "Un projet masqué ou supprimé n'apparaît jamais dans le CV, même choisi auparavant.",
    tests: [
      at(
        cvSettings,
        'CV settings and PDF > leaves out a chosen project once it is hidden or deleted',
      ),
      at(
        cvSettingsService,
        'CvSettingsService > skips what is no longer published among %j, without another choice',
      ),
    ],
  },
  {
    rule: "Le téléphone des réglages n'apparaît que dans le PDF, sur l'écran de son propriétaire et dans son export : jamais sur le portfolio ni sur l'aperçu privé, jamais dans les journaux ni chez Bugsink.",
    tests: [
      at(
        cvSettings,
        'CV settings and PDF > keeps the phone off the portfolio, the previews and the rest of the API',
      ),
      at(
        cvSettings,
        'CV settings and PDF > keeps the phone out of the answer, the logs and Bugsink when a generation fails',
      ),
    ],
  },
  {
    rule: 'Le PDF est fabriqué à la demande, jamais stocké, et servi avec `Cache-Control: no-store` et `nosniff`.',
    tests: [
      at(
        cvSettings,
        'CV settings and PDF > sends a PDF made on request, named and never stored',
      ),
    ],
  },
  {
    rule: 'Les générations de CV sont limitées par compte.',
    tests: [at(rateLimits, 'rate limits > limits %s to %i per account')],
  },
];

export const NOT_TESTED: Exemption[] = [
  {
    text: 'Les compteurs sont perdus au redémarrage et propres à un processus serveur.',
    reason: 'documented limit of counters kept in memory',
  },
  {
    text: "Le produit héberge du contenu et du code d'inconnus.",
    reason: 'context of the section, no rule',
  },
  {
    text: 'Ces règles ne sont pas négociables.',
    reason: 'context of the section, no rule',
  },
  {
    text: 'Limite connue : pas de rotation du jeton de rafraîchissement ni de détection de réutilisation.',
    reason: 'documented limit: there is no rotation to check',
  },
  {
    text: "Un projet est le code d'un inconnu.",
    reason: 'context of the isolation rules, no rule',
  },
  {
    text: "Les navigateurs n'envoient les en-têtes `Sec-Fetch-*` qu'aux adresses `https` et à `localhost` : une instance servie en `http` sur un autre nom n'a pas cette protection.",
    reason: 'limit of the browsers, outside the server',
  },
  {
    text: '**Limites connues des projets jouables** (les quatre premières sont mesurées dans Chrome)',
    reason: 'heading of the list of known limits',
  },
  {
    text: "Dans un navigateur qui n'applique pas `Connection-Allowlist` (Firefox et Safari n'ont pas été testés), un projet peut révéler l'adresse IP du joueur à un serveur extérieur.",
    reason: 'documented limit of browsers without the header',
  },
  {
    text: "Aucune requête n'est envoyée mais, comme WebRTC, c'est une sortie possible pour ce que le joueur tape dans le projet, par le nom d'hôte choisi.",
    reason: 'documented limit: a way out the platform cannot close',
  },
  {
    text: "`document.execCommand('copy')` après un clic du joueur écrit dans le presse-papiers.",
    reason: 'documented limit: what a browser still allows',
  },
  {
    text: 'Une sauvegarde écrite seulement quand la page du projet se ferme (`pagehide`) est perdue ; écrite pendant le jeu, elle est gardée.',
    reason: 'documented limit of the saves, no protection',
  },
  {
    text: "Un projet peut afficher un contenu trompeur ou utiliser beaucoup de processeur : c'est le rôle du signalement et de la suspension.",
    reason:
      'explanation: covered by reports and suspension, no rule of its own',
  },
  {
    text: "Le script de sauvegarde n'est inséré que dans le HTML : dans un SVG ou un XML ouvert comme page, `localStorage` lève une erreur.",
    reason: 'documented limit of the saves, no protection',
  },
  {
    text: "Les sauvegardes de tous les projets partagent le quota du domaine des portfolios : des projets qui le remplissent peuvent empêcher les autres d'enregistrer.",
    reason: 'documented limit of the saves, no protection',
  },
  {
    text: "Deux onglets sur le même projet : la dernière écriture l'emporte.",
    reason: 'documented limit of the saves, no protection',
  },
  {
    text: 'Voir `services/projectArchive.js` de `dynamic-portfolio`.',
    reason: 'pointer to the code this comes from',
  },
  {
    text: "Rien n'est exécuté.",
    reason:
      'absence of a feature: no code runs an uploaded file, so there is no protection to remove',
  },
  {
    text: 'Bugsink garde 10 000 événements au plus.',
    reason: 'setting of the Bugsink service in docker-compose.bugsink.yml',
  },
];
