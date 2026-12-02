import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanDescription, descriptionText } from "../backend/descriptions.ts";
test("formatted descriptions retain safe headings, fonts and lists while stripping active content", () => {
  const clean = cleanDescription(
    '<h2>Features</h2><ul><li><b>Solid wood</b></li></ul><font face="Georgia">Care &amp; finish</font><script>alert(1)</script><img src=x onerror=alert(1)><span onclick="bad()" style="position:fixed;background:url(javascript:bad);font-family:Arial">Nice</span>',
  );
  assert.match(clean, /<h2>Features<\/h2>/);
  assert.match(clean, /<ul>/);
  assert.match(clean, /font-family:Georgia/);
  assert.doesNotMatch(
    clean,
    /<script|<img|onclick|position|background|javascript/,
  );
  assert.match(descriptionText(clean), /Care & finish/);
});

test("Office-style tables retain safe formatting without executable links or CSS", () => {
  const result = cleanDescription(
    '<table><tbody><tr><td colspan="2" style="text-align:center"><span style="font-family:Calibri;font-size:18pt;color:#123456;background-image:url(https://evil.test)">Specifications</span></td></tr></tbody></table><a href="javascript:alert(1)" onclick="evil()">Click</a>',
  );
  assert.match(result, /<table>/);
  assert.match(result, /colspan="2"/);
  assert.match(result, /font-family:Calibri/);
  assert.match(result, /font-size:18pt/);
  assert.doesNotMatch(result, /javascript|onclick|background-image|evil.test/);
});
