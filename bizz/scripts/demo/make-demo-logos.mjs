// Draws the logo of each demo shop: one 512x512 PNG per shop, named logo-<slug>.png.
// Every logo is an original drawing made for the demo (name of the shop, its city, a simple
// symbol of its trade); no real brand is copied. Avatars are shown in a circle, so everything
// that matters stays inside a circle of radius 215 around the centre.
// Dev tool. Usage: node scripts/demo/make-demo-logos.mjs <outDir>
//   needs `playwright` resolvable (PW_MODULE overrides the lookup) and access to Google Fonts.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const { chromium } = await import(process.env.PW_MODULE ?? 'playwright');
const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/demo/make-demo-logos.mjs <outDir>');
mkdirSync(out, { recursive: true });

// All under the SIL Open Font License.
const FONTS =
  'family=Anton&family=Archivo+Black&family=Bebas+Neue&family=Caveat:wght@700&family=Cormorant+Garamond:wght@600&family=DM+Serif+Display&family=Fredoka:wght@600;700&family=Great+Vibes&family=Lobster&family=Montserrat:ital,wght@0,500;0,600;0,700;0,800;1,800&family=Oswald:wght@500;600;700&family=Pacifico&family=Playfair+Display:ital,wght@0,700;1,400;1,700&family=Righteous&family=Space+Grotesk:wght@700';
const F = {
  anton: 'Anton',
  archivo: 'Archivo Black',
  bebas: 'Bebas Neue',
  caveat: 'Caveat',
  cormorant: 'Cormorant Garamond',
  dmserif: 'DM Serif Display',
  fredoka: 'Fredoka',
  vibes: 'Great Vibes',
  lobster: 'Lobster',
  mont: 'Montserrat',
  oswald: 'Oswald',
  pacifico: 'Pacifico',
  playfair: 'Playfair Display',
  righteous: 'Righteous',
  grotesk: 'Space Grotesk',
};

// ---- drawing helpers (canvas 512x512, centre 256,256) ----
const bg = (c) => `<rect width="512" height="512" fill="${c}"/>`;
const ring = (r, c, w = 3, extra = '') => `<circle cx="256" cy="256" r="${r}" fill="none" stroke="${c}" stroke-width="${w}" ${extra}/>`;
const t = (s, y, f, size, c, o = {}) =>
  `<text x="${o.x ?? 256}" y="${y}" text-anchor="middle" font-family="'${f}'" font-size="${size}" font-weight="${o.w ?? 400}" font-style="${o.i ? 'italic' : 'normal'}" letter-spacing="${o.ls ?? 0}" fill="${c}" ${o.extra ?? ''}>${s}</text>`;
