// liveries.js - the demo's livery picker. Designs come live from the AvioWeave Liveries site (by default the Pages
// site next to this one on the same origin, '../avioweave-liveries/'): its catalog.json, thumbnails and masks are
// fetched from there, nothing is copied into the hangar. The gallery's selection arrives over BroadcastChannel
// 'avioweave-livery' (and the 'avioweave.livery.selection' localStorage key, read once on load and on 'storage').
//
//   ?liveries=<url>        another liveries site (or window.AVIOWEAVE_LIVERIES before the demo loads, or
//                          demo.liveries.setBase(url) afterwards)
//   ?livery=C09&palette=colorful   open with a design on
import {
  MODELS, liveriesBase, loadLiveryCatalog, filterCatalog, findDesign, designFromRecord, thumbnailUrl, normSelection, recordTypes,
  loadLiveryAtlas, liveryTypeOf, modelForLiveryType, LIVERY_CHANNEL, LIVERY_SELECTION_KEY, hexCss,
} from '../src/index.js';

const PALETTE_LABEL = { default: 'key colors', colorful: 'colorful', custom: 'custom colors' };
const ATLAS_CACHE = 8;

/**
 * ctx: { modelId(), setModel(id), planes(), pickerColors() -> { base, primary, accent } as '#rrggbb',
 *        setRegistration(text) -> true | reason, refreshPaint(), focusView() }
 */
