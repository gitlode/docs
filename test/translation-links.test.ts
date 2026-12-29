import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";

import { translationSummary } from "../src/cli/translation-summary.ts";
import { safeDirectory } from "../src/publishing/pipeline.ts";
import { validateOutput } from "../src/publishing/validate-output.ts";
import type { OutputEdition } from "../src/publishing/validate-output.ts";

const scratch = safeDirectory(resolve("."), ".generated/tests");
const base = "/docs/development/";

function edition(id: string, mount: string): OutputEdition {
  function page(name: string, status: OutputEdition["pages"][number]["status"]) {
    const locale = status === "canonical" ? "en" : "ja";
    const sourcePath = `packages/gitlode/docs/${name}.md`;
    return {
      locale,
      route: `${locale}/${name}/`,
      status,
      sourcePath,
      sourceUrl: `https://github.com/gitlode/gitlode/blob/${"a".repeat(40)}/${sourcePath}`,
      translationPath:
        status === "current" || status === "source-changed"
          ? `translations/ja/${id}/${sourcePath}`
          : undefined,
    } as const;
  }
  return {
    edition: id,
    base: mount,
    pages: [
      page("profiling", "canonical"),
      page("profiling", "current"),
      page("contributing/build-test-release", "source-changed"),
      page("usage", "missing"),
    ],
  };
}

const next = edition("next", base);
const stable = edition("stable", "/docs/stable/");
const current = base + "ja/profiling/";
const changed = base + "ja/contributing/build-test-release/";
const missing = base + "ja/usage/";

function fixture(mount = "/") {
  const root = mkdtempSync(join(scratch, "translation-links-"));
  const editions = mount === "/" ? [stable, next] : [next];
  function write(path: string, content = "") {
    const file = join(root, path.slice(mount.length), "index.html");
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `<h1>Title</h1>${content}`);
    return file;
  }
  write(mount);
  for (const report of editions) for (const page of report.pages) write(report.base + page.route);
  return { write, validate: () => validateOutput(root, mount, [], { editions }) };
}

test("changed Japanese targets warn without rewriting links in both build layouts", () => {
  for (const mount of ["/", base]) {
    const { write, validate } = fixture(mount);
    const file = write(
      current,
      `<main><a href="${changed}?query=1#empirical-comparisons">Guide</a></main>`,
    );
    const original = readFileSync(file, "utf8");
    const [warning] = validate().translationLinkWarnings;
    assert.equal(warning.edition, "next");
    assert.equal(warning.fragment, "empirical-comparisons");
    assert.equal(warning.from.sourcePath, "packages/gitlode/docs/profiling.md");
    assert.equal(warning.from.status, "current");
    assert.equal(
      warning.to.translationPath,
      "translations/ja/next/packages/gitlode/docs/contributing/build-test-release.md",
    );
    assert.equal(warning.to.status, "source-changed");
    assert.equal(readFileSync(file, "utf8"), original);
    write(changed, '<h2 id="empirical-comparisons">Empirical comparisons</h2>');
    assert.deepEqual(validate().translationLinkWarnings, []);
  }
});

test("a changed translation can contain multiple obsolete references", () => {
  const { write, validate } = fixture();
  write(
    changed,
    `<main><a href="${current}#removed">Guide</a><a href="#%E4%BE%8B">Example</a></main>`,
  );
  const warnings = validate().translationLinkWarnings;
  assert.deepEqual(
    warnings.map((w) => w.fragment),
    ["removed", "例"],
  );
  assert.equal(warnings[0].from.status, "source-changed");
  assert.equal(warnings[0].to.status, "current");
});

test("fragment warnings stay within translated body links and one edition", () => {
  const english = base + "en/profiling/";
  for (const [from, to] of [
    [current, current],
    [english, changed],
    [missing, changed],
    [changed, english],
    [changed, stable.base + "ja/profiling/"],
  ]) {
    const { write, validate } = fixture();
    write(from, `<main><a href="${to}#unknown">Guide</a></main>`);
    assert.throws(validate, /Missing fragment/);
  }
});

test("warnings never suppress control, asset, missing file or safety errors", () => {
  const { write, validate } = fixture();
  const link = `<a href="${changed}#unknown">Guide</a>`;
  for (const html of [
    `<header>${link}</header>`,
    `<main><nav>${link}</nav></main>`,
    `<main><aside>${link}</aside></main>`,
    '<main><a class="header-anchor" href="#unknown">Permalink</a></main>',
    `<main><img src="${current}#unknown"></main>`,
  ]) {
    write(changed, html);
    assert.throws(validate, /Missing fragment/);
  }
  write(changed, `<main>${link}<a href="deleted/#unknown">Missing</a></main>`);
  assert.throws(validate, /Missing local target/);
  write(changed, `<main>${link}<a href="javascript:alert(1)">Unsafe</a></main>`);
  assert.throws(validate, /Unsafe URL/);
});

test("summaries count Japanese pages and link warnings separately for each edition", () => {
  const { write, validate } = fixture();
  const clean = translationSummary([next], validate().translationLinkWarnings);
  assert.equal(clean.details, "");
  assert.doesNotMatch(clean.markdown, /Translation link warnings/);
  assert.match(
    clean.text,
    /next +total 3 .*current 1 .*source-changed 1 .*missing 1 .*link warnings 0/,
  );

  write(current, `<main><a href="${changed}#empirical-comparisons">Guide</a></main>`);
  const docs = `https://github.com/gitlode/docs/blob/${"b".repeat(40)}`;
  const summary = translationSummary([stable, next], validate().translationLinkWarnings, docs);
  assert.ok(summary.markdown.includes("| stable | 3 | 1 | 1 | 1 | 0 |"));
  assert.ok(summary.markdown.includes("| next | 3 | 1 | 1 | 1 | 1 |"));
  assert.match(summary.details, /Warning \[next\] Missing fragment #empirical-comparisons/);
  assert.match(summary.details, /profiling\.md \(current\)/);
  assert.match(summary.details, /build-test-release\.md \(source-changed\)/);
  assert.ok(
    summary.markdown.includes(`${docs}/translations/ja/next/packages/gitlode/docs/profiling.md`),
  );
  assert.ok(summary.markdown.includes(next.pages[2].sourceUrl));
});

test("untrusted fragments cannot add log lines or break the summary table", () => {
  const { write, validate } = fixture();
  write(changed, `<main><a href="${missing}#例%0A%60%7C%3C">Example</a></main>`);
  const warnings = validate().translationLinkWarnings;
  const summary = translationSummary(
    [next],
    warnings,
    "https://github.com/gitlode/docs/blob/revision",
  );
  assert.equal(warnings[0].fragment, "例\n\`|<");
  assert.ok(summary.details.includes("#例%0A%60%7C%3C"));
  assert.ok(summary.markdown.includes("#例%0A%60%7C%3C"));
  assert.doesNotMatch(
    summary.markdown,
    /translations\/ja\/next\/packages\/gitlode\/docs\/usage\.md/,
  );
});
