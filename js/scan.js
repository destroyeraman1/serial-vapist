/* Serial Vapist: read a photo of a vape and work out its details.
   - Free scan: reads the printed text on the phone (Tesseract OCR, loaded from the web the
     first time) and guesses the colour from the photo.
   - Smart scan: if you saved your own free Google Gemini API key in Case file, Gemini looks at
     the photo. The key is kept only in this browser and is never put in backups. */
const VapeScan = (() => {
  const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js';
  const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
  // free-tier models that can see photos; the second is used if the first is busy or out of free quota
  const MODELS = ['gemini-4-hydrogen', 'gemini-3.6-flash'];
  const KEY_STORE = 'serialvapist.geminiKey';

  /* ---------- the saved Gemini key ---------- */
  try { localStorage.removeItem('serialvapist.claudeKey'); } catch (e) { /* old version's key slot */ }
  const getKey = () => { try { return localStorage.getItem(KEY_STORE) || ''; } catch (e) { return ''; } };
  const setKey = k => localStorage.setItem(KEY_STORE, k);
  const removeKey = () => localStorage.removeItem(KEY_STORE);

  /* ---------- photo helpers ---------- */
  async function loadImage(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } catch (e) {
      throw new Error("Couldn't open that photo. Try a JPG or PNG, or take a screenshot of it.");
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }
  }
  // draw the photo no bigger than `max` pixels on its longest side, optionally turned
  function drawCanvas(img, max, rotate = 0) {
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * s), h = Math.round(img.naturalHeight * s);
    const c = document.createElement('canvas');
    if (rotate % 180) { c.width = h; c.height = w; } else { c.width = w; c.height = h; }
    const g = c.getContext('2d', { willReadFrequently: true });
    g.translate(c.width / 2, c.height / 2);
    g.rotate(rotate * Math.PI / 180);
    g.drawImage(img, -w / 2, -h / 2, w, h);
    return c;
  }

  /* ---------- colour guess (free scan) ---------- */
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    if (mx === mn) return [0, 0, l];
    const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
  }
  // the most common colour in the middle of the photo that isn't also the background
  function colourFromCanvas(c) {
    const { width: w, height: h } = c;
    const px = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const bucket = (r, g, b) => ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const border = new Map(), middle = new Map();
    let borderTotal = 0;
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        const i = (y * w + x) * 4, k = bucket(px[i], px[i + 1], px[i + 2]);
        if (x < w * 0.1 || x > w * 0.9 || y < h * 0.1 || y > h * 0.9) { border.set(k, (border.get(k) || 0) + 1); borderTotal++; }
        else if (x > w * 0.25 && x < w * 0.75 && y > h * 0.15 && y < h * 0.85) {
          const e = middle.get(k) || { n: 0, r: 0, g: 0, b: 0 };
          e.n++; e.r += px[i]; e.g += px[i + 1]; e.b += px[i + 2];
          middle.set(k, e);
        }
      }
    }
    let best = null, bestScore = -1;
    for (const [k, e] of middle) {
      const bgShare = (border.get(k) || 0) / Math.max(1, borderTotal);
      const hsl = rgbToHsl(e.r / e.n, e.g / e.n, e.b / e.n);
      const score = e.n * (1 - Math.min(0.9, bgShare * 4)) * (0.6 + hsl[1]);
      if (score > bestScore) { bestScore = score; best = hsl; }
    }
    if (!best) return null;
    const [hue, sat, light] = best;
    if (sat < 0.18 || light < 0.12 || light > 0.92) return light < 0.5 ? 'midnight' : 'silver';
    const HUES = [['crimson', 355], ['sunset', 25], ['lemon', 50], ['mint', 160], ['ocean', 215], ['grape', 262], ['bubblegum', 322]];
    let id = 'grape', closest = 999;
    for (const [cid, hh] of HUES) {
      const d = Math.min(Math.abs(hue - hh), 360 - Math.abs(hue - hh));
      if (d < closest) { closest = d; id = cid; }
    }
    return id;
  }

  /* ---------- reading the printed text (free scan) ---------- */
  const BRAND_ALIASES = { CALIBURN: 'Uwell Caliburn', ELFBAR: 'Elf Bar', GEEKBAR: 'Geek Bar', LOSTMARY: 'Lost Mary', TORNADO: 'RandM Tornado', RANDM: 'RandM Tornado', CROWNBAR: 'Al Fakher', MRFOG: 'Mr Fog' };
  const snapStrength = mg => STRENGTHS.reduce((a, b) => Math.abs(b - mg) < Math.abs(a - mg) ? b : a);
  function toPuffs(s) {
    s = s.trim().toUpperCase();
    if (s.endsWith('K')) return Math.round(parseFloat(s.slice(0, -1).replace(',', '.')) * 1000);
    return parseInt(s.replace(/[\s,.]/g, ''), 10);
  }
  function parseText(raw) {
    const up = raw.replace(/\s+/g, ' ').toUpperCase();
    const out = {};
    const NUM = '(\\d{1,3}(?:[ ,.]\\d{3})+|\\d{3,6}|\\d{1,3}(?:[.,]\\d)?\\s?K)';
    let m = up.match(new RegExp(NUM + '\\s*\\+?\\s*PUFF')) || up.match(new RegExp('PUFFS?\\s*[:\\-]?\\s*' + NUM));
    if (m) { const n = toPuffs(m[1]); if (n >= 300 && n <= 200000) out.capacity = n; }
    if (!out.capacity) { // model names like MT35000 or TORNADO 40000
      for (const mm of up.matchAll(/(?:^|[^0-9])(\d{4,5})(?![0-9])/g)) {
        const n = +mm[1];
        if (n >= 1500 && n <= 100000 && n % 500 === 0) { out.capacity = n; break; }
      }
    }
    m = up.match(/(\d(?:[.,]\d)?)\s?%/);
    if (m) { const pct = parseFloat(m[1].replace(',', '.')); if (pct <= 6) out.strength = snapStrength(pct * 10); }
    if (out.strength == null) { m = up.match(/(\d{1,2}(?:[.,]\d)?)\s?MG/); if (m && parseFloat(m[1]) <= 60) out.strength = snapStrength(parseFloat(m[1].replace(',', '.'))); }
    if (/NICOTINE[\s-]*FREE|ZERO NIC|0\s?MG/.test(up) && out.strength == null) out.strength = 0;
    if (/SALT/.test(up)) out.salt = true; else if (/FREE ?BASE/.test(up)) out.salt = false;
    m = up.match(/(\d{1,2}(?:[.,]\d)?)\s?ML\b/);
    if (m) { const ml = parseFloat(m[1].replace(',', '.')); if (ml >= 0.3 && ml <= 30) out.ml = ml; }
    if (/\bPODS?\b/.test(up)) out.typeHint = 'pod';
    else if (/\bTANK\b|\b\d{2,3}\s?W\b/.test(up)) out.typeHint = 'mod';
    const flat = up.replace(/[^A-Z0-9]/g, '');
    const names = [...BRANDS.map(b => [b.toUpperCase().replace(/[^A-Z0-9]/g, ''), b]), ...Object.entries(BRAND_ALIASES)]
      .filter(([k]) => k.length >= 3).sort((a, b) => b[0].length - a[0].length);
    const hit = names.find(([k]) => flat.includes(k));
    if (hit) out.brand = hit[1];
    if (/STRAWBERR|MANGO|BERRY|GRAPE|MELON|PEACH|APPLE|LEMON|LIME|FRUIT|KIWI|PINEAPPLE|CHERRY|RAZZ|BANANA|ORANGE|LYCHEE|PASSION|GUAVA/.test(up)) out.flavor = 'fruit';
    else if (/MINT|MENTHOL|\bICE\b|ICED|COOL|FROST/.test(up)) out.flavor = 'ice';
    else if (/VANILLA|CUSTARD|CAKE|CREAM|COOKIE|DESSERT|CARAMEL|DONUT|CANDY/.test(up)) out.flavor = 'dessert';
    else if (/TOBACCO/.test(up)) out.flavor = 'tobacco';
    else if (/COLA|ENERGY|SODA|LEMONADE|DRINK|BULL|COFFEE/.test(up)) out.flavor = 'drink';
    return out;
  }

  let tesseractLoading = null;
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = resolve;
      s.onerror = () => { s.remove(); reject(new Error('load failed')); };
      document.head.appendChild(s);
    });
  }
  async function freeScan(img, progress) {
    progress('Getting the free text reader ready (the first time takes a moment)…', 0.03);
    try {
      if (!window.Tesseract) { tesseractLoading = tesseractLoading || loadScript(TESSERACT_URL); await tesseractLoading; }
    } catch (e) {
      tesseractLoading = null;
      throw new Error("Couldn't load the text reader. Check your internet and try again.");
    }
    const turns = [0, 90, 270]; // text on a vape often runs sideways
    let pass = 0, text = '', parsed = {};
    const worker = await Tesseract.createWorker('eng', 1, {
      logger: m => { if (m.status === 'recognizing text') progress(`Reading the text on your vape (${pass + 1} of ${turns.length})…`, 0.1 + 0.9 * (pass + m.progress) / turns.length); },
    });
    try {
      for (pass = 0; pass < turns.length; pass++) {
        const { data } = await worker.recognize(drawCanvas(img, 1600, turns[pass]));
        text += '\n' + (data.text || '');
        parsed = parseText(text);
        if (parsed.capacity && parsed.strength != null && parsed.brand) break;
      }
    } finally {
      await worker.terminate();
    }
    const found = { color: colourFromCanvas(drawCanvas(img, 240)), colorGuessed: true };
    if (parsed.brand) found.brand = parsed.brand;
    if (parsed.flavor) found.flavor = parsed.flavor;
    if (parsed.capacity) found.type = parsed.capacity >= 3000 ? 'bigpuff' : 'slim';
    else if (parsed.typeHint) found.type = parsed.typeHint;
    if (parsed.capacity) found.capacity = parsed.capacity;
    if (parsed.ml && found.type && typeOf(found.type).kind === 'refill') found.podMl = parsed.ml;
    if (parsed.strength != null) { found.strength = parsed.strength; if (parsed.salt != null) found.salt = parsed.salt; }
    const got = ['brand', 'capacity', 'strength', 'flavor', 'type'].filter(k => found[k] != null).length;
    const summary = got
      ? `Read ${got === 1 ? 'one detail' : got + ' details'} from the printed text. Anything we missed, you can pick yourself.`
      : "We couldn't read any text on it. Try a sharp, close photo of the box or the side with the puff count. Or add a free Gemini key in Case file for smart scans.";
    return { found, summary };
  }

  /* ---------- smart scan with Gemini (free tier) ---------- */
  const SCHEMA = {
    type: 'object',
    additionalProperties: false,
    required: ['isVape', 'brand', 'model', 'type', 'color', 'flavor', 'flavorName', 'nicotineMg', 'nicotineGuessed', 'nicSalt', 'puffs', 'podMl', 'summary'],
    properties: {
      isVape: { type: 'boolean', description: 'false if the photo does not show a vape or vape packaging' },
      brand: { type: 'string', description: 'brand as printed or recognised, empty string if unknown' },
      model: { type: 'string', description: 'model name as printed or recognised, empty string if unknown' },
      type: { type: 'string', enum: VAPE_TYPES.map(t => t.id) },
      color: { type: 'string', enum: VAPE_COLORS.map(c => c.id), description: 'midnight = black or dark grey, silver = silver, white or light grey, mint = green or teal, ocean = blue, grape = purple, bubblegum = pink, sunset = orange, lemon = yellow, crimson = red' },
      flavor: { type: 'string', enum: FLAVORS.map(f => f.id), description: 'fruit, ice (mint, menthol, ice), dessert, tobacco, drink (cola, energy drink, soda), other' },
      flavorName: { type: 'string', description: 'flavour as printed, empty string if not shown' },
      nicotineMg: { type: 'number', description: 'nicotine strength in mg per ml (5% = 50, 2% = 20). Always a best estimate, never blank' },
      nicotineGuessed: { type: 'boolean', description: 'true if the strength is not printed or known for this model and you estimated it' },
      nicSalt: { type: 'boolean', description: 'true for nicotine salt, false for freebase; use your best estimate' },
      puffs: { type: 'integer', description: 'advertised puff count for a disposable, 0 if refillable or unknown' },
      podMl: { type: 'number', description: 'pod or tank size in ml for refillable devices, 0 otherwise or if unknown' },
      summary: { type: 'string', description: 'one short friendly sentence saying what you identified' },
    },
  };
  const SYSTEM = `You identify vapes (e-cigarettes) from a photo for a personal puff-tracking app that helps the user cut down.
Look at the device and any packaging. Read the printed text (brand, model, puff count, nicotine %, mg/ml, ml). When you recognise the exact model, use its known specs.
Device types: slim = slim disposable bar (under about 3,000 puffs); bigpuff = chunky or high-puff disposable (3,000+ puffs, often with a screen); pod = pod system with replaceable or refillable pods; pen = pen-style stick with a small tank; mod = box mod with a tank.
Nicotine: if the strength is not printed and you don't know this model's usual strength, give the most common strength for that kind of device and set nicotineGuessed to true.
Never invent a brand or model you can't read or recognise: leave it empty instead.
Reply with the JSON object only.`;

  class GeminiError extends Error {
    constructor(message, status, retryOther) { super(message); this.status = status; this.retryOther = retryOther; }
  }
  // call Google; turn its error replies into plain-language messages
  async function gemini(path, apiKey, body) {
    let res;
    try {
      res = await fetch(`${GEMINI}/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey } : { 'x-goog-api-key': apiKey },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      throw new GeminiError("Couldn't reach Gemini. Check your internet.", 0, false);
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* not JSON */ }
    if (Array.isArray(data)) data = data[0];
    if (res.ok) return data;
    const err = (data && data.error) || {};
    const reasons = (err.details || []).map(d => d.reason).filter(Boolean);
    const st = res.status;
    if (reasons.includes('API_KEY_INVALID')) throw new GeminiError("Google didn't accept your Gemini key. Check you copied all of it.", st, false);
    if (st === 401) throw new GeminiError('New Gemini keys take about a minute to start working. Wait a minute and try again.', st, false);
    if (st === 403) throw new GeminiError("Your key isn't allowed to use Gemini. Make a new one at aistudio.google.com/apikey.", st, false);
    if (st === 429) throw new GeminiError("You've used up today's free Gemini scans. They reset overnight (midnight US Pacific time).", st, true);
    if (st === 404) throw new GeminiError('That Gemini model is no longer available.', st, true);
    if (st >= 500) throw new GeminiError('Gemini is busy right now. Try again in a minute.', st, true);
    throw new GeminiError(`Gemini returned an error: ${err.message || 'HTTP ' + st}`, st, false);
  }
  // free call that only checks the key works
  async function checkKey(apiKey) {
    await gemini('models?pageSize=1', apiKey);
  }
  async function geminiScan(img, apiKey, progress) {
    const photo = drawCanvas(img, 1280).toDataURL('image/jpeg', 0.85).split(',')[1];
    const body = model => ({
      model,
      system_instruction: SYSTEM,
      input: [
        { type: 'image', data: photo, mime_type: 'image/jpeg' },
        { type: 'text', text: 'Identify this vape and fill in its details.' },
      ],
      response_format: { type: 'text', mime_type: 'application/json', schema: SCHEMA },
      generation_config: { thinking_level: 'low' },
    });
    let resp = null;
    for (let i = 0; i < MODELS.length && !resp; i++) {
      progress(i ? 'Trying a second Gemini model…' : 'Gemini is looking at your vape…', 0.3 + i * 0.3);
      try { resp = await gemini('interactions', apiKey, body(MODELS[i])); }
      catch (err) { if (!(err instanceof GeminiError && err.retryOther && i < MODELS.length - 1)) throw err; }
    }
    if (resp.status && resp.status !== 'completed') throw new Error("Gemini couldn't finish scanning this photo.");
    const text = (resp.steps || []).filter(st => st.type === 'model_output')
      .flatMap(st => st.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
    let d;
    try { d = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')); }
    catch (e) { throw new Error("Gemini's answer couldn't be read. Try another photo."); }
    if (!d || d.isVape === false) throw new Error("That doesn't look like a vape to Gemini.");

    const found = {};
    if (VAPE_TYPES.some(t => t.id === d.type)) found.type = d.type;
    if (VAPE_COLORS.some(c => c.id === d.color)) found.color = d.color;
    if (FLAVORS.some(f => f.id === d.flavor)) found.flavor = d.flavor;
    const brand = [d.brand, d.model].map(x => String(x || '').trim()).filter(Boolean).join(' ').slice(0, 40);
    if (brand) found.brand = brand;
    const mg = Number(d.nicotineMg);
    if (d.nicotineMg !== '' && d.nicotineMg != null && Number.isFinite(mg) && mg >= 0 && mg <= 60) {
      found.strength = snapStrength(mg);
      found.strengthGuessed = !!d.nicotineGuessed;
      found.salt = !!d.nicSalt;
    }
    const puffs = Math.round(Number(d.puffs));
    if (puffs >= 100 && puffs <= 200000) found.capacity = puffs;
    const ml = Number(d.podMl);
    if (ml >= 0.3 && ml <= 30) found.podMl = Math.round(ml * 10) / 10;
    if (d.flavorName) found.flavorName = String(d.flavorName).slice(0, 40);
    return { found, summary: String(d.summary || '').slice(0, 200) };
  }

  /* ---------- the one call the app uses ---------- */
  async function scanPhoto(file, progress) {
    progress('Opening your photo…', 0.02);
    const img = await loadImage(file);
    const thumb = drawCanvas(img, 360).toDataURL('image/jpeg', 0.8);
    const key = getKey();
    let result = null, note = '';
    if (key) {
      try { result = { ...(await geminiScan(img, key, progress)), method: 'gemini' }; }
      catch (err) { note = `${err.message} We used the free scan instead.`; }
    }
    if (!result) result = { ...(await freeScan(img, progress)), method: 'free' };
    return { ...result, thumb, note };
  }

  return { scanPhoto, checkKey, getKey, setKey, removeKey, parseText };
})();
