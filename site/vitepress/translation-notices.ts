import type { MarkdownRenderer } from "vitepress";

export const translationNotices = {
  missing: {
    title: "未翻訳のドキュメント",
    message: "このページにはまだ日本語訳がないため、英語の原文を表示しています。",
  },
  "source-changed": {
    title: "日本語訳についてのご注意",
    message:
      "このページの日本語訳は、英語の原文と内容が異なる場合があります。原文は言語メニューの「English」からご覧いただけます。",
  },
} as const;

export function renderTranslationNotices(md: MarkdownRenderer): void {
  const render = md.renderer.render.bind(md.renderer);
  md.renderer.render = (tokens, options, env) => {
    const html = render(tokens, options, env);
    const status: unknown = env.frontmatter?.translationStatus;
    if (status !== "missing" && status !== "source-changed") return html;
    // markdown-it also renders inline snippets with the page's frontmatter.
    if (tokens.length === 1 && tokens[0].type === "inline") return html;

    const notice = translationNotices[status];
    const title = md.utils.escapeHtml(notice.title);
    const body = status === "missing" ? `<div lang="en">${html}</div>\n` : html;
    return (
      `<div class="custom-block warning" role="note" aria-label="${title}" lang="ja" data-translation-notice="${status}">` +
      `<p class="custom-block-title">${title}</p><p>${md.utils.escapeHtml(notice.message)}</p>` +
      `</div>\n${body}`
    );
  };
}
