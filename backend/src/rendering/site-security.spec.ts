import { writePagePolicy } from './site-security.js';

describe('writePagePolicy', () => {
  it('follows the specification', () => {
    expect(
      writePagePolicy({
        appOrigin: 'https://app.example.org',
        nonce: 'abc',
        frameOrigin: 'https://id.example.net',
      }),
    ).toBe(
      "default-src 'none'; script-src 'self'; style-src 'self' 'nonce-abc'; img-src 'self'; font-src 'self'; connect-src 'self'; frame-src https://id.example.net; form-action 'none'; base-uri 'none'; frame-ancestors https://app.example.org",
    );
  });

  it('allows no frame and no inline style by default', () => {
    const policy = writePagePolicy({ appOrigin: 'https://app.example.org' });
    expect(policy).toContain("frame-src 'none'");
    expect(policy).toContain("style-src 'self';");
  });

  it('opens the portfolios to no challenge provider', () => {
    const policy = writePagePolicy({
      appOrigin: 'https://app.example.org',
      nonce: 'abc',
      frameOrigin: 'https://id.example.net',
    });
    expect(policy).not.toContain('cloudflare');
  });
});
