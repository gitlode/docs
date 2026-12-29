import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs, {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import type { PathLike } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

import { prepareContent } from "../src/publishing/content.ts";
import {
  git,
  loadNavigation,
  loadSources,
  readDocument,
  resolveCommit,
  safeDirectory,
  stage,
  validatePath,
  validatePublication,
  validateSources,
} from "../src/publishing/pipeline.ts";
import type { NavigationGroup, Sources } from "../src/publishing/pipeline.ts";
import { reviewSource } from "../src/publishing/source-review.ts";
import { transferTranslations } from "../src/publishing/translation-transfer.ts";
import { loadTranslation, serializeTranslation } from "../src/publishing/translations.ts";

const scratch = safeDirectory(resolve("."), ".generated/tests");
const file = "packages/gitlode/docs/usage.md";
const repositoryUrl = "https://github.com/gitlode/gitlode.git";

function writeNavigation(root: string, edition: string, groups: NavigationGroup[]) {
  const directory = safeDirectory(root, "config/" + edition);
  writeFileSync(join(directory, "navigation.json"), JSON.stringify({ groups }));
}

function fixture() {
  const root = mkdtempSync(join(scratch, "fixture-"));
  const repository = safeDirectory(root, ".generated/source");
  git(repository, ["init"]);
  const parent = safeDirectory(repository, "packages/gitlode/docs");
  writeFileSync(join(parent, "usage.md"), "# Usage\n\n## Example\n\n```ts\nconst x = 1;\n```\n");
  git(repository, ["add", "."]);
  git(repository, [
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-m",
    "Fixture",
  ]);
  const commit = resolveCommit(repository, "HEAD");
  const sources: Sources = {
    repository: repositoryUrl,
    editions: {
      stable: { path: "stable", label: "stable", ref: "refs/tags/example", commit },
      next: { path: "next", label: "next", ref: "refs/heads/main", commit },
    },
  };
  for (const edition of ["stable", "next"]) {
    writeNavigation(root, edition, [{ label: "Guides", files: [file] }]);
  }
  return { root, repository, sources, commit };
}

function transferFixture() {
  const state = fixture();
  const relativePath = "translations/ja/next/" + file;
  safeDirectory(state.root, dirname(relativePath));
  const nextPath = join(state.root, relativePath);
  const checkedHash = "a".repeat(64);
  writeFileSync(nextPath, serializeTranslation("# Japanese", checkedHash));
  return { ...state, nextPath, checkedHash };
}

test("paths reject traversal, Windows special paths, absolute paths and alternate streams", () => {
  for (const path of [
    "../usage.md",
    "a/../b.md",
    "/tmp/x",
    "C:/tmp/x",
    "a\\b.md",
    "a//b",
    "a/./b",
    "a/NUL.md",
    "a:b",
    "a/%2e%2e/b",
  ]) {
    assert.throws(() => validatePath(path), /Unsafe/);
  }
  assert.equal(validatePath(file), file);
});

test("publication excludes agent, handoff, executable MDX and duplicate paths", () => {
  for (const path of [
    "AGENTS.md",
    "packages/gitlode/docs/agents/README.md",
    "packages/gitlode/docs/handoff/README.md",
    "packages/gitlode/docs/design/test.mdx",
    "packages/gitlode/docs/design/agents/README.md",
  ]) {
    assert.throws(() => validatePublication([path]), /policy/);
  }
  assert.throws(() => validatePublication([file, file]), /Duplicate/);
  assert.throws(() => validatePublication([]), /select/);
});

test("every registered edition selects publishable files through its navigation", () => {
  for (const id of Object.keys(loadSources(".").editions)) {
    assert.ok(loadNavigation(".", id).files.length > 0);
  }
});

test("source review compares a branch or annotated tag with the pin without editing the edition", () => {
  const { root, repository, sources } = fixture();
  const upstream = join(root, "upstream");
  git(repository, ["clone", "--quiet", ".", upstream]);
  git(repository, ["config", "protocol.https.allow", "never"]);
  git(repository, ["config", `url.${pathToFileURL(upstream).href}.insteadOf`, repositoryUrl]);
  const identity = [
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
  ];
  const unlisted = "packages/plugin-example/README.md";
  safeDirectory(upstream, dirname(unlisted));
  writeFileSync(join(upstream, unlisted), "# Unlisted\n");
  git(upstream, ["add", "."]);
  git(upstream, [...identity, "commit", "-m", "Unlisted guide"]);
  const current = { ref: "refs/heads/development", commit: resolveCommit(upstream, "HEAD") };
  writeFileSync(
    join(root, "config/editions.json"),
    JSON.stringify({ repository: repositoryUrl, editions: { next: sources.editions.next } }),
  );
  writeFileSync(join(root, "config/next/source.json"), JSON.stringify(current));
  const moved = "packages/gitlode/docs/profiling.md";
  git(upstream, ["mv", file, moved]);
  writeFileSync(join(upstream, "README.md"), "# Internal\n");
  git(upstream, ["add", "."]);
  git(upstream, [...identity, "commit", "-m", "Move guide"]);
  git(upstream, ["branch", "development"]);
  git(upstream, [...identity, "tag", "-a", "release", "-m", "Release"]);
  const commit = resolveCommit(upstream, "HEAD");
  const review = reviewSource(root, "next");
  assert.deepEqual(review.current, current);
  assert.deepEqual(review.candidate, { ref: current.ref, commit });
  assert.match(
    review.changes,
    /R100\tpackages\/gitlode\/docs\/usage.md\tpackages\/gitlode\/docs\/profiling.md/,
  );
  assert.deepEqual(review.unavailable, [file]);
  assert.deepEqual(review.unlisted, [moved, unlisted]);
  assert.deepEqual(reviewSource(root, "next", "refs/tags/release"), {
    ...review,
    candidate: { ref: "refs/tags/release", commit },
  });
  assert.equal(loadSources(root).editions.next.commit, current.commit);
  assert.deepEqual(loadNavigation(root, "next").files, [file]);
  assert.throws(() => reviewSource(root, "next", "--all"), /Invalid requested ref/);
  assert.throws(() => reviewSource(root, "unknown"), /Unknown edition/);
  assert.throws(() => reviewSource(root, "next", "refs/tags/missing"), /Failed acquiring/);
});

test("navigation rejects malformed groups and validates the entire selection before staging", () => {
  const { root, sources } = fixture();
  const path = join(root, "config/stable/navigation.json");
  for (const groups of [
    null,
    [null],
    [{ label: " ", files: [file] }],
    [{ label: "Guides", files: file }],
  ]) {
    writeFileSync(path, JSON.stringify({ groups }));
    assert.throws(() => loadNavigation(root, "stable"), /navigation\.json/);
  }
  writeFileSync(path, JSON.stringify({ groups: [{ label: "Guides", files: [null] }] }));
  assert.throws(() => loadNavigation(root, "stable"), /Unsafe/);
  writeNavigation(root, "stable", []);
  assert.throws(() => stage(root, sources), /select/);
  writeNavigation(root, "stable", [{ label: "Guides", files: ["AGENTS.md"] }]);
  assert.throws(() => stage(root, sources), /policy/);
  writeNavigation(root, "stable", [
    { label: "Guides", files: ["packages/gitlode/docs/design/README.md"] },
    { label: "Design", files: ["packages/gitlode/docs/design/readme.md"] },
  ]);
  assert.throws(() => stage(root, sources), /Duplicate/);
  assert.deepEqual(readdirSync(join(root, ".generated")), ["source"]);
});

test("next navigation selects and orders both locales without changing stable or following links", () => {
  const { root, repository, sources } = fixture();
  const guide = "packages/gitlode/docs/profiling.md";
  writeFileSync(join(repository, guide), "# Profiling");
  writeFileSync(join(repository, file), "# Usage\n\n[Profiling](profiling.md)");
  git(repository, ["add", "."]);
  git(repository, [
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-m",
    "Add guide",
  ]);
  const commit = resolveCommit(repository, "HEAD");
  for (const source of Object.values(sources.editions)) source.commit = commit;
  const guideTranslation = "translations/ja/next/" + guide;
  safeDirectory(root, dirname(guideTranslation));
  writeFileSync(
    join(root, guideTranslation),
    serializeTranslation(
      "# Profiling\n\n日本語の例です。\n",
      readDocument(repository, commit, guide).sha256,
    ),
  );
  function content(id: string) {
    const { pages, navigation } = prepareContent(root, id, "/", { staging: stage(root, sources) });
    return { pages, navigation };
  }
  const stable = content("stable");
  const originalNext = content("next");
  assert.ok(stable.pages.every((page) => page.sourcePath === file));
  writeNavigation(root, "next", [
    { label: "Next only", files: [guide] },
    { label: "Guides", files: [file] },
  ]);
  const next = content("next");
  for (const locale of ["en", "ja"]) {
    const pages = next.pages.filter((page) => page.locale === locale);
    assert.deepEqual(
      pages.map((page) => page.sourcePath),
      [guide, file],
    );
  }
  assert.equal(
    next.pages.find((page) => page.sourcePath === guide && page.locale === "ja")?.status,
    "current",
  );
  assert.deepEqual(
    next.navigation.map((group) => group.label),
    ["Next only", "Guides"],
  );
  assert.deepEqual(
    next.navigation.flatMap((group) => group.pages.map((page) => page.route)),
    ["profiling/", "usage/"],
  );
  assert.ok(
    next.pages.find((page) => page.route === "en/usage/")?.markdown.includes("/en/profiling/"),
  );
  const fallback = next.pages.find((page) => page.route === "ja/usage/");
  assert.equal(fallback?.status, "missing");
  assert.ok(fallback.markdown.includes("/en/profiling/"));
  assert.ok(
    stable.pages[0].markdown.includes(`github.com/gitlode/gitlode/blob/${commit}/${guide}`),
  );
  const transfer = transferTranslations(root, "next", "stable", sources);
  assert.equal(transfer.copied, 0);
  assert.equal(transfer.missing, 1);
  assert.deepEqual(content("stable"), stable);
  writeNavigation(root, "next", [{ label: "Guides", files: [file] }]);
  assert.deepEqual(content("next"), originalNext);
  assert.ok(existsSync(join(root, guideTranslation)));
});

test("staging captures the sidebar and includes group labels in the configuration hash", () => {
  const { root, sources } = fixture();
  const before = stage(root, sources);
  writeNavigation(root, "next", [{ label: "Getting started", files: [file] }]);
  const after = stage(root, sources);
  const hash = (run: string) =>
    JSON.parse(readFileSync(join(run, "manifest.json"), "utf8")).configSha256;
  assert.notEqual(hash(before), hash(after));
  const sidebar = (staging: string) => prepareContent(root, "next", "/", { staging }).navigation;
  assert.equal(sidebar(before)[0].label, "Guides");
  assert.equal(sidebar(after)[0].label, "Getting started");
});

test("preparation reads translations after staging and distinguishes all three page hashes", () => {
  const { root, sources, repository, commit } = fixture();
  const staging = stage(root, sources);
  const original = readDocument(repository, commit, file);
  const checkedHash = "b".repeat(64);
  const translated = "# Guide\n\n本文\n";
  const directory = safeDirectory(root, "translations/ja/next/" + dirname(file));
  writeFileSync(join(directory, basename(file)), serializeTranslation(translated, checkedHash));

  const [english, japanese] = prepareContent(root, "next", "/", { staging }).pages;
  assert.equal(english.sha256, original.sha256);
  assert.equal(english.checkedSourceSha256, undefined);
  assert.equal(japanese.status, "source-changed");
  assert.equal(japanese.sha256, original.sha256);
  assert.equal(japanese.checkedSourceSha256, checkedHash);
  assert.equal(japanese.contentSha256, createHash("sha256").update(translated).digest("hex"));
});

test("transfer replaces destination translations, removes unused files, and preserves checked hashes", () => {
  const { root, sources, repository, commit, nextPath, checkedHash } = transferFixture();
  const hash = readDocument(repository, commit, file).sha256;
  const result = { from: "next", to: "stable", copied: 1, review: 1, missing: 0 };
  assert.deepEqual(transferTranslations(root, "next", "stable", sources), result);
  const received = loadTranslation(root, "stable", file, hash);
  assert.equal(received.status, "source-changed");
  assert.equal(received.sourceSha256, checkedHash);
  const original = serializeTranslation("# Japanese", checkedHash);
  const correction = serializeTranslation("# Stable correction", checkedHash);
  const stableCopy = join(root, received.translationPath);
  const obsolete = join(safeDirectory(root, "translations/ja/stable/obsolete"), "draft.md");
  writeFileSync(obsolete, "# No longer referenced");
  writeFileSync(stableCopy, correction);
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.deepEqual(transferTranslations(root, "next", "stable", sources), result);
    assert.deepEqual(loadTranslation(root, "stable", file, hash), received);
    assert.equal(readFileSync(stableCopy, "utf8"), original);
    assert.equal(existsSync(obsolete), false);
    assert.equal(readFileSync(nextPath, "utf8"), original);
  }
  writeFileSync(stableCopy, correction);
  assert.equal(transferTranslations(root, "stable", "next", sources).copied, 1);
  const reverse = loadTranslation(root, "next", file, hash);
  assert.equal(reverse.status, "source-changed");
  assert.equal(reverse.content, "# Stable correction");
  assert.equal(readFileSync(nextPath, "utf8"), correction);
});

