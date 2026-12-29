import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { performance } from "node:perf_hooks";

import { brandDirectory, brandIconLinks } from "../../../site/vitepress/brand.ts";
import type { PreviewSite } from "../../../site/vitepress/site.ts";
import { prepareContent } from "../../publishing/content.ts";
import type { PreparedPage } from "../../publishing/content.ts";
import { parseSafeMarkdown } from "../../publishing/markdown.ts";
import { loadSources, safeDirectory, stage } from "../../publishing/pipeline.ts";
import type { Sources } from "../../publishing/pipeline.ts";
import { startPreview, withPreviews } from "../../publishing/preview-server.ts";
import { validateOutput } from "../../publishing/validate-output.ts";
import type { OutputEdition } from "../../publishing/validate-output.ts";
import { validateLocalization } from "./validate-localization.ts";
import { validateRendering } from "./validate-rendering.ts";
import { validateCoverNavigation, validateVersionNavigation } from "./validate-version.ts";

const root = resolve(import.meta.dirname, "../../..");
const locales = ["en", "ja"] as const;

interface EditionOptions {
  staging?: string;
  combined?: boolean;
}

function json<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}
function write(directory: string, path: string, content: string) {
  if (dirname(path) !== ".") safeDirectory(directory, dirname(path));
  writeFileSync(join(directory, path), content, { flag: "wx" });
}

function runVitePress(siteRoot: string) {
  execFileSync(
    process.execPath,
    [join(root, "node_modules/vitepress/bin/vitepress.js"), "build", siteRoot],
    { cwd: root, stdio: "inherit" },
  );
}

function copyBrandAssets(directory: string, images: readonly string[] = []) {
  const kit = join(root, "gitlode-brand-kit");
  const brand = safeDirectory(directory, brandDirectory);
  for (const file of ["icons/favicon.svg", "icons/apple-touch-icon.png", ...images])
    cpSync(join(kit, file), join(brand, basename(file)));
  cpSync(join(kit, "icons/favicon.ico"), join(directory, "favicon.ico"));
}

const navigationImages = ["svg/mono-light.svg", "svg/mono-dark.svg"];

function renderCover(siteRoot: string, sources: Sources) {
  const languages = [
    ["en", "English"],
    ["ja", "日本語"],
  ] as const;
  const actions = Object.values(sources.editions).flatMap(({ path, label }) =>
    languages.map(([locale, language]) => ({
      text: `${label} · ${language}`,
      link: `/docs/${path}/${locale}/`,
      target: "_self",
    })),
  );
  write(siteRoot, "actions.json", JSON.stringify(actions));
  const templates = join(root, "site/vitepress");
  const config = safeDirectory(siteRoot, ".vitepress");
  cpSync(join(templates, "brand.ts"), join(siteRoot, "brand.ts"));
  cpSync(join(templates, "cover/index.md"), join(siteRoot, "index.md"));
  for (const file of ["config.ts", "hero.css"])
    cpSync(join(templates, "cover", file), join(config, file));
  copyBrandAssets(safeDirectory(siteRoot, "public"), [
    ...navigationImages,
    "svg/hero-light.svg",
    "svg/hero-dark.svg",
    "share/og-light.png",
  ]);
  runVitePress(siteRoot);

  const dist = join(siteRoot, "dist");
  if (readdirSync(dist).some((name) => /^docs(?:\.html)?$/i.test(name)))
    throw new Error("Homepage output overlaps the /docs/ project site.");
  validateCoverNavigation(readFileSync(join(dist, "index.html"), "utf8"), actions);
  validateOutput(dist, "/", [], { linkedSitePaths: new Set(actions.map(({ link }) => link)) });
  return dist;
}

export function buildCover() {
  const sources = loadSources(root);
  const output = mkdtempSync(join(safeDirectory(root, ".generated/previews"), "cover-"));
  return renderCover(output, sources);
}

function writeEditionPages(
  siteRoot: string,
  content: ReturnType<typeof prepareContent>,
  label: string,
) {
  for (const page of content.pages) {
    write(siteRoot, page.snapshot, page.source);
    const attribution = `\n\n---\n\n[Canonical English source](${page.sourceUrl}) · ${label} · commit \`${content.commit}\`\n`;
    const notice =
      page.status === "source-changed"
        ? "> この翻訳が参照した英語原文は、この版の原文と異なります。内容の確認が必要です。\n\n"
        : "";
    write(
      siteRoot,
      `content/${page.route}index.md`,
      `---\ntranslationFallback: ${page.status === "missing"}\n---\n\n${notice}${page.markdown}${attribution}`,
    );
  }
  for (const locale of locales) {
    const title =
      locale === "en" ? `gitlode ${label} documentation` : `gitlode ${label} ドキュメント`;
    const landing =
      content.pages
        .filter((p) => p.locale === locale)
        .map((p) => `- [${p.title.replace(/[\\\x60*{}\[\]()#+.!<>_]/g, "\\$&")}](/${p.route})`)
        .join("\n") + "\n";
    parseSafeMarkdown(landing);
    write(siteRoot, `content/${locale}/index.md`, `# ${title}\n\n${landing}`);
  }
  write(siteRoot, "content/index.md", "# gitlode\n\n[English](/en/) · [日本語](/ja/)\n");
}

