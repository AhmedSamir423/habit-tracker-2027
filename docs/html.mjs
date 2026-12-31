// Turns the two guides into single files that open with a double-click, pictures included.
import { marked } from 'marked'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'release');
const css = 'body{max-width:760px;margin:40px auto;padding:0 24px;font:17px/1.6 "Segoe UI",system-ui,sans-serif;color:#1b2123;background:#fbfbf9}h1{font-size:34px;line-height:1.2}h2{margin-top:44px;font-size:24px}img{max-width:100%;border-radius:10px;border:1px solid #d5dad4}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:9px 14px 9px 0;border-bottom:1px solid #d5dad4;vertical-align:top}code{background:#eceee9;padding:2px 6px;border-radius:5px;font-size:.92em;overflow-wrap:anywhere}@media(prefers-color-scheme:dark){body{background:#14181d;color:#eef1ee}code{background:#262d35}td,th,img{border-color:#343d46}}';
for (const [f, t] of [['INSTALLATION_GUIDE', 'Installing Habit Tracker 2027'], ['USER_GUIDE', 'Habit Tracker 2027 User Guide']]) {
  const md = fs.readFileSync(path.join(root, f + '.md'), 'utf8');
  const html = marked.parse(md).replace(/src="(docs\/images\/[^"]+)"/g, (_, p) => `src="data:image/png;base64,${fs.readFileSync(path.join(root, p)).toString('base64')}"`);
  fs.writeFileSync(path.join(out, f + '.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${t}</title><style>${css}</style>${html}</html>`);
}
