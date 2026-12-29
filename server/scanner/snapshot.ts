import { parse, serialize, type DefaultTreeAdapterMap } from "parse5";

// Build an inert representation. Only trusted axe runs in the offline browser.
const blocked = new Set(
  "script iframe frame frameset object embed base meta link template noscript portal fencedframe audio video source track".split(
    " ",
  ),
);
const allowed = new Set(
  "id class lang dir role type for title alt width height name tabindex hidden disabled readonly required checked selected multiple placeholder autocomplete scope headers colspan rowspan style open inert controls contenteditable".split(
    " ",
  ),
);
export function snapshot(html: string) {
  const document = parse(html);
  let remaining = 2500;
  function prune(parent: DefaultTreeAdapterMap["parentNode"], depth: number) {
    if (depth > 60) throw new Error("Page too deep");
    parent.childNodes = parent.childNodes.filter((node) => {
      if (--remaining < 0) throw new Error("Page too complex");
      if (!("tagName" in node))
        return node.nodeName === "#text" || node.nodeName === "#documentType";
      if (blocked.has(node.tagName) || node.namespaceURI !== "http://www.w3.org/1999/xhtml")
        return false;
      node.attrs = node.attrs.filter((a) => {
        if (a.name === "href" && node.tagName === "a") {
          a.value = "#";
          return true;
        }
        if (a.name === "src" && node.tagName === "img") {
          a.value = "about:blank";
          return true;
        }
        return allowed.has(a.name) || a.name.startsWith("aria-");
      });
      prune(node, depth + 1);
      return true;
    });
  }
  prune(document, 0);
  return serialize(document).replace(
    "<head>",
    `<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">`,
  );
}
