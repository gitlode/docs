import { parse } from "parse5";

import type { PreparedPage } from "../../publishing/content.ts";
import { attr, hasClass, pageText } from "./html.ts";
import type { HtmlElement, HtmlNode } from "./html.ts";

type Locale = PreparedPage["locale"];
type Status = PreparedPage["status"];

export interface LocalizationStatistics {
  locale: Locale;
  status: Status;
  languageSwitchTarget: string;
  fallbackNotice: boolean;
  contentLanguage: Locale;
}

function validateNotice(notice: HtmlElement, context: string): void {
  const [title, message] = notice.childNodes.filter((node) => "tagName" in node);
  const label = title && pageText(title).trim();
  if (
    notice.tagName !== "div" ||
    !hasClass(notice, "custom-block") ||
    !hasClass(notice, "warning") ||
    attr(notice, "role") !== "note" ||
    attr(notice, "lang") !== "ja" ||
    title?.tagName !== "p" ||
    !hasClass(title, "custom-block-title") ||
    !label ||
    attr(notice, "aria-label") !== label ||
    message?.tagName !== "p" ||
    !pageText(message).trim()
  )
    throw new Error(`${context}: invalid translation notice markup`);
}

/** Check the rendered language controls, translation notice and body language. */
export function validateLocalization(
  html: string,
  locale: Locale,
  route: string,
  base: string,
  status: Status,
): LocalizationStatistics {
  const context = `VitePress: ${locale}/${route}`;
  const languageSwitchTarget = `${base}${locale === "en" ? "ja" : "en"}/${route}`;
  const expectedNotice =
    locale === "ja" && (status === "missing" || status === "source-changed") ? status : undefined;
  let notice: typeof expectedNotice;
  let documentLanguage = "";
  let hasSwitch = false;
  let hasEnglishBody = false;

  function inspect(node: HtmlNode, inControl = false, inEnglishBody = false): void {
    if ("tagName" in node) {
      if (node.tagName === "html") documentLanguage = attr(node, "lang") ?? "";
      inControl ||= hasClass(node, "VPNavBarTranslations");
      if (inControl && node.tagName === "a" && attr(node, "href") === languageSwitchTarget)
        hasSwitch = true;
      const kind = attr(node, "data-translation-notice");
      if (kind !== undefined) {
        if (kind !== expectedNotice)
          throw new Error(
            `${context}: unexpected translation notice "${kind}" for ${status} content`,
          );
        if (notice) throw new Error(`${context}: duplicate translation notice`);
        validateNotice(node, context);
        notice = kind;
      }
      inEnglishBody ||= node.tagName === "div" && attr(node, "lang") === "en";
      if (inEnglishBody && node.tagName === "h1") hasEnglishBody = true;
    }
    if ("childNodes" in node)
      for (const child of node.childNodes) inspect(child, inControl, inEnglishBody);
  }
  inspect(parse(html));
  if (documentLanguage !== locale)
    throw new Error(`${context}: expected html lang=${locale}, found ${documentLanguage}`);
  if (!hasSwitch)
    throw new Error(`${context}: missing same-page language switch to ${languageSwitchTarget}`);
  if (expectedNotice && !notice)
    throw new Error(`${context}: missing translation notice for ${status} content`);
  const contentLanguage = expectedNotice === "missing" ? "en" : locale;
  if (locale === "ja" && hasEnglishBody !== (contentLanguage === "en"))
    throw new Error(
      `${context}: expected ${contentLanguage === "en" ? "English" : "Japanese"} body`,
    );
  return {
    locale,
    status,
    languageSwitchTarget,
    fallbackNotice: notice === "missing",
    contentLanguage,
  };
}
