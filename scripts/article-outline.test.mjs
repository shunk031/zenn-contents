import assert from "node:assert/strict";
import { extractOutline, isLeadInParagraph, parseProseBlocks, sentenceParts } from "./article-outline.mjs";
import test from "node:test";

test("extracts prose openings and skips Markdown blocks", () => {
  const outline = extractOutline([
    "---", "title: Front matter", "---", "# Main heading", "First sentence. Second sentence.", "", "One sentence.",
    "```md", "## Code heading", "Code sentence.", "```", "- List sentence.", "Head A | Head B", "--- | ---", "row | value",
    "![figure][figure]", "[figure]: image.png", "Inline image ![image](image.png) remains.",
    "https://example.com/card", "[^note]: 脚注の定義です。", "> Quoted sentence.", "Lazy quoted continuation.",
    "", "Use e.g. this method. It works.", "## Next heading", "Last sentence.",
  ].join("\n"));
  assert.deepEqual(outline, ["# Main heading", "  First sentence.", "  [1文] One sentence.", "  [1文] Inline image remains.", "  Use e.g. this method.", "## Next heading", "  [1文] Last sentence."]);
});
const leadIn = (text) => { const [block, next] = parseProseBlocks(text); return isLeadInParagraph(block, next); };
test("attaches trailing footnotes to the preceding sentence", () => assert.deepEqual([sentenceParts("動画です。[^demo-kit]  "), sentenceParts("「引用です。」[^source]")], [["動画です。[^demo-kit]"], ["「引用です。」[^source]"]]));
test("recognizes generic introductions but not substring matches", () => { assert.ok(leadIn("Context. Here are the steps:\n\n- item")); assert.equal(leadIn("Context. There are three caveats.\n\n- unrelated item"), false); });
test("ignores multiline textlint comments between introductions and lists", () => assert.ok(leadIn("Examples follow.\n\n<!-- textlint-disable\ncomment\n-->\n- item")));