let arcId = 0;
/** Text on a circle. Top: read over the top, letters outside the radius. Bottom: read under, letters inside the radius. */
const arc = (s, r, f, size, c, o = {}) => {
  const id = `arc${arcId++}`;
  const d = o.bottom ? `M ${256 - r} 256 A ${r} ${r} 0 0 0 ${256 + r} 256` : `M ${256 - r} 256 A ${r} ${r} 0 0 1 ${256 + r} 256`;
  return `<path id="${id}" d="${d}" fill="none"/><text font-family="'${f}'" font-size="${size}" font-weight="${o.w ?? 400}" letter-spacing="${o.ls ?? 0}" fill="${c}"><textPath href="#${id}" startOffset="50%" text-anchor="middle">${s}</textPath></text>`;
};
/** A symbol drawn in a 100x100 box, placed with its centre at (cx, cy) and scaled to `size`. */
const at = (inner, cx, cy, size, rot = 0) => `<g transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${size / 100}) rotate(${rot} 50 50)">${inner}</g>`;
const line = (x1, y, x2, c, w = 2) => `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;

// ---- symbols (100x100) ----
const sparkle = (c) => `<path d="M50 0C55 35 65 45 100 50C65 55 55 65 50 100C45 65 35 55 0 50C35 45 45 35 50 0Z" fill="${c}"/>`;
const star = (c) => `<polygon points="50,4 61,37 96,37 68,58 79,92 50,71 21,92 32,58 4,37 39,37" fill="${c}"/>`;
const heart = (c) => `<path d="M50 88C20 66 6 48 6 30A22 22 0 0 1 50 22A22 22 0 0 1 94 30C94 48 80 66 50 88Z" fill="${c}"/>`;
const cupcake = (c, cherry, cut) =>
  `<circle cx="50" cy="13" r="8" fill="${cherry}"/><path d="M16 54C6 40 22 28 34 34C34 16 66 16 66 34C78 28 94 40 84 54Z" fill="${c}"/><path d="M20 60H80L71 96H29Z" fill="${c}"/>` +
  [38, 50, 62].map((x) => `<line x1="${x}" y1="64" x2="${50 + (x - 50) * 0.8}" y2="92" stroke="${cut}" stroke-width="3" stroke-linecap="round"/>`).join('');
const tools = (hammer, wrench, cut) =>
  `<g transform="rotate(45 50 50)"><rect x="46" y="24" width="8" height="70" rx="3" fill="${hammer}"/><rect x="28" y="8" width="44" height="20" rx="4" fill="${hammer}"/></g>` +
  `<g transform="rotate(-45 50 50)"><rect x="45.500" y="26" width="9" height="68" rx="4" fill="${wrench}"/><circle cx="50" cy="20" r="15" fill="${wrench}"/><rect x="44.500" y="2" width="11" height="17" fill="${cut}"/></g>`;
const flame = (c, inner) =>
  `<path d="M50 4C60 26 80 38 80 62A30 30 0 0 1 20 62C20 48 30 40 35 28C40 36 43 39 46 42C46 28 46 16 50 4Z" fill="${c}"/><path d="M50 54C58 64 63 70 63 78A13 13 0 0 1 37 78C37 70 42 64 50 54Z" fill="${inner}"/>`;
const balloons = (a, b, c) =>
  `<path d="M30 60Q38 78 50 96M70 60Q62 78 50 96M50 54V96" stroke="${a}" stroke-width="2" fill="none"/>` +
  `<ellipse cx="28" cy="38" rx="18" ry="22" fill="${b}"/><ellipse cx="72" cy="38" rx="18" ry="22" fill="${c}"/><ellipse cx="50" cy="29" rx="20" ry="25" fill="${a}"/>`;
const scissors = (c) =>
  `<g fill="none" stroke="${c}" stroke-linecap="round"><circle cx="27" cy="77" r="13" stroke-width="7"/><circle cx="73" cy="77" r="13" stroke-width="7"/><path d="M35 66L74 8M65 66L26 8" stroke-width="8"/></g>`;
const chip = (c, hole) =>
  `<g stroke="${c}" stroke-width="5" stroke-linecap="round">${[38, 50, 62].map((v) => `<path d="M${v} 10V26M${v} 74V90M10 ${v}H26M74 ${v}H90"/>`).join('')}</g><rect x="24" y="24" width="52" height="52" rx="9" fill="${c}"/><rect x="39" y="39" width="22" height="22" rx="3" fill="${hole}"/>`;
const pine = (c) => `<polygon points="50,4 74,40 62,40 84,74 16,74 38,40 26,40" fill="${c}"/><rect x="45" y="74" width="10" height="20" fill="${c}"/>`;
const bike = (c) =>
  `<g fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><circle cx="22" cy="64" r="18"/><circle cx="78" cy="64" r="18"/><path d="M22 64L40 36H66L48 64ZM40 36L48 64M66 36L78 64M66 36L63 26H72M34 30H46M40 30V36"/></g>`;
const cookie = (c, chips, cut) =>
  `<circle cx="50" cy="52" r="42" fill="${c}"/><circle cx="86" cy="20" r="17" fill="${cut}"/>` +
  [
    [34, 38, 6],
    [58, 44, 5],
    [44, 64, 6],
    [68, 68, 5],
    [28, 60, 4],
    [56, 82, 4],
  ]
    .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${chips}"/>`)
    .join('');
