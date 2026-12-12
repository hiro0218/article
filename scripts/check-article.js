#!/usr/bin/env node
/**
 * @file 記事の機械的に判定できる規約を検査するスクリプト
 *
 * 検査する規約:
 *   filename     新規ファイルの名前が YYYYMMDDHHmm.md である（HEAD にある旧記事は 14 桁の名前を含むため対象外）
 *   frontmatter  title が文字列、tags が文字列の配列である
 *   image-path   画像のパス（![]() と <img> の src）が /images/ か http で始まる
 *   image-size   外部画像は width と height を持つ <img> で書く。/images/ の <img> は両方を書くか、両方とも省く
 *   heading      見出しが ## から始まり、# を使わない
 *   fence-lang   コードブロックに言語を指定する
 *   textlint-comment  HEAD にある textlint-disable / textlint-enable のコメントを削除・変更していない（追加と、同じ行の本文の編集は許可）。移動は検出できない
 *
 * `_posts` 配下以外のファイルは対象外にする。nano-staged が全 Markdown を渡すため。
 *
 * @example
 * node scripts/check-article.js _posts/202511240135.md
 */
import fs from 'fs/promises';
import path from 'path';
import { execFileSync } from 'child_process';
import matter from 'gray-matter';

const FILENAME = /^\d{12}\.md$/;
const FENCE = /^\s*(`{3,}|~{3,})(.*)$/;
const IMAGE = /!\[[^\]]*\]\(\s*<?([^)\s>]+)/g;
const HEADING = /^(#{1,6})\s/;
// 属性値の中の `>` でタグを打ち切らないよう、引用符で囲まれた値はまとめて読み飛ばす
const IMG_TAG = /<img(?=[\s/>])(?:"[^"]*"|'[^']*'|[^'">])*>/gi;
const INLINE_CODE_OR_COMMENT = /<!--[\s\S]*?-->|(?<!`)(`+)(?!`)(?:(?!\n\s*\n)[\s\S])*?(?<!`)\1(?!`)/g;
const TEXTLINT_COMMENT = /<!--\s*textlint-(?:disable|enable)(?![\w-])[^>]*?-->/g;

/**
 * フロントマターの行数を返す（開始行と終了行の `---` を含む）。
 * @param {string[]} lines
 * @returns {number} フロントマターがなければ 0
 */
function frontmatterLineCount(lines) {
  if (lines[0].trimEnd() !== '---') return 0;
  const end = lines.findIndex((line, i) => i > 0 && line.trimEnd() === '---');
  return end === -1 ? 0 : end + 1;
}

/**
 * HEAD の版の本文を返す。
 * @param {string} filepath
 * @returns {string | null} HEAD に存在しなければ null
 */
