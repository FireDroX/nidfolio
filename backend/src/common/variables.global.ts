export const KNOWN_DEFAULT_SECRETS: readonly string[] = [
  'changeme',
  'change-me',
  'minioadmin',
  'password',
  'password123',
  'secret',
  'admin',
  'root',
  'your-client-id',
  'your-client-secret',
  'your-jwt-access-secret',
  'your-jwt-refresh-secret',
  'ci-jwt-access-secret-not-for-production',
  'ci-jwt-refresh-secret-not-for-production',
];

export const TURNSTILE_TEST_KEY_PATTERN = /^[123]x0+[A-F]{2}$/;

export const CLOUDFLARE_AI_KEYS = [
  'CLOUDFLARE_ACCOUNT_ID',
  'CLOUDFLARE_AI_TOKEN',
  'CLOUDFLARE_AI_MODEL',
] as const;

export const CLOUDFLARE_ACCOUNT_ID_PATTERN = /^[a-f0-9]{32}$/i;

export const CLOUDFLARE_AI_MODEL_PATTERN =
  /^@(?:cf|hf)(?:\/(?!\.+(?:\/|$))[\w.-]+){2}$/;

export const RESERVED_USERNAMES: ReadonlySet<string> = new Set([
  'about',
  'account',
  'admin',
  'api',
  'app',
  'assets',
  'auth',
  'billing',
  'blog',
  'contact',
  'dashboard',
  'docs',
  'favicon',
  'help',
  'legal',
  'login',
  'logout',
  'mail',
  'mcp',
  'oauth',
  'pricing',
  'privacy',
  'projects',
  'public',
  'register',
  'report',
  'robots',
  'root',
  'security',
  'settings',
  'signup',
  'sitemap',
  'static',
  'status',
  'support',
  'system',
  'templates',
  'terms',
  'user',
  'users',
  'www',
]);

export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;

export const PUBLIC_ID_PATTERN = /^[a-z0-9]{16}$/;

export const PREVIEW_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const SLUG_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

export const CONTACT_EMAIL_PATTERN =
  /^[A-Za-z0-9._+-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z][A-Za-z0-9-]{0,61}[A-Za-z0-9]$/;

export const AVAILABILITY_DATE_PATTERN = /^20\d{2}-\d{2}-\d{2}$/;

export const PATH_DATE_PATTERN = /^(?:19|20)\d{2}-\d{2}-\d{2}$/;

export const ITEM_ID_PATTERN = /^[1-9]\d{0,9}$/;

export const SITE_ROUTE = '_site';

export const PROJECTS_ROUTE = '_projects';

export const PREVIEW_ROUTE = '_preview';

export const VIEWS_ROUTE = '_views';

export const EXAMPLE_ROUTE = '_example';

export const ROBOTS_POLICY = 'noindex, nofollow';
