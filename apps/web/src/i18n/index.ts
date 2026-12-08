import { ar, type Dict } from "./ar";
import { en } from "./en";

export type Lang = "ar" | "en";

const dicts: Record<Lang, Dict> = { ar, en };

export const t = (lang: Lang): Dict => dicts[lang];

export const dir = (lang: Lang): "rtl" | "ltr" =>
  lang === "ar" ? "rtl" : "ltr";

/** Home path for a locale: Arabic is the default at `/`. */
export const homeHref = (lang: Lang): string => (lang === "ar" ? "/" : "/en/");

export const otherLang = (lang: Lang): Lang => (lang === "ar" ? "en" : "ar");

/** Format digits for the locale (Arabic-Indic digits on the Arabic site). */
export const num = (lang: Lang, n: number): string =>
  new Intl.NumberFormat(lang === "ar" ? "ar-SD" : "en-US").format(n);
