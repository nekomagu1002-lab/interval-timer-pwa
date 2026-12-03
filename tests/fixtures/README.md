# テスト用固定データ

`generator-71d4857.js` は元リポジトリnekomagu1002-lab/interval-timer-pwaのコミット `71d48572c584a5d759bab818512583093b6c9c13`、`js/generator.js` の固定比較用実装です。
app-lab main `f5c17bc8c3d50601321eb7482c3184e7f8d1d429` の同名fixtureから取り込みました。

テスト読み込み時にdata.jsのimport先だけを現在のマスターへ解決します。Git履歴や作業フォルダ名に依存しません。現在のgenerator.jsで置き換えないでください。

`health-workouts.mjs` はレビュー用サンプルJSONの架空データです。旧記録、途中終了、チューブ、明示的skippedを含み、個人記録は含みません。history-export.test.mjsでサンプルJSONと実際の出力関数の一致を検証します。
