import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import type { Server } from 'node:https';
import type { AddressInfo, Server as TcpServer } from 'node:net';
import path from 'node:path';
import { type BrowserContext, chromium } from 'playwright-core';

type LaunchOptions = NonNullable<
  Parameters<typeof chromium.launchPersistentContext>[1]
>;

interface Launch extends LaunchOptions {
  resolverRules?: string;
}

export function createCertificate(
  folder: string,
  names: [string, ...string[]],
) {
  const key = path.join(folder, 'key.pem');
  const cert = path.join(folder, 'cert.pem');
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-keyout',
      key,
      '-out',
      cert,
      '-days',
      '1',
      '-subj',
      `/CN=${names[0]}`,
      '-addext',
      `subjectAltName=${names.map((name) => `DNS:${name}`).join(',')}`,
    ],
    { stdio: 'ignore' },
  );
  return { key: readFileSync(key), cert: readFileSync(cert) };
}

export function listen(server: Server | TcpServer): Promise<number> {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve((server.address() as AddressInfo).port);
    });
  });
}

export function close(server: Server | TcpServer | undefined): Promise<void> {
  return new Promise((resolve) => {
    if (!server?.listening) {
      resolve();
      return;
    }
    server.close(() => resolve());
    if ('closeAllConnections' in server) {
      server.closeAllConnections();
    }
  });
}

export async function launch(
  folder: string,
  {
    resolverRules = 'MAP *.test 127.0.0.1',
    args = [],
    ...options
  }: Launch = {},
): Promise<BrowserContext> {
  try {
    return await chromium.launchPersistentContext(
      await mkdtemp(path.join(folder, 'profile-')),
      {
        channel: 'chrome',
        headless: true,
        ignoreHTTPSErrors: true,
        ...options,
        args: [
          `--host-resolver-rules=${resolverRules}`,
          '--ignore-certificate-errors',
          '--no-proxy-server',
          ...args,
        ],
      },
    );
  } catch (cause) {
    throw new Error(
      'This suite needs Google Chrome installed on the machine (Playwright channel "chrome")',
      { cause },
    );
  }
}
