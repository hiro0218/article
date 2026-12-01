# 技術ブログ記事リポジトリ

> 記事タイプを判別し、タイプに応じたルールで執筆し、品質ツールで検証してから完了とする。

## 絶対制約

- フロントマター変更禁止
- `textlint-disable`/`textlint-enable` コメントの削除・移動禁止
- 「AI編集禁止」コメント範囲は編集しない

## 全記事共通

<!-- textlint-disable ja-technical-writing/no-mix-dearu-desumasu -->

「である調」で統一（引用・例文として「です・ます」調を残す場合がある）。見出しは `##` 開始。コードブロックに言語指定必須。

<!-- textlint-enable ja-technical-writing/no-mix-dearu-desumasu -->

## 品質検証

```bash
npx textlint {filepath}
npx prettier --write {filepath}
```

1ファイルずつ実行する。ディレクトリ・ワイルドカード指定は禁止である。エラーゼロで完了とする。

## 作業別の手順

- 記事の関連調査・タグ選定は、本文を読む前に `tag-index.json` を確認する（`article-context-router`）
- 作業別の手順は `.claude/skills/` の各 Skill に従う。検証は `verify-article` を使う
