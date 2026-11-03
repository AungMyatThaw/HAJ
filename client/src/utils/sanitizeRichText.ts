// Keeps only the formatting the editor offers: bold, italic, underline, lists, line breaks.
// Everything else is removed: all attributes (so no onclick, no style, no links)
// and scripts, styles, frames and similar tags with their content.
// Always run saved rich text through this before showing it with dangerouslySetInnerHTML.

const ALLOWED_TAGS = new Set(["B", "STRONG", "I", "EM", "U", "UL", "OL", "LI", "BR", "P", "DIV", "SPAN"]);
const DROP_WITH_CONTENT = new Set([
  "SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "NOSCRIPT", "TEMPLATE", "SVG", "MATH",
]);

function copyClean(from: Node, to: Node) {
  from.childNodes.forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      to.appendChild(document.createTextNode(child.textContent ?? ""));
      return;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) return;

    const el = child as Element;
    const tag = el.tagName.toUpperCase();

    if (DROP_WITH_CONTENT.has(tag)) return;

    if (ALLOWED_TAGS.has(tag)) {
      const clean = document.createElement(tag.toLowerCase());
      copyClean(el, clean);
      to.appendChild(clean);
    } else {
      // Unknown tag: keep what is inside it, drop the tag itself
      copyClean(el, to);
    }
  });
}

export function sanitizeRichText(html: string | null | undefined): string {
  if (!html) return "";
  // DOMParser makes an inert document: nothing in it runs or loads
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out = document.createElement("div");
  copyClean(doc.body, out);
  return out.innerHTML;
}

// The text without any formatting. Used to find out if the description is really empty
// (the editor can leave things like <div><br></div> behind).
export function richTextToPlain(html: string | null | undefined): string {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  return (doc.body.textContent ?? "").replace(/\u00a0/g, " ").trim();
}