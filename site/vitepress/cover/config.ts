import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { defineConfig } from "vitepress";

const root = resolve(import.meta.dirname, "..");
const actions = JSON.parse(readFileSync(resolve(root, "actions.json"), "utf8")) as {
  text: string;
  link: string;
  target: "_self";
}[];

export default defineConfig({
  title: "gitlode",
  lang: "en",
  base: "/",
  outDir: resolve(root, "dist"),
  transformPageData({ relativePath, frontmatter }) {
    if (relativePath === "index.md") frontmatter.hero.actions = actions;
  },
});
