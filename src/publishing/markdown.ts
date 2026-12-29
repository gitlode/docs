import { posix } from "node:path";

import type { Root } from "mdast";
import { toString } from "mdast-util-to-string";
import { remark } from "remark";
import remarkGfm from "remark-gfm";
import { visit } from "unist-util-visit";

import { validatePath } from "./pipeline.ts";
import type { SourceTree } from "./pipeline.ts";

const processor = remark().use(remarkGfm);

interface LinkSource {
  sourcePath: string;
  commit: string;
  tree: SourceTree;
}

export interface LinkContext extends LinkSource {
  routes: Map<string, string>;
  /** Prefix for internal links in the body language, before the renderer adds its deployment base. */
  base: string;
}

interface RelativeLink {
  url: string;
  target: string;
  suffix: string;
}

/**
 * Keep shared links relative, even if the destination does not publish them.
 * Pin origin-only targets to GitHub. Avoid reserializing an unchanged translation.
 */
export function prepareTransferLinks(source: string, origin: LinkSource, destination: SourceTree) {
  const tree = parseSafeMarkdown(source);
  let changed = false;
  visit(tree, (node) => {
    if (node.type !== "link" && node.type !== "definition") return;
    const link = relativeLink(node.url, origin.sourcePath);
    if (!link || destination.has(link.target)) return;
    node.url = resolveTarget(link, origin).pinnedUrl;
    changed = true;
  });
  return changed ? processor.stringify(tree) : source;
}

/** Return a locale-independent directory route. A selected README owns its parent route. */
export function routeFor(sourcePath: string): string {
  validatePath(sourcePath);
  const packageReadme = /^packages\/(gitlode|plugin-[a-z0-9-]+)\/README\.md$/.exec(sourcePath);
  if (packageReadme) return `packages/${packageReadme[1]}/`;
  const prefix = "packages/gitlode/docs/";
  if (!sourcePath.startsWith(prefix) || !sourcePath.endsWith(".md"))
    throw new Error(`Unsupported page: ${sourcePath}`);
  const path = sourcePath.slice(prefix.length);
  return posix.basename(path) === "README.md"
    ? path.slice(0, -"README.md".length)
    : path.replace(/\.md$/, "/");
}

/** Resolve against the English source directory and preserve the encoded query and fragment. */
function relativeLink(url: string, sourcePath: string): RelativeLink | undefined {
  if (/^(https?:|mailto:|#)/i.test(url)) return;
  if (/^[a-z][a-z\d+.-]*:/i.test(url) || url.startsWith("//"))
    throw new Error(`Unsafe URL: ${url}`);
  const match = /^([^?#]*)([?#].*)?$/.exec(url);
  if (!match) throw new Error(`Invalid URL: ${url}`);
  const rawPath = match[1];
  const suffix = match[2] ?? "";
  const decoded = decodeURIComponent(rawPath);
  if (!decoded || decoded.startsWith("/") || decoded.includes("\\") || /[\x00-\x1f]/.test(decoded))
    throw new Error(`Unsafe local URL: ${url}`);
  const path = posix.join(posix.dirname(sourcePath), decoded);
  return { url, target: validatePath(path.replace(/\/$/, "")), suffix };
}

function resolveTarget({ url, target, suffix }: RelativeLink, context: LinkSource) {
  const entry = context.tree.get(target);
  if (!entry || !["100644", "100755", "040000"].includes(entry.mode))
    throw new Error(`Missing or unsafe target in ${context.sourcePath}: ${url}`);
  const directory = entry.type === "tree";
  const pinnedUrl = `https://github.com/gitlode/gitlode/${directory ? "tree" : "blob"}/${context.commit}/${target}${suffix}`;
  return { directory, pinnedUrl };
}

/** The tree establishes existence. Only the staged selection can supply an internal route. */
export function rewriteLink(url: string, context: LinkContext): string {
  const link = relativeLink(url, context.sourcePath);
  if (!link) return url;
  const { directory, pinnedUrl } = resolveTarget(link, context);
  const published =
    context.routes.get(link.target) ??
    (directory ? context.routes.get(`${link.target}/README.md`) : undefined);
  return published === undefined ? pinnedUrl : `${context.base}${published}${link.suffix}`;
}

export function parseSafeMarkdown(source: string): Root {
  // VitePress expands includes before parsing, even when they appear in a code fence.
  if (/<!--\s*@include\s*:/i.test(source))
    throw new Error("Markdown file includes are forbidden, including inside code examples.");
  if (/^\uFEFF?---\s*\r?\n/.test(source))
    throw new Error("Upstream frontmatter requires explicit review.");
  const tree = processor.parse(source);
  visit(tree, (node) => {
    if (node.type === "html")
      throw new Error("Raw HTML/components are forbidden in imported Markdown.");
    if (node.type === "text" && /\{\{|<<<|:::/.test(node.value))
      throw new Error("Executable or SSG-specific Markdown directives are forbidden.");
    if (node.type === "image" || node.type === "imageReference")
      throw new Error("Images require an explicit asset allowlist; none is configured yet.");
    if (node.type === "code") {
      if (node.meta) throw new Error("Code-fence metadata requires explicit review.");
      if (node.lang && !/^[a-z\d_+-]+$/i.test(node.lang))
        throw new Error("Unsafe code-fence language.");
    }
  });
  return tree;
}

export function prepareMarkdown(source: string, context: LinkContext) {
  const tree = parseSafeMarkdown(source);
  const first = tree.children[0];
  if (first?.type !== "heading" || first.depth !== 1)
    throw new Error(`Expected leading H1: ${context.sourcePath}`);
  const title = toString(first);
  if (/\{\{|<<<|:::/.test(title)) throw new Error("Unsafe title for generated navigation.");
  visit(tree, (node) => {
    if (node.type === "link" || node.type === "definition")
      node.url = rewriteLink(node.url, context);
  });
  return { title, markdown: processor.stringify(tree) };
}
