import { createContext, useContext } from "react";
import en from "./en.json";
import es from "./es.json";
export const messages = { en, es };
export type Language = keyof typeof messages;
export const Locale = createContext(en);
export const useLocale = () => useContext(Locale);
export function initialLanguage(): Language {
  if (/\/es\/(index\.html)?$/.test(location.pathname)) return "es";
  try {
    const saved = localStorage.getItem("language");
    if (saved === "es" || saved === "en") return saved;
  } catch {}
  return navigator.language.startsWith("es") ? "es" : "en";
}
