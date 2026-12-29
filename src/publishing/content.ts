import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { parseSafeMarkdown, prepareMarkdown, routeFor } from "./markdown.ts";
import { readManifest, sourceTree, stage } from "./pipeline.ts";
import type { NavigationGroup, StagedDocument } from "./pipeline.ts";
import { loadTranslation } from "./translations.ts";
import type { TranslationResult } from "./translations.ts";

export interface PreparedPage extends StagedDocument {
  locale: "en" | "ja";
  /** Locale-prefixed route relative to the edition base, e.g. ja/design/. */
  route: string;
  status: "canonical" | TranslationResult["status"];
  snapshot: string;
  source: string;
  translationPath?: string;
  /** English hash recorded by the translator. Present only when using a translation. */
  checkedSourceSha256?: string;
  /** Hash of the chosen Markdown body before link rewriting, excluding translation frontmatter. */
  contentSha256: string;
  title: string;
  markdown: string;
}

function prepareNavigation(groups: NavigationGroup[], pages: PreparedPage[]) {
  const titles = { en: new Map<string, string>(), ja: new Map<string, string>() };
  for (const page of pages) titles[page.locale].set(page.sourcePath, page.title);
  return groups.map((group) => ({
    label: group.label,
    pages: group.files.map((file) => {
      const title = titles.en.get(file);
      if (title === undefined) throw new Error(`Sidebar contains unpublished page: ${file}`);
      parseSafeMarkdown(title);
      return { title, jaTitle: titles.ja.get(file) ?? title, route: routeFor(file) };
    }),
  }));
}

/**
 * Reuse a shared staging run or stage all editions when called independently.
 * Missing translations keep their Japanese route but link to English documents.
 * A changed source still uses the translation and its Japanese links.
 */
export function prepareContent(
  root: string,
  editionName: string,
  linkBase: string,
  options: { staging?: string } = {},
) {
  const staging = options.staging ?? stage(root);
  const manifest = readManifest(staging);
  const edition = manifest.editions.find((e) => e.name === editionName);
  if (!edition) throw new Error("Missing edition in staging manifest.");
  if (!edition.groups) throw new Error("Missing staged navigation. Run staging again.");
  const tree = sourceTree(root, edition.resolvedCommit);
  const routes = new Map(
    edition.documents.map((doc) => [doc.sourcePath, routeFor(doc.sourcePath)]),
  );
  if (new Set([...routes.values()].map((route) => route.toLowerCase())).size !== routes.size)
    throw new Error("Published route collision.");
  const pages = edition.documents.flatMap((doc) => {
    const content = readFileSync(join(staging, doc.stagedPath));
    if (createHash("sha256").update(content).digest("hex") !== doc.sha256)
      throw new Error(`Staged content changed: ${doc.sourcePath}`);
    const translation = loadTranslation(root, editionName, doc.sourcePath, doc.sha256);
    return (["en", "ja"] as const).map((locale): PreparedPage => {
      const translated = locale === "ja" && translation.status !== "missing";
      const source = translated ? translation.content : content.toString("utf8");
      const status = locale === "en" ? "canonical" : translation.status;
      const contentLocale = translated ? "ja" : "en";
      const route = `${locale}/${routeFor(doc.sourcePath)}`;
      const snapshot = `snapshots/${route}source.md`;

      return {
        ...doc,
        locale,
        route,
        status,
        snapshot,
        source,
        translationPath: translated ? translation.translationPath : undefined,
        checkedSourceSha256: translated ? translation.sourceSha256 : undefined,
        contentSha256: createHash("sha256").update(source).digest("hex"),
        ...prepareMarkdown(source, {
          sourcePath: doc.sourcePath,
          commit: edition.resolvedCommit,
          routes,
          tree,
          base: `${linkBase}${contentLocale}/`,
        }),
      };
    });
  });
  return {
    edition: editionName,
    versions: Object.fromEntries(
      manifest.editions.map((e) => [e.name, { path: e.path ?? e.name, label: e.label ?? e.name }]),
    ),
    commit: edition.resolvedCommit,
    staging,
    pages,
    navigation: prepareNavigation(edition.groups, pages),
  };
}
