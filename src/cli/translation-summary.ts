import type { TranslationResult } from "../publishing/translations.ts";
import type { OutputEdition, TranslationLinkWarning } from "../publishing/validate-output.ts";

export function translationSummary(
  editions: readonly OutputEdition[],
  warnings: readonly TranslationLinkWarning[],
  docsBlob?: string,
) {
  const title = "Japanese translation summary";
  const text = [title];
  const markdown = [
    `### ${title}`,
    "",
    "| Edition | Total | Current | Source changed | Missing | Link warnings |",
    "| --- | ---: | ---: | ---: | ---: | ---: |",
  ];
  for (const { edition, pages } of editions) {
    const ja = pages.filter((page) => page.locale === "ja");
    const count = (status: TranslationResult["status"]) =>
      ja.filter((page) => page.status === status).length;
    const current = count("current");
    const changed = count("source-changed");
    const missing = count("missing");
    const links = warnings.filter((warning) => warning.edition === edition).length;
    text.push(
      `  ${edition}   total ${ja.length} | current ${current} | source-changed ${changed} | missing ${missing} | link warnings ${links}`,
    );
    markdown.push(
      `| ${edition} | ${ja.length} | ${current} | ${changed} | ${missing} | ${links} |`,
    );
  }

  function document(page: TranslationLinkWarning["from"]) {
    const path = `\`${page.sourcePath}\``;
    const link =
      docsBlob && page.translationPath ? `[${path}](${docsBlob}/${page.translationPath})` : path;
    return `${link} (${page.status}, [English](${page.sourceUrl}))`;
  }

  const details: string[] = [];
  if (warnings.length) {
    markdown.push(
      "",
      "#### Translation link warnings",
      "",
      "| Edition | Referring document | Target document | Missing fragment |",
      "| --- | --- | --- | --- |",
    );
  }
  for (const { edition, from, to, fragment } of warnings) {
    // Decoded fragments can contain control characters and Markdown delimiters.
    const anchor = "#" + fragment.replace(/[^\p{L}\p{M}\p{N}._-]/gu, encodeURIComponent);
    details.push(
      `Warning [${edition}] Missing fragment ${anchor}`,
      `  From ${from.sourcePath} (${from.status})`,
      `  To   ${to.sourcePath} (${to.status})`,
    );
    markdown.push(`| ${edition} | ${document(from)} | ${document(to)} | \`${anchor}\` |`);
  }
  return {
    text: text.join("\n"),
    details: details.join("\n"),
    markdown: markdown.join("\n") + "\n",
  };
}