export function prepareSite(edition?: string, options: EditionOptions = {}) {
  if (edition === undefined) {
    const sources = loadSources(root);
    edition = sources.defaultEdition ?? Object.keys(sources.editions)[0];
  }
  // VitePress adds the deployment base to site-root Markdown links.
  const content = prepareContent(root, edition, "/", options);
  const output = mkdtempSync(join(safeDirectory(root, ".generated/previews"), "run-"));
  const siteRoot = safeDirectory(output, "site");
  const { path, label } = content.versions[edition];
  const base = `/docs/${path}/`;
  const site: PreviewSite = {
    edition,
    base,
    versions: content.versions,
    navigation: content.navigation,
    combined: options.combined ?? false,
  };
  write(siteRoot, "site.json", JSON.stringify(site, null, 2));
  writeEditionPages(siteRoot, content, label);
  safeDirectory(siteRoot, ".vitepress/theme");
  for (const file of [
    "site.ts",
    "config.ts",
    "brand.ts",
    "mermaid.ts",
    "mermaid.css",
    "numbered-headings.ts",
    "theme/index.ts",
  ])
    cpSync(join(root, "site/vitepress", file), join(siteRoot, ".vitepress", file));
  copyBrandAssets(safeDirectory(siteRoot, "content/public"), navigationImages);
  const report = {
    edition,
    versions: content.versions,
    path,
    label,
    commit: content.commit,
    staging: content.staging,
    root: siteRoot,
    base,
    pages: content.pages.map(
      ({ source: _source, markdown: _markdown, title: _title, ...page }) => page,
    ),
  };
  write(output, "inputs.json", JSON.stringify(report, null, 2));
  return { output, report, navigation: content.navigation };
}

function routeWithinLocale({ locale, route }: Pick<PreparedPage, "locale" | "route">) {
  return route.slice(`${locale}/`.length);
}

function editionRoutes(pages: { route: string }[]) {
  return [...locales.map((locale) => `${locale}/`), ...pages.map((page) => page.route)];
}

/**
 * Combined builds link across editions and to the homepage. Check references
 * once those destinations share a root, while checking each theme in isolation.
 */
function buildEdition(edition: string, options: EditionOptions = {}) {
  const { output, report, navigation } = prepareSite(edition, options);
  const started = performance.now();
  runVitePress(report.root);
  const milliseconds = Math.round(performance.now() - started);
  const validation = options.combined
    ? undefined
    : validateOutput(join(report.root, "dist"), report.base, editionRoutes(report.pages), {
        editions: [report],
      });
  const localization = [];
  const rendering = [];
  for (const page of report.pages) {
    const html = readFileSync(join(report.root, "dist", page.route, "index.html"), "utf8");
    localization.push(
      validateLocalization(html, page.locale, routeWithinLocale(page), report.base, page.status),
    );
    rendering.push(
      validateRendering(
        html,
        readFileSync(join(report.root, page.snapshot), "utf8"),
        navigation.flatMap((g) => g.pages.map((p) => report.base + page.locale + "/" + p.route)),
      ),
    );
  }
  const build = { ...report, milliseconds, validation, localization, rendering };
  write(output, "build.json", JSON.stringify(build, null, 2));
  return { output, report: build };
}

function selectPreview(output: string) {
  const latest = join(root, ".generated/preview.json");
  if (existsSync(latest) && lstatSync(latest).isSymbolicLink())
    throw new Error("Unsafe preview pointer.");
  writeFileSync(latest, JSON.stringify({ output }, null, 2));
}

