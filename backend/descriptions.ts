import sanitizeHtml from "sanitize-html";
import { decodeHTML } from "entities";
export function cleanDescription(input: string) {
  return sanitizeHtml(input, {
    allowedTags: [
      "p",
      "br",
      "h2",
      "h3",
      "h4",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "ul",
      "ol",
      "li",
      "blockquote",
      "span",
      "div",
      "table",
      "thead",
      "tbody",
      "tfoot",
      "tr",
      "td",
      "th",
      "colgroup",
      "col",
      "a",
    ],
    allowedAttributes: {
      "*": ["style"],
      a: ["href", "title"],
      td: ["style", "colspan", "rowspan", "colwidth"],
      th: ["style", "colspan", "rowspan", "colwidth"],
      col: ["span", "width"],
    },
    allowedSchemes: ["https", "http", "mailto"],
    allowProtocolRelative: false,
    allowedStyles: {
      "*": {
        "font-family": [/^[a-zA-Z0-9 ,"'-]{1,100}$/],
        "font-size": [/^(?:[8-9]|[1-6][0-9]|7[0-2])(?:px|pt)$/],
        "font-weight": [/^(normal|bold|[1-9]00)$/],
        "font-style": [/^(normal|italic)$/],
        "text-decoration": [/^(underline|line-through)$/],
        color: [/^#[0-9a-f]{3,8}$/i, /^rgba?\([0-9.,% ]+\)$/, /^[a-z]{3,20}$/i],
        "background-color": [
          /^#[0-9a-f]{3,8}$/i,
          /^rgba?\([0-9.,% ]+\)$/,
          /^[a-z]{3,20}$/i,
        ],
        "text-align": [/^(left|center|right)$/],
      },
    },
    transformTags: {
      font: (tag, attribs) => ({
        tagName: "span",
        attribs: { style: `font-family:${attribs.face || "Arial"}` },
      }),
    },
  });
}
export function descriptionText(html: string) {
  return decodeHTML(
    sanitizeHtml(html.replace(/<\/(p|div|h[234]|li|tr)>/g, "\n"), {
      allowedTags: [],
      allowedAttributes: {},
    }),
  ).trim();
}
