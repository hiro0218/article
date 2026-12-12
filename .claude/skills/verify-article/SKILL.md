---
name: verify-article
description: 記事1ファイルを textlint と prettier で検証し、エラーを本文側で直す。「記事を検証する」「textlint を通す」「整形して」「lint エラーを直して」「公開前に検証して」と依頼されたときに使う。
---

# verify-article

記事1ファイルを検証する。対象は `_posts/` または `_drafts/` の Markdown 1ファイルだけである。`_drafts/` は `.textlintignore` で除外されており、textlint は何も検査せず終了コード 0 を返す。`_drafts/` の記事では textlint の結果を根拠にせず、V1・V3・V6 を `対象外(.textlintignore)` と報告し、手順 3・4・6 は省いて prettier だけを検証する(`AI編集禁止` の確認も省く。V5・V7・V8 は実測で判定し、V9 は `対象外(_posts 以外)` と報告する)。

## Read first

- `.claude/rules/execution/error-handling.md` の「textlint」節
- 同じディレクトリの `checklist.md`

## Steps

1. 対象ファイルのパスを1つに確定する。複数ある場合は1ファイルずつこの手順を繰り返す。
2. `git status --porcelain` を実行し、開始時点の変更ファイル一覧を控える(未追跡ファイルも含めるため `git diff --stat` ではなくこちらを使う)。
3. `npx textlint {filepath}` を実行する。
4. 手順 3 でエラーが無ければこの手順を省き、V6 は `PASS(該当なし)` と書く。エラーがあれば `npx textlint --fix {filepath}` を実行する(何も変わらなくても次に進む)。本文を Edit する前に `rg -n 'AI編集禁止' {filepath}` で保護範囲の有無を確かめる。残ったエラーは「textlint」節の表に従い本文を Edit で直す。フロントマター、`textlint-disable`/`textlint-enable` コメント、「AI編集禁止」範囲は触らない。
5. `npx prettier --write {filepath}` を実行する。実行後にフロントマターを開始時と比べ、変わっていれば Edit で元に戻す(フロントマターの引用符だけが原因の `prettier --check` 失敗は、V8 を優先して注記する)。
6. `npx textlint {filepath}` を再実行し、終了コードを確かめる。0 でなければ、残ったエラーを手順 4 の方法(`--fix`、直らなければ本文 Edit)で直して 6 を繰り返す。
7. `git status --porcelain` を再実行し、2 の一覧と比べる。対象外ファイルが増えていれば Edit で個別に戻す。`git restore` と `git checkout -- <path>` は使わない。
8. `node scripts/check-article.js {filepath}` を実行する(`_posts` 配下だけが対象で、それ以外は何も検査せず終了コード 0)。違反が出たら本文を Edit で直す(コードブロックの言語、画像パス、画像の寸法、見出し)。フロントマターの違反(title・tags の型)は直さず報告する。本文を直したら手順 5 から繰り返す。

   `check-article.js` は寸法が実際の画像と合っているかを見ないので、`width` か `height` を持つ `<img>` は、次の方法で原寸を測って照らす(`_posts` 以外は `![]()` の外部画像も含めて同じように確かめる)。`/images/` の画像は `.{src}` を `sips` に渡し、外部画像は一時ファイルに取得してから測る。

   ```bash
   f=$(mktemp) && curl -sSfL '{src}' > "$f" && sips -g pixelWidth -g pixelHeight "$f"
   ```

   `height` が `width × 原寸の高さ ÷ 原寸の幅` の四捨五入と 1px を超えて違えば、表示幅の `width` は変えずに `height` を直す。取得や計測に失敗した画像は、値を推測して書かない。HTTP ステータスなどの失敗内容と、行番号を報告する。利用者が URL を書き換えたと言う場合は、ファイルを読み直して現在の `src` を測る。

## 確認だけの依頼

依頼が「チェック」「確認」「レビュー」で、修正を求めていない場合は、ファイルを編集しない。手順 3・5・8 を、`npx textlint {filepath}`、`npx prettier --check {filepath}`、`node scripts/check-article.js {filepath}` の実行だけにする。手順 8 の寸法の計測は行い、ずれは直さず報告する。`--fix`、`--write`、本文の Edit は行わず、手順 4・6 は省く。手順 2・7 の `git status --porcelain` の一覧が一致することで、編集していないことを確かめる。V2 は `prettier --check` の実行で判定し、V6 は `対象外(確認のみ)` と報告する。Done when の代わりに、実行したコマンドと終了コード、指摘の一覧を報告し、修正は依頼されてから行う。

## Checklist block

完了報告の末尾に、`checklist.md` の全 ID を次の形で出す。

```text
V1: PASS - npx textlint _posts/202601011818.md (exit 0)
V2: PASS - npx prettier --write _posts/202601011818.md (exit 0)
```

各行は「ID: PASS または FAIL - 根拠（実行コマンドと終了コード、または差分の有無）」とする。

## Done when

- 最後に実行した `npx textlint {filepath}` の終了コードが 0 である(`_drafts/` は対象外)。
- `npx prettier --check {filepath}` の終了コードが 0 である。
- 手順7の `git status --porcelain` に、手順2の一覧と対象ファイル以外の増分が 0 件である。
- `node scripts/check-article.js {filepath}` の終了コードが 0 である(`_posts` 以外は対象外)。
- `git diff -- .textlintrc` の出力が空である。
- Checklist block の全 ID が PASS である(`対象外` とした ID を除く)。
