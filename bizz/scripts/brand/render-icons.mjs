// Renders the app icon, Android adaptive layers, notification icon, favicon and splash logo from the
// brand mark (two strokes and a dot, read from BizzMark in src/ui/icons.tsx) and the wordmark "bizz."
// in Plus Jakarta Sans Bold. Needs Playwright (PW_MODULE = path to playwright's index.mjs). Usage, from bizz/:
//   PW_MODULE=... node scripts/brand/render-icons.mjs assets/images \
//     node_modules/@expo-google-fonts/plus-jakarta-sans/700Bold/PlusJakartaSans_700Bold.ttf light
// "light" = the mark in its colours on white (the chosen icon), "dark" = white top stroke on ink.
const { chromium } = await import(process.env.PW_MODULE);
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
const [outDir, font, variant = 'light'] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const fontUrl = `data:font/ttf;base64,${readFileSync(font).toString('base64')}`;
const INK = '#111111',
  WHITE = '#FFFFFF',
  ORANGE = '#FF5A1F';
const bg = variant === 'dark' ? INK : WHITE;
const fg = variant === 'dark' ? WHITE : INK;
// Shapes of BizzMark, drawn on a 200 grid; the drawing sits in the square x 38..184, y 21..167.
const iconsSrc = readFileSync(new URL('../../src/ui/icons.tsx', import.meta.url), 'utf8');
const shape = (name) => iconsSrc.match(new RegExp(`const ${name} =\\s*'([^']+)'`))[1];
const TOP = shape('MARK_TOP'),
  BOTTOM = shape('MARK_BOTTOM');
// `height` is the side of the square that holds the drawing, centred on (cx, cy).
const markSvg = (size, { top, bottom, dot, height, cx = size / 2, cy = size / 2, fill = 'none' }) => {
  const s = height / 146;
  const tx = cx - 111 * s,
    ty = cy - 94 * s;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  ${fill !== 'none' ? `<rect width="100%" height="100%" fill="${fill}"/>` : ''}
  <g transform="translate(${tx} ${ty}) scale(${s})">
    <path d="${TOP}" fill="${top}"/>
    <path d="${BOTTOM}" fill="${bottom}"/>
    <circle cx="174" cy="29" r="6.5" fill="${dot}"/>
  </g></svg>`;
};
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
async function shoot(name, w, h, html, transparent) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<!doctype html><html><head><style>
    @font-face { font-family: J; src: url('${fontUrl}'); font-weight: 700; }
    html,body{margin:0;width:${w}px;height:${h}px;background:${transparent ? 'transparent' : bg};overflow:hidden}
  </style></head><body>${html}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  writeFileSync(`${outDir}/${name}`, await page.screenshot({ omitBackground: transparent, type: 'png' }));
}
// iOS / generic icon: opaque square, iOS rounds the corners itself.
await shoot('icon.png', 1024, 1024, markSvg(1024, { top: fg, bottom: ORANGE, dot: ORANGE, height: 600, fill: bg }), false);
// Android adaptive: the visible zone is the inner 66%, launchers crop further into a circle.
await shoot('android-icon-foreground.png', 1024, 1024, markSvg(1024, { top: fg, bottom: ORANGE, dot: ORANGE, height: 430 }), true);
await shoot('android-icon-background.png', 1024, 1024, `<div style="width:100%;height:100%;background:${bg}"></div>`, false);
// Monochrome (Android 13 themed icons): one colour, the system tints it.
await shoot('android-icon-monochrome.png', 1024, 1024, markSvg(1024, { top: '#000', bottom: '#000', dot: '#000', height: 430 }), true);
// Android notification icon: white on transparent, the system tints it.
await shoot('notification-icon.png', 96, 96, markSvg(96, { top: '#FFF', bottom: '#FFF', dot: '#FFF', height: 80 }), true);
await shoot('favicon.png', 48, 48, markSvg(48, { top: fg, bottom: ORANGE, dot: ORANGE, height: 40, fill: bg }), false);
// Splash: the wordmark "bizz." in the app typeface, on transparent, tightly cropped.
const word = `<div id="w" style="display:inline-block;font-family:J;font-weight:700;font-size:400px;line-height:1;letter-spacing:-16px;color:${INK};padding:0 24px 0 8px">bizz<span style="color:${ORANGE}">.</span></div>`;
await page.setViewportSize({ width: 1400, height: 600 });
await page.setContent(`<!doctype html><html><head><style>@font-face { font-family: J; src: url('${fontUrl}'); font-weight: 700; } html,body{margin:0;background:transparent}</style></head><body>${word}</body></html>`);
await page.evaluate(() => document.fonts.ready);
writeFileSync(`${outDir}/splash-icon.png`, await page.locator('#w').screenshot({ omitBackground: true }));
await browser.close();
console.log('ok', outDir);
