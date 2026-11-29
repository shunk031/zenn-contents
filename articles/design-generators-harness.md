---
title: "世界のレイアウト生成・デザイン生成のモデルを全て実装するためのハーネス"
emoji: "📐"
type: "tech"
topics: ["ai", "agents", "python", "machinelearning", "adventcalendar"]
published: true
published_at: "2026-12-07 09:00"
---

こんにちは [@shunk031](https://twitter.com/shunk031) です。本記事は [法政大学理工学部 Advent Calendar 2026](https://adventar.org/calendars/13106) の 7 日目の記事です。

https://adventar.org/calendars/13106

画像やデザイン生成の研究開発では、毎月のように新しいモデルが発表されます。しかし、公開されている論文実装はフレームワークやデータ形式、依存ライブラリのバージョンがそれぞれ異なります。そのため、自分の研究環境に組み込んで横断的に比較・検証するだけでも大きな負担がかかります。

![](/images/design-generators-harness/banner.png)

この課題を解決するため、私はデザイン生成の論文実装を移植・統合するモノレポ [`design-generators`](https://github.com/creative-graphic-design/design-generators) の開発を、コーディングエージェントを使って進めています。モデルが違っても同じ形の入出力と読み込み方法で扱えるよう、設計をそろえて移植しています。その中核となるのが開発・検証基盤の「ハーネス」で、エージェントが規則に沿って実装と検証を進められるように規約や検査、手順をまとめた仕組みです。

https://github.com/creative-graphic-design/design-generators

論文実装の移植をコーディングエージェントへ自然言語で頼むだけでは、元実装と噛み合わないコードや都合のよいモックの混入するおそれがあると私は考えています。移植の正しさを元実装との数値一致で機械的に確かめられる状態にしておくことが、エージェントへ作業を任せる前提になります。そのため、本リポジトリでは元実装の出力と自動テストで照合するパリティテストを軸に検証を進めています。

本記事では `design-generators` の構成をもとに、ハーネスの 5 つの要素と、モデル追加から再現確認までの 4 段階の流れを紹介します。まずリポジトリの目的とパリティ検証の考え方を説明し、続けて規約・スキル・パッケージ構造・CI・記録の仕組みと、Issue 起点の実装から独立再実行までの手順をたどります。多数の論文実装をエージェントに移植・検証させたいと考えている方の参考になれば幸いです。

# design-generators とは

`design-generators` は、レイアウト生成やポスター生成などデザイン生成の研究実装を移植・統合するモノレポです。[^dg_readme] 各モデルはモデルの種類に応じたフレームワーク別のパッケージとして独立に管理しています。Transformer ベースのモデルには [Transformers](https://huggingface.co/docs/transformers/index)、拡散モデルなどの画像生成モデルには [Diffusers](https://huggingface.co/docs/diffusers/index)、LLM の API を呼び出す最近のモデルには [Pydantic AI](https://ai.pydantic.dev/) を採用しています。

本リポジトリは、各論文の環境構築を省き、数分で推論できる環境を提供することを目的としています。公開する入出力スキーマはタスクやモデル系統ごとに定めており、レイアウト生成と画像生成ではそれぞれのタスクに応じた形式を使います。学習済みの重みを持つモデルでは、Transformers などでおなじみの `from_pretrained` 形式で変換済みの重みを読み込みます。

移植したコードは、元の論文実装を取り込んだ `vendor/` 配下のコードと数値的に一致するかを自動テストで照合します。本記事では、移植したコードの出力が元実装の出力と一致することを「パリティ」、その一致を確かめる自動テストを「パリティテスト」と呼びます。多くのモデルで元実装とビット完全一致を確認しており、それ以外の多くのモデルもあらかじめ合意した許容誤差内で一致しています。

# ハーネスの全体像

論文コードの移植を自然言語で依頼するだけでは、エージェントが都合のよいモックを作ったり、元実装と噛み合わないコードを書いたりして失敗しやすくなります。設計基準を守りつつ元実装と整合するコードを書かせるには、エージェントの判断材料と検査基準をリポジトリ側に用意しておく必要があります。そこで `design-generators` では、規約・スキル・パッケージ構造・機械的検証・記録の 5 つの要素を組み合わせてハーネスを構成しています。エージェントの実装と検証を支える要素間の関係を示します。

```mermaid
flowchart TD
    subgraph Governance["規約と手順"]
        AgentsMD["共通規則の指示書<br>（基本原則と権限境界）"]
        Skills["リポジトリローカルスキル<br>（作業ごとの専門手順）"]
    end

    subgraph Planning["合議と計画"]
        ParallelPlan["複数エージェントの設計合議<br>（提案と調停）"]
        IssuePlan["Issue 計画コメント<br>（仕様と許容誤差の合意）"]
    end

    subgraph WorkspaceStructure["パッケージ構造と共有ライブラリ"]
        UV["uv ワークスペース<br>（共通ロックファイルと vendor extra）"]
        SharedLib["共有ライブラリ<br>（レイアウト・ポスター・訓練の共通処理）"]
        VendorSub["vendor サブモジュール<br>（元実装の参照保護）"]
    end

    subgraph Verification["機械的検証パイプライン"]
        ParitySuite["パリティテスト<br>（アセット欠落時は失敗）"]
        Coverage["テストカバレッジ下限 90%<br>（パッケージ単位の検査）"]
        CISelector["影響範囲に応じたテスト選択<br>（依存グラフから自動選択）"]
    end

    AgentsMD --> Skills
    Skills --> IssuePlan
    ParallelPlan --> IssuePlan
    IssuePlan --> UV
    UV --> SharedLib
    UV --> VendorSub
    UV --> Verification
```

## 1. 共通規則をまとめる指示書

エージェントに渡す共通指示が長大になると、守るべき原則が埋もれてルール違反が起きやすくなります。そこで、命名規則やクラス設計、ワークスペース操作、Issue やプルリクエスト (PR) の追跡ルールなど、全モデル共通の基本原則はリポジトリルートの `AGENTS.md` へ記載しています。[^dg_agents_md] 作業ごとの詳しい手順はローカルスキルへ分離し、共通指示を簡潔に保っています。

## 2. リポジトリローカルスキル

作業の種類ごとに必要な専門手順だけをエージェントに読み込ませるため、リポジトリ固有の手順を `.agents/skills/` 配下のスキルに分けています。[^dg_agents_md] 関係のない手順でコンテキストを圧迫しないようにする狙いがあります。各スキルが定義する範囲を次の表にまとめます。

| スキル名                                   | 定義している内容                                               |
| ------------------------------------------ | -------------------------------------------------------------- |
| `design-generators-model-conversion`       | モデル変換、パリティ検証、データソース、公開スキーマの規約     |
| `design-generators-documentation`          | README、モデルカード、API ドキュメント、再現手順書の記述規約   |
| `design-generators-training-reproduction`  | 6 段階の訓練再現手順と検証結果の記録方法                       |
| `design-generators-parallel-plan-discussion` | 複数エージェントによる設計合意の手順                         |

このうち `design-generators-parallel-plan-discussion` では、複数エージェントが独立に設計案を出し、議論と調停を経て共通インターフェースを合意します。[^dg_parallel_plan] 複数エージェントの作業タブを管理するツール [Herdr](https://zenn.dev/shunk031/articles/herdr-orchestrate-workers-skill) 上で各エージェントに専用の Git worktree とタブを割り当て、共有の下書きファイルを通じて合意をまとめます。大きな設計判断で 1 体のエージェントの偏りに依存するリスクを減らす目的で使っています。

## 3. モデルごとのパッケージと共有ライブラリ

多数の論文実装を 1 つのリポジトリに統合すると、依存ライブラリのバージョン衝突が問題になります。パッケージ管理には [uv](https://docs.astral.sh/uv/) のワークスペースを使い、各モデルを `models/<slug>/` 配下のメンバーとして管理しています。[^dg_checklist] ワークスペース全体で 1 つのロックファイルを共有しつつ、各メンバーに個別の `pyproject.toml` を持たせ、元実装の実行にだけ必要な依存はオプションの `vendor` extra に切り出しています。同時にインストールできない extra の組み合わせは uv の `conflicts` として宣言し、競合する依存を別々に解決しています。[^dg_uv_workspace]

バウンディングボックス計算やポスター配置、訓練用の共通処理は、共有ライブラリ (`lib/laygen`、`lib/posgen`、`lib/traingen`) に集約しています。[^dg_readme] タスクごとの共通処理をパッケージ外へ切り出すことで、モデルごとの重複実装を減らし、公開インターフェースをそろえやすくしています。共有ライブラリへの変更は複数モデルに影響するため、後述の CI で PR 本文に変更理由が書かれているかを自動検査しています。

## 4. 機械的検証と CI パイプライン

エージェントが生成したコードを人間が毎回細部まで目視で確認しなくても一定の水準を保てるよう、GitHub Actions による CI では次のような項目を機械的に判定しています。[^dg_ci]

| 検査項目 | 検査する内容 |
| --- | --- |
| PR メタデータ検査 | PR 本文の Issue 参照、チェックリスト、共有ライブラリ変更時の理由記入の自動検査[^dg_pr_metadata_check] |
| テストカバレッジの下限設定 | パリティテストを除く各パッケージのユニットテストに必須の 90% 以上のカバレッジ[^dg_checklist] |
| 依存関係に基づくテスト選択 | ワークスペースの依存グラフに基づく、変更の影響を受けるパッケージだけの自動選択とテスト実行 |

## 5. 検証結果を記録するドキュメント設計

巨大なテンソルやチェックポイント、画像を Git に含めるとリポジトリが肥大化します。そのため、生成物自体はコミットせず、再現に必要なシード値や設定ハッシュ、実行コマンドなどのメタデータだけを Issue や PR 本文、各パッケージのドキュメントに残す方針としています。[^dg_training_proto] 推論や環境構築の手順は `REPRODUCING.md`、自前訓練の検証記録は `TRAINING.md` に分け、後から同じコマンドで数値を確かめ直せるようにしています。[^dg_readme]

# モデルを追加する流れ

新しいモデルを `design-generators` に追加し、再現性を確認してマージするまでを 4 つの段階で進めます。具体的には、Issue での設計合意、専用 worktree での実装と推論パリティ検証、必要に応じた訓練再現の段階的検証、PR 作成と独立検証の順で進めます。人間、コーディネーター (実装担当とは別にパリティテストを独立に再実行する役割)、実装エージェントのやり取りは次の流れになります。

```mermaid
sequenceDiagram
    autonumber
    actor Dev as 人間<br>（Issue 作成とマージ判断）
    actor Coord as コーディネーター<br>（独立したパリティ確認）
    actor Agent as 実装エージェント
    participant Issue as GitHub Issue
    participant Worktree as 作業ワークスペース
    participant PR as GitHub PR / CI

    Dev->>Issue: Issue 作成<br>（対象モデルの提示）
    Agent->>Issue: 計画コメントの提示<br>（仕様・許容誤差）
    Dev->>Issue: 計画の合意確認
    Note over Agent,Worktree: タスク専用 worktree の作成
    Agent->>Worktree: 元実装から正解データを生成
    Agent->>Worktree: モデル変換と推論パイプラインの実装
    Agent->>Worktree: アセット欠落を失敗扱いにして<br>パリティテストを実行
    opt 自前訓練モデルの場合
        Agent->>Worktree: 6 段階の訓練再現検証を実行
        Agent->>Worktree: TRAINING.md へ検証結果を記録
    end
    Agent->>PR: PR 作成<br>（テンプレート記入・CI 実行）
    Note over PR: 独立レビュー<br>（未関与者が対象 head を確認し指摘解消）
    Coord->>Worktree: パリティテストの独立再実行
    Dev->>PR: 最終確認とマージ判断
```

## 1. Issue 起点の設計合意

モデルの追加作業は、GitHub の Issue を立てることから始めます。[^dg_agents_md] 実装エージェントは Issue の計画コメントに、対象モデルのスコープ、公開インターフェース、利用データセット、元実装と比較する許容誤差の基準を明文化します。途中で設計方針が変わった場合は、最初の計画コメントを書き換えず、修正コメントを追記します。最新の修正コメントが過去の記述を上書きする運用にすることで、エージェントが過去の経緯と最新の合意を取り違えにくくしています。設計に合意したら Issue の状態を合意済みに進め、実装に移ります。

## 2. 専用の worktree での実装と推論パリティ検証

実装に入ったら、Issue の状態を実装中に更新し、メインブランチを直接触らずタスク専用の Git worktree を切って作業します。[^dg_checklist] 複数のモデル移植を並行して進めても変更がぶつからないようにするためです。実装の軸になるのが、元実装から生成する正解データの準備です。参照生成スクリプトを使い、常に固定シードで元実装の出力を生成し、CUDA が必要な場合に限り明示的に選んだ単一 GPU を使います。続いて共通の基底クラスを継承してモデルパッケージを実装し、正解データと比較するパリティテストで数値の一致を確認します。テスト実行時は、必要なアセットが欠けていればスキップせず失敗となる設定を有効化し、検証漏れを抑えています。[^dg_training_proto]

## 3. 訓練再現の段階的検証

公開済みの重みがなく自前で学習し直す必要があるモデルでは、推論パリティの確認だけでは足りません。推論コードが一致していても、学習ループに微小な差分があれば論文の性能を再現できないためです。[^dg_training_proto] そのため、設定の確認から全エポック訓練までを 6 段階に分けて順に検証します。

各段階で確かめる内容を次の表にまとめます。

| 段階 | 名前                     | 確かめること                                                                                                                             |
| ---- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | 静的設定と初期状態       | パラメータ数や重みキーの対応、学習率スケジューラが元実装と一致することを確認する。                                                       |
| 2    | 固定バッチ前トレース     | 同一シードとバッチ入力に対し、オプティマイザ更新前の出力と損失が一致することを確認する。                                                 |
| 3    | 1 ステップ更新           | 1 回の逆伝播後の勾配を元実装と比較し、各実装のオプティマイザ更新はその実装自身の勾配から計算した float64 Keras-Adam の参照更新と比較する。 |
| 4    | 複数バッチ訓練軌跡       | 自然な訓練軌跡を記録し、各ステップが前の段階の基準を満たすかを確かめ、外れた場合は同期診断を足す。                                       |
| 5    | 決定論的データストリーム | データローダの読み出し順序やデータ拡張、マスク処理が元実装と同一かを確認する。                                                           |
| 6    | 全エポック訓練の統計比較 | 全エポックの訓練を実施し、元論文の評価プロトコル下で性能指標を比較・記録する。                                                           |

全エポック訓練に入る前には、元実装とパッケージの条件をそろえて複数回実行し、損失の範囲を確認します。また、学習開始前の設定記録と、評価スクリプトの出力一致の記録を必須としています。途中の段階を飛ばして最終結果だけで合格と主張することは禁止しており、検証結果はすべて各パッケージの `TRAINING.md` に残します。

## 4. PR 作成と独立した検証

実装と検証が終わったら、エージェントはリポジトリのテンプレートに従って PR を作成します。[^dg_agents_md] テンプレートには変更概要、検証コマンドと結果、共有ライブラリへの影響、チェックリストを記入します。[^dg_pr_template] PR を作成すると、CI による静的解析が自動で走り、コード変更がある場合は型検査とユニットテストも実行されます。[^dg_ci] また、PR をレビュー依頼可能にする前には、これまで関与していないレビュアーが対象となる head をレビューし、指摘を解消することがテンプレートのチェックリストで求められます。[^dg_pr_template] さらにマージ前の関門として、実装担当とは別のコーディネーターが独立環境でパリティテストを再実行し、結果を確かめます。独立再実行に通ったうえで、最終的なマージは人間が判断します。[^dg_checklist]

# まとめ

AI エージェントが実装から検証までを自律的に進める開発基盤は、近年「software factory」として議論されています。たとえば [Vercel](https://vercel.com/blog/building-a-software-factory-for-ai-sdk) の自律開発ワークフロー、[Stripe](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents) の決定論的ツールによるテスト済み PR 生成、[Uber](https://www.uber.com/us/en/blog/efficient-software-factory/) の自律検証基盤、[共有掲示板を介した複数エージェント協調の論文](https://arxiv.org/abs/2610.36254) などがあります。`design-generators` のハーネスも、論文実装の再現に特化した software factory の一例と捉えられます。

もっとも、すべてをエージェント任せにしているわけではありません。パリティの確認はコーディネーターが独立に再実行し、マージは人間が判断します。[^dg_agents_md][^dg_checklist] 共通インターフェースを定め、uv による依存分離やアセット欠落を許さないパリティテスト、6 段階の訓練再現検証といった仕組みをリポジトリ側に組み込んでおくことは、エージェントが自律的に作業を進めるための有用な土台になると考えています。多数のモデルを比較検証したい研究や、大きなコードベースをエージェントと継続的に保守する場面において、プロンプトの工夫だけでなく、テストや検証記録まで含めた仕組み化の参考になれば幸いです。命名規則や追跡ルールなどの共通規則を `AGENTS.md` へまとめ、作業ごとの手順をリポジトリローカルスキルへ分けておけば、モデル数が増えても運用を維持しやすくなります。エージェントに守らせたい条件を指示文だけに頼らず、CI や独立再実行と役割を分けて配置しておくことが、ハーネス全体の扱いやすさにつながると私は見ています。

[^dg_readme]: [design-generators README.md](https://github.com/creative-graphic-design/design-generators/blob/cf04fffc83eb7f3720b3b33dbe417f9117d8288a/README.md)
[^dg_agents_md]: [design-generators AGENTS.md](https://github.com/creative-graphic-design/design-generators/blob/cf04fffc83eb7f3720b3b33dbe417f9117d8288a/AGENTS.md)
[^dg_parallel_plan]: [design-generators parallel-plan SKILL.md](https://github.com/creative-graphic-design/design-generators/blob/cf04fffc83eb7f3720b3b33dbe417f9117d8288a/.agents/skills/design-generators-parallel-plan-discussion/SKILL.md)
[^dg_checklist]: [design-generators implementation-checklist.md](https://github.com/creative-graphic-design/design-generators/blob/cf04fffc83eb7f3720b3b33dbe417f9117d8288a/docs/implementation-checklist.md)
[^dg_ci]: [design-generators ci.yml](https://github.com/creative-graphic-design/design-generators/blob/cf04fffc83eb7f3720b3b33dbe417f9117d8288a/.github/workflows/ci.yml)
[^dg_pr_metadata_check]: design-generators PR metadata check: [ci.yml](https://github.com/creative-graphic-design/design-generators/blob/cf04fffc83eb7f3720b3b33dbe417f9117d8288a/.github/workflows/ci.yml#L43-L48), [check_pr_issue_reference.py](https://github.com/creative-graphic-design/design-generators/blob/cf04fffc83eb7f3720b3b33dbe417f9117d8288a/scripts/check_pr_issue_reference.py#L319-L355)
[^dg_training_proto]: [design-generators training-reproduction.md](https://github.com/creative-graphic-design/design-generators/blob/cf04fffc83eb7f3720b3b33dbe417f9117d8288a/docs/training-reproduction.md)
[^dg_pr_template]: [design-generators PULL_REQUEST_TEMPLATE.md](https://github.com/creative-graphic-design/design-generators/blob/cf04fffc83eb7f3720b3b33dbe417f9117d8288a/.github/PULL_REQUEST_TEMPLATE.md)
[^dg_uv_workspace]: [uv Workspaces](https://docs.astral.sh/uv/concepts/projects/workspaces/), [uv Conflicts](https://docs.astral.sh/uv/concepts/resolution/#conflicts), [design-generators pyproject.toml](https://github.com/creative-graphic-design/design-generators/blob/eb1244b7/pyproject.toml)
