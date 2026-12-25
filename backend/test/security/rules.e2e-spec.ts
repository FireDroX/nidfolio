import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { NOT_TESTED, RULES } from './rules.js';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const SPEC = readFileSync(path.join(ROOT, 'docs/spec.md'), 'utf8');
const CONFIGS: Record<string, string[]> = {
  backend: ['vitest.config.ts', 'vitest.config.e2e.ts'],
  frontend: ['vitest.config.ts'],
  templates: [],
};
const DEFAULT_INCLUDE = '**/*.{test,spec}.{js,ts,tsx}';
const SCREEN_BULLET =
  /^- (Dashboard|Page |Sans session, une page du dashboard|Sur un 401, le dashboard|À chaque changement de page)/;
const DISABLING = ['skip', 'skipIf', 'runIf', 'todo'];

interface Unit {
  start: number;
  text: string;
  screen: boolean;
}

function securityUnits(): Unit[] {
  const start = SPEC.indexOf('\n## Sécurité\n') + 1;
  const section = SPEC.slice(start, SPEC.indexOf('\n## ', start));
  const units: Unit[] = [];
  let offset = start;
  let fence: number | null = null;
  let screen = false;
  const add = (from: number, text: string) =>
    units.push({ start: from, text, screen });
  for (const line of section.split('\n')) {
    const at = offset;
    offset += line.length + 1;
    if (/^\s*```/.test(line)) {
      if (fence === null) {
        fence = offset;
      } else {
        add(fence, SPEC.slice(fence, at - 1));
        fence = null;
      }
      continue;
    }
    if (fence !== null || /^(\s*|## .*|\*\*[^*]+\*\*)$/.test(line)) {
      continue;
    }
    screen = SCREEN_BULLET.test(line) || (screen && /^\s+- /.test(line));
    const text = line.replace(/^\s*- /, '');
    const sentences = screen
      ? [text]
      : text.split(/(?<=\.)\s+(?=[\p{Lu}`*[«])/u);
    for (const sentence of sentences) {
      add(at + line.indexOf(sentence), sentence);
    }
  }
  return units;
}

function occurrences(fragment: string): number {
  return SPEC.split(fragment).length - 1;
}

function uncovered(fragments: string[]): string[] {
  const covered = new Array<boolean>(SPEC.length).fill(false);
  for (const fragment of fragments) {
    const from = SPEC.indexOf(fragment);
    if (from >= 0) {
      covered.fill(true, from, from + fragment.length);
    }
  }
  return securityUnits()
    .filter(({ start, text, screen }) => {
      const marks = covered.slice(start, start + text.length);
      return screen
        ? !marks.includes(true)
        : marks.some((mark, index) => !mark && !/\s/.test(text[index]));
    })
    .map(({ text }) => text);
}

function parse(file: string): ts.SourceFile {
  return ts.createSourceFile(
    file,
    readFileSync(path.join(ROOT, file), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
}

function chain(node: ts.Expression): string[] {
  if (ts.isIdentifier(node)) {
    return [node.text];
  }
  if (ts.isPropertyAccessExpression(node)) {
    return [...chain(node.expression), node.name.text];
  }
  return ts.isCallExpression(node) ? chain(node.expression) : [];
}

function enabledTests(file: string): Set<string> {
  const tests = new Set<string>();
  const visit = (node: ts.Node, suites: string[]): void => {
    if (ts.isCallExpression(node)) {
      const [kind, ...modifiers] = chain(node.expression);
      const title = node.arguments.at(0);
      if (
        ['describe', 'it', 'test'].includes(kind) &&
        title &&
        ts.isStringLiteralLike(title)
      ) {
        if (modifiers.some((modifier) => DISABLING.includes(modifier))) {
          return;
        }
        const names = [...suites, title.text];
        if (kind !== 'describe') {
          tests.add(names.join(' > '));
          return;
        }
        node.arguments.forEach((argument) => visit(argument, names));
        return;
      }
    }
    ts.forEachChild(node, (child) => visit(child, suites));
  };
  visit(parse(file), []);
  return tests;
}

function includes(workspace: string): string[] {
  const patterns: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isPropertyAssignment(node) &&
      node.name.getText() === 'include' &&
      ts.isArrayLiteralExpression(node.initializer)
    ) {
      patterns.push(
        ...node.initializer.elements
          .filter(ts.isStringLiteralLike)
          .map(({ text }) => text),
      );
    }
    ts.forEachChild(node, visit);
  };
  for (const config of CONFIGS[workspace]) {
    visit(parse(`${workspace}/${config}`));
  }
  return CONFIGS[workspace].length > 0 ? patterns : [DEFAULT_INCLUDE];
}

describe('security rules of docs/spec.md', () => {
  const references = RULES.flatMap(({ tests }) => tests);
  const files = [...new Set(references.map(({ file }) => file))];
  const fragments = [
    ...RULES.map(({ rule }) => rule),
    ...NOT_TESTED.map(({ text }) => text),
  ];

  it('quotes fragments found exactly once in the specification', () => {
    expect(fragments.filter((fragment) => occurrences(fragment) !== 1)).toEqual(
      [],
    );
  });

  it('gives every sentence of the security section a test or a reason', () => {
    expect(securityUnits().length).toBeGreaterThan(100);
    expect(uncovered(fragments)).toEqual([]);
  });

  it('gives every rule at least one test', () => {
    expect(RULES.filter(({ tests }) => tests.length === 0)).toEqual([]);
  });

  it('refers to test files that a package runs', () => {
    const ignored = files.filter((file) => {
      const [workspace, ...rest] = file.split('/');
      return (
        !existsSync(path.join(ROOT, file)) ||
        !includes(workspace).some((pattern) =>
          path.matchesGlob(rest.join('/'), pattern),
        )
      );
    });
    expect(ignored).toEqual([]);
  });

  it('refers to tests that exist and are not skipped', () => {
    const enabled = new Map(files.map((file) => [file, enabledTests(file)]));
    expect(
      references.filter(({ file, name }) => !enabled.get(file)!.has(name)),
    ).toEqual([]);
  });
});
