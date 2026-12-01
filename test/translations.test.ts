import assert from "node:assert/strict";
import { mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";

import { safeDirectory } from "../src/publishing/pipeline.ts";
import { loadTranslation, serializeTranslation } from "../src/publishing/translations.ts";

const sourcePath = "packages/gitlode/docs/profiling.md";
const translationPath = "translations/ja/next/" + sourcePath;
const hash = "a".repeat(64);
const markdown = "# プロファイリング\n\n日本語の例です。\n";
const scratch = safeDirectory(resolve("."), ".generated/tests");

function fixture(content = serializeTranslation(markdown, hash)) {
  const root = mkdtempSync(join(scratch, "translations-"));
  safeDirectory(root, dirname(translationPath));
  writeFileSync(join(root, translationPath), content);
  return root;
}

test("translation freshness uses the checked source hash and allows a hash-only review", () => {
  const root = fixture();
  const updatedHash = "b".repeat(64);
  assert.deepEqual(loadTranslation(root, "next", sourcePath, hash), {
    status: "current",
    content: markdown,
    sourceSha256: hash,
    translationPath,
  });
  assert.equal(loadTranslation(root, "next", sourcePath, updatedHash).status, "source-changed");

  writeFileSync(join(root, translationPath), serializeTranslation(markdown, updatedHash));
  assert.deepEqual(loadTranslation(root, "next", sourcePath, updatedHash), {
    status: "current",
    content: markdown,
    sourceSha256: updatedHash,
    translationPath,
  });
});

test("absent translations fall back within the requested edition", () => {
  const root = fixture();
  assert.deepEqual(loadTranslation(root, "stable", sourcePath, hash), { status: "missing" });
  assert.deepEqual(loadTranslation(root, "next", "packages/gitlode/docs/usage.md", hash), {
    status: "missing",
  });
});

test("translation frontmatter accepts Windows line endings and preserves the Markdown body", () => {
  const body = "\r\n" + markdown.replaceAll("\n", "\r\n");
  const input = "\uFEFF---\r\nsourceSha256: '" + hash + "'\r\n---\r\n\r\n" + body;
  assert.deepEqual(loadTranslation(fixture(input), "next", sourcePath, hash), {
    status: "current",
    content: body,
    sourceSha256: hash,
    translationPath,
  });
  const unquoted = "---\nsourceSha256: " + hash + "\n---\n" + markdown;
  assert.equal(loadTranslation(fixture(unquoted), "next", sourcePath, hash).status, "current");
});

test("a translation file must begin with frontmatter containing just a valid source SHA-256", () => {
  const valid = serializeTranslation(markdown, hash);
  for (const invalid of [
    markdown,
    valid.replace(hash, "short"),
    valid.replace(hash, hash.toUpperCase()),
    valid.replace("sourceSha256:", "title:"),
    valid.replace("\n---\n", "\n"),
    valid.replace("\n---\n", "\nlayout: home\n---\n"),
    valid.replace("\n---\n", "\nsourceSha256: " + hash + "\n---\n"),
  ]) {
    assert.throws(
      () => loadTranslation(fixture(invalid), "next", sourcePath, hash),
      /Invalid translation frontmatter.*sourceSha256/,
    );
  }
  assert.throws(() => serializeTranslation(markdown, "bad"), /lowercase SHA-256/);
});

test("translation loading validates edition, publication path and current hash before lookup", () => {
  const root = fixture();
  assert.throws(() => loadTranslation(root, "../development", sourcePath, hash), /edition/);
  assert.throws(() => loadTranslation(root, "next", "../other.md", hash), /Unsafe/);
  assert.throws(
    () => loadTranslation(root, "next", "packages/gitlode/docs/handoff/README.md", hash),
    /publication policy/,
  );
  assert.throws(() => loadTranslation(root, "next", sourcePath, "bad"), /lowercase SHA-256/);
});

test("translation reads reject symlink or junction directories", () => {
  const root = mkdtempSync(join(scratch, "linked-translation-"));
  const parent = safeDirectory(root, "translations/ja/next/packages/gitlode");
  const external = mkdtempSync(join(scratch, "external-translation-"));
  writeFileSync(join(external, "profiling.md"), serializeTranslation(markdown, hash));
  symlinkSync(external, join(parent, "docs"), process.platform === "win32" ? "junction" : "dir");
  assert.throws(() => loadTranslation(root, "next", sourcePath, hash), /Unsafe translation path/);
});

test("a linked translation root is rejected even when the document is absent", () => {
  const root = mkdtempSync(join(scratch, "translation-root-link-"));
  const external = mkdtempSync(join(scratch, "external-translation-root-"));
  symlinkSync(
    external,
    join(root, "translations"),
    process.platform === "win32" ? "junction" : "dir",
  );
  assert.throws(() => loadTranslation(root, "next", sourcePath, hash), /Unsafe translation path/);
});