const disc = (c, label, groove) =>
  `<circle cx="50" cy="50" r="48" fill="${c}"/>${[40, 33, 26].map((r) => `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${groove}" stroke-width="1.5"/>`).join('')}<circle cx="50" cy="50" r="17" fill="${label}"/><circle cx="50" cy="50" r="3" fill="${c}"/>`;
const dumbbell = (c) =>
  `<rect x="26" y="44" width="48" height="12" fill="${c}"/><rect x="14" y="22" width="15" height="56" rx="5" fill="${c}"/><rect x="71" y="22" width="15" height="56" rx="5" fill="${c}"/><rect x="2" y="34" width="10" height="32" rx="4" fill="${c}"/><rect x="88" y="34" width="10" height="32" rx="4" fill="${c}"/>`;
const gamepad = (c, cut) =>
  `<rect x="4" y="26" width="92" height="50" rx="25" fill="${c}"/><rect x="20" y="47" width="22" height="8" rx="2" fill="${cut}"/><rect x="27" y="40" width="8" height="22" rx="2" fill="${cut}"/><circle cx="66" cy="45" r="6" fill="${cut}"/><circle cx="79" cy="57" r="6" fill="${cut}"/>`;
const lamp = (c) => `<polygon points="31,8 69,8 86,52 14,52" fill="${c}"/><rect x="46.500" y="52" width="7" height="32" fill="${c}"/><rect x="28" y="84" width="44" height="9" rx="4.500" fill="${c}"/>`;
const car = (c) =>
  `<g transform="scale(4.1667)" fill="none" stroke="${c}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16.500v-3.500l2-.8 2.400-4h8.400l3 4.200 2.200.6v3.500M3 16.500h2M10 16.500h4M19 16.500h2M7.500 14.800a2 2 0 1 0 0 4a2 2 0 1 0 0-4M16.500 14.800a2 2 0 1 0 0 4a2 2 0 1 0 0-4M8 12.200h10"/></g>`;
const planet = (c, orbit) =>
  `<g transform="rotate(-20 50 50)"><ellipse cx="50" cy="50" rx="48" ry="14" fill="none" stroke="${orbit}" stroke-width="6"/><circle cx="50" cy="50" r="29" fill="${c}"/><path d="M2 50A48 14 0 0 0 98 50" fill="none" stroke="${orbit}" stroke-width="6"/></g>`;
const lens = (c, cut, glint) =>
  `<circle cx="50" cy="50" r="48" fill="${c}"/><circle cx="50" cy="50" r="36" fill="${cut}"/><circle cx="50" cy="50" r="26" fill="${c}"/><circle cx="50" cy="50" r="11" fill="${cut}"/><circle cx="62" cy="38" r="5" fill="${glint}"/>`;
const burger = (bun, leaf, patty, seed) =>
  `<path d="M8 44C8 20 28 8 50 8S92 20 92 44Z" fill="${bun}"/>` +
  [
    [32, 22],
    [50, 17],
    [68, 22],
    [40, 33],
    [60, 33],
  ]
    .map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3.500" ry="2" fill="${seed}"/>`)
    .join('') +
  `<path d="M6 48H94V54L86 58L77 53L68 58L59 53L50 58L41 53L32 58L23 53L14 58L6 54Z" fill="${leaf}"/><rect x="6" y="60" width="88" height="14" rx="7" fill="${patty}"/><path d="M8 78H92V80A12 12 0 0 1 80 92H20A12 12 0 0 1 8 80Z" fill="${bun}"/>`;
