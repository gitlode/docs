import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, posix, resolve } from "node:path";

import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";

import type { PreparedPage } from "./content.ts";

type LinkEndpoint = Pick<PreparedPage, "sourcePath" | "status" | "sourceUrl" | "translationPath">;
interface JapanesePage {
  edition: string;
  page: LinkEndpoint;
}

export interface OutputEdition {
  edition: string;
  base: string;
  pages: readonly (LinkEndpoint & Pick<PreparedPage, "locale" | "route">)[];
}

export interface TranslationLinkWarning {
  edition: string;
  from: LinkEndpoint;
  to: LinkEndpoint;
  fragment: string;
}

interface Reference {
  tag: string;
  attribute: "href" | "src";
  value: string;
  bodyLink: boolean;
}

interface HtmlInfo {
  ids: Set<string>;
  h1Count: number;
  references: Reference[];
}

export interface OutputStatistics {
  bytes: number;
  htmlFiles: number;
  localLinks: number;
  expectedPages: number;
  translationLinkWarnings: TranslationLinkWarning[];
}

function inspectHtml(content: string): HtmlInfo {
  const info: HtmlInfo = { ids: new Set(), h1Count: 0, references: [] };
  function visit(node: DefaultTreeAdapterMap["node"], inMain = false): void {
    if ("tagName" in node) {
      if (node.tagName === "main") inMain = true;
      if (node.tagName === "nav" || node.tagName === "aside") inMain = false;
      if (node.tagName === "h1") info.h1Count++;
      for (const { name, value } of node.attrs) {
        if (name === "id" || (node.tagName === "a" && name === "name")) info.ids.add(value);
        if (name === "href" || name === "src") {
          // The current theme emits classless anchors for authored Markdown links.
          // Keep generated controls and heading permalinks under strict validation.
          const bodyLink =
            inMain &&
            node.tagName === "a" &&
            name === "href" &&
            !node.attrs.some((attr) => attr.name === "class");
          info.references.push({ tag: node.tagName, attribute: name, value, bodyLink });
        }
      }
    }
    if ("childNodes" in node) for (const child of node.childNodes) visit(child, inMain);
  }
  visit(parse(content));
  return info;
}

function scanOutput(root: string) {
  const files = new Set<string>();
  const html = new Map<string, HtmlInfo>();
  let bytes = 0;
  function scan(directory: string, prefix = ""): void {
    const stat = lstatSync(directory);
    if (!stat.isDirectory() || stat.isSymbolicLink())
      throw new Error(`Unsafe output directory: ${directory}`);
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = `${prefix}${entry.name}`;
      if (/(^|\/)(agents|handoff)(?:\.md|\.html)?(\/|$)/i.test(file)) {
        throw new Error(`Excluded content in published output: ${file}`);
      }
      const absolute = join(directory, entry.name);
      const entryStat = lstatSync(absolute);
      if (entryStat.isSymbolicLink()) throw new Error(`Symlink in published output: ${file}`);
      if (entryStat.isDirectory()) scan(absolute, `${file}/`);
      else if (entryStat.isFile()) {
        files.add(file);
        bytes += entryStat.size;
        if (extname(file).toLowerCase() === ".html")
          html.set(file, inspectHtml(readFileSync(absolute, "utf8")));
      } else throw new Error(`Non-regular published output: ${file}`);
    }
  }
  scan(root);
  return { files, html, bytes };
}

function validatePages(html: Map<string, HtmlInfo>, expectedRoutes: string[]) {
  const routes = new Set(["", ...expectedRoutes]);
  for (const route of routes) {
    if (route !== "" && !/^(?:[A-Za-z0-9_-]+\/)+$/.test(route))
      throw new Error(`Invalid expected route: ${route}`);
    const file = `${route}index.html`;
    const info = html.get(file);
    if (!info) throw new Error(`Missing expected page: ${file}`);
    if (info.h1Count !== 1)
      throw new Error(`Expected exactly one H1 in ${file}, found ${info.h1Count}`);
  }
  return routes.size;
}

