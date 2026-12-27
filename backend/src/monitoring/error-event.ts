import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Request } from 'express';
import { REPOSITORY_ROOT } from '../common/paths.js';

const MAX_FRAMES = 50;
const MAX_LINE_LENGTH = 2000;
const TYPE_NAME = /^[A-Za-z_$][\w$]{0,99}$/;
const ERROR_CODE = /^(?:[A-Z][A-Z0-9_]{1,63}|[A-Z][A-Za-z]{1,63})$/;
const FRAME_START = '    at ';
const CALL_FRAME = /^ {4}at (.*?) \((.+):(\d{1,9}):(\d{1,9})\)$/;
const BARE_FRAME = /^ {4}at (?:async )?(.+):(\d{1,9}):(\d{1,9})$/;
const FUNCTION_NAME = /^[\w$.<>[\] #]{1,200}$/;
const NODE_FILE = /^node:[\w./-]{1,200}$/;
const FILE_PATH = /^[\w@+./-]{1,300}$/;

export interface ErrorFrame {
  function?: string;
  filename: string;
  lineno: number;
  colno: number;
  in_app: boolean;
}

export interface ErrorDescription {
  type: string;
  code: string | null;
  frames: ErrorFrame[];
}

export interface EventContext {
  release: string;
  environment: string;
}

export interface BugsinkEvent {
  event_id: string;
  timestamp: string;
  platform: 'node';
  level: 'error' | 'warning';
  environment: string;
  release: string;
  fingerprint: string[];
  transaction?: string;
  exception?: {
    values: {
      type: string;
      value: string;
      stacktrace?: { frames: ErrorFrame[] };
    }[];
  };
  logentry?: { formatted: string };
  tags?: Record<string, string>;
}

function readCode(error: unknown): string | null {
  const { code } = (error ?? {}) as { code?: unknown };
  if (code === undefined && error instanceof AggregateError) {
    return readCode(error.errors[0]);
  }
  return typeof code === 'string' && ERROR_CODE.test(code) ? code : null;
}

function readTrace({ message, stack }: Error): string[] {
  const text: unknown = message || '';
  if (typeof stack !== 'string' || typeof text !== 'string') {
    return [];
  }
  const start = stack.indexOf(text);
  if (start < 0) {
    return [];
  }
  const [, ...lines] = stack.slice(start + text.length).split('\n');
  const end = lines.findIndex((line) => !line.startsWith(FRAME_START));
  return end < 0 ? lines : lines.slice(0, end);
}

function toFilename(location: string): string | null {
  if (location.startsWith('node:')) {
    return NODE_FILE.test(location) ? location : null;
  }
  const file = location.startsWith('file://')
    ? fileURLToPath(location)
    : location;
  if (!path.isAbsolute(file)) {
    return null;
  }
  const relative = path.relative(REPOSITORY_ROOT, file);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    return null;
  }
  const segments = relative.split(path.sep);
  const start = Math.max(0, segments.lastIndexOf('node_modules'));
  const filename = segments.slice(start).join('/');
  return FILE_PATH.test(filename) ? filename : null;
}

function toFrame(line: string): ErrorFrame | null {
  if (line.length > MAX_LINE_LENGTH) {
    return null;
  }
  const call = CALL_FRAME.exec(line);
  const match = call ?? BARE_FRAME.exec(line);
  if (!match) {
    return null;
  }
  const [location, lineno, colno] = match.slice(call ? 2 : 1);
  const filename = toFilename(location);
  if (filename === null) {
    return null;
  }
  const name = call?.[1].replace(/^async /, '');
  return {
    ...(name && FUNCTION_NAME.test(name) && { function: name }),
    filename,
    lineno: Number(lineno),
    colno: Number(colno),
    in_app:
      !filename.startsWith('node:') && !filename.startsWith('node_modules/'),
  };
}

export function describeError(error: unknown): ErrorDescription {
  if (!(error instanceof Error)) {
    return { type: typeof error, code: null, frames: [] };
  }
  const { name } = error;
  return {
    type: TYPE_NAME.test(name) ? name : 'Error',
    code: readCode(error),
    frames: readTrace(error)
      .flatMap((line) => toFrame(line) ?? [])
      .slice(0, MAX_FRAMES)
      .reverse(),
  };
}

function toEvent({ release, environment }: EventContext) {
  return {
    event_id: randomUUID().replaceAll('-', ''),
    timestamp: new Date().toISOString(),
    platform: 'node' as const,
    environment,
    release,
  };
}

export function buildErrorEvent({
  error,
  transaction,
  ...context
}: EventContext & { error: unknown; transaction: string }): BugsinkEvent {
  const { type, code, frames } = describeError(error);
  const culprit = frames.findLast((frame) => frame.in_app);
  return {
    ...toEvent(context),
    level: 'error',
    transaction,
    fingerprint: [
      type,
      code ?? '',
      transaction,
      culprit ? `${culprit.filename}:${culprit.function ?? ''}` : '',
    ],
    exception: {
      values: [
        {
          type,
          value: code ?? '',
          ...(frames.length > 0 && { stacktrace: { frames } }),
        },
      ],
    },
  };
}

export function buildReportEvent({
  id,
  reason,
  adminUrl,
  ...context
}: EventContext & {
  id: number;
  reason: string;
  adminUrl: string;
}): BugsinkEvent {
  return {
    ...toEvent(context),
    level: 'warning',
    logentry: { formatted: `Report #${id}: ${reason} - ${adminUrl}` },
    tags: { report: String(id), reason },
    fingerprint: ['report', String(id)],
  };
}

export function transactionOf({ method, route }: Request): string {
  const pattern: unknown = (route as { path?: unknown } | undefined)?.path;
  return `${method} ${typeof pattern === 'string' ? pattern : '(no route)'}`;
}