const wrapRoll = (c, leaf, tomato, paper) =>
  `<g transform="rotate(-24 50 50)"><path d="M22 30Q30 6 38 22Q44 2 52 20Q60 0 66 22Q74 6 78 30Z" fill="${leaf}"/><circle cx="40" cy="26" r="6" fill="${tomato}"/><circle cx="62" cy="25" r="5" fill="${tomato}"/><rect x="22" y="24" width="56" height="72" rx="10" fill="${c}"/><path d="M22 54L36 60L50 54L64 60L78 54V86A10 10 0 0 1 68 96H32A10 10 0 0 1 22 86Z" fill="${paper}"/></g>`;
const cloche = (c) => `<circle cx="50" cy="20" r="6" fill="${c}"/><path d="M12 72A38 38 0 0 1 88 72Z" fill="${c}"/><rect x="4" y="76" width="92" height="9" rx="4.500" fill="${c}"/>`;
const tajine = (lid, base, line) =>
  `<circle cx="50" cy="9" r="7" fill="${lid}"/><path d="M45 14H55C58 40 72 58 88 70H12C28 58 42 40 45 14Z" fill="${lid}"/><path d="M30 56H70M38 42H62" stroke="${line}" stroke-width="3" stroke-linecap="round"/><path d="M4 74H96C94 86 78 94 50 94S6 86 4 74Z" fill="${base}"/>`;
const confetti = (colors) =>
  [
    [96, 150, 20],
    [140, 96, -30],
    [372, 100, 40],
    [420, 160, -15],
    [84, 250, 60],
    [430, 262, 10],
    [120, 340, -40],
    [396, 344, 30],
    [200, 78, 15],
    [312, 72, -20],
  ]
    .map(([x, y, r], i) => `<rect x="${x - 8}" y="${y - 4}" width="16" height="8" rx="2" fill="${colors[i % colors.length]}" transform="rotate(${r} ${x} ${y})"/>`)
    .join('');

