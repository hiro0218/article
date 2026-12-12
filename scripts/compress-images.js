#!/usr/bin/env node
/**
 * @file ステージした images/ 配下の画像を圧縮し、ステージし直す pre-commit 用スクリプト
 *
 * 形式はファイル名の拡張子ではなく中身で判定する（拡張子が .png の JPEG があるため）。
 * アニメーション画像、パレット化済みの PNG、縮小が 10% に満たない画像は書き換えない。
 * 再実行のたびに画質が落ちないようにするため。
 *
 * nano-staged のタスクにしない。バイナリを書き換えると、ステージしていない変更のパッチを
 * 適用できず、その変更が消えるため。
 *
 * @example
 * node scripts/compress-images.js
 */
import fs from 'fs/promises';
import path from 'path';
import { execFileSync } from 'child_process';
import sharp from 'sharp';

const TARGET_EXT = /\.(png|jpe?g|webp)$/i;
const MIN_SAVING = 0.1;
const ENCODERS = {
  png: (image) => image.png({ palette: true, quality: 90, effort: 10, compressionLevel: 9 }),
  jpeg: (image) => image.jpeg({ quality: 80, mozjpeg: true }),
  webp: (image) => image.webp({ quality: 80 }),
};
const PNG_SIGNATURE_LENGTH = 8;

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });

/**
 * PNG のチャンクを走査し、APNG かを返す。
 * libvips は APNG を 1 枚目だけの静止画として読み、書き出すと acTL を落とすため自前で見る。
 * @param {Buffer} buf
 */
function isApng(buf) {
  for (let offset = PNG_SIGNATURE_LENGTH; offset + 8 <= buf.length;) {
    const type = buf.toString('latin1', offset + 4, offset + 8);
    if (type === 'acTL') return true;
    if (type === 'IDAT') break;
    offset += 12 + buf.readUInt32BE(offset);
  }
  return false;
}

/**
 * 圧縮後のバイト列を返す。書き換えない画像には null を返す。
 * @param {Buffer} input
 * @returns {Promise<Buffer | null>}
 */
async function compress(input) {
  const { format, pages, isPalette } = await sharp(input).metadata();
  const encode = ENCODERS[format];
  if (!encode || pages > 1) return null;
  if (format === 'png' && (isPalette || isApng(input))) return null;
  const output = await encode(sharp(input).autoOrient().keepIccProfile()).toBuffer();
  return output.length <= input.length * (1 - MIN_SAVING) ? output : null;
}

const staged = git('diff', '--cached', '--name-only', '--diff-filter=AM', '-z', '--', 'images/')
  .split('\0')
  .filter((file) => TARGET_EXT.test(file));

// git commit <path> はコミット用の一時 index (next-index-*.lock) を使う。そこだけに add すると
// 次のコミットで圧縮前の画像に戻るので、圧縮しない。
if (staged.length && path.basename(process.env.GIT_INDEX_FILE ?? '').startsWith('next-index-')) {
  console.warn('git commit <path> では画像を圧縮しない');
  process.exit(0);
}

for (const file of staged) {
  if (git('diff', '--name-only', '--', file)) {
    console.warn(`${file}: ステージしていない変更があるため圧縮しない`);
    continue;
  }
  try {
    const input = await fs.readFile(file);
    const output = await compress(input);
    if (!output) continue;
    await fs.writeFile(file, output);
    git('add', '--', file);
    console.log(`${file}: ${input.length} -> ${output.length} bytes`);
  } catch (error) {
    console.error(`${file}: 画像を圧縮できない (${error.message})`);
    process.exitCode = 1;
  }
}
