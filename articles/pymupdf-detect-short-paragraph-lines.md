---
title: "LaTeX 論文の runt line (段落末尾の短い行) を PyMuPDF で検出する"
emoji: "📄"
type: "tech"
topics:
  - "latex"
  - "python"
  - "pymupdf"
  - "pdf"
published: false
---

こんにちは [@shunk031](https://twitter.com/shunk031) です。LaTeX で論文を書いていると、段落の最終行に 2〜3 文字だけ残ってしまうことがあります。ページ数に制限のある論文だと、たった数文字のために 1 行分の紙面を使ってしまうのはもったいないですよね。

組版では、短い単語やその一部だけが段落の最終行に残った行を runt (runt line)[^runt] と呼びます。runt line は通常のコンパイルでは警告されません。PDF を目視で探すのも地味に面倒なので、Python で runt line の候補を検出し、赤枠を付けてみました。

```html-embed
<svg viewBox="0 0 340 163" width="100%" role="img" aria-label="2段組のPDFと、短い段落末尾行を赤枠で囲ったPDFの模式図">
  <g fill="white" stroke="#9ca3af">
    <rect x="8" y="5" width="145" height="129" rx="3" />
    <rect x="187" y="5" width="145" height="129" rx="3" />
  </g>
  <g stroke="#334155" stroke-width="3" stroke-linecap="round">
    <path d="M36 16 H125 M215 16 H304" />
  </g>
  <g fill="none" stroke="#94a3b8" stroke-width="2.5" stroke-linecap="round">
    <g>
      <path d="M17 28 H76 M17 33 H74 M17 38 H76 M17 43 H72 M17 48 H24 M17 58 H76 M17 63 H73 M17 68 H76 M17 73 H62 M17 83 H76 M17 88 H72 M17 93 H76 M17 98 H76 M17 103 H47 M17 113 H76 M17 118 H51" />
      <path d="M85 28 H144 M85 33 H142 M85 38 H144 M85 43 H126 M85 53 H144 M85 58 H142 M85 63 H144 M85 68 H139 M85 73 H93 M85 83 H144 M85 88 H141 M85 93 H144 M85 98 H142 M85 103 H113 M85 113 H144 M85 118 H127" />
    </g>
    <g transform="translate(179 0)">
      <path d="M17 28 H76 M17 33 H74 M17 38 H76 M17 43 H72 M17 48 H24 M17 58 H76 M17 63 H73 M17 68 H76 M17 73 H62 M17 83 H76 M17 88 H72 M17 93 H76 M17 98 H76 M17 103 H47 M17 113 H76 M17 118 H51" />
      <path d="M85 28 H144 M85 33 H142 M85 38 H144 M85 43 H126 M85 53 H144 M85 58 H142 M85 63 H144 M85 68 H139 M85 73 H93 M85 83 H144 M85 88 H141 M85 93 H144 M85 98 H142 M85 103 H113 M85 113 H144 M85 118 H127" />
    </g>
  </g>
  <g fill="#fecaca" fill-opacity=".3" stroke="#dc2626" stroke-width="1.3">
    <rect x="193" y="44" width="13" height="8" rx="1" />
    <rect x="261" y="69" width="14" height="8" rx="1" />
  </g>
  <g fill="currentColor" text-anchor="middle" font-size="12">
    <text x="80" y="153">入力 PDF</text>
    <text x="259" y="153">短い行を検出</text>
  </g>
  <path d="M159 69 H180 M175 64 L180 69 L175 74" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
</svg>
<style>
svg { display: block; max-width: 560px; margin: 8px auto; color: #334155; }
[data-theme="dark"] svg { color: #e2e8f0; }
</style>
```

LuaLaTeX であれば、段落末尾の短い行を検出する `lua-typo` というパッケージもあります。

https://ctan.org/pkg/lua-typo

## 検出方法

PDF のテキストと座標を取得できる Python ライブラリの PyMuPDF を使えば、LaTeX エンジンを変更する必要はありません。`page.get_text("dict")` でページ内のテキストをブロック単位で取得できます。ブロック内の行は、スパン (同じ書式の連続した文字列) で構成されます。各行の外接矩形 (`bbox`) から、文字列の横幅を計測できます。

https://pymupdf.readthedocs.io/en/latest/app1.html

複数行からなるテキストブロックを段落とみなします。最終行の幅がそれ以前の最長行の幅の 15% 未満なら検出対象とします。15% は任意の閾値です。

## 実装

例えば Python だと、以下のように実装できそうです。検出した文字列をページ番号や行幅の比率とともに出力します。該当箇所を確認できるように、赤枠で囲んだ PDF も別ファイルに保存します。元の PDF は変更しません。

```python:check_runts.py
import sys

import pymupdf

with pymupdf.open(sys.argv[1]) as doc:
    for page in doc:
        for block in page.get_text("dict", flags=pymupdf.TEXTFLAGS_TEXT)["blocks"]:
            if block["type"] != 0 or len(block["lines"]) < 2:
                continue

            lines = block["lines"]
            rect = pymupdf.Rect(lines[-1]["bbox"])
            max_width = max(
                pymupdf.Rect(line["bbox"]).width for line in lines[:-1]
            )
            if max_width <= 0 or rect.width <= 0:
                continue

            ratio = rect.width / max_width
            if ratio < 0.15:
                text = "".join(s["text"] for s in lines[-1]["spans"]).strip()
                print(f"Page {page.number + 1}: {text!r} ({ratio:.1%})")
                page.draw_rect(rect, color=(1, 0, 0), width=0.8)

    doc.save(sys.argv[2])
```

Python のパッケージ管理ツールである [uv](https://docs.astral.sh/uv/getting-started/installation/) を使えば、PyMuPDF の事前インストールは不要です。

```bash
uv run --with pymupdf python check_runts.py paper.pdf checked.pdf
```

2 段組の LaTeX 文書で実行したときの出力例です。

```text
Page 1: 'can.' (7.7%)
```

## 注意点

PDF 内のテキストブロックと LaTeX の段落は必ずしも一致しません。数式や図表のキャプションなどが誤検出される場合や、段落が複数のブロックに分かれて検出できない場合があります。検出した箇所を確認し、文章を短くできるか判断してください。

[^runt]: [Common typographic issues – Typefi Support](https://help.typefi.com/hc/en-us/articles/360003700755-Common-typographic-issues)
