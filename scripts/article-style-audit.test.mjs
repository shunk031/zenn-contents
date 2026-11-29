import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const scriptPath = fileURLToPath(new URL("./article-style-audit.mjs", import.meta.url));
const repositoryPath = path.resolve(path.dirname(scriptPath), "..");

test("inline textlint directives exclude wrapped title text through an enable or end of file", (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "article-style-audit-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));

  const wrappedPath = path.join(directory, "wrapped.md");
  const unclosedPath = path.join(directory, "unclosed.md");
  const plainPath = path.join(directory, "plain.md");
  const quotedFencePath = path.join(directory, "quoted-fence.md");
  const listFencePath = path.join(directory, "list-fence.md");
  const listItemDirectivePath = path.join(directory, "list-item-directive.md");
  const orderedContinuationFencePath = path.join(directory, "ordered-continuation-fence.md");
  fs.writeFileSync(wrappedPath, [
    "---",
    'title: "<!-- textlint-disable ja-spacing/ja-space-between-half-and-full-width -->Codexの使い方<!-- textlint-enable ja-spacing/ja-space-between-half-and-full-width -->"',
    "---",
    "",
  ].join("\n"));
  fs.writeFileSync(unclosedPath, [
    "---",
    'title: "<!-- textlint-disable ja-spacing/ja-space-between-half-and-full-width -->Codexの使い方"',
    "---",
    "",
  ].join("\n"));
  fs.writeFileSync(plainPath, ["---", 'title: "Codexの使い方"', "---", ""].join("\n"));
  fs.writeFileSync(quotedFencePath, [
    "> ```md",
    "> [Codexの使い方](https://example.com)",
    "> <!-- textlint-disable -->",
    "> ```",
    "> <!-- textlint-disable -->",
    "",
  ].join("\n"));
  fs.writeFileSync(listFencePath, [
    "-   item with four-column content indentation",
    "",
    "    ```md",
    "    <!-- textlint-disable -->",
    "    [Codexの使い方](https://example.com)",
    "    ```",
    "123456789. item with eleven-column content indentation",
    "           ```md",
    "           <!-- textlint-disable -->",
    "           [Codexの使い方](https://example.com)",
    "           ```",
    "- parent list item",
    "    - nested list item",
    "      ```md",
    "      <!-- textlint-disable -->",
    "      [Codexの使い方](https://example.com)",
    "      ```",
    "- outside the fenced blocks",
    "  [Codexの使い方](https://example.com)",
    "  <!-- textlint-disable -->",
    "",
  ].join("\n"));
  fs.writeFileSync(listItemDirectivePath, "- <!-- textlint-disable -->\n");
  fs.writeFileSync(orderedContinuationFencePath, [
    "This paragraph continues with an ordered marker.",
    "2. This marker is still paragraph text.",
    "   ```md",
    "   <!-- textlint-disable -->",
    "   [Codexの使い方](https://example.com)",
    "```",
    "",
    "[Codexの使い方](https://example.com)",
    "<!-- textlint-disable -->",
    "",
  ].join("\n"));

  const wrapped = spawnSync(process.execPath, [scriptPath, wrappedPath], {
    cwd: repositoryPath,
    encoding: "utf8",
  });
  const unclosed = spawnSync(process.execPath, [scriptPath, unclosedPath], {
    cwd: repositoryPath,
    encoding: "utf8",
  });
  const plain = spawnSync(process.execPath, [scriptPath, plainPath], {
    cwd: repositoryPath,
    encoding: "utf8",
  });
  const quotedFence = spawnSync(process.execPath, [scriptPath, quotedFencePath], {
    cwd: repositoryPath,
    encoding: "utf8",
  });
  const listFence = spawnSync(process.execPath, [scriptPath, listFencePath], {
    cwd: repositoryPath,
    encoding: "utf8",
  });
  const listItemDirective = spawnSync(process.execPath, [scriptPath, listItemDirectivePath], {
    cwd: repositoryPath,
    encoding: "utf8",
  });
  const orderedContinuationFence = spawnSync(process.execPath, [scriptPath, orderedContinuationFencePath], {
    cwd: repositoryPath,
    encoding: "utf8",
  });

  assert.equal(wrapped.status, 0, wrapped.stderr);
  assert.doesNotMatch(wrapped.stderr, /half-full-width-space-outside-textlint/);
  assert.equal(unclosed.status, 0, unclosed.stderr);
  assert.doesNotMatch(unclosed.stderr, /half-full-width-space-outside-textlint/);
  assert.equal(plain.status, 1, plain.stderr);
  assert.match(plain.stderr, /half-full-width-space-outside-textlint/);
  assert.equal(quotedFence.status, 1, quotedFence.stderr);
  assert.doesNotMatch(quotedFence.stderr, /half-full-width-space-outside-textlint/);
  assert.doesNotMatch(quotedFence.stderr, /quoted-fence\.md:3: avoid-standalone-textlint-comment/);
  assert.match(quotedFence.stderr, /quoted-fence\.md:5: avoid-standalone-textlint-comment/);
  assert.equal(listFence.status, 1, listFence.stderr);
  assert.doesNotMatch(listFence.stderr, /list-fence\.md:(?:4|5|9|10|15|16):/);
  assert.match(listFence.stderr, /list-fence\.md:19: half-full-width-space-outside-textlint/);
  assert.match(listFence.stderr, /list-fence\.md:20: avoid-standalone-textlint-comment/);
  assert.equal(listItemDirective.status, 1, listItemDirective.stderr);
  assert.match(listItemDirective.stderr, /list-item-directive\.md:1: avoid-standalone-textlint-comment/);
  assert.equal(orderedContinuationFence.status, 1, orderedContinuationFence.stderr);
  assert.match(orderedContinuationFence.stderr, /ordered-continuation-fence\.md:8: half-full-width-space-outside-textlint/);
  assert.match(orderedContinuationFence.stderr, /ordered-continuation-fence\.md:9: avoid-standalone-textlint-comment/);
  assert.doesNotMatch(orderedContinuationFence.stderr, /ordered-continuation-fence\.md:(?:4|5):/);
});

