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

function maskLiquid(source) {
  return source.replace(/\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}/g, (tag) =>
    tag.replaceAll(">", "_"),
  );
}

function reducedMotionBlocks(css) {
  return css
    .split(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{/)
    .slice(1)
    .map((rest) => {
      let depth = 1;
      let end = 0;
      while (depth > 0 && end < rest.length) {
        depth += { "{": 1, "}": -1 }[rest[end]] ?? 0;
        end += 1;
      }
      return rest.slice(0, end);
    });
}

function contrast(first, second) {
  const luminance = (color) =>
    [0.2126, 0.7152, 0.0722].reduce((total, weight, channel) => {
      const value =
        parseInt(color.slice(1 + channel * 2, 3 + channel * 2), 16) / 255;
      return (
        total +
        weight *
          (value <= 0.04045
            ? value / 12.92
            : ((value + 0.055) / 1.055) ** 2.4)
      );
    }, 0);
  const [light, dark] = [luminance(first), luminance(second)].sort(
    (a, b) => b - a,
  );
  return (light + 0.05) / (dark + 0.05);
}

function achievementClasses(source) {
  return new Set(source.match(/(?<![\w-])pl-(?:toast|card)[\w-]*/g));
}

const PLATFORM = path.resolve(ROOT, "../backend/platform");
const PLATFORM_CLASSES = achievementClasses(
  ["public", "partials"]
    .flatMap((folder) =>
      readdirSync(path.join(PLATFORM, folder), {
        recursive: true,
        withFileTypes: true,
      }),
    )
    .filter((entry) => /\.(?:js|css|liquid)$/.test(entry.name))
    .map((entry) =>
      readFileSync(path.join(entry.parentPath, entry.name), "utf8"),
    )
    .join("\n"),
);
const SPEC = readFileSync(path.resolve(ROOT, "../docs/spec.md"), "utf8");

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

  it("links to the product once, in the footer", () => {
    const tag = "{% render 'platform/product-link', product: product %}";
    const layout = readFileSync(path.join(ROOT, slug, "layout.liquid"), "utf8");
    expect(layout.split(tag)).toHaveLength(2);
    expect(layout.match(/<footer[\s\S]*<\/footer>/)[0]).toContain(tag);
  });

  it("gives every image a text, its size and a loading priority", () => {
    for (const [file, source] of readAll(slug, ".liquid")) {
      const images = maskLiquid(source).match(/<img\b[^>]*>/g) ?? [];
      expect(images, file).toHaveLength(source.split("<img").length - 1);
      for (const image of images) {
        for (const attribute of [/\salt="/, /\swidth="\d/, /\sheight="\d/]) {
          expect(image, file).toMatch(attribute);
        }
        expect(
          image.match(/\s(?:loading="lazy"|fetchpriority="high")/g),
          `${file}: ${image}`,
        ).toHaveLength(1);
      }
    }
  });

  it("has no broken selector and stops moving on request", () => {
    for (const [file, source] of readAll(slug, ".css")) {
      expect(source, file).not.toMatch(/(?:^|[{}])\s*,/);
      if (/(?:animation|transition)(?:-[a-z]+)?\s*:/.test(source)) {
        const everything = reducedMotionBlocks(source).filter((block) =>
          /(?:^|\})\s*\*\s*,[^{}]*\{[^}]*animation-duration[^}]*transition-duration/.test(
            block,
          ),
        );
        expect(everything, file).not.toHaveLength(0);
      }
    }
  });

  it("only styles documented elements of the achievements", () => {
    for (const [file, source] of readAll(slug, ".css")) {
      for (const [, name] of source.matchAll(
        /\.(pl-(?:toast|card)[\w-]*)/g,
      )) {
        expect(PLATFORM_CLASSES, `${file}: .${name}`).toContain(name);
        expect(SPEC, `${file}: .${name}`).toContain(`\`.${name}\``);
      }
    }
  });

  it("is readable with its default colours", () => {
    const { colors } = JSON.parse(
      readFileSync(path.join(ROOT, slug, "theme.json"), "utf8"),
    );
    for (const [scheme, { bg, surface, ink, muted, accent }] of Object.entries(
      colors,
    )) {
      for (const [name, text, background] of [
        ["ink on bg", ink, bg],
        ["ink on surface", ink, surface],
        ["muted on bg", muted, bg],
        ["muted on surface", muted, surface],
        ["accent on bg", accent, bg],
        ["accent on surface", accent, surface],
        ["bg on accent", bg, accent],
      ]) {
        expect(
          contrast(text, background),
          `${scheme}: ${name}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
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
