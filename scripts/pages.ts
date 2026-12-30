import { mkdir, readFile, writeFile } from "node:fs/promises";
import en from "../src/locales/en.json" with { type: "json" };
import es from "../src/locales/es.json" with { type: "json" };

const root = "https://jmbvdev.github.io/lunaby/";
const template = await readFile("dist/index.html", "utf8");
const escapeHtml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
await mkdir("dist/es", { recursive: true });
for (const [lang, copy] of Object.entries({ en, es })) {
  const directory = lang === "es" ? "es/" : "";
  const url = root + directory;
  const title = escapeHtml(copy.meta);
  const description = escapeHtml(copy.description);
  const alternate = `<link rel="alternate" hreflang="en" href="${root}">
<link rel="alternate" hreflang="es" href="${root}es/">
<link rel="alternate" hreflang="x-default" href="${root}">`;
  const page = template
    .replace('lang="en"', `lang="${lang}"`)
    .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
    .replace(/<meta name="description"[^>]+>/, `<meta name="description" content="${description}">`)
    .replace(/<link rel="canonical"[^>]+>/, `<link rel="canonical" href="${url}">${alternate}`)
    .replace(/<meta property="og:title"[^>]+>/, `<meta property="og:title" content="${title}">`)
    .replace(
      /<meta property="og:description"[^>]+>/,
      `<meta property="og:description" content="${description}">`,
    )
    .replace(/<meta property="og:url"[^>]+>/, `<meta property="og:url" content="${url}">`)
    .replace(
      /<main>.*?<\/main>/s,
      `<main><h1>Lunaby · ${escapeHtml(copy.hero)} ${escapeHtml(copy.made)} ${escapeHtml(copy.clear)}</h1>
 <p>${description}</p><h2>${escapeHtml(copy.how)}</h2>
 <p>${escapeHtml(copy.one)}</p><p>${escapeHtml(copy.two)}</p><p>${escapeHtml(copy.three)}</p>
 <a href="${root}">English</a> · <a href="${root}es/">ES</a> · <a href="https://github.com/jmbvdev/lunaby">GitHub</a></main>`,
    )
    .replaceAll('="./', directory ? '="../' : '="./');
  await writeFile(`dist/${directory}index.html`, page);
}
await writeFile(
  "dist/sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>${root}</loc></url><url><loc>${root}es/</loc></url>
</urlset>`,
);
