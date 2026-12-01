import { lstatSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { validateEdition, validatePath, validatePublication } from "./pipeline.ts";

const translationFrontmatter =
  /^\uFEFF?---[ \t]*\r?\nsourceSha256:[ \t]+(["']?)([a-f0-9]{64})\1[ \t]*\r?\n---[ \t]*\r?\n(?:\r?\n)?/;

export type TranslationResult =
  | { status: "missing" }
  | {
      status: "current" | "source-changed";
      content: string;
      translationPath: string;
      sourceSha256: string;
    };

function validateHash(value: unknown): asserts value is string {
  if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value)) {
    throw new Error("Translation source identity must be a lowercase SHA-256 hash.");
  }
}

export function serializeTranslation(content: string, sourceSha256: string): string {
  validateHash(sourceSha256);
  return `---\nsourceSha256: "${sourceSha256}"\n---\n\n${content}`;
}

function readOwnedFile(root: string, relativePath: string): string | undefined {
  validatePath(relativePath);
  let cursor = resolve(root);
  // Refuse a symlink/junction in the selected root or its ancestors as well as below it.
  for (let ancestor = cursor; ;) {
    if (lstatSync(ancestor).isSymbolicLink())
      throw new Error(`Unsafe translation directory: ${ancestor}`);
    const parent = resolve(ancestor, "..");
    if (parent === ancestor) break;
    ancestor = parent;
  }
  const parts = relativePath.split("/");
  for (const [index, part] of parts.entries()) {
    cursor = join(cursor, part);
    const stat = lstatSync(cursor, { throwIfNoEntry: false });
    if (!stat) return undefined;
    if (
      stat.isSymbolicLink() ||
      (index === parts.length - 1 ? !stat.isFile() : !stat.isDirectory())
    ) {
      throw new Error(
        `Unsafe translation path (symlinks and non-regular files are forbidden): ${relativePath}`,
      );
    }
  }
  return readFileSync(cursor, "utf8");
}

export function loadTranslation(
  root: string,
  edition: string,
  sourcePath: string,
  currentSha256: string,
): TranslationResult {
  validateEdition(edition);
  validatePublication({ files: [sourcePath] });
  validateHash(currentSha256);

  const translationPath = `translations/ja/${edition}/${sourcePath}`;
  const raw = readOwnedFile(root, translationPath);
  if (raw === undefined) return { status: "missing" };

  const metadata = translationFrontmatter.exec(raw);
  if (!metadata)
    throw new Error(
      `Invalid translation frontmatter in ${translationPath}. Expected only sourceSha256 as a lowercase SHA-256 hash.`,
    );
  const [header, , sourceSha256] = metadata;

  return {
    status: sourceSha256 === currentSha256 ? "current" : "source-changed",
    content: raw.slice(header.length),
    translationPath,
    sourceSha256,
  };
}
