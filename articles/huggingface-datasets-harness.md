---
title: "世界のレイアウト生成・デザイン生成のデータセットを全て揃えるためのハーネス"
emoji: "🤗"
type: "tech"
topics: ["ai", "agents", "python", "machinelearning", "adventcalendar"]
published: true
published_at: "2026-12-08 09:00"
---

こんにちは [@shunk031](https://twitter.com/shunk031) です。本記事は [法政大学理工学部 Advent Calendar 2026](https://adventar.org/calendars/13106) の 8 日目の記事です。

https://adventar.org/calendars/13106

画像やデザイン生成の研究開発では、モデルの学習や性能評価に多様なデータセットが必要です。しかし、公開されているデータは論文ごとに配布形式、アノテーション構造、読み込み方法が異なります。新しいモデルを検証して既存モデルと比較するたび、データセットの前処理や読み込みコードを個別に書く負担が生じます。

本記事は、12/7 の Advent Calendar 記事「[世界のレイアウト生成・デザイン生成のモデルを全て実装するためのハーネス](https://zenn.dev/shunk031/articles/design-generators-harness)」の続編です。前回の記事では、移植用モノレポ [`design-generators`](https://github.com/creative-graphic-design/design-generators) とモデル側のハーネスを紹介しました。今回はその続きとして、データセット側のハーネスを取り上げます。

https://zenn.dev/shunk031/articles/design-generators-harness

モデル側のインターフェースを共通化しても、入力となるデータセットの準備が手作業のままでは、実験を素早く再現できません。学習や評価に使うデータセットも、決まったパッケージの形、共通の読み込み口、記述が揃ったデータセットカード、そして検証テストで揃える必要があります。そこで私は、デザイン生成やレイアウト理解のローダーとカードを集約する [`creative-graphic-design/huggingface-datasets`](https://github.com/creative-graphic-design/huggingface-datasets) を、コーディングエージェントで運用しています。

![](/images/huggingface-datasets-harness/teaser.png)

https://github.com/creative-graphic-design/huggingface-datasets

本記事では、このリポジトリの構成と、エージェントが新しいデータセットの調査から Hugging Face Hub への公開までを決まった手順で進めるためのハーネスを紹介します。前半では、パッケージやローダーの共通化設計と、一次情報の確認や自動テストによる検査の仕組みを説明します。後半では、パッケージ作成から Hub 公開までの手順と、`design-generators` とのつながりを示します。

# creative-graphic-design/huggingface-datasets の役割

[`creative-graphic-design/huggingface-datasets`](https://github.com/creative-graphic-design/huggingface-datasets/commit/f1018f6d41416c71954efb88b2292983b3064560) は、デザイン生成やレイアウト理解を扱う Python のモノレポです。Hugging Face が提供する `datasets` ライブラリ本体ではなく、その仕組みの上でタイポグラフィ、画像編集、審美性評価などのデータセットを読み込むローダーとデータセットカードを集約して管理するリポジトリです。このリポジトリでは、広告ポスターの自動グラフィックレイアウト設計を扱う CGLDataset[^cgldataset] や、マルチモーダルなレイアウト生成を扱う PosterLLaVA[^posterllava] などのデザイン向けデータセットを集めています。[収録データセットの一覧](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/README.md#L11-L153)には、各データセットの内容、入力と出力の概要、上流の元データや論文への参照をまとめています。各データセットは独立したパッケージとして管理しつつ、リポジトリ全体で統一された構造を持たせています。

# 共通化する部分とデータセットごとに変える部分

複数のデータセットを共通の基盤で扱うには、揃える部分と元データに合わせて残す部分を明確に切り分ける必要があります。このリポジトリでは、パッケージのディレクトリ構成、ローダークラスの読み込み口、データセットカードの記述形式、検証テストを揃えています。一方、レコードを構成するフィールド構造は、各データセットの元データに合わせて個別に定義します。

各データセットは `datasets/<dataset_name>/` 配下に独立したディレクトリを持ち、ローダー本体、Hub のデータセットカード、パッケージ設定、検証用テストを配置します。この構成は[共通のテンプレート](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/.agents/skills/create-dataset/SKILL.md#L14-L30)に基づいており、[カード検査テスト](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/tests/test_dataset_cards.py#L316-L328)で必須と定めています。パッケージ管理には [uv](https://docs.astral.sh/uv/) のワークスペースを採用しており、各データセットをメンバーとして登録しています。[リポジトリ全体の設定](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/pyproject.toml#L1-L37)でワークスペースと開発用の依存関係グループを定義し、データセットごとの設定にパッケージ固有の依存関係を宣言する構成です。

ローダークラスの設計も揃えています。各データセットのローダークラスは、Hugging Face の datasets ライブラリが提供する基底クラス `datasets.GeneratorBasedBuilder` を継承し、[公式のビルダーパターン](https://huggingface.co/docs/datasets/v3.6.0/en/package_reference/builder_classes)に従います。[新規データセット作成の設計規約](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/.agents/skills/create-dataset/SKILL.md#L436-L512)に沿って、各ローダーでメタデータの定義、分割とダウンロードの定義、レコードの逐次生成を実装します。

レコードが持つ具体的なフィールド構成はデータセットごとに異なります。元データの意味構造を保つため、各ローダーが自身の `datasets.Features` を定義します。たとえば、モバイルアプリのデータセットである Rico[^rico] の[ローダー](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/datasets/Rico/Rico.py#L730-L810)は複数の設定を持ち、ユーザーインターフェース (User Interface; UI) のスクリーンショット画像やビュー階層データを扱います。一方で文書レイアウト解析を扱う PubLayNet[^publaynet] の[ローダー](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/datasets/PubLayNet/PubLayNet.py#L280-L334) は、文書画像とバウンディングボックス座標、カテゴリ ID、セグメンテーション情報を含む階層的なアノテーション構造を返します。

利用者は [Hugging Face の datasets ライブラリ公式ドキュメント](https://huggingface.co/docs/datasets/v3.6.0/en/loading)が示す標準的なインターフェースでデータセットを読み込めます。

```python
import datasets

# 公開済みの Rico データセットから 1 行目をストリーミングで取得する例
dataset = datasets.load_dataset(
    "creative-graphic-design/Rico",
    name="ui-screenshots-and-hierarchies-with-semantic-annotations",
    split="train",
    streaming=True,
)
row = next(iter(dataset))
print(list(row.keys()))
# 出力: ['ancestors', 'klass', 'bounds', 'clickable', 'children', 'screenshot']
```

Hub 上のデータセットは Parquet 形式で保存されているため、`trust_remote_code=True` を指定せずに標準のインターフェースで読み込めます。ストリーミングで先頭の 1 行を取得すると、UI 要素の階層構造や画像を含む上記の各キーが得られます。全データを手元へダウンロードせずにレコード構造を確かめられるため、公開後の読み込み確認にもそのまま使えます。

# 出典と検査を支える仕組み

パッケージの形と読み込み口を揃えても、エージェントへ実装を任せると、出所が不確かな情報や誤ったスキーマでコードを生成するおそれがあります。そのため、エージェントの行動を規定する指示書と機械的な検査手順を整備しています。エージェントの運用ルールでは、新しいデータセットを追加する際に新規データセット作成の手順書に従うことを定めています。また、運用方針に基づき、作業時には使用したスキル名と情報源のリンクを明記します。[^hfd_agent_rules]

実装の前後では、一次情報の精査と実データによる読み込みテストの両方を手順書で必須としています。実装へ入る前には、一次情報の確認手順に従って論文、公式プロジェクトページ、上流の README、公開データ、前処理スクリプト、ライセンス表示を精査し、確認できない情報は推測で補わず取得不可として記録します。実装後の検証では、補助関数の単体テストだけに頼らず、`datasets.load_dataset` による直接の読み込みテストを実行します。テスト設計規約に基づき、実測したレコード件数が元データで報告された件数と一致するか、設定や分割ごとの境界が正しいか、ベンチマーク用の分割名が揃っているかを確認します。[^hfd_verification_rules]

データセットの説明を担うデータセットカード (各ディレクトリの `README.md`) も、カード運用の規約に従って検査します。カードテンプレートには Hub 用の YAML フロントマター、概要、構造、分割、出典、制限事項、引用の各節を定義しています。リポジトリ全体で実行するカードテストにより、必須ファイルの有無、メタデータや公開 ID の整合性、引用や同期設定を機械的に検査します。[^hfd_card_tests]

継続的インテグレーション (Continuous Integration; CI) では、プルリクエスト (Pull Request; PR) やプッシュを契機に CI ワークフローが動きます。このワークフローで、カードテストを含む pre-commit を実行します。[^hfd_ci_checks] 一方、個別のデータセット読み込みテストはローカル環境で実行します。

# 新しいデータセットを追加して Hub に公開するまで

エージェントによる新規データセットの追加から Hugging Face Hub への公開までは、GitHub でのレビューを挟んだ段階的な手順で進めます。

```mermaid
sequenceDiagram
    autonumber
    actor Dev as 人間<br>（PR レビューと公開判断）
    actor Agent as エージェント
    participant Local as ローカル環境
    participant GitHub as GitHub（PR / CI）
    participant Hub as Hugging Face Hub

    Agent->>Local: 一次情報の調査（論文・元データ・ライセンス）
    Agent->>Local: テンプレートの複製と名称変更
    Agent->>Local: ローダー、Features、分割の実装
    Agent->>Local: 直接読み込みテストと件数照合の実行
    Agent->>Local: データセットカードとルート README の更新
    Agent->>GitHub: PR 作成と CI 検査
    Dev->>GitHub: コードレビューと PR マージ
    Agent->>Hub: 既存 Hub 状態の確認（未公開または差分確認）
    Agent->>Hub: DatasetDict.push_to_hub によるレコード行の公開
    Agent->>Hub: カード同期スクリプトによるメタデータの反映
    Agent->>Hub: 公開ファイルの確認とストリーミングによる 1 行読み込み検証
```

ローカル環境でテンプレートの複製、ローダー実装、読み込みテスト、カード作成を終えたら、GitHub 上で PR を作成して CI 検査と人間によるコードレビューを受けます。レビュー前のコードを Hub へ公開することはカード運用の規約で禁止しており、マージを経てから公開手順書に沿って公開作業へ進みます。[^hfd_publish_gate] マージ後の公開手順でも、まず Hub 上の既存状態や差分を確認してから反映へ移ります。

Hub への公開では、公開手順書の分離規約に従い、データ本体の行データとカードメタデータのアップロード経路を分けています。生成されたレコード行は、公開手順書に従い、`DatasetDict.push_to_hub()` で Parquet 形式としてアップロードします。一方、データセットカードの `README.md` は専用のカード同期スクリプトで Hub へ反映します。[^hfd_sync_details] まず dry run で差分を確認してから反映する手順になっています。

アップロード完了後は、Hub 上に必要なファイルや設定が存在するかを確認し、ストリーミング機能で先頭の 1 行を読み込めることを確かめて公開作業を終えます。データ公開では Parquet 形式のレコード行とカードメタデータだけを独立して送信し、ソースディレクトリ全体は送信しません。この分離により、Hub 上には利用者が標準のインターフェースでそのまま読み込めるファイルだけが残ります。

# design-generators とのつながり

データセットの整備を進めても、モデル開発側のリポジトリから実際に読み込めなければ実験の再現にはつながりません。12/7 の記事で紹介した [`design-generators`](https://github.com/creative-graphic-design/design-generators) では、レイアウト生成モデルの `layout-dm` と `layout-diffusion` を扱っています。両モデルは、`creative-graphic-design/huggingface-datasets` から公開した Rico と PubLayNet を Hub から直接読み込みます。[^dg_model_loaders]

https://huggingface.co/datasets/creative-graphic-design/Rico

Hub から取得したデータは、各モデルのデータローダー内でバウンディングボックスの離散化や前処理を経て学習テンソルに変換します。[^dg_tensor_preps] データセット側が共通のインターフェースと Parquet 形式で公開されているため、モデル側のリポジトリに固有のダウンロード処理や読み込みコードを抱える必要がありません。データ供給とモデル学習の境界を分けることで、複数のモデルで同じデータセットを再現性高く検証できます。

# まとめ

[12/7 に紹介したモデル側のハーネス](https://zenn.dev/shunk031/articles/design-generators-harness)と、今回紹介したデータセット側のハーネスを組み合わせると、モデルとデータの両方を同じ手順で管理できます。モデルの実装インターフェースだけでなく、学習や評価に使うデータセットのパッケージ構造、読み込み口、検証テスト、メタデータまでを統一できます。ポイントは、すべてのデータセットを単一の固定スキーマへ押し込めないことです。パッケージの配置、ローダークラスの基底型、テストとカードの記述形式を揃えつつ、レコードのデータ構造は元のデータセットの特性に合わせて個別に定義します。

自身の研究やプロジェクトで複数のデータセットを扱う場合は、まず 1 つのデータセットを選び、一次情報の確認からビルダーパターンの実装、読み込みテスト、データセットカードの作成までを決まった手順で進めてみてください。具体的な作業手順は、`creative-graphic-design/huggingface-datasets` の新規データセット作成の手順書で確認できます。[^hfd_create_skill] まずは 1 つのデータセットで一連の型を動かしておくと、2 つ目以降のデータセットも同じ手順で追加できます。

[^cgldataset]: [Composition-aware Graphic Layout GAN for Visual-Textual Presentation Designs](https://doi.org/10.24963/ijcai.2022/692)
[^posterllava]: [PosterLLaVa: Constructing a Unified Multi-modal Layout Generator with LLM](https://arxiv.org/abs/2406.02884)
[^rico]: [Rico: A mobile app dataset for building data-driven design applications](https://dl.acm.org/doi/10.1145/3126594.3126651)
[^publaynet]: [Publaynet: largest dataset ever for document layout analysis](https://arxiv.org/abs/1908.07836)
[^hfd_agent_rules]: [エージェントの運用ルール](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/AGENTS.md#L27-L36)、[新規データセット作成の手順書](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/.agents/skills/create-dataset/SKILL.md)、[運用方針](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/README.md#L154-L168)
[^hfd_verification_rules]: [一次情報の確認手順](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/.agents/skills/create-dataset/SKILL.md#L42-L65)、[`datasets.load_dataset` による直接の読み込みテスト](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/.agents/skills/create-dataset/SKILL.md#L914-L939)、[テスト設計規約](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/.agents/skills/create-dataset/SKILL.md#L568-L608)
[^hfd_card_tests]: [カード運用の規約](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/docs/dataset-card-maintenance.md#L19-L36)、[カードテンプレート](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/.agents/skills/create-dataset/templates/MyHFDataset/README.md#L58-L250)、[ファイルとフロントマターの検査](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/tests/test_dataset_cards.py#L302-L336)、[メタデータと公開 ID の検査](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/tests/test_dataset_cards.py#L419-L529)、[引用と同期設定の検査](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/tests/test_dataset_cards.py#L562-L662)
[^hfd_ci_checks]: [CI ワークフロー](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/.github/workflows/ci.yml#L3-L36)、[pre-commit の検査](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/.pre-commit-config.yaml#L1-L34)
[^hfd_publish_gate]: [カード運用の規約](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/docs/dataset-card-maintenance.md#L19-L36)、[公開手順書](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/.agents/skills/publish-dataset/SKILL.md#L8-L53)
[^hfd_sync_details]: [公開手順書の分離規約](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/.agents/skills/publish-dataset/SKILL.md#L104-L109)、[公開手順書](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/.agents/skills/publish-dataset/SKILL.md#L57-L108)、[カード同期スクリプトの概要](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/scripts/sync_dataset_cards_to_hub.py#L13-L41)、[事前確認と公開ガード](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/scripts/sync_dataset_cards_to_hub.py#L115-L174)
[^dg_model_loaders]: [LayoutDM のデータローダー](https://github.com/creative-graphic-design/design-generators/blob/0275181d890609f70463b02593603e8ab478477f/models/layout-dm/src/layout_dm/training/dataset.py#L48-L52)、[LayoutDiffusion のデータローダー](https://github.com/creative-graphic-design/design-generators/blob/0275181d890609f70463b02593603e8ab478477f/models/layout-diffusion/src/layout_diffusion/training/dataset.py#L37-L41)
[^dg_tensor_preps]: [LayoutDM のテンソル前処理](https://github.com/creative-graphic-design/design-generators/blob/0275181d890609f70463b02593603e8ab478477f/models/layout-dm/src/layout_dm/training/dataset.py#L103-L123)、[LayoutDiffusion のテンソル前処理](https://github.com/creative-graphic-design/design-generators/blob/0275181d890609f70463b02593603e8ab478477f/models/layout-diffusion/src/layout_diffusion/training/dataset.py#L86-L115)
[^hfd_create_skill]: [新規データセット作成の手順書](https://github.com/creative-graphic-design/huggingface-datasets/blob/f1018f6d41416c71954efb88b2292983b3064560/.agents/skills/create-dataset/SKILL.md)