/** Mounted paths identify the same document in both single-edition and combined builds. */
function indexJapanesePages(editions: readonly OutputEdition[]) {
  const japanese = new Map<string, JapanesePage>();
  for (const edition of editions) {
    for (const { locale, route, sourcePath, status, sourceUrl, translationPath } of edition.pages) {
      if (locale === "ja")
        japanese.set(edition.base + route + "index.html", {
          edition: edition.edition,
          page: { sourcePath, status, sourceUrl, translationPath },
        });
    }
  }
  return japanese;
}

/**
 * Only missing fragments on translated body links can be warnings. A Japanese
 * route with a missing translation has an English body and stays strict as a
 * referring page, even when the target translation has a changed source.
 */
function translationLinkWarning(
  reference: Reference,
  from: JapanesePage | undefined,
  to: JapanesePage | undefined,
  fragment: string,
): TranslationLinkWarning | undefined {
  if (!reference.bodyLink || !from || !to || from.edition !== to.edition) return;
  if (from.page.status !== "current" && from.page.status !== "source-changed") return;
  if (from.page.status !== "source-changed" && to.page.status !== "source-changed") return;
  return { edition: from.edition, from: from.page, to: to.page, fragment };
}

/** Validate static output at its mounted base. A standalone artifact can name exact links to sibling sites. */
export function validateOutput(
  siteRoot: string,
  base: string,
  expectedRoutes: string[],
  {
    linkedSitePaths,
    editions = [],
  }: {
    linkedSitePaths?: ReadonlySet<string>;
    editions?: readonly OutputEdition[];
  } = {},
): OutputStatistics {
  if (!/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(base)) throw new Error(`Invalid site base: ${base}`);
  const root = resolve(siteRoot);
  const { files, html, bytes } = scanOutput(root);
  const expectedPages = validatePages(html, expectedRoutes);
  const japanese = indexJapanesePages(editions);
  const translationLinkWarnings: TranslationLinkWarning[] = [];
  let localLinks = 0;
  for (const [file, info] of html) {
    const pagePath = file.endsWith("index.html") ? file.slice(0, -"index.html".length) : file;
    const pageUrl = new URL(`${base}${pagePath}`, "https://output.invalid");
    for (const reference of info.references) {
      const value = reference.value.trim();
      if (/^(https?:|mailto:|tel:|\/\/)/i.test(value)) continue;
      if (reference.attribute === "src" && /^data:image\//i.test(value)) continue;
      if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(value))
        throw new Error(`Unsafe URL in ${file}: ${value}`);
      let target: URL;
      let pathname: string;
      let fragment: string;
      try {
        target = new URL(value, pageUrl);
        pathname = decodeURIComponent(target.pathname);
        fragment = decodeURIComponent(target.hash.slice(1));
      } catch {
        throw new Error(`Invalid local URL in ${file}: ${value}`);
      }
      if (
        pathname.includes("\\") ||
        pathname.includes("\0") ||
        pathname.split("/").some((part) => part === "." || part === "..")
      ) {
        throw new Error(`Unsafe local path in ${file}: ${value}`);
      }
      if (
        reference.tag === "a" &&
        reference.attribute === "href" &&
        value === pathname &&
        linkedSitePaths?.has(pathname)
      )
        continue;
      if (!pathname.startsWith(base))
        throw new Error(`Local URL escapes site base ${base} in ${file}: ${value}`);
      const relative = pathname.slice(base.length);
      const candidates =
        relative.endsWith("/") || relative === ""
          ? [`${relative}index.html`]
          : [relative, `${relative}/index.html`, `${relative}.html`];
      const destination = candidates.find((candidate) => files.has(candidate));
      if (!destination) throw new Error(`Missing local target in ${file}: ${value}`);
      localLinks++;
      if (fragment) {
        let targetInfo = html.get(destination);
        if (!targetInfo && posix.extname(destination).toLowerCase() === ".svg") {
          targetInfo = inspectHtml(readFileSync(join(root, destination), "utf8"));
        }
        if (targetInfo && !targetInfo.ids.has(fragment)) {
          const warning = translationLinkWarning(
            reference,
            japanese.get(base + file),
            japanese.get(base + destination),
            fragment,
          );
          if (!warning)
            throw new Error(`Missing fragment #${fragment} in ${destination}, linked from ${file}`);
          translationLinkWarnings.push(warning);
        }
      }
    }
  }
  return {
    bytes,
    htmlFiles: html.size,
    localLinks,
    expectedPages,
    translationLinkWarnings,
  };
}
