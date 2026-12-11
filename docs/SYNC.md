# 開発元と公開版の差分・同期手順

## 今回の比較基準

- 開発元: `nekomagu1002-lab/app-lab` main `f5c17bc8c3d50601321eb7482c3184e7f8d1d429` の `projects/interval-timer-pwa/`
- 公開版: `nekomagu1002-lab/interval-timer-pwa` main `eda042230fe528b1281e672677fce166f5a286b4`
- 記録拡張の基点: このリポジトリ `feature/health-workout-records` の `b22f19a` とレビュー資料 `3dec870`

| 内容 | 統合方針 |
| --- | --- |
| CSV/JSON履歴出力・設定画面のバックアップ分離 | 公開側のhistory-export.jsとUIを維持。app-lab基準版には存在しない |
| 健康情報・sessions/records schemaVersion 2 | 現作業ブランチのrecords.js・関連UIを維持し差分修正 |
| SWキャッシュ削除安全化 | app-labの接頭辞制限を採用。公開側の新モジュールのキャッシュ対象も保持 |
| キャッシュ名 | 両者より新しいr8へ更新 |
| Git非依存fixture・SWテスト | app-labのfixtureとテストを取り込み。テスト対象キャッシュ名のみr8へ対応 |
| その他のUI、音、タイマー、器具・強度・生成方針 | 現ブランチを維持。旧app-labの一括コピーは行わない |

## 開発元を一本化する次回の手順

2026-12-11に公開承認済み。レビュー済み実装 de15253 をapp-labへ統合し、検証後に既存の公開用mainへ反映します。今後の開発の正本はapp-labです。

1. この作業ブランチをレビューし、採用するコミットSHAを固定する。現時点では健康記録拡張の正本はこのブランチ。
2. app-labの最新mainを取得し、専用の同期ブランチを作る。以後の開発元は従来方針どおりapp-labの当該サブディレクトリに一本化する。
3. 上表を基準に、固定SHAの変更を**ファイルごとのdiffとして**当該サブディレクトリへ適用する。app-labで比較後に追加された変更は個別に統合する。READMEの開発先案内、AGENTS.md、app-lab固有の設定は保持する。Gitディレクトリ・ZIP・個人バックアップはコピーしない。
4. 両方のツリーで `node --test tests/*.test.mjs` とブラウザテストを実施。history-export.js、records.js、保存処理、fixtures、安全なsw.jsの存在と内容を確認する。差分一覧をレビューしてapp-lab側へコミットする。
5. レビュー・公開承認後だけ、app-labの固定SHAから公開用リポジトリの同期ブランチへ必要差分を移す。以前の公開用コミットとdiffを確認し、バックアップ／CSV／JSONの3経路とオフラインを再テストする。
6. 了承後に公開用mainへmerge/pushしPagesの反映SHAを確認する。両READMEの同期記録に「app-lab SHA・公開用SHA・確認日・意図的なREADME等の差分」を残す。

以降はapp-labで実装し、公開リポジトリはレビュー済み差分の配信先に限定します。緊急に公開側で修正した場合も次回開発前にapp-labへ差分を戻します。双方向の自動上書きや強制pushは使用しません。