// ---- the 34 logos ----
const logos = {
  sweetcakes_lyon: () =>
    bg('#FBD9E0') + ring(214, '#C2185B', 3) + at(cupcake('#C2185B', '#E8507F', '#FBD9E0'), 256, 142, 112) + t('Sweet Cakes', 322, F.pacifico, 74, '#C2185B') + t('LYON', 376, F.mont, 26, '#7A1239', { w: 700, ls: 14 }),
  nails_by_ken: () =>
    bg('#111111') +
    ring(212, '#E6B8A2', 2) +
    ring(200, '#E6B8A2', 1) +
    t('NK', 306, F.playfair, 200, '#E6B8A2', { w: 700, i: true }) +
    t('NAILS BY KEN', 372, F.mont, 22, '#E6B8A2', { w: 500, ls: 9 }) +
    at(sparkle('#FFFFFF'), 366, 140, 36) +
    at(sparkle('#E6B8A2'), 392, 178, 16),
  drip_vintage: () =>
    bg('#F2B705') +
    `<g transform="rotate(-6 256 256)">` +
    t('DRIP', 298, F.anton, 210, '#111111', { ls: 4 }) +
    `<rect x="116" y="318" width="280" height="62" fill="#111111"/>` +
    t('VINTAGE', 366, F.anton, 46, '#F2B705', { ls: 10 }) +
    `</g>` +
    at(star('#111111'), 118, 150, 30) +
    at(star('#111111'), 400, 396, 24),
  mehdi_bricole: () =>
    bg('#12355B') +
    ring(214, '#FF8A1F', 6) +
    ring(150, '#FF8A1F', 2) +
    arc('MEHDI BRICOLE', 166, F.oswald, 44, '#FFFFFF', { w: 700, ls: 6 }) +
    arc('LYON 7e', 198, F.oswald, 28, '#FF8A1F', { w: 500, ls: 8, bottom: true }) +
    at(tools('#FF8A1F', '#FFFFFF', '#12355B'), 256, 256, 176),
  tresses_by_awa: () =>
    bg('#3B1E54') +
    t('TRESSES BY', 148, F.mont, 24, '#E8C27A', { w: 500, ls: 12 }) +
    t('Awa', 322, F.vibes, 230, '#E8C27A') +
    `<path d="M150 352C210 372 302 372 362 352" fill="none" stroke="#E8C27A" stroke-width="2.500" stroke-linecap="round"/>` +
    t('PARIS', 402, F.mont, 22, '#CBB0E3', { w: 500, ls: 14 }),
  la_fabrique_de_lina: () =>
    bg('#F4EDE1') +
    at(flame('#B5553C', '#F4EDE1'), 256, 124, 84) +
    t('La Fabrique', 262, F.dmserif, 70, '#2E2A26') +
    t('de Lina', 332, F.playfair, 62, '#B5553C', { i: true }) +
    line(206, 364, 306, '#2E2A26', 1.5) +
    t('PARIS', 402, F.mont, 20, '#2E2A26', { w: 600, ls: 14 }),
  paris_sneakers: () =>
    bg('#FFFFFF') +
    ring(226, '#111111', 8) +
    t('PARIS', 270, F.bebas, 190, '#111111', { ls: 4 }) +
    `<rect x="100" y="292" width="312" height="64" fill="#E10600"/>` +
    t('SNEAKERS', 344, F.bebas, 60, '#FFFFFF', { ls: 13 }),
  gourmandises_de_sarah: () =>
    bg('#4A2C2A') +
    ring(214, '#E7A977', 2) +
    t('Les Gourmandises de', 164, F.playfair, 33, '#F3DDC4', { i: true }) +
    t('Sarah', 308, F.pacifico, 142, '#F3DDC4') +
    at(heart('#E7A977'), 256, 362, 32) +
    t('MARSEILLE', 416, F.mont, 19, '#E7A977', { w: 600, ls: 10 }),
  marseille_deco_events: () =>
    bg('#0E7C86') + at(balloons('#FFFFFF', '#FFD166', '#FF8FA3'), 256, 192, 204) + t('DÉCO EVENTS', 350, F.righteous, 50, '#FFFFFF') + t('MARSEILLE', 394, F.mont, 24, '#FFD166', { w: 700, ls: 12 }),
  barber_yanis: () =>
    bg('#0F0F10') +
    ring(214, '#FFFFFF', 4) +
    ring(152, '#FFFFFF', 2) +
    arc('BARBER YANIS', 166, F.bebas, 56, '#FFFFFF', { ls: 10 }) +
    arc('MARSEILLE', 200, F.bebas, 34, '#D62828', { ls: 12, bottom: true }) +
    at(scissors('#FFFFFF'), 256, 256, 150) +
    at(star('#D62828'), 74, 256, 22) +
    at(star('#D62828'), 438, 256, 22),
  lille_occaz_tech: () =>
    bg('#1F4FFF') +
    at(chip('#FFFFFF', '#1F4FFF'), 256, 112, 70) +
    t('occaz', 262, F.grotesk, 118, '#FFFFFF', { w: 700, ls: -4 }) +
    t('tech', 360, F.grotesk, 118, '#B8FF5A', { w: 700, ls: -4 }) +
    t('LILLE', 418, F.mont, 22, '#FFFFFF', { w: 700, ls: 14 }),
  atelier_bois_nord: () =>
    bg('#23402B') +
    ring(214, '#EAD9B8', 4) +
    ring(150, '#EAD9B8', 2) +
    arc('ATELIER BOIS DU NORD', 166, F.oswald, 37, '#EAD9B8', { w: 600, ls: 5 }) +
    arc('LILLE', 198, F.oswald, 28, '#C9A66B', { w: 500, ls: 12, bottom: true }) +
    at(pine('#C9A66B'), 204, 270, 96) +
    at(pine('#EAD9B8'), 256, 250, 140) +
    at(pine('#C9A66B'), 308, 270, 96),
  bordeaux_kids: () =>
    bg('#FFD23F') +
    at(star('#FFFFFF'), 108, 136, 48, -12) +
    at(star('#1D3A8A'), 408, 146, 34, 14) +
    t('Bordeaux', 232, F.fredoka, 74, '#1D3A8A', { w: 700 }) +
    t('Kids', 366, F.fredoka, 156, '#FF5C7A', { w: 700, extra: 'stroke="#FFFFFF" stroke-width="12" stroke-linejoin="round" paint-order="stroke"' }) +
    `<path d="M196 408Q256 440 316 408" fill="none" stroke="#1D3A8A" stroke-width="7" stroke-linecap="round"/>`,
  glow_bordeaux: () =>
    `<defs><linearGradient id="glow" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE7D8"/><stop offset="1" stop-color="#F7B49A"/></linearGradient></defs><rect width="512" height="512" fill="url(#glow)"/>` +
    t('glow', 304, F.playfair, 200, '#7A2E1D', { w: 700, i: true }) +
    at(sparkle('#FFFFFF'), 392, 152, 62) +
    at(sparkle('#FFFFFF'), 350, 110, 24) +
    t('BORDEAUX', 370, F.mont, 24, '#7A2E1D', { w: 600, ls: 14 }),
  nantes_velo: () => bg('#CFEBDD') + at(bike('#134E3A'), 256, 180, 236) + t('NANTES', 322, F.mont, 30, '#134E3A', { w: 800, ls: 14 }) + t('VÉLO', 406, F.archivo, 92, '#134E3A', { ls: 2 }),
  cookies_nantais: () => bg('#F1D9B5') + at(cookie('#8A5526', '#3E2412', '#F1D9B5'), 256, 140, 124) + t('Cookies', 322, F.lobster, 104, '#5B3A1E') + t('NANTAIS', 374, F.mont, 26, '#5B3A1E', { w: 700, ls: 14 }),
  toulouse_events: () =>
    bg('#6C2BD9') + at(disc('#14101F', '#FF7AD9', 'rgba(255,255,255,0.22)'), 256, 172, 176) + t('TOULOUSE', 338, F.righteous, 56, '#FFFFFF', { ls: 2 }) + t('EVENTS', 396, F.righteous, 56, '#FF7AD9', { ls: 4 }),
  coach_malik: () => bg('#0B0B0C') + t('COACH', 164, F.mont, 34, '#C6FF3D', { w: 800, ls: 22, x: 267 }) + t('MALIK', 312, F.anton, 152, '#FFFFFF', { ls: 4 }) + at(dumbbell('#C6FF3D'), 256, 376, 116),
  strasbourg_fait_main: () =>
    bg('#EFD3CC') +
    ring(216, '#C0504D', 4, 'stroke-dasharray="2 14" stroke-linecap="round"') +
    at(heart('#C0504D'), 256, 132, 56) +
    t('fait main', 292, F.caveat, 138, '#3A2A2A', { w: 700 }) +
    t('STRASBOURG', 364, F.mont, 26, '#3A2A2A', { w: 700, ls: 12 }),
  montpellier_tech: () =>
    bg('#0B1020') + at(gamepad('#29D3FF', '#0B1020'), 256, 168, 170) + t('MONTPELLIER', 310, F.grotesk, 34, '#FFFFFF', { w: 700, ls: 7 }) + t('TECH', 404, F.grotesk, 100, '#29D3FF', { w: 700, ls: 2 }),
  villeurbanne_services: () =>
    bg('#E3F0FF') +
    `<rect x="158" y="90" width="196" height="196" rx="46" fill="#1B4DB1"/>` +
    t('VS', 228, F.mont, 112, '#FFFFFF', { w: 800, ls: -2 }) +
    at(sparkle('#FFD166'), 352, 96, 54) +
    t('Villeurbanne', 350, F.mont, 40, '#12306B', { w: 700 }) +
    t('SERVICES', 396, F.mont, 26, '#1B4DB1', { w: 700, ls: 12 }),
  lyon_location_fete: () =>
    bg('#FF5C5C') +
    confetti(['#FFE66D', '#FFFFFF', '#7AE7C7', '#FFB3C6']) +
    t('Lyon', 158, F.pacifico, 62, '#FFFFFF') +
    t('LOCATION', 222, F.mont, 30, '#FFE66D', { w: 800, ls: 12, x: 262 }) +
    t('FÊTE', 394, F.anton, 150, '#FFFFFF', { ls: 4 }),
  patisserie_amel: () =>
    bg('#E3EEDD') +
    ring(214, '#9A6B2F', 2) +
    ring(204, '#9A6B2F', 1) +
    line(122, 141, 162, '#3F5B3A', 1.5) +
    line(350, 141, 390, '#3F5B3A', 1.5) +
    t('PÂTISSERIE', 150, F.mont, 23, '#3F5B3A', { w: 600, ls: 9 }) +
    t('Amel', 304, F.playfair, 170, '#9A6B2F', { w: 700, i: true }) +
    t('SAINT-DENIS', 368, F.mont, 20, '#3F5B3A', { w: 600, ls: 10 }),
  saint_denis_coiffure: () =>
    bg('#6B1D2A') +
    ring(214, '#F1E3D3', 3) +
    ring(150, '#F1E3D3', 1.5) +
    arc('SAINT-DENIS', 166, F.playfair, 46, '#F1E3D3', { w: 700, ls: 7 }) +
    arc('COIFFURE', 200, F.playfair, 38, '#E7B98A', { w: 700, ls: 12, bottom: true }) +
    at(scissors('#F1E3D3'), 256, 256, 140),
  mode_by_ines: () =>
    bg('#F5F2EC') +
    t('MODE BY', 146, F.mont, 24, '#111111', { w: 500, ls: 16 }) +
    t('Inès', 320, F.playfair, 210, '#111111', { i: true }) +
    line(206, 364, 306, '#111111', 1.5) +
    t('PARIS', 404, F.mont, 20, '#111111', { w: 500, ls: 14 }),
  deco_maison_lyon: () =>
    bg('#DDE3D5') +
    ring(214, '#2F3E2C', 2) +
    at(lamp('#2F3E2C'), 256, 146, 116) +
    t('DÉCO MAISON', 306, F.cormorant, 54, '#2F3E2C', { w: 600, ls: 3 }) +
    line(216, 328, 296, '#2F3E2C', 1.5) +
    t('LYON', 372, F.mont, 24, '#2F3E2C', { w: 600, ls: 16 }),
  auto_clean_69: () =>
    bg('#14181D') +
    at(car('#2EA8FF'), 256, 176, 200) +
    at(sparkle('#FFFFFF'), 366, 112, 40) +
    at(sparkle('#FFFFFF'), 150, 132, 22) +
    t('AUTO CLEAN', 318, F.mont, 54, '#FFFFFF', { w: 800, i: true }) +
    t('69', 408, F.anton, 84, '#2EA8FF', { ls: 4 }),
  mini_monde_lille: () =>
    bg('#BFE3F5') +
    at(planet('#FF7A59', '#1D3A8A'), 256, 160, 168) +
    t('mini monde', 332, F.fredoka, 72, '#1D3A8A', { w: 700 }) +
    t('LILLE', 382, F.mont, 24, '#1D3A8A', { w: 700, ls: 14 }) +
    at(star('#FFFFFF'), 122, 206, 26) +
    at(star('#FFFFFF'), 396, 110, 20),
  studio_photo_tlse: () =>
    bg('#111111') + at(lens('#FFFFFF', '#111111', '#FFC83D'), 256, 172, 172) + t('STUDIO PHOTO', 334, F.mont, 39, '#FFFFFF', { w: 800, ls: 5 }) + t('TLSE', 388, F.grotesk, 34, '#FFC83D', { w: 700, ls: 18, x: 265 }),
  chez_nabil_snack: () =>
    bg('#FFC233') +
    ring(214, '#111111', 3) +
    at(burger('#C8691E', '#3FA34D', '#4A2412', '#FFE7B8'), 256, 150, 150) +
    t('CHEZ NABIL', 324, F.anton, 76, '#111111', { ls: 3 }) +
    t('SNACK · VÉNISSIEUX', 368, F.mont, 20, '#111111', { w: 800, ls: 6 }),
  wrap_du_quartier: () =>
    bg('#1F6B45') +
    at(wrapRoll('#F2D29B', '#7BC043', '#E5484D', '#FFFFFF'), 256, 150, 140) +
    t('Le Wrap', 298, F.lobster, 84, '#FFFFFF') +
    t('DU QUARTIER', 344, F.mont, 26, '#D7FF3E', { w: 800, ls: 8 }) +
    t('VILLEURBANNE', 384, F.mont, 18, '#FFFFFF', { w: 600, ls: 8 }),
  petit_bouchon_sam: () =>
    bg('#F6EFE4') +
    ring(214, '#A3242F', 3) +
    ring(204, '#A3242F', 1) +
    at(cloche('#A3242F'), 256, 140, 110) +
    t('Le Petit Bouchon', 266, F.playfair, 46, '#2B1A14', { w: 700, i: true }) +
    t('de Sam', 330, F.playfair, 56, '#A3242F', { w: 700, i: true }) +
    line(206, 356, 306, '#2B1A14', 1.5) +
    t('LYON', 392, F.mont, 20, '#2B1A14', { w: 600, ls: 14 }),
  saveurs_assia: () =>
    bg('#0F4C5C') +
    ring(214, '#E9B949', 2) +
    at(tajine('#E07A3F', '#E9B949', '#0F4C5C'), 256, 146, 126) +
    t('Saveurs', 288, F.dmserif, 70, '#FFFFFF') +
    t('d’Assia', 350, F.dmserif, 58, '#E9B949') +
    t('CUISINE MAISON · LYON', 394, F.mont, 17, '#FFFFFF', { w: 600, ls: 5 }),
  fit_shop_marseille: () =>
    bg('#E5202B') +
    at(dumbbell('#FFFFFF'), 256, 96, 78) +
    `<g transform="skewX(-9) translate(46 0)">` +
    t('FIT', 296, F.anton, 164, '#FFFFFF', { ls: 6 }) +
    t('SHOP', 390, F.anton, 96, '#111111', { ls: 8 }) +
    `</g>` +
    t('MARSEILLE', 430, F.mont, 20, '#FFFFFF', { w: 800, ls: 11 }),
};

