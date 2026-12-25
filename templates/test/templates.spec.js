import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");
const PAGES = ["layout", "home", "about", "projects", "project", "contact"];
const OPTIONAL_PAGES = ["achievements"];
const ALLOWED_FILES = /\.(liquid|css|json|svg|webp|avif|png|jpg|woff2|md)$/;

const slugs = readdirSync(ROOT, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .filter((name) => existsSync(path.join(ROOT, name, "theme.json")));

function listFiles(slug) {
  return readdirSync(path.join(ROOT, slug), {
    recursive: true,
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));
}

function readAll(slug, extension) {
  return listFiles(slug)
    .filter((file) => file.endsWith(extension))
    .map((file) => [path.relative(ROOT, file), readFileSync(file, "utf8")]);
}

it("finds the templates", () => {
  expect(slugs).not.toHaveLength(0);
});

describe.each(slugs)("template %s", (slug) => {
  it("has every page and only allowed files", () => {
    for (const page of PAGES) {
      expect(existsSync(path.join(ROOT, slug, `${page}.liquid`))).toBe(true);
    }
    expect(existsSync(path.join(ROOT, slug, "style.css"))).toBe(true);
    for (const file of listFiles(slug)) {
      expect(path.basename(file)).toMatch(ALLOWED_FILES);
    }
    for (const file of readdirSync(path.join(ROOT, slug))) {
      if (file.endsWith(".liquid")) {
        expect([...PAGES, ...OPTIONAL_PAGES]).toContain(
          path.basename(file, ".liquid"),
        );
      }
    }
  });

  it.runIf(existsSync(path.join(ROOT, slug, "achievements.liquid")))(
    "renders both platform components on its achievements page",
    () => {
      const source = readFileSync(
        path.join(ROOT, slug, "achievements.liquid"),
        "utf8",
      );
      for (const name of ["achievements-progress", "achievements-list"]) {
        expect(source).toContain(
          `{% render 'platform/${name}', achievements: achievements %}`,
        );
      }
    },
  );

  it("marks its copyright once for the platform", () => {
    const layout = readFileSync(path.join(ROOT, slug, "layout.liquid"), "utf8");
    expect(layout.match(/data-pl-copyright/g)).toHaveLength(1);
  });

  it("offers the platform report link once", () => {
    const layout = readFileSync(path.join(ROOT, slug, "layout.liquid"), "utf8");
    expect(
      layout.split("{% render 'platform/report-link', report: report %}"),
    ).toHaveLength(2);
  });

  it.each([
    ["a script", /<script/i],
    ["an event handler", /[\s"']on[a-z]+\s*=/i],
    ["a style attribute or element", /<style|\sstyle\s*=/i],
    ["the raw filter or tag", /\|\s*raw\b|{%-?\s*raw\b/],
    ["a javascript: address", /javascript:/i],
    ["an external address", /(?:https?:)?\/\/[a-z0-9]/i],
    ["an embedded page", /<(?:iframe|object|embed|base|meta|link)\b/i],
    ["a form", /<form\b/i],
    ["a comment", /<!--|{%-?\s*(?:comment|#)/],
  ])("contains no %s", (_name, pattern) => {
    for (const [file, source] of readAll(slug, ".liquid")) {
      expect(source, file).not.toMatch(pattern);
    }
  });

  it("only loads its own files from its styles", () => {
    for (const [file, source] of readAll(slug, ".css")) {
      expect(source, file).not.toMatch(/@import/i);
      for (const [, url] of source.matchAll(/url\(\s*["']?([^"')]+)/g)) {
        expect(url, file).toMatch(/^assets\/[\w./-]+$/);
        expect(existsSync(path.join(ROOT, slug, url)), url).toBe(true);
      }
    }
  });

  it("only has inert images", () => {
    for (const [file, source] of readAll(slug, ".svg")) {
      expect(source, file).not.toMatch(
        /<script|\son[a-z]+\s*=|href|foreignObject/i,
      );
    }
  });
});
