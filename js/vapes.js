/* Serial Vapist: vape types, colours, flavours and the drawings of each vape.
   Every drawing is an SVG built in code, so it can be any colour you pick. */

// mlPerPuff: rough e-liquid used per puff, used to estimate nicotine.
const VAPE_TYPES = [
  { id: 'slim',    name: 'Disposable',          sub: 'Slim bar, 600 to 2,500 puffs',   kind: 'disposable', mlPerPuff: 2 / 600,    defaultCap: 800 },
  { id: 'bigpuff', name: 'Big-puff disposable', sub: 'Chunky, with a screen, 5k+ puffs', kind: 'disposable', mlPerPuff: 18 / 10000, defaultCap: 10000 },
  { id: 'pod',     name: 'Pod system',          sub: 'Refillable or prefilled pods',    kind: 'refill',     mlPerPuff: 1 / 280,    defaultMl: 2 },
  { id: 'pen',     name: 'Vape pen',            sub: 'Slim stick with a small tank',    kind: 'refill',     mlPerPuff: 1 / 150,    defaultMl: 2 },
  { id: 'mod',     name: 'Box mod',             sub: 'Big tank, big clouds',            kind: 'refill',     mlPerPuff: 1 / 40,     defaultMl: 5 },
];

const VAPE_COLORS = [
  { id: 'midnight',  name: 'Midnight',  hex: '#2E3340' },
  { id: 'silver',    name: 'Silver',    hex: '#C9CED6' },
  { id: 'mint',      name: 'Mint',      hex: '#4FE3B5' },
  { id: 'ocean',     name: 'Ocean',     hex: '#3D8BFF' },
  { id: 'grape',     name: 'Grape',     hex: '#8E6CFF' },
  { id: 'bubblegum', name: 'Bubblegum', hex: '#FF7AC8' },
  { id: 'sunset',    name: 'Sunset',    hex: '#FF8A3D' },
  { id: 'lemon',     name: 'Lemon',     hex: '#FFD84D' },
  { id: 'crimson',   name: 'Crimson',   hex: '#E5484D' },
];

const FLAVORS = [
  { id: 'fruit',   name: 'Fruity',         emoji: '🍓', liquid: '#FF5C8A' },
  { id: 'ice',     name: 'Mint or ice',    emoji: '🧊', liquid: '#6FE0FF' },
  { id: 'dessert', name: 'Dessert',        emoji: '🍰', liquid: '#F2C27A' },
  { id: 'tobacco', name: 'Tobacco',        emoji: '🍂', liquid: '#C98A4E' },
  { id: 'drink',   name: 'Drink or soda',  emoji: '🥤', liquid: '#B98BFF' },
  { id: 'other',   name: 'Something else', emoji: '✨', liquid: '#9AF0C8' },
];

const STRENGTHS = [0, 3, 6, 12, 20, 35, 50]; // mg per ml
const PUFF_SIZES = [600, 800, 1500, 2500, 5000, 10000, 15000, 20000, 25000, 30000, 40000];
const POD_SIZES = [0.7, 1, 2, 3, 5, 8];
const CURRENCIES = ['₹', '$', '£', '€', 'C$', 'A$', 'AED '];
const BRANDS = ['Elf Bar', 'Lost Mary', 'Geek Bar', 'Mr Fog', 'Crystal Bar', 'SKE Crystal', 'Hayati', 'Elux', 'IVG', 'RandM Tornado', 'Vozol', 'Fumot', 'Al Fakher', 'Fume', 'Raz', 'Breeze', 'Orion Bar', 'Hyde', 'Vuse', 'Juul', 'SMOK', 'Vaporesso', 'Voopoo', 'Uwell Caliburn', 'Aspire', 'GeekVape', 'Oxva', 'Freemax'];

const typeOf = id => VAPE_TYPES.find(t => t.id === id) || VAPE_TYPES[0];
const colorOf = id => VAPE_COLORS.find(c => c.id === id) || VAPE_COLORS[4];
const flavorOf = id => FLAVORS.find(f => f.id === id) || FLAVORS[0];