function renderDocsPage(title: string, links: string) {
  const icons = brandIconLinks("/docs/").map((attributes) => {
    const props = Object.entries(attributes).map(([name, value]) => `${name}="${value}"`);
    return `<link ${props.join(" ")}>`;
  });
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>${title}</title>
  ${icons.join("\n  ")}
  <style>
    body { margin: 0; font: 1rem/1.6 system-ui, sans-serif; }
    main { max-width: 40rem; margin: 3rem auto; padding: 0 1.5rem; }
    h1 { display: flex; align-items: center; gap: 0.75rem; line-height: 1.2; }
    h1 img { flex: none; }
  </style>
</head>
<body>
  <main>
    <h1><img src="/docs/${brandDirectory}/favicon.svg" alt="" width="48" height="48">${title}</h1>
    ${links}
  </main>
</body>
</html>`;
}

type EditionReport = ReturnType<typeof buildEdition>["report"];

function assembleDocs(docs: string, reports: EditionReport[]) {
  const expected = ["docs/"];
  const versionNavigation: ReturnType<typeof validateVersionNavigation>[] = [];
  for (const report of reports) {
    cpSync(join(report.root, "dist"), join(docs, report.path), {
      recursive: true,
      errorOnExist: true,
      force: false,
    });
    expected.push(...editionRoutes(report.pages).map((route) => `docs/${report.path}/${route}`));
    for (const locale of locales) {
      const routes = [
        "",
        ...report.pages.filter((p) => p.locale === locale).map(routeWithinLocale),
      ];
      for (const route of routes)
        versionNavigation.push(
          validateVersionNavigation(
            readFileSync(join(docs, report.path, locale, route, "index.html"), "utf8"),
            report.edition,
            locale,
            route,
            report.versions,
          ),
        );
    }
  }
  copyBrandAssets(docs);
  write(
    docs,
    "index.html",
    renderDocsPage(
      "gitlode documentation",
      reports
        .flatMap((report) =>
          locales.map(
            (locale) =>
              `<p><a href="/docs/${report.path}/${locale}/">${report.label} / ${locale}</a></p>`,
          ),
        )
        .join("") + '<p><a href="/">gitlode home</a></p>',
    ),
  );
  write(docs, "404.html", renderDocsPage("Not found", '<a href="/docs/">Documentation</a>'));
  write(docs, ".nojekyll", "");
  return { expected, versionNavigation };
}

/** Select the preview only after the requested build passes its static checks. */
export function buildSite(edition = "all") {
  if (edition !== "all") {
    const result = buildEdition(edition);
    selectPreview(result.output);
    return {
      editions: [result.report],
      warnings: result.report.validation?.translationLinkWarnings ?? [],
      message: `Built documentation: ${result.output}`,
    };
  }
  const sources = loadSources(root);
  const staging = stage(root, sources);
  const output = mkdtempSync(join(safeDirectory(root, ".generated/previews"), "combined-"));
  const dist = safeDirectory(output, "dist");
  const cover = renderCover(safeDirectory(output, "cover"), sources);
  cpSync(cover, dist, { recursive: true, errorOnExist: true, force: false });
  const docs = safeDirectory(dist, "docs");
  const reports = Object.keys(sources.editions).map((name) => {
    const result = buildEdition(name, { staging, combined: true });
    return { output: result.output, ...result.report };
  });
  const { expected, versionNavigation } = assembleDocs(docs, reports);
  const validation = validateOutput(dist, "/", expected, { editions: reports });
  write(
    output,
    "build.json",
    JSON.stringify(
      {
        edition: "all",
        root: output,
        base: "/",
        entry: "",
        staging,
        editions: reports,
        validation,
        versionNavigation,
      },
      null,
      2,
    ),
  );
  selectPreview(output);
  return {
    editions: reports,
    warnings: validation.translationLinkWarnings,
    message: `Built complete site preview: ${dist}`,
  };
}

function previewConfiguration(port = 4173) {
  const { output } = json<{ output: string }>(join(root, ".generated/preview.json"));
  const report = json<{
    edition: string;
    root: string;
    base: string;
    entry?: string;
    pages?: OutputEdition["pages"];
    editions?: OutputEdition[];
  }>(join(output, "build.json"));
  if (!report.root || !report.base)
    throw new Error("Rebuild with npm run site:build before previewing.");
  return {
    directory: join(report.root, "dist"),
    base: report.base,
    entry: report.entry ?? "en/",
    editions: report.editions ?? [{ base: report.base, pages: report.pages ?? [] }],
    port,
  };
}
export async function preview() {
  const config = previewConfiguration();
  const server = await startPreview(config.directory, config.base, config.port);
  console.log("Preview: " + server.url + config.entry);
  return server;
}
export async function verifySite() {
  const config = previewConfiguration(0);
  const probes: [string, number][] =
    config.base === "/"
      ? [
          ["", 200],
          ["docs/", 200],
          ["not-found/", 404],
        ]
      : [];
  for (const edition of config.editions) {
    const prefix = edition.base.slice(config.base.length);
    probes.push([`${prefix}en/`, 200], [`${prefix}ja/`, 200], [`${prefix}not-found/`, 404]);
    for (const page of edition.pages) probes.push([prefix + page.route, 200]);
  }
  await withPreviews([config], async ([server]) => {
    console.log("Owned verification port: " + server.port);
    for (const [path, expected] of probes) {
      const url = server.url + path;
      const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
      await response.arrayBuffer();
      if (response.status !== expected)
        throw new Error(`Unexpected HTTP status ${response.status}: ${url}`);
    }
    console.log("Verified: " + server.url);
  });
  console.log("Verification complete; all owned preview listeners and connections closed.");
}
