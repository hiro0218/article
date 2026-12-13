const path = require('node:path');
const vscode = require('vscode');

const ROOT_IMAGE_SRC = /(<img\b[^>]*?\ssrc=["'])\/images\//gi;
const ALERT_MARKER = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]$/;

// 記事側の src を相対パスに書き換えない。公開側は /images/ で始まるパスを前提にしているため、プレビューの描画時だけ置き換える
function resolveHtmlImages(html, document) {
  if (html.search(ROOT_IMAGE_SRC) === -1) return html;

  const folder = document && vscode.workspace.getWorkspaceFolder(document);
  if (!folder) return html;

  const images = path.posix.relative(path.posix.dirname(document.path), `${folder.uri.path}/images`);
  return html.replace(ROOT_IMAGE_SRC, `$1${images}/`);
}

function markAlerts({ tokens, Token }) {
  tokens.forEach((token, index) => {
    if (token.type !== 'blockquote_open') return;

    const inline = tokens[index + 2];
    const label = inline?.type === 'inline' ? inline.children[0] : undefined;
    const marker = label?.content.match(ALERT_MARKER);
    if (!marker) return;

    const kind = marker[1].toLowerCase();
    token.attrJoin('class', `markdown-alert markdown-alert-${kind}`);
    label.content = kind[0].toUpperCase() + kind.slice(1);
    inline.children.splice(0, 1, new Token('strong_open', 'strong', 1), label, new Token('strong_close', 'strong', -1));
  });
}

function extendMarkdownIt(md) {
  md.core.ruler.push('article_alerts', markAlerts);

  for (const rule of ['html_block', 'html_inline']) {
    const render = md.renderer.rules[rule];
    md.renderer.rules[rule] = (tokens, index, options, env, self) =>
      resolveHtmlImages(render(tokens, index, options, env, self), env.currentDocument);
  }

  return md;
}

exports.activate = () => ({ extendMarkdownIt });
