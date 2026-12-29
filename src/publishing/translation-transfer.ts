import {
  closeSync,
  existsSync,
  lstatSync,
  mkdtempSync,
  openSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

import { prepareMarkdown, prepareTransferLinks } from "./markdown.ts";
import {
  loadNavigation,
  loadSources,
  readDocument,
  safeDirectory,
  sourceTree,
  validateEdition,
} from "./pipeline.ts";
import { loadTranslation, serializeTranslation } from "./translations.ts";

function replaceDirectory(target: string, replacement: string, previous: string) {
  const existing = lstatSync(target, { throwIfNoEntry: false });
  if (existing && (!existing.isDirectory() || existing.isSymbolicLink()))
    throw new Error(`Unsafe destination translation directory: ${target}.`);
  if (existing) renameSync(target, previous);
  try {
    renameSync(replacement, target);
  } catch (error) {
    if (existing) {
      try {
        renameSync(previous, target);
      } catch (restoreError) {
        throw new AggregateError(
          [error, restoreError],
          `Could not restore ${target}. Previous translations are in ${previous}.`,
        );
      }
    }
    throw error;
  }
}

/**
 * Replace the entire destination, even when no translations match its navigation.
 * Compare checked hashes with the destination's English files without updating
 * those hashes. If installation and rollback both fail, retain the backup.
 */
export function transferTranslations(
  root: string,
  from: string,
  to: string,
  sources = loadSources(root),
) {
  validateEdition(from);
  validateEdition(to);
  if (from === to || !Object.hasOwn(sources.editions, from) || !Object.hasOwn(sources.editions, to))
    throw new Error("Select two distinct registered editions.");
  const origin = sources.editions[from];
  const destination = sources.editions[to];
  const generated = safeDirectory(root, ".generated");
  const lock = join(generated, "translation-transfer.lock");
  const fd = openSync(lock, "wx");
  try {
    writeFileSync(fd, `${process.pid}\n`);
    const { files } = loadNavigation(root, to);
    const originTree = sourceTree(root, origin.commit);
    const destinationTree = sourceTree(root, destination.commit);
    const pending = mkdtempSync(join(generated, `transfer-${to}-`));
    const previous = join(pending, "previous");
    let installed = false;
    try {
      const replacement = safeDirectory(pending, "replacement");
      const target = join(safeDirectory(root, "translations/ja"), to);
      const routes = new Map<string, string>();
      let copied = 0;
      let review = 0;
      for (const sourcePath of files) {
        const { sha256 } = readDocument(join(generated, "source"), destination.commit, sourcePath);
        const translation = loadTranslation(root, from, sourcePath, sha256);
        if (translation.status === "missing") continue;
        const content = prepareTransferLinks(
          translation.content,
          { sourcePath, commit: origin.commit, tree: originTree },
          destinationTree,
        );
        // Validate against the destination tree. Only a site build assigns published routes.
        prepareMarkdown(content, {
          sourcePath,
          commit: destination.commit,
          tree: destinationTree,
          routes,
          base: "/",
        });
        safeDirectory(replacement, dirname(sourcePath));
        writeFileSync(
          join(replacement, sourcePath),
          serializeTranslation(content, translation.sourceSha256),
          {
            flag: "wx",
          },
        );
        copied++;
        if (translation.status === "source-changed") review++;
      }
      replaceDirectory(target, replacement, previous);
      installed = true;
      return {
        from,
        to,
        copied,
        review,
        missing: files.length - copied,
      };
    } finally {
      // Keep the backup if a failed installation could not restore it.
      if (installed || !existsSync(previous)) rmSync(pending, { recursive: true, force: true });
    }
  } finally {
    closeSync(fd);
    unlinkSync(lock);
  }
}
