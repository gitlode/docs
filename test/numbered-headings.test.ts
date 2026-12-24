import assert from "node:assert/strict";
import test from "node:test";

import { createMarkdownRenderer } from "vitepress";

import { addNumberedHeadingAliases } from "../site/vitepress/numbered-headings.ts";

const markdown = await createMarkdownRenderer(import.meta.dirname, {
  html: false,
  attrs: false,
  config: addNumberedHeadingAliases,
});

test("GitHub links to dotted sections reach the original VitePress heading", async () => {
  const links = await markdown.renderAsync("[Checks](/en/design/#43-enforcement)");
  const html = await markdown.renderAsync("### 4.3 Enforcement\n\n#### 4.3.12 Details");
  assert.match(links, /href="\/en\/design\/#_43-enforcement"/);
  assert.match(html, /<h3 id="_4-3-enforcement"[^>]*>4.3 Enforcement /);
  assert.match(html, /<a [^>]*href="#_4-3-enforcement"[^>]*id="_43-enforcement"/);
  assert.match(html, /id="_4312-details"/);
});

test("aliases never shadow heading IDs or guess between ambiguous section numbers", async () => {
  const html = await markdown.renderAsync(
    "## 4.3 Checks\n\n## 43 Checks\n\n## 1.23 Usage\n\n## 12.3 Usage\n\n## 4-5 Example",
  );
  assert.equal(html.match(/id="_43-checks"/g)?.length, 1);
  assert.match(html, /<h2 id="_43-checks"/);
  assert.doesNotMatch(html, /id="_123-usage"|id="_45-example"/);
});