test("transfer selects files from the destination navigation for any registered edition", () => {
  const { root, sources, repository, commit, nextPath } = transferFixture();
  const hash = readDocument(repository, commit, file).sha256;
  sources.editions.lts = { ...sources.editions.next, path: "lts" };
  writeNavigation(root, "lts", [{ label: "Guides", files: [file] }]);
  writeFileSync(nextPath, serializeTranslation("# Japanese", hash));
  writeFileSync(
    join(dirname(nextPath), "profiling.md"),
    serializeTranslation("# Other guide", hash),
  );
  assert.deepEqual(transferTranslations(root, "next", "lts", sources), {
    from: "next",
    to: "lts",
    copied: 1,
    review: 0,
    missing: 0,
  });
  assert.equal(loadTranslation(root, "lts", file, hash).status, "current");
  assert.equal(
    existsSync(join(root, "translations/ja/lts/packages/gitlode/docs/profiling.md")),
    false,
  );
});

test("a valid empty transfer clears the destination and produces English fallback", () => {
  const { root, sources, nextPath } = transferFixture();
  assert.equal(transferTranslations(root, "next", "stable", sources).copied, 1);
  unlinkSync(nextPath);
  assert.deepEqual(transferTranslations(root, "next", "stable", sources), {
    from: "next",
    to: "stable",
    copied: 0,
    review: 0,
    missing: 1,
  });
  assert.deepEqual(readdirSync(join(root, "translations/ja/stable")), []);
  const prepared = prepareContent(root, "stable", "/", { staging: stage(root, sources) });
  assert.equal(prepared.pages.find((page) => page.locale === "ja")?.status, "missing");
});

