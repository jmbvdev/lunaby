export const repo = "https://github.com/jmbvdev/lunaby";
export const demo = import.meta.env.MODE === "demo";
const spanishPath = /\/es\/(index\.html)?$/.test(location.pathname);
export const appRoot = new URL(spanishPath ? "../" : "./", location.href);
// Resolve the icon once, before the first locale change can move the page to /es/.
if (demo)
  document
    .querySelector('link[rel="icon"]')
    ?.setAttribute("href", new URL("moon.svg", appRoot).href);
export function syncLocation(language: "en" | "es", title: string, description: string) {
  if (!demo) return;
  const url = new URL(language === "es" ? "es/" : "./", appRoot);
  url.hash = location.hash;
  if (location.pathname !== url.pathname) history.replaceState(null, "", url);
  const canonical = document.querySelector<HTMLLinkElement>(`link[hreflang="${language}"]`)?.href;
  if (!canonical) return;
  document.querySelector('link[rel="canonical"]')?.setAttribute("href", canonical);
  for (const [key, value] of Object.entries({ title, description, url: canonical })) {
    document.querySelector(`meta[property="og:${key}"]`)?.setAttribute("content", value);
  }
}
