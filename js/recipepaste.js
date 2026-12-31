/* Recipe paste: find Fujifilm film simulation recipes in pasted text, such as a whole conversation copied from
 * ChatGPT, Claude, Gemini or any other AI, notes, a web page or a Markdown table.
 *
 * RecipePaste.parse(text) -> [{ name, base, settings: { "Highlight": "-1", ... }, note }]
 *
 * A recipe is recognised by its settings: at least three known camera settings (Film Simulation, Highlight,
 * Shadow, Color, Grain Effect, White Balance...), one per line ("Highlight: -1", "- **Shadow** – +1",
 * "| Color | +2 |") or as a table. The name comes from the heading or title line just above the settings,
 * or a "Name:" line. Pure text processing: nothing is fetched or sent anywhere, and nothing here touches the page. */
(function () {
  'use strict';
  const MAX_TEXT = 500000, NAME = 80, VALUE = 80, NOTE = 1000;

  // Canonical setting names, and what people (and AIs) call them.
  const SETTINGS = [
    ['Film Simulation', 'film simulation|film sim|simulation|film simulation mode|base|base simulation|base film simulation|film simulation base|recipe base'],
    ['Dynamic Range', 'dynamic range|dr|d range|dynamic range setting'],
    ['D-Range Priority', 'd range priority|dynamic range priority|drp'],
    ['Tone Curve', 'tone curve|tone'],
    ['Highlight', 'highlight|highlights|highlight tone|highlight tones|h tone'],
    ['Shadow', 'shadow|shadows|shadow tone|shadow tones|s tone'],
    ['Color', 'color|colour|saturation|color saturation|colour saturation'],
    ['Monochromatic Color', 'monochromatic color|monochromatic colour|monochrome color|mono color|mono colour|toning|wc mg'],
    ['Sharpness', 'sharpness|sharpening|sharpen'],
    ['High ISO NR', 'high iso nr|noise reduction|nr|high iso noise reduction|iso nr|high iso'],
    ['Clarity', 'clarity'],
    ['Grain Effect', 'grain effect|grain|film grain'],
    ['Grain Roughness', 'grain roughness|roughness|grain strength'],
    ['Grain Size', 'grain size'],
    ['Color Chrome Effect', 'color chrome effect|colour chrome effect|color chrome|colour chrome|cce|chrome effect'],
    ['Color Chrome FX Blue', 'color chrome fx blue|colour chrome fx blue|color chrome effect blue|colour chrome effect blue|color chrome blue|colour chrome blue|fx blue|cc fx blue|ccfx blue|chrome fx blue'],
    ['Smooth Skin Effect', 'smooth skin effect|smooth skin'],
    ['White Balance', 'white balance|wb|white balance mode'],
    ['White Balance Shift', 'white balance shift|wb shift|shift|wb fine tune|white balance fine tune|wb adjustment'],
    ['ISO', 'iso|iso range|auto iso|iso setting|iso settings|sensitivity'],
    ['Exposure Compensation', 'exposure compensation|exposure|exposure comp|exp comp|ev|ev compensation|exposure bias'],
    ['Long Exposure NR', 'long exposure nr|long exposure noise reduction'],
    ['Lens Modulation Optimizer', 'lens modulation optimizer|lmo'],
  ];
  const ALIAS = new Map();
  for (const [canon, names] of SETTINGS) for (const n of names.split('|')) ALIAS.set(n, canon);
  const NAME_KEYS = new Set(['name', 'recipe', 'recipe name', 'title', 'recipe title', 'look', 'look name', 'preset', 'preset name']);
  const NOTE_KEYS = new Map([['note', ''], ['notes', ''], ['description', ''], ['summary', ''], ['about', ''], ['why it works', 'Why it works'],
    ['best for', 'Best for'], ['ideal for', 'Ideal for'], ['use', 'Use'], ['use case', 'Use'], ['use it for', 'Use'], ['great for', 'Best for'],
    ['lighting', 'Lighting'], ['best lighting', 'Lighting'], ['vibe', 'Vibe'], ['mood', 'Mood'], ['style', 'Style'], ['tip', 'Tip'], ['tips', 'Tip'],
    ['inspired by', 'Inspired by'], ['emulates', 'Emulates'], ['based on', 'Based on'], ['sensor', 'Sensor'], ['camera', 'Camera'], ['cameras', 'Camera'], ['compatible', 'Camera'], ['compatible cameras', 'Camera']]);
  // Who's speaking, in copied chats ("You said:", "ChatGPT said:", "Claude", "User:") ends a recipe.
  const SPEAKER = /^(you|user|me|human|i|chatgpt|chat gpt|gpt[- ]?[\w.]*|o\d[\w-]*|claude|assistant|ai|gemini|bard|copilot|microsoft copilot|perplexity|grok|meta ai|deepseek|mistral|le chat|llama|pi)(\s+said)?\s*:?\s*$/i;
  // Words that start a value even without a ":" ("Highlight +1", "Grain Weak Small", "DR400").
  const VALUE_START = /^([+\-−–±]?\s?\d|dr\s?\d|off\b|on\b|auto|weak|strong|small|large|soft|hard|normal|standard|provia|velvia|astia|classic|pro neg|eterna|acros|monochrome|sepia|nostalgic|reala|bleach|daylight|shade|fluorescent|incandescent|kelvin|underwater|\d+\s?k\b|r\s?[+\-−]?\d)/i;

  // Fujifilm's film simulations, as a bare line names them (normalised: lower case, letters and digits).
  const FILM_SIM = /^(provia|provia standard|standard|velvia|velvia vivid|vivid|astia|astia soft|soft|classic chrome|classic neg|classic negative|pro neg hi|pro neg std|pro neg standard|pro neg high|eterna|eterna cinema|eterna bleach bypass|bleach bypass|acros|acros (r|ye|g)|acros (red|yellow|green)( filter)?|monochrome|monochrome (r|ye|g)|monochrome (red|yellow|green)( filter)?|sepia|nostalgic neg|nostalgic negative|reala ace|reala)$/;
  const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
  const norm = k => k.toLowerCase().replace(/&/g, ' and ').replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  function canonKey(k) {
    const n = norm(k);
    return ALIAS.get(n) || ALIAS.get(n.replace(/ setting$| settings$| value$| level$| adjustment$/, '')) || '';
  }
  const tidy = s => s.replace(/\*\*|__|`/g, '').replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$)/g, '$1$2').replace(/\s+/g, ' ').trim();
  const stripLead = s => s.replace(/^\s*(?:[-*•·▪◦‣>]+|\d{1,2}[.)](?!\d))\s*/, '').replace(/^[\p{Extended_Pictographic}\u{FE0F}\u{200D}\s]+/u, '').trim();

  /** A cleaned heading or title line, or '' when the line can't be a recipe name. */
  function titleOf(raw, strong) {
    let t = tidy(stripLead(raw.replace(/^#{1,6}\s+/, '')))
      .replace(/^(?:fuji(?:film)?\s+)?(?:film\s+)?(?:simulation\s+)?(?:recipe|look|preset)\s*(?:#?\s*\d+)?\s*(?:name)?\s*[:.\-–—]\s*/i, '')
      .replace(/^\d{1,2}\s*[:.\-–—]\s+/, '')
      .replace(/[\s:：]+$/, '').replace(/^["“'‘]+|["”'’]+$/g, '').trim();
    if (!t || t.length > 90 || /^(settings?|recipe|recipes|the recipe|film recipe|camera settings|here (?:it|they) (?:is|are)|summary|notes?|why it works|how to use|tips?)$/i.test(t)) return '';
    if (!strong && (t.split(/\s+/).length > 9 || /[.?!]$/.test(t) || /^(here|this|these|i|i'm|i’ve|i've|sure|okay|ok|great|absolutely|let|if|you|your|to|for|it|that|and|but|so)\b/i.test(t))) return '';
    return clip(t, NAME);
  }

  /** One line -> { kind, ... } */
  function classify(line) {
    const raw = line.replace(/\t/g, '  ');
    const s = raw.trim();
    if (!s || /^[-=*_~`]{3,}$/.test(s)) return { kind: 'blank' };
    if (/^```/.test(s)) return { kind: 'blank' };
    if (SPEAKER.test(tidy(s))) return { kind: 'speaker' };
    if (s.startsWith('|')) return { kind: 'row', cells: s.replace(/^\||\|$/g, '').split('|').map(c => tidy(c)) };
    const heading = /^#{1,6}\s/.test(s) || /^\*\*[^*]+\*\*:?$/.test(s) || /^__[^_]+__:?$/.test(s);
    const body = tidy(stripLead(s));
    // "Key: value", "Key - value", "Key = value"
    const m = body.match(/^([^:：=]{1,48}?)\s*(?::|：|=|\s[-–—]\s|\s{2,})\s*(.*)$/);
    if (m && !heading) {
      const key = m[1].trim(), value = m[2].trim();
      const canon = canonKey(key);
      if (canon) return { kind: 'setting', key: canon, value };
      const n = norm(key);
      if (NAME_KEYS.has(n)) return value ? { kind: 'name', value } : { kind: 'title', text: '', strong: true };
      if (NOTE_KEYS.has(n)) return { kind: 'note', label: NOTE_KEYS.get(n), value };
      if (value && key.length <= 30 && !/\s{2,}/.test(key) && key.split(/\s+/).length <= 4) return { kind: 'other', key: tidy(key), value };
    }
    // "Highlight +1", "DR400", "Grain Weak, Small": a known setting name, then a value-like word.
    if (!heading && body.length <= 70) {
      const n = norm(body);
      const words = n.split(' ');
      for (let i = Math.min(5, words.length - 1); i >= 1; i--) {
        const canon = ALIAS.get(words.slice(0, i).join(' '));
        if (!canon) continue;
        const rest = body.replace(new RegExp(`^\\W*${words.slice(0, i).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\W+')}[\\s:=]*`, 'i'), '').trim();   // keeps a leading + or -
        if (rest && VALUE_START.test(rest)) return { kind: 'setting', key: canon, value: rest };
        break;
      }
      if (/^dr\s?(100|200|400|auto)$/i.test(body)) return { kind: 'setting', key: 'Dynamic Range', value: body.toUpperCase().replace(/\s/g, '') };
      // A film simulation on its own line ("Classic Chrome") is the base, not a name.
      if (FILM_SIM.test(n)) return { kind: 'setting', key: 'Film Simulation', value: body };
    }
    const strong = heading || /:$/.test(s);
    const text = titleOf(s, strong);
    if (text) return { kind: 'title', text, strong, prose: body };
    return { kind: 'text', prose: body };
  }

  function parse(input) {
    const lines = String(input || '').slice(0, MAX_TEXT).replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').split('\n');
    const out = [];
    let cur = null, pendingTitle = '', pendingNote = [], sinceTitle = 0;
    const known = r => Object.keys(r.settings).filter(k => r.known.has(k)).length;
    function finish() {
      if (!cur) return;
      const n = known(cur);
      if (n >= 3 && (cur.known.has('Film Simulation') || n >= 4)) {
        const settings = { ...cur.settings };
        const base = settings['Film Simulation'] || '';
        delete settings['Film Simulation'];
        out.push({ name: clip(cur.name || cur.title || `Imported recipe ${out.length + 1}`, NAME), base: clip(base, VALUE), settings, note: clip(cur.note.join('\n').trim(), NOTE) });
      }
      cur = null;
    }
    const start = () => {
      cur = { name: '', title: pendingTitle, settings: {}, known: new Set(), note: pendingNote.slice(0, 3) };
      pendingTitle = ''; pendingNote = [];
    };
    function setting(key, value, isKnown) {
      value = clip(tidy(value).replace(/^(?::|[-–—](?=\s))\s*/, ''), VALUE);   // a separator, not a minus sign
      if (!value) return;
      // The same setting again in a full recipe starts the next one (recipes listed back to back without titles).
      if (cur && isKnown && cur.known.has(key) && known(cur) >= 3) finish();
      if (!cur) start();
      if (cur.settings[key] === undefined) cur.settings[key] = value;
      else if (!isKnown) cur.settings[key] += `; ${value}`;
      if (isKnown) cur.known.add(key);
    }

    for (let i = 0; i < lines.length; i++) {
      const c = classify(lines[i]);
      if (c.kind === 'row') {
        // Gather the whole table.
        const rows = [];
        for (; i < lines.length && lines[i].trim().startsWith('|'); i++) {
          const r = classify(lines[i]);
          if (r.kind === 'row' && !r.cells.every(x => /^:?-{2,}:?$/.test(x) || x === '')) rows.push(r.cells);
        }
        i--;
        table(rows);
        continue;
      }
      switch (c.kind) {
        case 'blank': break;
        case 'speaker': finish(); pendingTitle = ''; pendingNote = []; break;
        case 'setting': setting(c.key, c.value, true); sinceTitle = 0; break;
        case 'name':
          if (cur && cur.name && known(cur) >= 3) finish();
          if (cur && !cur.name) cur.name = clip(tidy(c.value), NAME);
          else { pendingTitle = clip(titleOf(c.value, true) || tidy(c.value), NAME); sinceTitle = 0; }
          break;
        case 'note':
          if (cur) { if (c.value) cur.note.push(c.label ? `${c.label}: ${c.value}` : c.value); }
          else if (c.value && pendingTitle) pendingNote.push(c.label ? `${c.label}: ${c.value}` : c.value);
          break;
        case 'other':
          if (cur && known(cur) >= 1) {
            if (c.value.length <= VALUE && Object.keys(cur.settings).length < 30) setting(c.key, c.value, false);
            else cur.note.push(`${c.key}: ${c.value}`);
          } else if (pendingTitle && ++sinceTitle > 3) { pendingTitle = ''; pendingNote = []; }
          break;
        case 'title':
          if (cur && known(cur) >= 3) finish();
          else if (cur && !c.strong) { if (c.prose) cur.note.push(c.prose); break; }
          else if (cur) cur = null;
          if (c.text) { pendingTitle = c.text; pendingNote = []; sinceTitle = 0; }
          break;
        default:   // prose
          if (cur) { if (known(cur) >= 3) finish(); else cur = null; }
          if (pendingTitle) { if (++sinceTitle > 3) { pendingTitle = ''; pendingNote = []; } else if (c.prose && c.prose.length <= 300) pendingNote.push(c.prose); }
      }
    }
    finish();
    return out;

    /* A Markdown table: settings as columns (one recipe per row), or settings as rows (one recipe per column). */
    function table(rows) {
      if (!rows.length) return;
      const head = rows[0];
      const colKeys = head.map(canonKey);
      if (colKeys.filter(Boolean).length >= 3) {
        finish();
        let nameCol = head.findIndex(h => NAME_KEYS.has(norm(h)));
        if (nameCol < 0) nameCol = colKeys.findIndex(k => !k);
        for (const r of rows.slice(1)) {
          pendingTitle = nameCol >= 0 ? titleOf(r[nameCol] || '', true) : '';
          colKeys.forEach((k, j) => { if (k && r[j]) setting(k, r[j], true); });
          head.forEach((h, j) => { if (!colKeys[j] && j !== nameCol && r[j] && NOTE_KEYS.has(norm(h))) { if (!cur) start(); cur.note.push(`${NOTE_KEYS.get(norm(h)) || h}: ${r[j]}`); } });
          finish();
        }
        pendingTitle = '';
        return;
      }
      const body = canonKey(head[0]) ? rows : rows.slice(1);
      const rowKeys = body.map(r => canonKey(r[0] || ''));
      if (rowKeys.filter(Boolean).length < 3) return;
      const cols = Math.max(...body.map(r => r.length));
      const generic = h => !h || /^(value|values|setting|settings|recommended|recipe|parameter|option|choice)$/i.test(h);
      const title = pendingTitle, note = pendingNote;
      finish();
      for (let j = 1; j < cols; j++) {
        const h = canonKey(head[0]) ? '' : head[j] || '';
        pendingTitle = generic(h) ? title : titleOf(h, true) || title;
        pendingNote = generic(h) ? note : [];
        body.forEach((r, x) => { if (rowKeys[x] && r[j]) setting(rowKeys[x], r[j], true); });
        finish();
      }
      pendingTitle = ''; pendingNote = [];
    }
  }

  /** A recipe as plain lines ("Film Simulation: Classic Chrome", "Highlight: -1", then the note), the form the
   * Darkroom shows; parse() reads it back the same. */
  function toText(r) {
    const lines = [...(r.base ? [`Film Simulation: ${r.base}`] : []), ...Object.entries(r.settings || {}).map(([k, v]) => `${k}: ${v}`)];
    return lines.join('\n') + (r.note ? `\n\n${r.note}` : '');
  }
  /** Only the last version of each name (a conversation that revises a recipe), in order of first appearance. */
  function latest(list) {
    const key = r => r.name.trim().toLowerCase(), last = new Map();
    list.forEach(r => last.set(key(r), r));
    const seen = new Set();
    return list.filter(r => !seen.has(key(r)) && seen.add(key(r))).map(r => last.get(key(r)));
  }

  window.RecipePaste = { parse, toText, latest, SETTINGS: SETTINGS.map(s => s[0]), MAX_TEXT };
})();
