import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanDescription, descriptionText } from "../backend/descriptions.ts";
import {
  serializeDescriptionSections,
  splitPastedDescription,
} from "../src/description-sections-model.ts";

test("pasted product copy becomes headings, highlights and a details table", () => {
  const sections = splitPastedDescription(`About this item
A simple vase for a shelf.

Key highlights
• Floral shape
• Easy to display

Product details
Category: Home decor
Finish: Matte

Care and important notes
Wipe with a dry cloth.`);
  assert.deepEqual(
    sections.map((section) => section.kind),
    ["text", "bullets", "details", "text"],
  );
  const html = cleanDescription(serializeDescriptionSections(sections));
  assert.match(html, /<h2>Key highlights<\/h2><ul><li>Floral shape<\/li>/);
  assert.match(html, /<th>Category<\/th><td>Home decor<\/td>/);
  assert.match(descriptionText(html), /Wipe with a dry cloth/);
});

test("section serialization escapes text and leaves empty sections out", () => {
  const html = serializeDescriptionSections([
    { id: "1", heading: "About <this>", kind: "text", body: "Safe & simple" },
    { id: "2", heading: "", kind: "bullets", body: "" },
  ]);
  assert.equal(html, "<h2>About &lt;this&gt;</h2><p>Safe &amp; simple</p>");
});

test("a quoted multiline spreadsheet cell still splits into sections", () => {
  const sections = splitPastedDescription(
    '"About this item\nA vase.\n\nKey highlights\n• Floral shape"',
  );
  assert.equal(sections.length, 2);
  assert.equal(sections[0].body, "A vase.");
  assert.equal(sections[1].body, "Floral shape");
});
