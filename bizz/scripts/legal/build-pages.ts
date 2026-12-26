// Writes the public legal pages of the web site (web-links/public) from the same text as the app:
// cgu.html, confidentialite.html, suppression-compte.html. Run after any change to the legal texts:
//   npm run legal:pages
import { writeFileSync } from 'node:fs';

import { APP_NAME, APP_NAME_PLUS } from '../../src/config/brand.ts';
import { LEGAL, LEGAL_IS_DRAFT } from '../../src/config/legal.ts';
import { buildDeletion, buildPrivacy, buildTerms, type LegalDoc, type LegalFacts } from '../../src/features/legal/content.ts';

const facts: LegalFacts = { appName: APP_NAME, plusName: APP_NAME_PLUS, ...LEGAL };
const out = new URL('../../web-links/public/', import.meta.url);

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function page(doc: LegalDoc): string {
  const draft = LEGAL_IS_DRAFT ? '<p class="draft">Version provisoire : les informations sur l’éditeur restent à compléter.</p>' : '';
  const body = doc.sections.map((s) => `      <h2>${esc(s.title)}</h2>\n${s.paragraphs.map((p) => `      <p>${esc(p)}</p>`).join('\n')}`).join('\n');
  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(doc.title)} · ${esc(APP_NAME)}</title>
    <style>
      :root { --ink: #0a0a0a; --page: #f4f4f2; --accent: #ff5a1f; --soft: #5c5c5c; }
      * { box-sizing: border-box; }
      body { margin: 0; padding: 32px 16px 64px; background: var(--page); color: var(--ink); font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
      main { max-width: 680px; margin: 0 auto; }
      .brand { font-weight: 800; font-size: 20px; text-decoration: none; color: var(--ink); }
      .brand span { color: var(--accent); }
      h1 { margin: 24px 0 4px; font-size: 30px; line-height: 1.15; }
      h2 { margin: 32px 0 8px; font-size: 19px; }
      p { margin: 0 0 12px; font-size: 16px; line-height: 1.55; }
      .updated { color: var(--soft); font-size: 14px; }
      .draft { margin-top: 16px; padding: 12px 14px; background: #fff; border-left: 4px solid var(--accent); font-size: 14px; }
    </style>
  </head>
  <body>
    <main>
      <a class="brand" href="/">${esc(APP_NAME.toLowerCase())}<span>.</span></a>
      <h1>${esc(doc.title)}</h1>
      <p class="updated">Dernière mise à jour : ${esc(doc.updatedOn)}</p>
      ${draft}
${body}
    </main>
  </body>
</html>
`;
}

for (const [file, doc] of [
  ['cgu.html', buildTerms(facts)],
  ['confidentialite.html', buildPrivacy(facts)],
  ['suppression-compte.html', buildDeletion(facts)],
] as const) {
  writeFileSync(new URL(file, out), page(doc));
  console.log('wrote web-links/public/' + file);
}