export function initLiveries(ctx) {
  const $ = (id) => document.getElementById(id);
  const el = { tabKeys: $('tabKeys'), tabLv: $('tabLiveries'), section: $('tabKeys').closest('section'), pane: $('liveries'), search: $('lvSearch'),
    off: $('lvOff'), status: $('lvStatus'), grid: $('lvGrid'), log: $('lvLog'), count: $('lvCount'), pal: [...document.querySelectorAll('input[name=lvPal]')] };
  const params = new URLSearchParams(location.search);
  const S = {
    base: liveriesBase(location.href, { option: globalThis.AVIOWEAVE_LIVERIES || null }),
    catalog: null, error: null, loading: null, query: '', palette: 'default', custom: null,
    active: null,            // { entry, design } shown on the current model
    atlases: new Map(),      // design id -> Promise<texture> (masks don't depend on the palette)
    token: 0, pending: null, last: { sig: '', at: 0 }, log: [],
  };
  const where = (u) => { try { const x = new URL(u); return x.origin === location.origin ? x.pathname : x.host + x.pathname; } catch { return u; } };
  const type = () => liveryTypeOf(ctx.modelId());

  // ---- log: the last lines show under the grid; the whole list is demo.liveries.log
  function log(msg) {
    S.log.push({ at: new Date().toISOString(), msg });
    if (S.log.length > 40) S.log.shift();
    console.info('[liveries]', msg);
    el.log.innerHTML = '';
    for (const { msg: m } of S.log.slice(-3)) { const li = document.createElement('li'); li.textContent = m; el.log.append(li); }
  }

  // ---- tabs: the picker shares the key list's space, so the side column never grows
  function showTab(lv) {
    el.section.classList.toggle('lv', lv);
    el.pane.hidden = !lv;
    el.tabKeys.setAttribute('aria-selected', String(!lv)); el.tabLv.setAttribute('aria-selected', String(lv));
  }
  el.tabKeys.addEventListener('click', () => { showTab(false); ctx.focusView(); });
  el.tabLv.addEventListener('click', () => showTab(true));

  // ---- the list
  function status(text, cls = '') { el.status.textContent = text; el.status.className = 'note' + (cls ? ' ' + cls : ''); }
  function render() {
    const t = type(), m = MODELS[ctx.modelId()];
    const usable = !!(t && S.catalog);
    el.search.disabled = !usable; el.off.disabled = !S.active;
    for (const r of el.pal) r.disabled = !usable;
    for (const r of el.pal) r.checked = r.value === S.palette;
    el.grid.hidden = !usable;
    if (!t) {
      el.count.textContent = '';
      status(`${m.name} doesn't wear Fleet liveries yet: Needle (airplane) only for now.`);
      el.grid.textContent = '';
      return;
    }
    if (S.error) { el.count.textContent = ''; status('Liveries not available', 'off'); el.status.title = `${where(S.base)}: ${S.error}`; return; }
    if (!S.catalog) { status(`Loading liveries from ${where(S.base)}…`); return; }
    const list = filterCatalog(S.catalog.designs, { type: t, query: S.query });
    const total = filterCatalog(S.catalog.designs, { type: t }).length;
    el.count.textContent = `(${total})`;
    status(`${list.length === total ? total : `${list.length} of ${total}`} ${t} designs · ${where(S.catalog.base)}`);
    el.status.title = S.catalog.url;
    const thumbPal = S.palette === 'colorful' ? 'colorful' : 'default';
    el.grid.textContent = '';
    for (const r of list) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'lv'; b.dataset.id = r.id; b.title = `${r.id} ${r.name}${r.series ? ` · ${r.series}` : ''}`;
      b.setAttribute('aria-pressed', String(S.active?.entry.id === r.id));
      const img = document.createElement('img');
      img.loading = 'lazy'; img.decoding = 'async'; img.alt = ''; img.src = thumbnailUrl(r, S.catalog.url, t, thumbPal) || '';
      const cap = document.createElement('span'); cap.textContent = `${r.id} ${r.name}`;
      b.append(img, cap);
      el.grid.append(b);
    }
    if (!list.length) status(`No ${t} design matches "${S.query}"`);
  }
  el.grid.addEventListener('click', (e) => {
    const b = e.target.closest('button.lv');
    if (b) select(b.dataset.id, { source: 'picker' }).catch(() => {});
  });
  el.search.addEventListener('input', () => { S.query = el.search.value; render(); });
  el.off.addEventListener('click', () => { off(); ctx.focusView(); });
  for (const r of el.pal) r.addEventListener('change', () => { if (r.checked) setPalette(r.value); });

  // ---- applying
  function atlasFor(design) {
    const key = `${design.type}:${design.id}`, onShow = S.active ? `${S.active.design.type}:${S.active.entry.id}` : '';
    let p = S.atlases.get(key);
    if (!p) {
      p = loadLiveryAtlas(design);
      S.atlases.set(key, p);
      p.catch(() => S.atlases.delete(key));
      while (S.atlases.size > ATLAS_CACHE) {   // drop the oldest that isn't on show
        const old = [...S.atlases.keys()].find((id) => id !== onShow && id !== key);
        if (!old) break;
        S.atlases.get(old).then((t) => t.dispose(), () => {}); S.atlases.delete(old);
      }
    }
    return p;
  }
  const colorsFor = (entry, t) => designFromRecord(entry, S.catalog.url, { type: t, palette: S.palette, colors: S.custom, body: S.body || 'clean' });
  async function select(id, { palette, colors, registration, backing, textColor, body, source = 'api' } = {}) {
    if (!S.catalog) throw new Error('liveries not available');
    const t = type();
    const entry = findDesign(S.catalog.designs, id);
    if (!t) { log(`${MODELS[ctx.modelId()].name} wears no Fleet liveries yet`); return null; }
    if (!entry) { log(`${id} is not in the catalog`); return null; }
    if (!recordTypes(entry).includes(t)) { log(`${id} has no ${t} surfaces`); return null; }
    if (palette) S.palette = palette;
    if (colors) S.custom = { ...colors };
    if (S.palette === 'custom' && !S.custom) S.custom = ctx.pickerColors();
    if (body) S.body = body;
    const design = colorsFor(entry, t), token = ++S.token;
    status(`Loading ${entry.id} ${entry.name}…`);
    let atlas;
    try { atlas = await atlasFor(design); }
    catch (err) { if (token === S.token) { log(`${entry.id}: masks failed (${err.message})`); render(); } throw err; }
    if (token !== S.token || type() !== t) return null;   // something newer was picked, or the model changed
    for (const p of ctx.planes()) { p.setDesign?.(design, atlas); if (backing || textColor) p.setRegistrationStyle?.({ backing: backing || 'default', textColor: textColor || 'auto' }); }
    S.active = { entry, design };
    if (registration) {
      const ok = ctx.setRegistration(registration);
      log(ok === true ? `tail number ${registration}` : `tail number ${registration} refused: ${ok}`);
    }
    ctx.refreshPaint(); render();
    if (source !== 'api') log(`${entry.id} ${entry.name} on ${MODELS[ctx.modelId()].name} (${PALETTE_LABEL[S.palette]})`);
    return design;
  }
  function recolor() {
    if (!S.active) return;
    const d = colorsFor(S.active.entry, S.active.design.type);
    S.active.design = d;
    for (const p of ctx.planes()) p.setDesignColors?.(d.colors, S.palette);
    ctx.refreshPaint();
  }
  function setPalette(p) {
    if (!['default', 'colorful', 'custom'].includes(p)) return;
    S.palette = p;
    if (p === 'custom' && !S.custom) S.custom = ctx.pickerColors();
    recolor(); render();
  }
  /** A color picker moved while a design is on: custom colors from now on. */
  function customColor(k, value) {
    S.custom = { ...(S.custom || ctx.pickerColors()), [k]: value };
    S.palette = 'custom';
    recolor();
    for (const r of el.pal) r.checked = r.value === 'custom';
  }
  function off(quiet = false) {
    S.token++;
    if (!S.active) return;
    S.active = null;
    for (const p of ctx.planes()) p.setDesign?.(null);
    if (!quiet) log('livery off: procedural paint');
    ctx.refreshPaint(); render();
  }
  /** After the model or the lineup was rebuilt: put the design back on if the new planes wear it. */
  function reapply() {
    if (!S.active) { render(); return; }
    if (type() !== S.active.design.type) { S.active = null; ctx.refreshPaint(); render(); return; }
    const { design } = S.active;
    atlasFor(design).then((atlas) => {
      if (S.active?.design !== design) return;
      for (const p of ctx.planes()) if (p.design?.id !== design.id || p.design?.colors !== design.colors) p.setDesign?.(design, atlas);
      ctx.refreshPaint();
    }, () => {});
    render();
  }
  const activeColors = () => (S.active ? Object.fromEntries(Object.entries(S.active.design.colors).map(([k, c]) => [k, hexCss(c)])) : null);

  // ---- the live link with the gallery
  function receive(raw, source) {
    const sel = normSelection(raw);
    const sig = typeof raw === 'string' ? raw : JSON.stringify(raw);
    if (sig === S.last.sig && Date.now() - S.last.at < 1500) return;   // the same pick by broadcast and storage
    S.last = { sig, at: Date.now() };
    if (!sel) { log(`ignored a message from ${source}`); return; }
    if (sel.off) { log(`${source}: livery off`); off(true); return; }
    log(`${source}: ${sel.id}${sel.type ? ` ${sel.type}` : ''}, ${sel.palette === 'custom' ? Object.values(sel.colors).join(' ') : PALETTE_LABEL[sel.palette]}${sel.registration ? `, ${sel.registration}` : ''}`);
    if (!S.catalog) { S.pending = { sel, source }; if (S.error) log(`can't show ${sel.id}: liveries not available`); return; }
    apply(sel, source);
  }
  function apply(sel, source) {
    const entry = findDesign(S.catalog.designs, sel.id);
    if (!entry) { log(`${sel.id} is not in the catalog`); return; }
    const now = type(), wanted = sel.type || (now && recordTypes(entry).includes(now) ? now : 'airplane');
    if (now !== wanted) {
      const target = modelForLiveryType(wanted);
      if (!target) { log(`no hangar model wears ${wanted} liveries yet`); return; }
      ctx.setModel(target);
      log(`switched to ${MODELS[target].name} for the ${wanted} livery`);
    }
    select(sel.id, { palette: sel.palette, colors: sel.colors, registration: sel.registration, backing: sel.backing, textColor: sel.textColor, body: sel.body, source }).catch(() => {});
  }
  try {
    const ch = new BroadcastChannel(LIVERY_CHANNEL);
    ch.onmessage = (e) => receive(e.data, 'gallery');
  } catch { /* no BroadcastChannel: the storage event still works */ }
  addEventListener('storage', (e) => { if (e.key === LIVERY_SELECTION_KEY && e.newValue) receive(e.newValue, 'gallery (storage)'); });

  // ---- loading the catalog
  async function load() {
    S.catalog = null; S.error = null; render();
    try {
      S.catalog = await loadLiveryCatalog(S.base);
      log(`${S.catalog.designs.length} designs from ${where(S.catalog.base)}`);
    } catch (err) {
      S.error = err.message || String(err);
      log(`liveries not available (${where(S.base)}: ${S.error})`);
    }
    render();
    if (!S.catalog) return;
    const want = params.get('livery');
    if (want) apply({ id: want, palette: ['default', 'colorful'].includes(params.get('palette')) ? params.get('palette') : 'default' }, 'address');
    else if (S.pending) apply(S.pending.sel, S.pending.source);
    S.pending = null;
  }
  // the gallery's last pick (another visit, another tab): read once
  try {
    const saved = localStorage.getItem(LIVERY_SELECTION_KEY);
    if (saved && !params.get('livery')) receive(saved, 'saved selection');
  } catch { /* storage blocked */ }
  S.loading = load();

  return {
    get base() { return S.base; }, get catalog() { return S.catalog; }, get error() { return S.error; },
    get active() { return S.active ? { id: S.active.entry.id, name: S.active.entry.name, type: S.active.design.type, palette: S.palette, colors: activeColors() } : null; },
    get palette() { return S.palette; }, get log() { return S.log.map((l) => l.msg); }, get ready() { return S.loading; },
    activeColors, paletteLabel: () => PALETTE_LABEL[S.palette],
    setBase(url) { off(true); S.base = liveriesBase(location.href, { option: url }); S.atlases.clear(); S.loading = load(); return S.loading; },
    select, off, setPalette, customColor, reapply, receive, showTab, render,
  };
}