function readHead(filepath) {
  try {
    return execFileSync('git', ['show', `HEAD:${path.relative(process.cwd(), filepath)}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return null;
  }
}

/**
 * textlint-disable / textlint-enable のコメントそのものを、出現順に返す。
 * 同じ行にある本文の編集は、コメントの変更に数えない。
 * @param {string[]} lines
 * @returns {string[]}
 */
function commentLines(lines) {
  return lines.flatMap((line) => line.match(TEXTLINT_COMMENT) ?? []);
}

/**
 * タグから属性の値を返す。
 * @param {string} tag
 * @param {string} name
 * @returns {string | undefined}
 */
function attribute(tag, name) {
  const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i'));
  return match ? (match[1] ?? match[2] ?? match[3]) : undefined;
}

/**
 * 画像のパスと寸法を検査する。インラインコードと HTML コメントの中は対象外にする。
 * @param {string} body コードブロックとフロントマターを空行にした本文
 * @param {(line: number, rule: string, message: string) => void} add
 */
function checkImages(body, add) {
  const text = body.replace(INLINE_CODE_OR_COMMENT, (match) => match.replace(/[^\n]/g, ' '));
  const lineOf = (index) => text.slice(0, index).split('\n').length;
  const checkPath = (index, src) => {
    if (!src.startsWith('/images/') && !/^https?:\/\//.test(src)) {
      add(lineOf(index), 'image-path', `画像のパスが /images/ で始まらない: ${src}`);
    }
  };

  for (const image of text.matchAll(IMAGE)) {
    const src = image[1];
    checkPath(image.index, src);
    if (/^https?:\/\//.test(src)) {
      add(lineOf(image.index), 'image-size', `外部画像は width と height を持つ <img> で書く: ${src}`);
    }
  }

  for (const image of text.matchAll(IMG_TAG)) {
    const src = attribute(image[0], 'src');
    if (src === undefined) continue;
    checkPath(image.index, src);
    const sizes = ['width', 'height'].map((name) => attribute(image[0], name));
    const written = sizes.filter((size) => size !== undefined);
    const external = /^https?:\/\//.test(src);
    if ((external && written.length < 2) || written.length === 1) {
      add(lineOf(image.index), 'image-size', `width と height を両方書く: ${src}`);
    } else if (written.some((size) => !/^[1-9]\d*$/.test(size))) {
      add(lineOf(image.index), 'image-size', `width と height は px の整数で書く: ${src}`);
    }
  }
}

/**
 * @param {string} filepath
 * @returns {Promise<{line: number, rule: string, message: string}[]>}
 */
async function checkArticle(filepath) {
  const violations = [];
  const add = (line, rule, message) => violations.push({ line, rule, message });
  const text = await fs.readFile(filepath, 'utf8');
  const lines = text.split('\n');
  const head = readHead(filepath);

  if (head === null && !FILENAME.test(path.basename(filepath))) {
    add(0, 'filename', 'ファイル名が YYYYMMDDHHmm.md ではない');
  }

  const fmLines = frontmatterLineCount(lines);
  let data = {};
  try {
    data = matter(text).data;
  } catch (error) {
    add(1, 'frontmatter', `フロントマターを解析できない: ${error.message.split('\n')[0]}`);
  }
  if (typeof data.title !== 'string' || data.title === '') {
    add(1, 'frontmatter', 'title が空、または文字列ではない（`[` で始まる値は引用符で囲む）');
  }
  if (!Array.isArray(data.tags) || !data.tags.every((tag) => typeof tag === 'string')) {
    add(1, 'frontmatter', 'tags が文字列の配列ではない');
  }

  let fence = null;
  let seenHeading = false;
  // 画像はタグが複数行にまたがるため、コードブロックを除いた本文をまとめて検査する
  const body = lines.map(() => '');

  lines.forEach((raw, index) => {
    const lineNo = index + 1;
    if (lineNo <= fmLines) return;

    const fenceMatch = raw.match(FENCE);
    if (fence) {
      const closes =
        fenceMatch &&
        fenceMatch[1][0] === fence.char &&
        fenceMatch[1].length >= fence.length &&
        fenceMatch[2].trim() === '';
      if (closes) fence = null;
      return;
    }
    if (fenceMatch) {
      fence = { char: fenceMatch[1][0], length: fenceMatch[1].length };
      if (fenceMatch[2].trim() === '') add(lineNo, 'fence-lang', 'コードブロックに言語が指定されていない');
      return;
    }

    body[index] = raw;

    const heading = raw.match(HEADING);
    if (heading) {
      const level = heading[1].length;
      if (level === 1) {
        add(lineNo, 'heading', '# の見出しを使っている（## から始める）');
      } else if (!seenHeading && level > 2) {
        add(lineNo, 'heading', '最初の見出しが ## ではない');
      }
      seenHeading = true;
    }
  });

  checkImages(body.join('\n'), add);

  if (head !== null) {
    const after = commentLines(lines);
    let cursor = 0;
    for (const comment of commentLines(head.split('\n'))) {
      const found = after.indexOf(comment, cursor);
      if (found === -1) {
        add(0, 'textlint-comment', `HEAD にある textlint コメントが削除または変更されている: ${comment}`);
      } else {
        cursor = found + 1;
      }
    }
  }

  return violations;
}

async function main() {
  const files = process.argv.slice(2);
  if (files.length === 0) {
    console.error('使い方: node scripts/check-article.js <file> [<file> ...]');
    process.exit(2);
  }
  let failed = 0;
  for (const file of files.filter((file) => file.split(path.sep).includes('_posts'))) {
    const violations = await checkArticle(file).catch((error) => [
      { line: 0, rule: 'io', message: `読み込めない: ${error.code ?? error.message}` },
    ]);
    for (const v of violations) {
      failed += 1;
      console.log(`${file}:${v.line} [${v.rule}] ${v.message}`);
    }
  }
  process.exit(failed === 0 ? 0 : 1);
}

await main();
