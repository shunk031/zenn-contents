---
title: "Herdr で複数のエージェントを対話させるシンプルなスキルの紹介"
emoji: "🐑"
type: "tech"
topics: ["herdr", "ai", "codex", "claudecode", "adventcalendar2026"]
published: true
published_at: "2026-12-01 09:00"
---

こんにちは [@shunk031](https://twitter.com/shunk031) です。本記事は [法政大学理工学部 Advent Calendar 2026](https://adventar.org/calendars/13106) の 1 日目の記事です。

https://adventar.org/calendars/13106

最近流行りのコーディングエージェントに関する内容を 12/1 から 12/3 まで 3 日連続で投稿します。全体の予定は次の通りです。

- 12/1: [Herdr で複数のエージェントを対話させるシンプルなスキルの紹介](https://zenn.dev/shunk031/articles/herdr-orchestrate-workers-skill)(本記事)
- 12/2: [AI 臭い日本語を agy gemini スキルで一掃するゾォ〜](https://zenn.dev/shunk031/articles/agy-gemini-japanese-skill)
- 12/3: [コーディングエージェントと Marp でいい感じに論文紹介スライドを作るぜ](https://zenn.dev/shunk031/articles/marp-paper-reading-slides)

普段の開発で Claude Code や Codex などの AI コーディングエージェントを使っていると、複数の課題を同時に進めたい場面が増えてきます。調査と実装を切り分けて進めたい場面もあります。しかし、1 つのセッションに作業を任せすぎると、コンテキストウィンドウを早く消費して判断の精度が落ちます。同じ作業ディレクトリ内で変更が競合する問題も起きます。作業ごとに複数のエージェントを並べて動かせば、この問題は防げそうです。ただ、手作業で複数のターミナルを開いて進捗を監視するのは手間がかかります。出力を別のエージェントに手でコピーして渡すのも負担です。

そこで本記事では、私が普段愛用している [Herdr](https://herdr.dev/tui/docs/) を使ったマルチエージェント運用として、`shunk031-herdr-orchestrate-workers` スキルを紹介します。親であるオーケストレーターが Herdr の上で複数の Claude Code や Codex を立ち上げ、相手のエージェントへ直接プロンプトを打ち込んで指示を出し、子であるワーカーも同じようにプロンプトで結果を報告して作業を進めます。実際、この連載の記事を仕上げるあいだも、私は親 1 つからタスクに合わせて 10 体以上のワーカーを名前付きで起動して回していました。

https://github.com/shunk031/skills/tree/main/skills/herdr/shunk031-herdr-orchestrate-workers

まずは、親の Claude Code から子の Codex を起動して作業を終えるまでの一連の流れを見ていきます。手順を細かく指定しなくても、スキル名と依頼内容を親へ渡すだけでワーカーの起動から回収まで自動で進みます。たとえば、親である Claude Code に次の指示を入力します。

```text
/shunk031-herdr-orchestrate-workers Codex worker を model_reasoning_effort=low で起動して hello.txt を作らせて
```

次のデモ映像では、親が別タブでワーカーの Codex を起動し、`hello.txt` を作成し終えたところでタブを回収するまでの一連の動きを記録しています。[^demo-kit]

![](/images/herdr-orchestrate-workers-skill/herdr-orchestration-demo.gif)

別タブで動くワーカーのやり取りを同じ画面で見やすくするため、タブを左右に分けて右側へワーカーを並べる指示も出せます。

```text
/shunk031-herdr-orchestrate-workers 今のタブを縦に分けて、右側で Codex worker を model_reasoning_effort=low で起動して hello.txt を作らせて。worker には終わったら親にプロンプトで DONE を報告させて、報告が届いたら右のペインを閉じて
```

次の左右分割版では、ワーカーの DONE 報告が親の入力欄にプロンプトとして届き、親が結果を確認して右のペインを閉じる様子を記録しています。[^demo-kit-split]

![](/images/herdr-orchestrate-workers-skill/herdr-orchestration-demo-split.gif)

# Herdr とは

Herdr は、ターミナル上で AI コーディングエージェントの作業スペースを管理するツールです。公式リポジトリの README では「the runtime your coding agents live on」と説明されています。[^herdr-doc] 複数のエージェントをタブ単位で扱い、作業の進行をまとめて管理できる点が特徴です。

https://herdr.dev/tui/docs/

Herdr では、Git worktree ごとにターミナルのタブやワークスペースを分離できます。それぞれのタブで動くエージェントの起動や終了は、CLI から操作します。エージェントの状態取得も含めて一元管理できます。Herdr は各エージェントが作業中か、終わったか、止まっているかを把握しています。本スキルでは、Herdr が把握するエージェントの状態と入力欄を確認し、空欄のときだけメッセージを送り、作業の終了を待ちます。

`shunk031-herdr-orchestrate-workers` スキルは、この Herdr を基盤として動作します。親であるオーケストレーターが複数のワーカーを立ち上げてタスクを割り当てます。作業の完了や進捗報告を受け取り、検証して調整する一連の手順とスクリプトを提供します。


```mermaid
flowchart TD
    orchestrator["オーケストレーター"]
    worker1["ワーカー 1"]
    worker2["ワーカー 2"]
    worker3["ワーカー 3"]

    orchestrator -->|"タスク割り当て"| worker1
    worker1 -->|"進捗・完了報告"| orchestrator

    orchestrator -->|"タスク割り当て"| worker2
    worker2 -->|"進捗・完了報告"| orchestrator

    orchestrator -->|"タスク割り当て"| worker3
    worker3 -->|"進捗・完了報告"| orchestrator
```

# スキルの全体像

親であるオーケストレーターは、タスク分解やワーカーの起動、依頼送信と受領確認を受け持ちます。成果物の検証や外部レビュー、プルリクエスト (PR) のマージ判断も行います。子であるワーカーは割り当てられた 1 つの独立タスクに専念し、調査や設計、コード実装、テスト、PR 作成などの実作業を進めます。

一連のライフサイクルは、次の 6 つの段階で進みます。

| 段階 | 内容 |
| --- | --- |
| 1. 計画と命名 | オーケストレーター自身に `orch` などの名前を付ける。ワーカーにも `orch-impl` のように接頭辞付きの名前を割り当てる。 |
| 2. ワークスペースとワーカーの起動 | 独立したタスクごとに Git worktree とタブを用意し、ワーカーを起動する。 |
| 3. 依頼送信と受領確認 | 入力途中の内容と混ざらないよう、ワーカーの入力欄が空であることを確認してからプロンプトを送信する。ワーカーが依頼を受け取ったことを確かめる。 |
| 4. ワーカーの作業と報告 | ワーカーは割り当てられた worktree 内で作業する。進捗や結果はオーケストレーター宛てにプレーンテキストで報告する。 |
| 5. 成果物の検証 | ワーカーの報告だけで済ませず、実際のライフサイクル状態やファイル差分、テスト結果、トランスクリプト (= 画面に残ったワーカーの作業記録) を直接確認する。 |
| 6. ペインの回収とワークスペース削除 | 検証完了後にワーカーのペインやタブを回収する。PR マージ後、未コミットの変更がなくローカルブランチの先頭が PR の最終コミットと同じかその祖先である worktree のみ削除する。 |

手順 2 で用意するワーカーのタブ名は、ワーカーの状態変化に反応する Herdr プラグインによって自動で更新されます。基本の表示は、作業が進行中なら `🚧 <現在の作業>`、ブロック中なら `⛔ <次のアクション>`、完了時なら `✅ <タスク>` です。実際の Herdr 状態が `blocked` となり、直前の表示も `🚧` であれば `⛔ 承認または入力待ち` へ切り替えます。その後 `working` へ戻ると、直前の作業名を再び `🚧` で表示します。さらに `Stop` イベントでは、ワーカーの状態と PR の状態に応じて表示が決まります。オープン中の PR で判定状態が `blocked` または `complete` なら `⛔ review and merge PR #<番号>`、完了時にマージ済みの PR なら `✅ <タスク> #<番号>` となります。また、PR がクローズ済みなら `⛔ PR #<番号> の再開判断待ち`、PR の状態を確認できない場合などは `⛔ PR #<番号> の状態確認待ち` と表示されます。このように現在の作業状態がタブ名に反映されるため、複数のワーカーを並行して動かしていても、それぞれのタブを開き直さずに進捗をひと目で把握できます。

# エージェント同士の対話の仕組み

本記事のタイトルに「シンプル」とある理由は、通信の仕組みを最小限に設計しているためです。メッセージを中継する専用のサーバーは使いません。本スキルは Herdr の標準 CLI である `herdr agent prompt` を使い、相手の入力欄へプレーンテキストを直接打ち込んで送信します。普段、人間がエージェントに指示を入力するのと同じ操作だけで対話できます。

筆者は以前、エージェント同士のメッセージ送受信に [agmsg](https://github.com/fujibee/agmsg) を使っていました。agmsg は、名前付きのエージェントセッション間でメッセージを送り合う仕組みです。送信されたメッセージは手元の SQLite データベースに蓄積され、受信側が受信箱から取り出して読みます。しかし実際に運用すると、受信側が受信箱から取り出すのを忘れてそのまま待機して止まってしまう (寝てしまう) ことがありました。[^agmsg-ops]

一方の Herdr は、ワークスペースの作成からプロンプト送信まで、すべての操作を CLI で完結できます。そこで今回は、Herdr 上でエージェントごとのタブを開き、CLI コマンドで相手の入力欄へ直接プロンプトを打ち込む構成にしました。筆者の環境では、この運用にしてから待機中のエージェントにも新しい指示として届くようになり、受け取り忘れで寝かせてしまう場面は起きていません。メッセージを蓄積する専用ストアを挟まず、ターミナル操作だけで対話を成立させています。

## 入力欄が空のときだけ送るガード

親であるオーケストレーターへ私含む人間様が指示を入力している最中に、ワーカーからの報告を受け取ることがあります。本スキルでは `herdr agent prompt` で相手の入力欄へプレーンテキストを直接流し込むため、そのまま送信すると入力途中の指示と報告文が同じ入力欄で混ざり、意味の通らない 1 つのプロンプトになってしまいます。この衝突を避けるため、ヘルパーは画面上の入力欄が空であることを確認したときだけ送信します。入力欄に文字が残っているあいだは送信せず、待機して再確認します。

本スキルでは、送信前に入力欄の状態を確認するヘルパースクリプト `herdr-agent-prompt-if-input-empty.sh` を介して送信します。プロンプト記号の後ろが空であると確認できたときだけ、`herdr agent prompt` を呼び出してプロンプトを送ります。対象のプロンプト記号は、Claude Code の `❯`、Codex の `›`、Google のコーディングエージェントの CLI である Antigravity CLI (`agy`) の `>` です。

実際の送信判定処理は次のようになっています。

```bash
if [[ "$input_state" == empty ]]; then
    herdr agent prompt "$target" "$message"
    exit $?
fi
```

送信スクリプトは入力欄が空でなければ待機し、時間を置いてから状態を再確認します。再確認を重ねても入力欄が空にならない場合は、メッセージを送らずに処理を中断します。相手が入力を続けている最中にプロンプトを流し込む事故を防ぎ、作業を不用意に妨げるリスクを抑えられます。

## プレーンテキストで送信元を識別する報告プロトコル

`herdr agent prompt` は対象のペインに入力文字列を直接注入するため、送信元のメタデータが付与されません。そこで、ワーカー側からの報告フォーマットには先頭に自分自身のワーカー名を添える規約を設けています。先頭にワーカー名を明記することで、受信したテキストがどのワーカーの発言かを機械的に判別できます。

ワーカーがオーケストレーターへ送る報告は、用途に応じて次の 3 種類の形式を使います。

```text
DONE <worker-name>: <一言サマリ>
BLOCKED <worker-name>: <進行不能な理由や確認事項>
STATUS <worker-name>: <現在の進捗段階>
```

# 報告を鵜呑みにしない検証と独立レビュー

マルチエージェント運用では、ワーカーの自己申告を信じてそのままマージしてはいけません。エージェントがテストの失敗を見落としたり、要件を満たしていないのに完了と報告してしまったりすることは珍しくないためです。そのため親であるオーケストレーターは、ワーカーから `DONE` 報告が届いてもそれだけで完了とは判断しません。まずは `herdr agent wait` でワーカーの状態変化を待ち、画面に残った作業記録 (トランスクリプト) を読みます。あわせて `git diff` で差分を確認し、成果物ファイルやテスト結果を自分の目でチェックします。

本スキルの独立レビューの工程では、作業を担当したワーカーとは別のエージェントに成果物の確認を任せます。この工程では同梱の `review_pr.py` を使い、受け入れ基準や検証結果、PR の情報、差分、CI の状態をまとめたレビューパケットを用意します。そのうえで、親やワーカーとは異なる読み取り専用レビューエージェントを新たに立ち上げ、変更に関わっていない別の目線で受け入れ基準を確かめることで、不完全な変更を見落としたままマージしてしまう可能性を下げられます。

# 使ってみる

本スキルを利用するには、前提として公式のインストール手順に従って Herdr をターミナル環境へ導入しておきます。

https://herdr.dev/tui/docs/install/

Herdr の準備ができたら、筆者の GitHub リポジトリ `shunk031/skills` で公開している `shunk031-herdr-orchestrate-workers` スキルを導入します。

https://github.com/shunk031/skills

Vercel Labs の `skills` CLI を使うと、Claude Code や Codex へ一括導入できます。[^skills-cli] リポジトリ内の全スキルを導入するコマンドは次の通りです。主なオプションとして、`--skill '*'` で全スキル、`--agent` で導入先のエージェント、`--global` でユーザー全体への導入を指定し、`--yes` で確認を省きます。

```bash
npx skills add shunk031/skills --skill '*' --agent claude-code --agent codex --global --yes
```

導入前に利用可能なスキルの一覧を確認したい場合は、`--list` オプションを実行します。

```bash
npx skills add shunk031/skills --list
```

ワーカーを起動して記録するには、本スキルに同梱されているワーカー管理スクリプト `herdr-worker-lifecycle.sh` の `launch` サブコマンドを使います。

```bash
~/.agents/skills/shunk031-herdr-orchestrate-workers/scripts/herdr-worker-lifecycle.sh launch <worker-name> \
  --kind codex --workspace <workspace-id> --cwd <worktree-path> \
  --label "<tab-label>" --task <task-key> -- <agent-args>
```

`--kind` で起動するエージェントの種類 (ここでは Codex) を選びます。作業場所のワークスペースとディレクトリ、タブの名前、タスク名は必須の引数として指定します。末尾の `--` の後ろには、起動するエージェント本体へ渡す引数を書きます。

ワーカーの実装と検証が終わったら、`collect` を使って記録したワーカーを回収し、ペインを閉じます。

```bash
~/.agents/skills/shunk031-herdr-orchestrate-workers/scripts/herdr-worker-lifecycle.sh collect <worker-name>
```

# まとめと次回予告

本記事では、Herdr 上で複数のエージェントを協調させるスキル `shunk031-herdr-orchestrate-workers` を紹介しました。専用のメッセージサーバーを使わずに、CLI 入力だけで対話する構成にしています。相手の入力欄が空のときだけプロンプトを送り、実行中の作業を邪魔しないようにします。ワーカーの報告文を鵜呑みにせず、ライフサイクル状態やファイル成果物を直接確かめ、別の独立したエージェントでレビューします。この仕組みにより、私はタスクに合わせて 10 体以上のワーカーを名前付きで起動して回せましたし、出力を別のエージェントへ手でコピーして渡す手間も省けました。

明日 (12/2) のカレンダー 2 日目では、この基盤上で Google の Antigravity CLI (agy) を動かす応用例を紹介します。記事タイトルは [AI 臭い日本語を agy gemini スキルで一掃するゾォ〜](https://zenn.dev/shunk031/articles/agy-gemini-japanese-skill) です。AI 特有の不自然な日本語表現を一掃する執筆・推敲スキル `shunk031-writing-gemini-japanese` を取り上げます。オーケストレーターと執筆ワーカー、レビューを担当する確認役の連携フローを解説しますので、ぜひ続けてご覧ください。 <!-- textlint-disable -->

[^demo-kit]: このデモ映像は、バージョンを固定したツール群と合成リポジトリ、中立な設定をまとめた使い捨ての Docker コンテナ上で VHS を用いて録画しています。録画に使ったデモ一式は本リポジトリの [demos/herdr-orchestrate-workers](https://github.com/shunk031/zenn-contents/tree/10b4e4e386d8b3f3602965bfe0444e0499db7cd1/demos/herdr-orchestrate-workers) にあります。
[^demo-kit-split]: この左右分割版のデモ映像も、バージョンを固定したツール群と合成リポジトリ、中立な設定をまとめた使い捨ての Docker コンテナ上で VHS を用いて録画しています。録画に使ったデモ一式は本リポジトリの [demos/herdr-orchestrate-workers](https://github.com/shunk031/zenn-contents/tree/a426fc7516e4a4821d7e5fe8f2cadd3664446310/demos/herdr-orchestrate-workers) にあります。
[^herdr-doc]: the runtime your coding agents live on - herdrdev/herdr https://github.com/herdrdev/herdr
[^agmsg-ops]: 筆者の運用方法やハーネスの構成ではうまく噛み合いませんでしたが、使い方を工夫すれば避けられる可能性もあります。
[^skills-cli]: skills - Vercel Labs https://github.com/vercel-labs/skills
