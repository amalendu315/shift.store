import { useState } from "react";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { DescriptionEditor } from "./description-editor";
import {
  serializeDescriptionSections,
  splitPastedDescription,
  type DescriptionSection,
  type DescriptionSectionKind,
} from "./description-sections-model";

function nextSection(kind: DescriptionSectionKind): DescriptionSection {
  return {
    id: crypto.randomUUID(),
    heading:
      kind === "bullets"
        ? "Key highlights"
        : kind === "details"
          ? "Product details"
          : "New section",
    kind,
    body: "",
  };
}

function sectionsFromHtml(html: string): DescriptionSection[] | null {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const nodes = Array.from(doc.body.children);
  if (
    !nodes.length ||
    nodes[0].tagName !== "H2" ||
    doc.body.querySelector(
      "[style], h3, h4, blockquote, strong, em, a, ol, colgroup",
    )
  )
    return null;
  if (nodes.some((node) => !["H2", "P", "UL", "TABLE"].includes(node.tagName)))
    return null;
  const result: DescriptionSection[] = [];
  for (const node of nodes) {
    if (node.tagName === "H2") {
      result.push({
        id: crypto.randomUUID(),
        heading: node.textContent?.trim() || "Section",
        kind: "text",
        body: "",
      });
      continue;
    }
    const current = result.at(-1);
    if (!current) return null;
    if (node.tagName === "UL") {
      if (current.body) return null;
      current.kind = "bullets";
      current.body = Array.from(node.querySelectorAll("li"))
        .map((item) => item.textContent?.trim() || "")
        .filter(Boolean)
        .join("\n");
    } else if (node.tagName === "TABLE") {
      if (current.body) return null;
      current.kind = "details";
      current.body = Array.from(node.querySelectorAll("tr"))
        .map((row) => {
          const cells = row.querySelectorAll("th,td");
          return cells.length
            ? `${cells[0].textContent?.trim() || ""}: ${cells[1]?.textContent?.trim() || ""}`
            : "";
        })
        .filter(Boolean)
        .join("\n");
    } else {
      if (current.kind !== "text") return null;
      current.body +=
        (current.body ? "\n" : "") + (node.textContent?.trim() || "");
    }
  }
  return result;
}

function textFromRichHtml(html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return Array.from(doc.body.children)
    .map((node) => {
      if (node.tagName === "UL" || node.tagName === "OL")
        return Array.from(node.querySelectorAll("li"))
          .map((item) => `• ${item.textContent?.trim() || ""}`)
          .join("\n");
      if (node.tagName === "TABLE")
        return Array.from(node.querySelectorAll("tr"))
          .map((row) =>
            Array.from(row.querySelectorAll("th,td"))
              .map((cell) => cell.textContent?.trim() || "")
              .join(": "),
          )
          .join("\n");
      return node.textContent?.trim() || "";
    })
    .filter(Boolean)
    .join("\n\n");
}

