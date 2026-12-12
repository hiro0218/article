# verify-article checklist

- V1: `npx textlint {filepath}` を1ファイル指定で実行した
- V2: `npx prettier --write {filepath}`(確認だけの依頼では `--check`)を1ファイル指定で実行した
- V3: 最後の `npx textlint {filepath}` が終了コード 0 でエラーゼロである
- V4: `git status --porcelain` で対象外ファイルの変更の増分がゼロである(未追跡ファイルを含む)
- V5: ディレクトリ指定、ワイルドカード指定、`npm run lint:text`、`npm run format` を使っていない
- V6: fixer のないエラー(である調違反、sentence-length 150 超、漢字11連続)は error-handling.md の表に従い本文を直した
- V7: `.textlintrc` の allowlist 追加やルール無効化で回避していない
- V8: フロントマター、`textlint-disable`/`textlint-enable` コメント、「AI編集禁止」範囲を変更していない
- V9: `node scripts/check-article.js {filepath}` が終了コード 0 である(`_posts` 以外は対象外)
- V10: `width` か `height` を持つ `<img>` を原寸と照らし、ずれと計測できない画像が無い(該当する画像が無ければ `PASS(該当なし)`)
