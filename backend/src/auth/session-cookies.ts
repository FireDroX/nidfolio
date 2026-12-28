export interface SessionCookie {
  name: string;
  lifetimeSeconds: number;
}

export const ACCESS_TOKEN_COOKIE: SessionCookie = {
  name: 'accessToken',
  lifetimeSeconds: 15 * 60,
};

export const REFRESH_TOKEN_COOKIE: SessionCookie = {
  name: 'refreshToken',
  lifetimeSeconds: 7 * 24 * 60 * 60,
};

export const OAUTH_STATE_COOKIE: SessionCookie = {
  name: 'oauthState',
  lifetimeSeconds: 10 * 60,
};
