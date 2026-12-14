import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { defineConfig } from "vitepress";

import { brandHead, brandLogo } from "../brand.ts";

const root = resolve(import.meta.dirname, "..");
const base = "/";
const actions = JSON.parse(readFileSync(resolve(root, "actions.json"), "utf8")) as {
  text: string;
  link: string;
  target: "_self";
}[];

export default defineConfig({
  title: "gitlode",
  lang: "en",
  base,
  outDir: resolve(root, "dist"),
  head: [
    ...brandHead(base),
    ["style", {}, readFileSync(resolve(import.meta.dirname, "hero.css"), "utf8")],
  ],
  themeConfig: { logo: brandLogo },
  transformPageData({ relativePath, frontmatter }) {
    if (relativePath === "index.md") frontmatter.hero.actions = actions;
  },
});
