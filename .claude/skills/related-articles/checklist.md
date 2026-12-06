# related-articles checklist

- C1: `relatedTags` の展開は1階層だけにする。展開先タグの `relatedTags` をたどらない。
- C2: `_posts` 全体への `rg` と全記事の読み込みをしない。表記ゆれの全体調査など、全記事が対象と依頼された場合だけ例外とする。
- C3: 記事本文を読むのは、`tag-index.json` と `article-index.json` で候補を絞った後にする。
- C4: `tag-index.json` / `article-index.json` の全体を回答に貼らない。必要なタグ・記事候補だけを抽出する。