export function DescriptionSectionsEditor({
  initialHtml,
  plain,
  onChange,
}: {
  initialHtml?: string;
  plain?: string;
  onChange: (html: string) => void;
}) {
  const [parsed] = useState(() =>
    initialHtml ? sectionsFromHtml(initialHtml) : null,
  );
  const [mode, setMode] = useState<"sections" | "rich">(
    initialHtml && !parsed ? "rich" : "sections",
  );
  const [sections, setSections] = useState<DescriptionSection[]>(
    () =>
      parsed ||
      (plain
        ? [
            {
              id: crypto.randomUUID(),
              heading: "About this item",
              kind: "text",
              body: plain,
            },
          ]
        : [nextSection("text"), nextSection("bullets")]),
  );
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");

  const update = (next: DescriptionSection[]) => {
    setSections(next);
    onChange(serializeDescriptionSections(next));
  };
  const setSection = (id: string, patch: Partial<DescriptionSection>) =>
    update(
      sections.map((section) =>
        section.id === id ? { ...section, ...patch } : section,
      ),
    );
  const move = (index: number, direction: -1 | 1) => {
    const next = [...sections];
    [next[index], next[index + direction]] = [
      next[index + direction],
      next[index],
    ];
    update(next);
  };
  if (mode === "rich")
    return (
      <div className="description-section-editor">
        <p className="muted">
          This product has custom formatting. Edit it below, or convert its text
          into sections.
        </p>
        <button
          type="button"
          className="btn secondary"
          onClick={() => {
            if (
              !window.confirm(
                "Convert this description to sections? Custom formatting and tables may change.",
              )
            )
              return;
            const text = textFromRichHtml(initialHtml || "") || plain || "";
            const next = splitPastedDescription(text);
            update(next.length ? next : [nextSection("text")]);
            setMode("sections");
          }}
        >
          Convert to sections
        </button>
        <DescriptionEditor
          initialHtml={initialHtml}
          plain={plain}
          onChange={onChange}
        />
      </div>
    );

  return (
    <div className="description-section-editor">
      <p className="muted">
        Each heading, list and details table is formatted automatically on the
        storefront.
      </p>
      {sections.map((section, index) => (
        <div className="description-section-card" key={section.id}>
          <div className="description-section-head">
            <strong>Section {index + 1}</strong>
            <div>
              <button
                type="button"
                aria-label={`Move section ${index + 1} up`}
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                <ChevronUp size={16} />
              </button>
              <button
                type="button"
                aria-label={`Move section ${index + 1} down`}
                disabled={index === sections.length - 1}
                onClick={() => move(index, 1)}
              >
                <ChevronDown size={16} />
              </button>
              <button
                type="button"
                aria-label={`Remove section ${index + 1}`}
                onClick={() =>
                  update(sections.filter((item) => item.id !== section.id))
                }
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
          <div className="description-section-fields">
            <label>
              Heading
              <input
                value={section.heading}
                maxLength={100}
                onChange={(event) =>
                  setSection(section.id, { heading: event.target.value })
                }
                placeholder="e.g. Key highlights"
              />
            </label>
            <label>
              Format
              <select
                value={section.kind}
                onChange={(event) =>
                  setSection(section.id, {
                    kind: event.target.value as DescriptionSectionKind,
                  })
                }
              >
                <option value="text">Paragraphs</option>
                <option value="bullets">Bullet list</option>
                <option value="details">Details table</option>
              </select>
            </label>
          </div>
          <label>
            {section.kind === "bullets"
              ? "Highlights, one per line"
              : section.kind === "details"
                ? "Details, one Label: Value per line"
                : "Text, one paragraph per line"}
            <textarea
              rows={section.kind === "text" ? 4 : 5}
              value={section.body}
              onChange={(event) =>
                setSection(section.id, { body: event.target.value })
              }
              placeholder={
                section.kind === "bullets"
                  ? "Easy to display\nWorks with neutral interiors"
                  : section.kind === "details"
                    ? "Product type: Decorative vase\nSuggested placement: Shelf"
                    : "Describe this part of the product."
              }
            />
          </label>
        </div>
      ))}
      <div className="description-add-actions">
        <button
          type="button"
          onClick={() => update([...sections, nextSection("text")])}
        >
          <Plus size={15} /> Add text section
        </button>
        <button
          type="button"
          onClick={() => update([...sections, nextSection("bullets")])}
        >
          <Plus size={15} /> Add highlights
        </button>
        <button
          type="button"
          onClick={() => update([...sections, nextSection("details")])}
        >
          <Plus size={15} /> Add details
        </button>
      </div>
      <button
        type="button"
        className="description-import-toggle"
        aria-expanded={importOpen}
        onClick={() => setImportOpen(!importOpen)}
      >
        Paste a complete description
      </button>
      {importOpen && (
        <div className="description-import">
          <label>
            Paste description text
            <textarea
              rows={8}
              value={importText}
              onChange={(event) => setImportText(event.target.value)}
              placeholder="About this item\n...\n\nKey highlights\n..."
            />
          </label>
          <button
            type="button"
            className="btn secondary"
            disabled={!importText.trim()}
            onClick={() => {
              const next = splitPastedDescription(importText);
              if (next.length)
                update(
                  next.map((section) => ({
                    ...section,
                    id: crypto.randomUUID(),
                  })),
                );
              setImportText("");
              setImportOpen(false);
            }}
          >
            Create sections from text
          </button>
        </div>
      )}
    </div>
  );
}
