import type { MarkdownRenderer } from "vitepress";

/** GitHub drops the dots in section numbers. VitePress turns them into hyphens. */
export function addNumberedHeadingAliases(md: MarkdownRenderer): void {
  md.core.ruler.after("anchor", "numbered_heading_aliases", ({ tokens }) => {
    const aliases = new Map<string, (typeof tokens)[number] | null>();
    for (const [index, heading] of tokens.entries()) {
      if (heading.type !== "heading_open") continue;
      const id = heading.attrGet("id");
      if (!id) continue;
      // Reserve canonical IDs even if an earlier heading proposed the same alias.
      aliases.set(id, null);
      const inline = tokens[index + 1];
      const number = /^(\d+(?:\.\d+)+)\s/.exec(inline.content)?.[1];
      if (!number) continue;
      const prefix = `_${number.replaceAll(".", "-")}-`;
      if (!id.startsWith(prefix)) continue;
      const alias = `_${number.replaceAll(".", "")}-${id.slice(prefix.length)}`;
      const permalink = inline.children?.find(
        (child) => child.type === "link_open" && child.attrGet("class") === "header-anchor",
      );
      if (permalink) aliases.set(alias, aliases.has(alias) ? null : permalink);
    }
    // Use the existing permalink at the heading position. Keep its href and the heading ID.
    for (const [id, permalink] of aliases) permalink?.attrSet("id", id);
  });
}
