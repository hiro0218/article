#!/usr/bin/env node
/**
 * @file タグ索引から関連記事の候補を選ぶスクリプト
 *
 * related-articles スキルの手順 1〜4 に対応する。手順 5 の本文を読んでの仮分類は含まない。
 * 手順の文に読み方が 2 通りある箇所は、出力の notes に採用した読み方を書く。
 *
 * @example
 * node scripts/related-articles.js --article _posts/202605021758.md
 * node scripts/related-articles.js --tag TypeScript --tag 設計 --q Zod --wide
 */
import fs from 'fs/promises';
import matter from 'gray-matter';
import minimist from 'minimist';

const SAME_TAG_LIMIT = 5;
const EXPAND_TAG_LIMIT = 3;
const EXPAND_PER_TAG_LIMIT = 3;

const argv = minimist(process.argv.slice(2), { string: ['article', 'tag', 'q'], boolean: ['wide'] });
const toArray = (value) => (value === undefined ? [] : [].concat(value));

const [tagIndex, articleIndex] = await Promise.all(
  ['tag-index.json', 'article-index.json'].map(async (file) => JSON.parse(await fs.readFile(file, 'utf8'))),
);
const tagMap = new Map(tagIndex.map((entry) => [entry.name, entry]));
const articleMap = new Map(articleIndex.map((entry) => [entry.path, entry]));

const notes = [];
const targetPath = argv.article;
let targetTitle = '';
let requestedTags = toArray(argv.tag);
if (targetPath) {
  const { data } = matter(await fs.readFile(targetPath, 'utf8'));
  targetTitle = data.title ?? '';
  requestedTags = [...new Set([...requestedTags, ...(data.tags ?? [])])];
}
const targetTags = requestedTags.filter((tag) => tagMap.has(tag));
for (const tag of requestedTags.filter((tag) => !tagMap.has(tag))) notes.push(`索引にないタグを無視した: ${tag}`);
if (targetTags.length === 0) {
  console.error('対象のタグがない。--article <path> か --tag <name> を渡す。');
  process.exit(2);
}

const tagsByPath = new Map();
for (const tag of targetTags) {
  for (const path of tagMap.get(tag).articles) {
    if (path === targetPath) continue;
    if (!tagsByPath.has(path)) tagsByPath.set(path, new Set());
    tagsByPath.get(path).add(tag);
  }
}

// 対象タグ名だけのタイトル一致は優先理由にしない
const tagNames = new Set(targetTags.map((tag) => tag.toLowerCase()));
const queryWords = [...toArray(argv.q), ...(targetTitle.match(/[A-Za-z][A-Za-z0-9.+#-]{2,}/g) ?? [])]
  .map((word) => word.toLowerCase())
  .filter((word) => !tagNames.has(word));
const titleHits = (path) => {
  const title = (articleMap.get(path)?.title ?? '').toLowerCase();
  return queryWords.filter((word) => title.includes(word)).length;
};

const multiTag = targetTags.length > 1;
const sameTag = [...tagsByPath]
  .map(([path, tags]) => ({
    path,
    matchedTags: [...tags],
    titleHits: titleHits(path),
    time: Date.parse(articleMap.get(path)?.date ?? '') || 0,
  }))
  .sort(
    (a, b) =>
      (multiTag ? b.matchedTags.length - a.matchedTags.length : 0) || b.titleHits - a.titleHits || b.time - a.time,
  )
  .slice(0, SAME_TAG_LIMIT);

const describe = (path, extra = {}) => ({ path, title: articleMap.get(path)?.title ?? null, ...extra });

const expanded = [];
if (argv.wide || tagsByPath.size < SAME_TAG_LIMIT) {
  notes.push('「同タグ候補が少ない」は、同タグ候補の総数が上限(5)未満のことと読んだ');
  notes.push('展開元は、対象タグ順に relatedTags を連結して重複と対象タグを除いた上位3タグとした');
  notes.push('展開先の記事は、同タグ候補の全件(上限で切る前)と重複したら除き、補充しない');
  const related = [...new Set(targetTags.flatMap((tag) => tagMap.get(tag).relatedTags))]
    .filter((tag) => !targetTags.includes(tag) && tagMap.has(tag))
    .slice(0, EXPAND_TAG_LIMIT);
  const seen = new Set([...tagsByPath.keys(), targetPath]);
  for (const tag of related) {
    for (const path of tagMap
      .get(tag)
      .articles.filter((path) => !seen.has(path))
      .slice(0, EXPAND_PER_TAG_LIMIT)) {
      seen.add(path);
      expanded.push(describe(path, { via: tag }));
    }
  }
}

console.log(
  JSON.stringify(
    {
      target: { path: targetPath ?? null, title: targetTitle || null, tags: targetTags },
      sameTagTotal: tagsByPath.size,
      sameTag: sameTag.map(({ path, matchedTags, titleHits }) => describe(path, { matchedTags, titleHits })),
      expanded,
      notes,
    },
    null,
    2,
  ),
);
