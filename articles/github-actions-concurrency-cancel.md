---
title: "コーディングエージェント運用の小ネタ: GitHub Actions の古い実行を concurrency で自動キャンセルする"
emoji: "⚙️"
type: "tech"
topics: ["githubactions", "ci", "codingagent"]
published: true
published_at: "2026-12-08 09:00"
---

日々のコーディングエージェント運用で役立つ小ネタを紹介します。エージェントが短い間隔でプッシュを重ねると、同じプルリクエストで古い実行が重なります。その結果、不要になった継続的インテグレーション (Continuous Integration; CI) が GitHub Actions の利用時間を消費し続けます。ワークフローに最小限の `concurrency` を足すと、新しいプッシュ時に古い実行を自動キャンセルできます。

## 最小の concurrency 設定

プルリクエストの新しいプッシュで古い実行をキャンセルするには、ワークフローのトップレベルに次を追加します。

```yaml
concurrency:
  group: ${{ github.workflow }}-${{ github.head_ref || github.run_id }}
  cancel-in-progress: true
```

`group` は競合する実行をまとめる識別子です。[GitHub Actions の同時実行制御ガイド](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)のとおり、`cancel-in-progress: true` の場合のみ実行中の古い実行がキャンセルされます。先頭の `github.workflow` で別ワークフローと分離し、プルリクエストでは `github.head_ref` で同じソースブランチの実行をまとめます。プルリクエスト以外では `github.head_ref` が空になるため、固有の `github.run_id` へフォールバックして衝突を避けます。式と `concurrency` の構文は [ワークフロー構文のリファレンス](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax) で定義されています。

## デフォルトブランチと待機中の実行に関する注意点

デフォルトブランチへのプッシュでは、プルリクエストではないため `github.head_ref` が空になり、例の `group` 式は `github.run_id` へフォールバックします。`github.run_id` は実行ごとに一意の値となるため、各実行は別々の実行グループに入り、互いにキャンセルされません。一方、`group` のキーに `github.ref` を使うと、デフォルトブランチへの連続プッシュが同じ実行グループにまとまり、`cancel-in-progress: true` によって前の実行がキャンセルされます。デフォルトブランチの実行をすべて完了させたい場合は、`github.ref` は避け、例のキー構成を維持してください。また、既定のキュー動作では 1 つの実行グループにつき待機中の実行を 1 件だけ保持し、新しい実行が入ると古い待機中の実行は置き換えられます。待機中の実行を最大 100 件まで保持したい場合は `queue: max` を指定できますが、`cancel-in-progress: true` とは併用できません。

## 課金時間への効果と限界

[GitHub Actions の課金ドキュメント](https://docs.github.com/en/billing/concepts/product-billing/github-actions)と[ジョブ実行時間の確認ガイド](https://docs.github.com/en/actions/how-tos/monitor-workflows/view-job-execution-time)のとおり、課金時間は対象ジョブの実行時間に基づき分単位で切り上げられます。公開リポジトリやセルフホステッドランナーは、GitHub ホステッドランナーを使うプライベートリポジトリと課金条件が異なります。課金はジョブの実行時間に対して発生するため、キャンセルで減らせるのは残りの実行時間だけであり、すでに使った実行時間の課金は残ります。したがって、`concurrency` は消費済みの課金時間を取り戻す手段ではなく、古いプルリクエストの CI 実行を止める設定として使うのが適切です。
