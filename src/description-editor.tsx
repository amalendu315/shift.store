import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TextStyleKit } from "@tiptap/extension-text-style";
import TextAlign from "@tiptap/extension-text-align";
import { TableKit } from "@tiptap/extension-table";
import DOMPurify from "dompurify";
function pastedHTML(html: string) {
  const doc = new DOMParser().parseFromString(
    DOMPurify.sanitize(html, {
      FORBID_TAGS: ["img", "iframe", "script", "style"],
      FORBID_ATTR: ["id"],
    }),
    "text/html",
  );
  doc.querySelectorAll("font").forEach((font) => {
    const span = doc.createElement("span");
    span.style.fontFamily = font.getAttribute("face") || "";
    span.style.color = font.getAttribute("color") || "";
    span.innerHTML = font.innerHTML;
    font.replaceWith(span);
  });
  doc.querySelectorAll("p[style],td[style],th[style]").forEach((el) => {
    const node = el as HTMLElement;
    if (node.querySelector("p,div,table")) return;
    const span = doc.createElement("span");
    for (const prop of [
      "font-family",
      "font-size",
      "font-weight",
      "font-style",
      "color",
      "background-color",
    ])
      span.style.setProperty(prop, node.style.getPropertyValue(prop));
    span.innerHTML = node.innerHTML;
    node.replaceChildren(span);
  });
  // Word's list paragraphs often arrive as styled paragraphs rather than semantic lists.
  doc
    .querySelectorAll(
      "p.MsoListParagraph, p.MsoListParagraphCxSpFirst, p.MsoListParagraphCxSpMiddle, p.MsoListParagraphCxSpLast",
    )
    .forEach((p) => {
      const list = doc.createElement(
        /^\s*\d+[.)]/.test(p.textContent || "") ? "ol" : "ul",
      );
      const li = doc.createElement("li");
      li.innerHTML = p.innerHTML.replace(/^\s*(?:[•·]|\d+[.)])\s*/, "");
      list.append(li);
      p.replaceWith(list);
    });
  return doc.body.innerHTML;
}
export function DescriptionEditor({
  initialHtml,
  plain,
  onChange,
}: {
  initialHtml?: string;
  plain?: string;
  onChange: (html: string) => void;
}) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        link: { openOnClick: false },
      }),
      TextStyleKit,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TableKit.configure({ table: { resizable: true } }),
    ],
    content: initialHtml || {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: plain ? [{ type: "text", text: plain }] : [],
        },
      ],
    },
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
    editorProps: {
      attributes: {
        class: "product-rich-text description-input",
        "aria-label": "Product description",
        role: "textbox",
        "aria-multiline": "true",
      },
      transformPastedHTML: pastedHTML,
    },
  });
  if (!editor) return <p>Loading editor…</p>;
  const run = (command: () => void) => {
    command();
  };
  return (
    <div className="description-editor">
      <div
        className="description-toolbar"
        role="toolbar"
        aria-label="Description formatting"
      >
        <select
          aria-label="Description text style"
          defaultValue="p"
          onChange={(e) =>
            e.target.value === "p"
              ? editor.chain().focus().setParagraph().run()
              : editor
                  .chain()
                  .focus()
                  .toggleHeading({ level: Number(e.target.value) as 2 | 3 | 4 })
                  .run()
          }
        >
          <option value="p">Paragraph</option>
          <option value="2">Heading</option>
          <option value="3">Subheading</option>
          <option value="4">Small heading</option>
        </select>
        <select
          aria-label="Description font"
          defaultValue="Arial"
          onChange={(e) =>
            editor.chain().focus().setFontFamily(e.target.value).run()
          }
        >
          {[
            "Arial",
            "Calibri",
            "Aptos",
            "Georgia",
            "Verdana",
            "Times New Roman",
          ].map((font) => (
            <option key={font}>{font}</option>
          ))}
        </select>
        <select
          aria-label="Font size"
          defaultValue="16px"
          onChange={(e) =>
            editor.chain().focus().setFontSize(e.target.value).run()
          }
        >
          {["12px", "14px", "16px", "18px", "24px", "32px"].map((size) => (
            <option key={size}>{size}</option>
          ))}
        </select>
        <input
          aria-label="Text color"
          type="color"
          onChange={(e) =>
            editor.chain().focus().setColor(e.target.value).run()
          }
        />
        {(
          [
            ["Bold", () => editor.chain().focus().toggleBold().run()],
            ["Italic", () => editor.chain().focus().toggleItalic().run()],
            ["Underline", () => editor.chain().focus().toggleUnderline().run()],
            [
              "Bullet list",
              () => editor.chain().focus().toggleBulletList().run(),
            ],
            [
              "Numbered list",
              () => editor.chain().focus().toggleOrderedList().run(),
            ],
            [
              "Table",
              () =>
                editor
                  .chain()
                  .focus()
                  .insertTable({ rows: 3, cols: 2, withHeaderRow: true })
                  .run(),
            ],
            ["Add row", () => editor.chain().focus().addRowAfter().run()],
            ["Delete table", () => editor.chain().focus().deleteTable().run()],
            ["Undo", () => editor.chain().focus().undo().run()],
            ["Redo", () => editor.chain().focus().redo().run()],
            [
              "Clear format",
              () => editor.chain().focus().unsetAllMarks().clearNodes().run(),
            ],
          ] as [string, () => void][]
        ).map(([label, command]) => (
          <button
            key={label}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => run(command)}
          >
            {label}
          </button>
        ))}
      </div>
      <EditorContent editor={editor} />
      <small>
        Paste formatted text or tables from Word, Excel or PowerPoint. Supported
        text formatting is retained; scripts, embedded objects and pasted images
        are removed. Add photos in Product photos.
      </small>
    </div>
  );
}