test("adjacent heading audit uses Markdown heading nodes and ignores fenced examples", (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "article-style-audit-headings-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const articlePath = path.join(directory, "headings.md");
  fs.writeFileSync(articlePath, [
    "---",
    "title: Headings",
    "---",
    "# Section",
    "## Child section",
    "",
    "```md",
    "# Example parent",
    "## Example child",
    "```",
    "",
  ].join("\n"));

  const result = spawnSync(process.execPath, [scriptPath, articlePath], {
    cwd: repositoryPath,
    encoding: "utf8",
  });

  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /headings\.md:4: add-lead-before-subheading/);
  assert.doesNotMatch(result.stderr, /headings\.md:(?:8|9): add-lead-before-subheading/);
});

test("HTML comments between list items are detected without scanning code fences", (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "article-style-audit-list-comments-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const articlePath = path.join(directory, "list-comments.md");
  fs.writeFileSync(articlePath, [
    "- first item",
    "<!-- note -->",
    "<!-- second note -->",
    "- second item",
    "",
    "```md",
    "- fenced item",
    "<!-- ignored note -->",
    "- fenced item",
    "```",
    "",
  ].join("\n"));

  const result = spawnSync(process.execPath, [scriptPath, articlePath], {
    cwd: repositoryPath,
    encoding: "utf8",
  });

  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /list-comments\.md:2: avoid-html-comment-between-list-items/);
  assert.doesNotMatch(result.stderr, /list-comments\.md:8: avoid-html-comment-between-list-items/);
});

