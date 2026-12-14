import type { DefaultTheme, HeadConfig } from "vitepress";

export const brandDirectory = "_brand";

export const brandLogo = {
  light: `/${brandDirectory}/mono-light.svg`,
  dark: `/${brandDirectory}/mono-dark.svg`,
  alt: "",
} satisfies DefaultTheme.ThemeableImage;

export function brandIconLinks(base: string): Record<string, string>[] {
  return [
    // Chromium can prefer an ICO with no declared size over the adaptive SVG.
    { rel: "icon", type: "image/x-icon", sizes: "32x32", href: `${base}favicon.ico` },
    {
      rel: "icon",
      type: "image/svg+xml",
      sizes: "any",
      href: `${base}${brandDirectory}/favicon.svg`,
    },
    {
      rel: "apple-touch-icon",
      sizes: "180x180",
      href: `${base}${brandDirectory}/apple-touch-icon.png`,
    },
  ];
}

export function brandHead(base: string): HeadConfig[] {
  return brandIconLinks(base).map((attributes) => ["link", attributes]);
}
