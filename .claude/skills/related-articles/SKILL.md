---
name: related-articles
description: 記事の候補を tag-index.json で絞る。「関連記事を探して」「既存記事を調べて」「タグを選んで」「記事群を比較して」と頼まれたとき、本文横断検索の前に使う。
context: fork
---

# Related Articles

記事本文を広く読む前に、`tag-index.json` で候補記事を絞る。記事間の関連性は内部リンクではなくタグだけを根拠にする。

節の対応: Read first =「索引の契約」、Steps =「ワークフロー」。Checklist block と Done when は末尾にある。

## 索引の契約

`tag-index.json` は配列である。タグは `name` で探す。

```json
{
  "name": "TypeScript",
  "articles": ["_posts/202605021758.md"],
  "relatedTags": ["JavaScript", "設計"]
}
```

- `articles`: 新しい順
- `relatedTags`: 関連度順
- 件数は `articles.length` から読む

`article-index.json` も配列である。候補記事のタイトルとタグは、本文を読む前にここで確認する。

```json
{
  "path": "_posts/202605021758.md",
  "title": "...",
  "date": "...",
  "updated": "...",
  "tags": ["..."]
}
```

## ワークフロー

手順 1〜4 は `node scripts/related-articles.js --article <path>`(または `--tag <name>` を繰り返す。`--q <語>`、`--wide` も渡せる)が実行し、候補と根拠タグを JSON で返す。`notes` に、手順の文の読み方が分かれる箇所で採用した読み方が出る。手順 5 以降は、返った候補を使って本文を読み、判断する。次の手順 1〜4 は、スクリプトの仕様として残す。

1. 対象が記事ならフロントマターの `tags` だけ読む。対象がタグなら `tag-index.json` の `name` で探す。
2. 同タグの `articles` から候補を最大5件出す。対象記事自身は除外する。
3. 優先順位: 複数の対象タグに出る記事 → 依頼語・対象記事タイトルに近い記事 → `articles` の順。対象タグ名だけのタイトル一致は追加の優先理由にしない。同順位の記事は、複数タグの `articles` を合わせて新しい順に並べて枠を埋める。対象タグが1つのときは1番目の基準を飛ばす。
4. 同タグ候補が少ない、または周辺話題まで求められた場合だけ `relatedTags` 上位3タグへ1階層展開し、タグごと最大3件。その先の `relatedTags` はたどらない。展開先の記事が同タグ候補と重複したら補充せず除く。同タグ候補の6件目以降は展開の枠に含めない。
5. 候補のタイトルとタグを `article-index.json` で確認してから本文を読む。「重複」「前提」「補完」は本文を読むまで仮分類とし、「重複なし」と確定しない。仮分類に必要な本文は冒頭の導入と見出し一覧までとし、展開先の記事は依頼が比較や分類を求めるときだけ読む。
6. `_posts` 全体への `rg` と全記事の読み込みをしない。全記事が対象と依頼された場合だけ例外とする(C2)。
7. 記事本文を読むのは、索引で候補を絞った後にする(C3)。

## コマンド例

タグから候補を確認する。

```bash
node -e "const tags=require('./tag-index.json'); console.log(JSON.stringify(tags.find(t=>t.name==='TypeScript'), null, 2));"
```

候補記事のタイトルとタグを確認する。

```bash
node -e "const arts=require('./article-index.json'); const paths=['_posts/202605021758.md']; console.log(JSON.stringify(arts.filter(a=>paths.includes(a.path)), null, 2));"
```

## 出力ルール

- `tag-index.json` / `article-index.json` の全体を貼らない。
- 候補の根拠になったタグ名を示す。
- `articles` は新しい順、`relatedTags` は関連度順として説明する。
- 索引が無い・古い可能性がある場合の再生成可否は作業モードで決まる(`.claude/skills/article-writer/references/article-repository.md` の索引の扱い)。

## Checklist block

作業前に同じディレクトリの `checklist.md` を Read する。報告の末尾に C1〜C4 を `ID: 適合 / 違反 / 対象外` で1行ずつ書く。

## Done when

- `tag-index.json` を Read するか `node -e` で読んだ記録が、対象記事以外の `_posts/*.md` の Read より前にある。
- 候補を `article-index.json` で確認した記録が、本文を読む前にある。
- 同タグ候補は5件以下、`relatedTags` の展開は3タグ以下で各3件以下である。
- 報告の各候補に根拠タグ名が1つ以上ある。
- 報告に C1〜C4 の4行がある。
