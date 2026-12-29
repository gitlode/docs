import type { DefaultTreeAdapterMap } from "parse5";

export type HtmlNode = DefaultTreeAdapterMap["node"];
export type HtmlElement = DefaultTreeAdapterMap["element"];

export function attr(element: HtmlElement, name: string): string | undefined {
  return element.attrs.find((attribute) => attribute.name === name)?.value;
}

export function hasClass(element: HtmlElement, name: string): boolean {
  return attr(element, "class")?.split(/\s+/).includes(name) ?? false;
}

/** Embedded page data can contain the expected labels and notices even when the theme omits them. */
export function pageText(node: HtmlNode): string {
  if ("value" in node) return node.value;
  if ("tagName" in node && ["script", "style", "template"].includes(node.tagName)) return "";
  return "childNodes" in node ? node.childNodes.map(pageText).join("") : "";
}
