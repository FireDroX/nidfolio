import { Controller, Post, type Type, UseGuards } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants.js';
import { Reflector } from '@nestjs/core';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { requiresSession } from '../guards/rate-limit.guard.js';
import { SessionGuard } from '../guards/session.guard.js';
import {
  RATE_LIMITS,
  type RateLimitedUsage,
} from '../rate-limits/rate-limits.js';
import { PROJECTS_ROUTE, SITE_ROUTE } from '../variables.global.js';
import { RATE_LIMITED_USAGE, RateLimit } from './rate-limit.decorator.js';

const SOURCES = path.resolve(import.meta.dirname, '../..');

const reflector = new Reflector();

function limitedRoutes(controllers: Type[]) {
  return controllers.flatMap((controller) => {
    const prototype = controller.prototype as Record<string, () => void>;
    const outsideApi = [SITE_ROUTE, PROJECTS_ROUTE].includes(
      reflector.get<string>(PATH_METADATA, controller).split('/')[0],
    );
    return Object.getOwnPropertyNames(prototype)
      .filter(
        (name) =>
          name !== 'constructor' &&
          reflector.get(PATH_METADATA, prototype[name]) !== undefined,
      )
      .flatMap((name) => {
        const targets = [prototype[name], controller];
        const usage = reflector.getAllAndOverride<RateLimitedUsage | undefined>(
          RATE_LIMITED_USAGE,
          targets,
        );
        return usage
          ? {
              route: `${controller.name}.${name}`,
              usage,
              hasAccount: !outsideApi && requiresSession(reflector, targets),
            }
          : [];
      });
  });
}

const withoutAccount = (controllers: Type[]) =>
  limitedRoutes(controllers)
    .filter(
      ({ usage, hasAccount }) =>
        RATE_LIMITS[usage].by === 'account' && !hasAccount,
    )
    .map(({ route }) => route);

async function allControllers(): Promise<Type[]> {
  const files = readdirSync(SOURCES, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.controller.ts'))
    .map((file) => path.join(SOURCES, file));
  const modules = await Promise.all(
    files.map((file) => import(file) as Promise<Record<string, unknown>>),
  );
  return modules
    .flatMap((exported) => Object.values(exported))
    .filter(
      (value): value is Type =>
        typeof value === 'function' &&
        reflector.get(PATH_METADATA, value) !== undefined,
    );
}

describe('RateLimit', () => {
  it('limits by account only routes that have an account', async () => {
    const controllers = await allControllers();
    const used = new Set(limitedRoutes(controllers).map(({ usage }) => usage));

    expect([...used].sort()).toEqual(
      Object.keys(RATE_LIMITS)
        .filter((name) => !name.startsWith('api'))
        .sort(),
    );
    expect(withoutAccount(controllers)).toEqual([]);
  }, 30_000);

  it('finds a limit by account on a route without one', () => {
    @Controller('open')
    class OpenController {
      @Post()
      @RateLimit('preview')
      write() {}
    }

    @Controller(`${SITE_ROUTE}/x`)
    @UseGuards(SessionGuard)
    class SiteController {
      @Post()
      @RateLimit('preview')
      write() {}
    }

    expect(withoutAccount([OpenController, SiteController])).toEqual([
      'OpenController.write',
      'SiteController.write',
    ]);
  });
});