test("invalid transfer input leaves the previous translation directory intact", () => {
  const { root, sources, nextPath } = transferFixture();
  transferTranslations(root, "next", "stable", sources);
  const stableCopy = join(root, "translations/ja/stable", file);
  const previous = readFileSync(stableCopy);
  writeFileSync(nextPath, "# Missing metadata");
  assert.throws(
    () => transferTranslations(root, "next", "stable", sources),
    /Invalid translation frontmatter/,
  );
  unlinkSync(nextPath);
  writeNavigation(root, "stable", [
    { label: "First", files: [file] },
    { label: "Second", files: [file] },
  ]);
  assert.throws(() => transferTranslations(root, "next", "stable", sources), /Duplicate/);
  assert.deepEqual(readFileSync(stableCopy), previous);
  writeNavigation(root, "stable", [
    { label: "Guides", files: ["packages/gitlode/docs/profiling.md"] },
  ]);
  assert.throws(() => transferTranslations(root, "next", "stable", sources), /selected file/);
  assert.deepEqual(readFileSync(stableCopy), previous);
});

test("transfer restores the previous directory when installation fails", (t) => {
  const { root, sources, nextPath, checkedHash } = transferFixture();
  transferTranslations(root, "next", "stable", sources);
  const updated = serializeTranslation("# Updated Japanese", checkedHash);
  writeFileSync(nextPath, updated);
  const target = join(root, "translations/ja/stable");
  const rename = fs.renameSync;
  const mocked = t.mock.method(fs, "renameSync", (from: PathLike, to: PathLike) => {
    if (basename(String(from)) === "replacement" && to === target)
      throw new Error("Installation failed");
    rename(from, to);
  });
  syncBuiltinESMExports();
  try {
    assert.throws(
      () => transferTranslations(root, "next", "stable", sources),
      /Installation failed/,
    );
  } finally {
    mocked.mock.restore();
    syncBuiltinESMExports();
  }
  assert.equal(
    readFileSync(join(target, file), "utf8"),
    serializeTranslation("# Japanese", checkedHash),
  );
  transferTranslations(root, "next", "stable", sources);
  assert.equal(readFileSync(join(target, file), "utf8"), updated);
});

