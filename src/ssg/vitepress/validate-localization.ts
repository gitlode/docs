import { parse } from "parse5";

import type { PreparedPage } from "../../publishing/content.ts";
import { attr, hasClass, pageText } from "./html.ts";
import type { HtmlNode } from "./html.ts";

type Locale = PreparedPage["locale"];
type Status = PreparedPage["status"];

export interface LocalizationStatistics {
  locale: Locale;
  status: Status;
  languageSwitchTarget: string;
  fallbackNotice: boolean;
  contentLanguage: Locale;
}

/** Check the VitePress theme's actual locale controls and rendered fallback semantics. */
export function validateLocalization(
  html: string,
  locale: Locale,
  route: string,
  base: string,
  status: Status,
): LocalizationStatistics {
  const languageSwitchTarget = `${base}${locale === "en" ? "ja" : "en"}/${route}`;
  const notice = "このコンテンツはまだ日本語訳がありません。";
  const changedNotice =
    "この翻訳が参照した英語原文は、この版の原文と異なります。内容の確認が必要です。";
  let documentLanguage = "";
  let hasSwitch = false;
  let hasEnglishBody = false;
  let bodyText = "";

  function inspect(node: HtmlNode, inControl = false, inEnglishBody = false): void {
    if ("tagName" in node) {
      if (node.tagName === "html") documentLanguage = attr(node, "lang") ?? "";
      if (node.tagName === "body") bodyText = pageText(node);
      inControl ||= hasClass(node, "VPNavBarTranslations");
      if (inControl && node.tagName === "a" && attr(node, "href") === languageSwitchTarget)
        hasSwitch = true;
      inEnglishBody ||= node.tagName === "div" && attr(node, "lang") === "en";
      if (inEnglishBody && /^h[1-6]$/.test(node.tagName)) hasEnglishBody = true;
    }
    if ("childNodes" in node)
      for (const child of node.childNodes) inspect(child, inControl, inEnglishBody);
  }
  inspect(parse(html));
  const context = `VitePress: ${locale}/${route}`;
  if (documentLanguage !== locale)
    throw new Error(`${context}: expected html lang=${locale}, found ${documentLanguage}`);
  if (!hasSwitch)
    throw new Error(`${context}: missing same-page language switch to ${languageSwitchTarget}`);
  const fallbackNotice = bodyText.includes(notice);
  if (locale === "ja" && status === "missing") {
    if (!fallbackNotice) throw new Error(`${context}: missing Japanese fallback notice`);
    if (!hasEnglishBody) throw new Error(`${context}: missing English fallback body lang=en`);
  } else if (locale === "ja" && fallbackNotice) {
    throw new Error(`${context}: unexpected missing-translation notice for ${status} content`);
  }
  const sourceChangedNotice = bodyText.includes(changedNotice);
  if (locale === "ja" && status === "source-changed" && !sourceChangedNotice)
    throw new Error(`${context}: missing Japanese source-changed warning`);
  if (locale === "ja" && status !== "source-changed" && sourceChangedNotice)
    throw new Error(`${context}: unexpected source-changed warning for ${status} content`);
  return {
    locale,
    status,
    languageSwitchTarget,
    fallbackNotice,
    contentLanguage: locale === "ja" && status === "missing" ? "en" : locale,
  };
}
