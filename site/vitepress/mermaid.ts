import { PeleError, render } from "pele";
import type { MarkdownRenderer } from "vitepress";

export function renderMermaidFences(md: MarkdownRenderer): void {
  const fence = md.renderer.rules.fence;
  if (!fence) throw new Error("VitePress: missing code fence renderer.");

  md.renderer.rules.fence = (tokens, index, options, env, self) => {
    const token = tokens[index];
    const code = fence(tokens, index, options, env, self);
    if (token.info.trim() !== "mermaid") return code;

    let svg: string;
    try {
      ({ svg } = render(token.content, {
        idPrefix: `mermaid-${index}`,
        links: false,
        images: false,
        responsive: false,
      }));
    } catch (error) {
      const reason = error instanceof PeleError ? ` (${error.code})` : "";
      console.warn(
        `VitePress: Mermaid rendering failed in ${env.relativePath ?? "Markdown"}${reason}.`,
      );
      return code;
    }

    const summary =
      env.localeIndex === "ja"
        ? '<summary lang="ja">Mermaid のソース</summary>'
        : "<summary>Mermaid source</summary>";
    return (
      `<div class="mermaid-diagram" tabindex="0" v-pre>${svg}</div>\n` +
      `<details class="mermaid-source">${summary}\n${code}</details>\n`
    );
  };
}