function hexToRgb(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mixHex(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

let vapeSvgCount = 0;
/* Draw a vape. type: one of VAPE_TYPES ids. color/liquid: hex colours.
   level (optional, 0 to 1): how full the tank or the liquid bar on the screen looks. */
function vapeSVG(type, color, liquid, level) {
  const lv = level == null ? null : Math.max(0, Math.min(1, level));
  const id = 'v' + (++vapeSvgCount);
  const light = mixHex(color, '#ffffff', 0.38);
  const dark = mixHex(color, '#000000', 0.38);
  const shade = mixHex(color, '#000000', 0.55);
  const defs = `<defs>
    <linearGradient id="${id}b" x1="0" x2="1"><stop offset="0" stop-color="${light}"/><stop offset=".45" stop-color="${color}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
    <linearGradient id="${id}m" x1="0" x2="1"><stop offset="0" stop-color="#4a4f5c"/><stop offset="1" stop-color="#14161c"/></linearGradient>
    <linearGradient id="${id}t" x1="0" x2="1"><stop offset="0" stop-color="#d9dde4"/><stop offset=".5" stop-color="#9aa1ad"/><stop offset="1" stop-color="#5d636e"/></linearGradient>
    <linearGradient id="${id}g" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".35" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity=".25"/></linearGradient>
  </defs>`;
  const glass = (x, y, w, h, r, lx, ly, lw, lh) => {
    if (lv != null) { const bottom = ly + lh, full = bottom - (y + 5); lh = full * lv; ly = bottom - lh; }
    const lr = Math.min(Math.max(2, r - 3), lh / 2);
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#15171d" opacity=".9"/>
     ${lh > 0.5 ? `<rect x="${lx}" y="${ly.toFixed(1)}" width="${lw}" height="${lh.toFixed(1)}" rx="${lr.toFixed(1)}" fill="${liquid}" opacity=".9"/>` : ''}
     <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="url(#${id}g)"/>`;
  };
  const barW = lv == null ? 24 : 36 * lv;
  const shine = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w / 2}" fill="#fff" opacity=".22"/>`;
  let art = '';
  switch (type) {
    case 'bigpuff':
      art = `<rect x="44" y="18" width="32" height="44" rx="11" fill="url(#${id}m)"/>
        <rect x="53" y="21" width="14" height="3" rx="1.5" fill="#000" opacity=".6"/>
        <rect x="24" y="52" width="72" height="134" rx="22" fill="url(#${id}b)"/>
        ${shine(30, 62, 7, 112)}
        <rect x="36" y="76" width="48" height="38" rx="7" fill="#0c0e13"/>
        <rect x="42" y="83" width="22" height="9" rx="2" fill="none" stroke="#4FE3B5" stroke-width="1.6"/>
        <rect x="44" y="85" width="13" height="5" rx="1" fill="#4FE3B5"/>
        <rect x="65" y="85.5" width="2" height="4" rx="1" fill="#4FE3B5"/>
        <circle cx="73" cy="87.5" r="3.2" fill="${liquid}"/>
        <rect x="42" y="99" width="36" height="6" rx="3" fill="#2a2e38"/>
        ${barW > 0.5 ? `<rect x="42" y="99" width="${barW.toFixed(1)}" height="6" rx="${Math.min(3, barW / 2).toFixed(1)}" fill="${liquid}"/>` : ''}
        <circle cx="60" cy="150" r="11" fill="none" stroke="${shade}" stroke-width="3" opacity=".55"/>
        <circle cx="60" cy="150" r="3" fill="${shade}" opacity=".55"/>`;
      break;
    case 'pod':
      art = `<rect x="46" y="10" width="28" height="24" rx="9" fill="url(#${id}m)"/>
        <rect x="54" y="13" width="12" height="3" rx="1.5" fill="#000" opacity=".6"/>
        ${glass(38, 26, 44, 54, 11, 42, 46, 36, 30)}
        <rect x="34" y="74" width="52" height="112" rx="17" fill="url(#${id}b)"/>
        ${shine(40, 84, 6, 92)}
        <rect x="51" y="102" width="18" height="6" rx="3" fill="${shade}" opacity=".6"/>
        <circle cx="60" cy="168" r="2.8" fill="${liquid}"/>`;
      break;
    case 'pen':
      art = `<rect x="52" y="8" width="16" height="20" rx="6" fill="url(#${id}m)"/>
        <rect x="45" y="24" width="30" height="7" rx="2.5" fill="url(#${id}t)"/>
        ${glass(47, 30, 26, 40, 5, 50, 44, 20, 24)}
        <rect x="45" y="68" width="30" height="7" rx="2.5" fill="url(#${id}t)"/>
        <rect x="47" y="74" width="26" height="116" rx="13" fill="url(#${id}b)"/>
        ${shine(51, 82, 4, 98)}
        <circle cx="60" cy="100" r="6" fill="${shade}" opacity=".55"/>
        <circle cx="60" cy="100" r="3" fill="${liquid}" opacity=".9"/>`;
      break;
    case 'mod':
      art = `<rect x="50" y="10" width="20" height="20" rx="6" fill="url(#${id}m)"/>
        <rect x="38" y="27" width="44" height="9" rx="3" fill="url(#${id}t)"/>
        ${glass(40, 35, 40, 46, 6, 44, 50, 32, 28)}
        <rect x="38" y="80" width="44" height="9" rx="3" fill="url(#${id}t)"/>
        <rect x="52" y="88" width="16" height="6" fill="url(#${id}t)"/>
        <rect x="20" y="92" width="80" height="96" rx="13" fill="url(#${id}b)"/>
        ${shine(26, 102, 6, 76)}
        <rect x="34" y="106" width="38" height="22" rx="4" fill="#0c0e13"/>
        <text x="53" y="121.5" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="10" font-weight="700" fill="${liquid}">40W</text>
        <rect x="36" y="136" width="14" height="6" rx="3" fill="${shade}" opacity=".6"/>
        <rect x="55" y="136" width="14" height="6" rx="3" fill="${shade}" opacity=".6"/>
        <rect x="82" y="104" width="10" height="42" rx="5" fill="${shade}" opacity=".6"/>`;
      break;
    default: // slim disposable
      art = `<rect x="46" y="12" width="28" height="36" rx="9" fill="url(#${id}m)"/>
        <rect x="54" y="15" width="12" height="3" rx="1.5" fill="#000" opacity=".6"/>
        <rect x="36" y="38" width="48" height="148" rx="15" fill="url(#${id}b)"/>
        <rect x="36" y="54" width="48" height="4" fill="${shade}" opacity=".35"/>
        ${shine(42, 64, 6, 108)}
        <circle cx="60" cy="172" r="3" fill="${liquid}"/>`;
  }
  return `<svg class="vape-svg" viewBox="0 0 120 200" aria-hidden="true" focusable="false">${defs}
    <ellipse cx="60" cy="194" rx="30" ry="4" fill="#000" opacity=".22"/>${art}</svg>`;
}