test("transfer refuses a linked destination directory and respects the shared lock", () => {
  const { root, sources, nextPath, checkedHash } = transferFixture();
  const origin = join(root, "translations/ja/next");
  symlinkSync(
    origin,
    join(root, "translations/ja/stable"),
    process.platform === "win32" ? "junction" : "dir",
  );
  assert.throws(() => transferTranslations(root, "next", "stable", sources), /Unsafe destination/);
  assert.equal(readFileSync(nextPath, "utf8"), serializeTranslation("# Japanese", checkedHash));
  const lock = join(root, ".generated/translation-transfer.lock");
  writeFileSync(lock, "locked", { flag: "wx" });
  assert.throws(() => transferTranslations(root, "stable", "next", sources), { code: "EEXIST" });
  assert.equal(readFileSync(lock, "utf8"), "locked");
});

test("source pins and edition names are validated before IO", () => {
  const { sources } = fixture();
  assert.throws(
    () => validateSources({ ...sources, repository: "file:///tmp/source" }),
    /repository/,
  );
  assert.throws(
    () => validateSources({ ...sources, editions: { "../x": sources.editions.next } }),
    /editions/,
  );
  sources.editions.next.commit = "main";
  assert.throws(() => validateSources(sources), /full commit/);
});

test("staging preserves exact Git bytes, excludes unselected files, records per-file identity and is repeatable", () => {
  const { root, repository, sources, commit } = fixture();
  writeFileSync(join(repository, file), "UNCOMMITTED CONTENT MUST NOT APPEAR");
  const output = stage(root, sources);
  const manifest = JSON.parse(readFileSync(join(output, "manifest.json"), "utf8"));
  assert.equal(manifest.editions.length, 2);
  for (const edition of manifest.editions) {
    assert.equal(edition.resolvedCommit, commit);
    assert.equal(edition.documents.length, 1);
    const document = edition.documents[0];
    const original = git(repository, ["show", `${commit}:${file}`]);
    assert.deepEqual(readFileSync(join(output, document.stagedPath)), original);
    assert.equal(document.sha256, createHash("sha256").update(original).digest("hex"));
    assert.equal(
      document.blob,
      git(repository, ["rev-parse", `${commit}:${file}`])
        .toString()
        .trim(),
    );
    assert.ok(document.sourceUrl.includes(commit));
  }
  const repeated = stage(root, sources);
  assert.notEqual(repeated, output);
  assert.deepEqual(
    readFileSync(join(repeated, "manifest.json")),
    readFileSync(join(output, "manifest.json")),
  );
});

