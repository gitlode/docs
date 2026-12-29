import assert from "node:assert/strict";
import test from "node:test";

import { createMarkdownRenderer } from "vitepress";

import {
  renderTranslationNotices,
  translationNotices,
} from "../site/vitepress/translation-notices.ts";
import { validateLocalization } from "../src/ssg/vitepress/validate-localization.ts";

const markdown = await createMarkdownRenderer(import.meta.dirname, {
  html: false,
  attrs: false,
  config: renderTranslationNotices,
});
const base = "/docs/next/";
const target = `${base}en/profiling/`;
const control = `<div class="VPNavBarTranslations"><a href="${target}">English</a></div>`;
const page = (body: string, switcher = control, lang = "ja") =>
  `<html lang="${lang}"><body>${switcher}<main>${body}</main></body></html>`;
const notice = `<div data-translation-notice="missing" class="warning custom-block" role="note" lang="ja" aria-label="Title">
  <p class="custom-block-title">Title</p><p>Message</p></div>`;
const english = '<div lang="en"><h1>Profiling</h1></div>';
const fallback = notice + english;
const validate = (html: string) => validateLocalization(html, "ja", "profiling/", base, "missing");

test("VitePress renders the corresponding Japanese notice before the document only once", async () => {
  for (const status of ["missing", "source-changed"] as const) {
    const { title, message } = translationNotices[status];
    const html = await markdown.renderAsync(
      `---\ntranslationStatus: ${status}\n---\n\n# Profiling`,
    );
    const result = validateLocalization(page(html), "ja", "profiling/", base, status);
    assert.equal(result.fallbackNotice, status === "missing");
    assert.equal(result.contentLanguage, status === "missing" ? "en" : "ja");
    const heading = html.indexOf("<h1");
    assert.ok(heading > 0);
    const beforeHeading = html.slice(0, heading);
    assert.ok(beforeHeading.includes(markdown.utils.escapeHtml(title)));
    assert.ok(beforeHeading.includes(markdown.utils.escapeHtml(message)));
    assert.equal(
      markdown.renderInline("Profiling", { frontmatter: { translationStatus: status } }),
      "Profiling",
    );
  }
});

test("VitePress leaves canonical pages, current translations and landing pages unchanged", async () => {
  for (const frontmatter of ["translationStatus: canonical", "translationStatus: current", ""]) {
    const html = await markdown.renderAsync(
      (frontmatter && `---\n${frontmatter}\n---\n\n`) + "# Guide",
    );
    assert.match(html, /^<h1 /);
    assert.doesNotMatch(html, /data-translation-notice|<div lang="en">/);
  }
});

test(`VitePress: validates Japanese fallback language and counterpart route`, () => {
  assert.deepEqual(validate(page(fallback)), {
    locale: "ja",
    status: "missing",
    languageSwitchTarget: target,
    fallbackNotice: true,
    contentLanguage: "en",
  });
});

test(`VitePress: rejects wrong document language and locale-home switching`, () => {
  assert.throws(() => validate(page(fallback, control, "en")), /expected html lang=ja/);
  assert.throws(
    () => validate(page(fallback, control.replace(target, `${base}en/`))),
    /missing same-page language switch/,
  );
  assert.throws(
    () => validate(page(`${fallback}<a href="${target}">Body link</a>`, "")),
    /missing same-page language switch/,
  );
});

test("VitePress requires a labeled warning with a title and message", () => {
  for (const invalid of [
    notice.replace("warning ", ""),
    notice.replace(" custom-block", ""),
    notice.replace('role="note"', ""),
    notice.replace('lang="ja"', 'lang="en"'),
    notice.replace('aria-label="Title"', 'aria-label="Other"'),
    notice.replace("custom-block-title", ""),
    notice.replaceAll("Title", ""),
    notice.replace("Message", " "),
    notice.replace("Message", "<script>Message</script>"),
  ])
    assert.throws(() => validate(page(invalid + english)), /invalid translation notice markup/);
});

test("VitePress marks only the fallback body as English", () => {
  for (const body of [
    english.replace('lang="en"', 'lang="ja"'),
    '<div lang="en"><h2>Section</h2></div><h1>Profiling</h1>',
  ])
    assert.throws(() => validate(page(notice + body)), /expected English body/);
  assert.throws(
    () => validateLocalization(page(english), "ja", "profiling/", base, "current"),
    /expected Japanese body/,
  );
});

test("language controls reject wrong-edition and obsolete candidate routes", () => {
  for (const wrong of [
    "/docs/stable/en/profiling/",
    "/docs/vitepress-v2/next/en/profiling/",
    "/docs/starlight/next/en/profiling/",
  ]) {
    assert.throws(
      () => validate(page(fallback, control.replace(target, wrong))),
      /missing same-page language switch/,
    );
  }
});

test("VitePress rejects duplicate, incorrect and unexpected translation notices", () => {
  assert.throws(() => validate(page(notice + fallback)), /duplicate translation notice/);
  assert.throws(
    () => validate(page(fallback.replace("missing", "source-changed"))),
    /unexpected translation notice/,
  );
  for (const status of ["current", "source-changed"] as const)
    assert.throws(
      () => validateLocalization(page(fallback), "ja", "profiling/", base, status),
      /unexpected translation notice/,
    );
  assert.throws(
    () =>
      validateLocalization(
        page(fallback, control.replace("/en/", "/ja/"), "en"),
        "en",
        "profiling/",
        base,
        "canonical",
      ),
    /unexpected translation notice/,
  );
});

test("VitePress ignores notice text in ordinary content and embedded page data", () => {
  for (const status of ["missing", "source-changed"] as const) {
    const { message } = translationNotices[status];
    const sample = `<p>${message}</p><pre><code>${message}</code></pre><script>${notice}</script>`;
    const body = status === "missing" ? english : "<h1>Profiling</h1>";
    assert.throws(
      () => validateLocalization(page(body + sample), "ja", "profiling/", base, status),
      /missing translation notice/,
    );
    validateLocalization(page("<h1>Profiling</h1>" + sample), "ja", "profiling/", base, "current");
  }
});

test(`VitePress: validates English-to-Japanese switching including locale landing pages`, () => {
  for (const route of ["profiling/", ""]) {
    const switcher = control.replace(target, `${base}ja/${route}`);
    assert.equal(
      validateLocalization(page("<h1>English</h1>", switcher, "en"), "en", route, base, "canonical")
        .languageSwitchTarget,
      `${base}ja/${route}`,
    );
  }
});