test("short prose paragraphs are checked only in scoped articles and exclude lead-ins and opening lines", (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "article-style-audit-short-paragraphs-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const articles = path.join(directory, "articles");
  fs.mkdirSync(articles);
  const scheduledPath = path.join(articles, "scheduled.md");
  const oldPath = path.join(articles, "old.md");
  const unpublishedPath = path.join(articles, "unpublished.md");
  fs.writeFileSync(scheduledPath, [
    "---",
    "published: true",
    "published_at: 2026-12-01",
    "---",
    "はじめまして。",
    "Advent Calendar begins today.",
    "https://example.com/calendar",
    "This paragraph has two sentences. It fails the rule.",
    "",
    "Examples follow.\n<!-- textlint-disable -->",
    "- first item",
    "",
    "Context. The table is as follows.",
    "header | value",
    "--- | ---",
    "cell | row",
    "",
    "This lead-in has one sentence.",
    "```text",
    "example",
    "```",
    "",
    "This lead-in has one sentence.",
    "    indented code",
    "",
    "This lead-in has one sentence.",
    "![figure][figure]",
    "[figure]: figure.png",
    "",
    "This lead-in has one sentence.",
    "```mermaid",
    "graph TD; A-->B;",
    "```",
    "",
    "This lead-in has one sentence.",
    "https://example.com/card",
    "",
    "He said, \"Go.\" Then he left. It worked.",
    "",
    "Use e.g. this method. It works.",
    "",
    "> quoted paragraph.",
    "Lazy continuation sentence.",
    "",
  ].join("\n"));
  fs.writeFileSync(oldPath, [
    "---",
    "published: true",
    "published_at: 2026-11-30",
    "---",
    "This published paragraph has one sentence.",
  ].join("\n"));
  fs.writeFileSync(unpublishedPath, [
    "---",
    "published: false",
    "---",
    "This unpublished paragraph has one sentence.",
  ].join("\n"));

  const result = spawnSync(process.execPath, [scriptPath, scheduledPath, oldPath, unpublishedPath], {
    cwd: repositoryPath,
    encoding: "utf8",
  });

  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /scheduled\.md:8: avoid-short-prose-paragraph/);
  assert.match(result.stderr, /scheduled\.md:41: avoid-short-prose-paragraph/);
  assert.match(result.stderr, /unpublished\.md:4: avoid-short-prose-paragraph/);
  assert.equal((result.stderr.match(/avoid-short-prose-paragraph/g) ?? []).length, 3, result.stderr);
});

test("image captions are exempt from the short prose paragraph audit", (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "article-style-audit-image-captions-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const articles = path.join(directory, "articles");
  fs.mkdirSync(articles);
  const articlePath = path.join(articles, "captions.md");
  fs.writeFileSync(articlePath, [
    "---",
    "published: true",
    "published_at: 2026-12-01",
    "---",
    "![figure](figure.png)",
    "*Figure caption*",
    "## Details",
    "This paragraph has one sentence.",
    "## Another section",
    "![second figure](second.png)",
    "_Second caption_",
    "## Third section",
    "![third figure](third.png)",
    "",
    "_Not a caption_",
    "## Final section",
    "This prose has one sentence.",
  ].join("\n"));

  const result = spawnSync(process.execPath, [scriptPath, articlePath], {
    cwd: repositoryPath,
    encoding: "utf8",
  });

  assert.equal(result.status, 1, result.stderr);
  assert.doesNotMatch(result.stderr, /captions\.md:6: avoid-short-prose-paragraph/);
  assert.match(result.stderr, /captions\.md:8: avoid-short-prose-paragraph/);
  assert.doesNotMatch(result.stderr, /captions\.md:11: avoid-short-prose-paragraph/);
  assert.match(result.stderr, /captions\.md:15: avoid-short-prose-paragraph/);
  assert.match(result.stderr, /captions\.md:17: avoid-short-prose-paragraph/);
  assert.equal((result.stderr.match(/avoid-short-prose-paragraph/g) ?? []).length, 3, result.stderr);
});
