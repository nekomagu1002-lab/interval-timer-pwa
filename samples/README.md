# 健康管理向け記録：レビュー資料

実装レビュー対象は `b22f19a0b7a30da80c0cb08fab85acba56a8648a` です。このフォルダは実装後に追加した資料で、アプリの動作は変更しません。

`workout-history-health.sample.json` は当該コミットの実際のエクスポート関数で作成した架空データです。端末内の個人記録は含みません。

- 3セット予定・2セット実施のpartialセッション（RIR=0、夜勤明け、体調3、sessionRpe=6）
- 明示的なskippedセッション（開始・終了日時や任意値はnull、実績セット行なし）
- recordsは2件。未実施の3セット目はrecordsに含めません。
- `updatedAt` が存在しないセットの `setUpdatedAt` はnullです。

## 比較対象

- 公開用：nekomagu1002-lab/interval-timer-pwa、origin/main `eda042230fe528b1281e672677fce166f5a286b4`
- 開発元：nekomagu1002-lab/app-lab、main `f5c17bc8c3d50601321eb7482c3184e7f8d1d429` の projects/interval-timer-pwa
- 開発元にはjs/history-export.jsがありません。公開用に存在するCSV/JSON履歴出力を今回のブランチは継承しています。開発元を公開用へ上書き同期していません。

## 互換性とレビュー時の注意

- js/db.jsは公開用mainから変更なし。IndexedDBのDB名・バージョン・ストア定義は変更せず、旧履歴を一括更新しません。
- 全データJSONバックアップ／復元を維持。記録JSONはschemaVersion 2で、recordsを維持してsessionsを追加しています。version 1だけを許可する外部解析ツールは対応が必要です。
- 新たにworkoutsへplanned/in_progress/skippedも保存します。workoutsの全行を「終了済みトレーニング」と扱う外部ツールはsessionStatusで絞り込んでください。
- 開発元のService Workerはmy-training-pwa-接頭辞のキャッシュだけを削除しますが、このレビュー対象は公開用main同様、別名キャッシュをすべて削除する実装です。同一オリジンに別PWAがある場合の影響を公開前に確認してください。
- 開発元にはGit履歴非依存の固定テストfixtureとsw-cache.test.mjsがあります。このブランチのgeneratorテストは引き続きGitコミット71d4857を参照します。これらの開発元固有対策は未統合です。
- iPhone実機とApple Watch/HealthKitへの直接連携は未確認／未実装です。

## 再確認結果

- `node --test tests/*.test.mjs`：12件成功。
- `node tests/history-export.browser.cjs`：390px幅の独立したEdgeでCSV/JSONダウンロード、期間指定、バックアップ、記録JSONの復元拒否、データ保持、開始・終了時刻、途中終了、任意項目、明示的skipped、オフライン起動を確認。
- 未追跡のZIPバックアップはpush対象外。