const svg = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">${inner}</svg>`;
const proxyUrl = process.env.HTTPS_PROXY ? new URL(process.env.HTTPS_PROXY) : null;
const proxy = proxyUrl ? { server: `${proxyUrl.protocol}//${proxyUrl.host}`, username: decodeURIComponent(proxyUrl.username), password: decodeURIComponent(proxyUrl.password) } : undefined;
const browser = await chromium.launch(proxy ? { proxy } : {});
const tab = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 });
await tab.setContent(`<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${FONTS}&display=block"><body style="margin:0;background:#fff"><div id="stage" style="width:512px;height:512px"></div></body>`, {
  waitUntil: 'networkidle',
});
// every font must be there before drawing: a missing one would silently fall back to a system font
const missing = await tab.evaluate(async (families) => {
  await Promise.all(families.flatMap((f) => [document.fonts.load(`400 40px '${f}'`), document.fonts.load(`700 40px '${f}'`), document.fonts.load(`italic 700 40px '${f}'`)]));
  return families.filter((f) => !document.fonts.check(`40px '${f}'`));
}, Object.values(F));
if (missing.length > 0) throw new Error(`fonts not loaded: ${missing.join(', ')}`);

for (const [slug, draw] of Object.entries(logos)) {
  const markup = svg(draw());
  await tab.evaluate((m) => (document.getElementById('stage').innerHTML = m), markup);
  await tab.evaluate(() => document.fonts.ready);
  await tab.locator('#stage').screenshot({ path: join(out, `logo-${slug}.png`), type: 'png' });
}
await browser.close();
console.log(`${Object.keys(logos).length} logos in ${out}`);
