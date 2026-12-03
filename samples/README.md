# 健康管理向け記録：レビュー資料

実装の基点は `b22f19a0b7a30da80c0cb08fab85acba56a8648a`。この資料は公開前レビュー修正を反映しています。

`workout-history-health.sample.json` は現在のエクスポート関数で作成した架空データです。入力は `tests/fixtures/health-workouts.mjs` に固定し、テストで出力一致を検証します。端末内の個人記録は含みません。

- 健康情報や器具スナップショットがない旧記録（unknown/nullを維持）
- 3セット予定・2セット実施のカール＋2セット予定・1セット実施のチューブを含むpartialセッション（RIR=0、夜勤明け、体調3、sessionRpe=6）
- 器具個数2／1、器具スナップショット、チューブID・名称・強度（kg換算なし）
- 明示的なskippedセッション（開始・終了日時や任意値はnull、実績セット行なし）
- sessions=3件、実績workoutCount=2件、延べexerciseCount=3件、uniqueExerciseCount=2件、records=4件。未実施セットはrecordsに含めません。
- `updatedAt` が存在しないセットの `setUpdatedAt` はnullです。

## 比較対象

- 公開用：nekomagu1002-lab/interval-timer-pwa、origin/main `eda042230fe528b1281e672677fce166f5a286b4`
- 開発元：nekomagu1002-lab/app-lab、main `f5c17bc8c3d50601321eb7482c3184e7f8d1d429` の projects/interval-timer-pwa
- 開発元にはjs/history-export.jsがありません。公開用に存在するCSV/JSON履歴出力を今回のブランチは継承しています。開発元を公開用へ上書き同期していません。

## 互換性とレビュー時の注意

- IndexedDBのDB名・バージョン・ストア定義は変更せず、旧履歴を一括更新しません。db.jsには進行中／終了記録の直列・原子的保存を追加しました。
- 全データJSONバックアップ／復元を維持。記録JSONはschemaVersion 2で、recordsを維持してsessionsを追加しています。version 1だけを許可する外部解析ツールは対応が必要です。
- 新たにworkoutsへplanned/in_progress/skippedも保存します。workoutsの全行を「終了済みトレーニング」と扱う外部ツールはsessionStatusで絞り込んでください。
- 開発元のキャッシュ接頭辞制限、固定fixture、sw-cache.test.mjsを統合済み。キャッシュはr8。履歴エクスポート／健康管理モジュールもオフライン対象に保持しました。
- マスター初期値は次回開始からコピー。時間系のnot_applicableと旧記録unknownを区別します。重量0kgを自重や負荷ゼロと推定せず、旧器具名は現在のマスターから補完しません。
- CSV/JSONのrecordsは終了済み実績のみ。全状態のsessionsとは件数が異なります。RIRは種目単位の最終余力です。詳細はREADMEの件数定義を参照してください。
- 開発元一本化の手順は `docs/SYNC.md`。app-lab側へは今回書き込んでいません。
- iPhone実機とApple Watch/HealthKitへの直接連携は未確認／未実装です。

## 再確認結果

- `node --test tests/*.test.mjs`：20件。旧／新記録混在、状態・任意値、翌日予定保護、実績フィルター、スナップショット、サンプル一致、生成回帰、他アプリのキャッシュ保持を検証。
- `node tests/history-export.browser.cjs`：390px幅の独立したEdgeでCSV/JSONダウンロード、期間指定、旧形式バックアップ復元、記録JSONの復元拒否、データ保持、開始・終了時刻、途中終了／全完了、初期値設定／引き継ぎ／実行時変更、入力直後の画面移動・保存、マスター変更後の記録保持、翌日再生成時の旧予定保持、明示的skipped、オフライン起動を確認。
- 未追跡のZIPバックアップはpush対象外。
