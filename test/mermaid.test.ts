import assert from "node:assert/strict";
import test from "node:test";

import { createMarkdownRenderer } from "vitepress";

import { renderMermaidFences } from "../site/vitepress/mermaid.ts";
import { validateRendering } from "../src/ssg/vitepress/validate-rendering.ts";

const markdown = await createMarkdownRenderer(import.meta.dirname, {
  html: false,
  attrs: false,
  config: renderMermaidFences,
});

test("VitePress renders Mermaid as SVG and preserves fenced source", async () => {
  const source = [
    "```mermaid",
    "flowchart LR",
    '  A["{{ status }}"] --> B[Complete]',
    '  click A "https://example.test/"',
    "```",
    "",
    "~~~mermaid",
    "gitGraph",
    '  commit id: "initial"',
    "~~~",
    "",
    "```ts",
    "const enabled = true;",
    "```",
  ].join("\n");
  const html = await markdown.renderAsync(source, { localeIndex: "ja" });

  assert.equal((html.match(/<div class="mermaid-diagram"[^>]* v-pre><svg/g) ?? []).length, 2);
  assert.match(html, /class="pele pele-flowchart"/);
  assert.match(html, /class="pele pele-gitGraph"/);
  assert.doesNotMatch(html, /<a\b[^>]*href="https:\/\/example\.test/);
  assert.match(html, /<details class="mermaid-source"><summary lang="ja">Mermaid のソース/);
  assert.equal(validateRendering(html, source, []).codeBlocks, 3);
});

test("VitePress keeps the normal code block and reports an invalid Mermaid diagram", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const source = "```mermaid\nunknown diagram type\n```\n";
  const html = await markdown.renderAsync(source, { relativePath: "en/guide/index.md" });

  assert.doesNotMatch(html, /mermaid-diagram|mermaid-source/);
  assert.equal(validateRendering(html, source, []).codeBlocks, 1);
  assert.equal(warn.mock.callCount(), 1);
  assert.match(String(warn.mock.calls[0].arguments[0]), /Mermaid.*en\/guide\/index\.md/);
});