test("missing selected files and invalid revisions fail with actionable errors", () => {
  const { root, repository, sources, commit } = fixture();
  assert.throws(() => resolveCommit(repository, "not-a-ref"), /Cannot resolve commit/);
  assert.throws(
    () => readDocument(repository, commit, "packages/gitlode/docs/profiling.md"),
    /Missing or non-regular/,
  );
  writeNavigation(root, "next", [
    { label: "Guides", files: [file, "packages/gitlode/docs/profiling.md"] },
  ]);
  assert.throws(() => stage(root, sources), /Missing/);
  assert.deepEqual(readdirSync(join(root, ".generated")), ["source"]);
});

test("Git symlink blobs cannot enter publication", () => {
  const { repository, commit } = fixture();
  const blob = git(repository, ["rev-parse", `${commit}:${file}`])
    .toString()
    .trim();
  git(repository, [
    "update-index",
    "--add",
    "--cacheinfo",
    `120000,${blob},packages/gitlode/docs/profiling.md`,
  ]);
  git(repository, [
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-m",
    "Symlink fixture",
  ]);
  assert.throws(
    () =>
      readDocument(
        repository,
        resolveCommit(repository, "HEAD"),
        "packages/gitlode/docs/profiling.md",
      ),
    /non-regular/,
  );
});

test("output rejects path escape and symlink/junction components", () => {
  const root = mkdtempSync(join(scratch, "paths-"));
  const outside = mkdtempSync(join(scratch, "outside-"));
  assert.throws(() => safeDirectory(root, "../escape"), /under generated root/);
  mkdirSync(join(root, "generated"));
  symlinkSync(
    outside,
    join(root, "generated", "link"),
    process.platform === "win32" ? "junction" : "dir",
  );
  assert.throws(() => safeDirectory(root, "generated/link/subdir"), /Unsafe output/);
  assert.deepEqual(readdirSync(outside), []);
});
