export type DescriptionSectionKind = "text" | "bullets" | "details";
export interface DescriptionSection {
  id: string;
  heading: string;
  kind: DescriptionSectionKind;
  body: string;
}

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ] || character,
  );

const contentLines = (body: string) =>
  body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

export function serializeDescriptionSections(sections: DescriptionSection[]) {
  return sections
    .filter((section) => section.heading.trim() || section.body.trim())
    .map((section) => {
      const heading = section.heading.trim()
        ? `<h2>${escapeHtml(section.heading.trim())}</h2>`
        : "";
      const lines = contentLines(section.body);
      if (section.kind === "bullets") {
        const items = lines
          .map(
            (line) => `<li>${escapeHtml(line.replace(/^[•*\-]\s*/, ""))}</li>`,
          )
          .join("");
        return heading + (items ? `<ul>${items}</ul>` : "");
      }
      if (section.kind === "details") {
        const rows = lines
          .map((line) => {
            const colon = line.indexOf(":");
            const label = colon < 0 ? line : line.slice(0, colon);
            const value = colon < 0 ? "" : line.slice(colon + 1);
            return `<tr><th>${escapeHtml(label.trim())}</th><td>${escapeHtml(value.trim())}</td></tr>`;
          })
          .join("");
        return heading + (rows ? `<table><tbody>${rows}</tbody></table>` : "");
      }
      return (
        heading + lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("")
      );
    })
    .join("");
}

const knownHeadings: Record<string, DescriptionSectionKind> = {
  "about this item": "text",
  overview: "text",
  description: "text",
  "key highlights": "bullets",
  highlights: "bullets",
  "product details": "details",
  details: "details",
  "care and important notes": "text",
  care: "text",
};

export function splitPastedDescription(input: string): DescriptionSection[] {
  const sections: DescriptionSection[] = [];
  let current: DescriptionSection | null = null;
  const trimmed = input.trim();
  const text =
    trimmed.startsWith('"') && trimmed.endsWith('"')
      ? trimmed.slice(1, -1).replace(/""/g, '"')
      : trimmed;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const kind = knownHeadings[line.toLowerCase().replace(/:$/, "")];
    if (kind) {
      current = {
        id: String(sections.length + 1),
        heading: line.replace(/:$/, ""),
        kind,
        body: "",
      };
      sections.push(current);
      continue;
    }
    if (!current) {
      current = { id: "1", heading: "About this item", kind: "text", body: "" };
      sections.push(current);
    }
    current.body +=
      (current.body ? "\n" : "") +
      (current.kind === "bullets" ? line.replace(/^[•*\-]\s*/, "") : line);
  }
  return sections;
}
