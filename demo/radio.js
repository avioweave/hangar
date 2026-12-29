// radio.js (0.12.0) - Doily's cabin radio in the demo: four stations Xorgath considers Earth's highest form of
// psychological warfare. Lewis makes the music (a pack: radio.json + stations/<id>/*.m4a + clips.json + clips/*.m4a;
// format in demo/radio/README.md). NOTHING loads on page load: radio.json is fetched the first time the radio is
// switched on while you are inside the saucer, then one track at a time (and, on the hold station, one voice clip at a
// time, at random, with the music ducked). If there is no pack (the shipped placeholder), the radio runs silent and
// says so on its dial.
//
//   const radio = createCabinRadio({ base: './radio/' });   // or ?radio=<url of a pack folder> (a dev path)
//   radio.setInside(true); radio.next();                     // off -> station 1 -> 2 -> 3 -> 4 -> off
//   radio.status()  // { on, station, name, track, playing, silent, error }

/** Clips held back until Lewis decides on them (never played, even from a dev path). */
export const HELD_CLIPS = ['w3-06', 'w6-11', 'w6-12', 'w6-16'];
/** The stations in dial order when there is no pack (the ids the pack uses). */
export const RADIO_FALLBACK = [
  { id: 'smooth-jazz', name: 'Smooth Jazz' }, { id: 'hold', name: 'Hold Music' },
  { id: 'lofi-hold', name: 'Lo-fi Hold' }, { id: 'aerobics-80s', name: 'Aerobics ’80s' },
];

/** Shuffle a list (a new one); rnd = () => 0..1. */
export function shuffled(list, rnd = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** How long a track plays (seconds): whole loops, at least loopsPerTrack and minTrackSeconds. */
export function playSeconds(track, playback = {}) {
  const loops = playback.loopsPerTrack ?? 2, d = Math.max(0.1, track.duration || 0.1);
  return d * Math.max(loops, Math.ceil((playback.minTrackSeconds ?? 0) / d));
}
/** The voice clips that may play (held-back ids removed). */
export const playableClips = (clips = [], held = HELD_CLIPS) => clips.filter((c) => c && c.file && !held.includes(c.id));
/** A random clip, not the same as the last one (noRepeat). */
export function pickClip(clips, last = null, rnd = Math.random) {
  if (!clips.length) return null;
  let p; let n = 0;
  do { p = clips[Math.floor(rnd() * clips.length)]; n++; } while (clips.length > 1 && p === last && n < 20);
  return p;
}
/** The station list: the pack's stations (in its order), or the fallback names when there is no pack. */
export const stationsOf = (pack) => (pack && Array.isArray(pack.stations) && pack.stations.length ? pack.stations : RADIO_FALLBACK);

export function createCabinRadio({ base = './radio/', fetchFn = (u) => fetch(u), audio = null, onChange = () => {} } = {}) {
  base = base.endsWith('/') ? base : base + '/';
  let pack = null, packTried = false, clips = null, inside = false, index = -1, error = null, track = null, playing = false;
  let ctx = audio, master = null, duck = null, voice = null, src = null, timer = 0, clipTimer = 0, order = [], pos = 0, lastClip = null, token = 0;
  const loads = [];   // what was fetched (tests read it: nothing before the radio is on)
  const fetchJson = async (u) => { loads.push(u); const r = await fetchFn(base + u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); };
  const fetchAudio = async (u) => { loads.push(u); const r = await fetchFn(base + u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return ctx.decodeAudioData(await r.arrayBuffer()); };
  const station = () => (index >= 0 ? stationsOf(pack)[index] : null);
  function ensureAudio() {
    if (!ctx) { const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return false; ctx = new AC(); }
    if (!master) {
      master = ctx.createGain(); duck = ctx.createGain(); voice = ctx.createGain();
      duck.connect(master); voice.connect(master); master.connect(ctx.destination); master.gain.value = 0.8;
    }
    if (ctx.state === 'suspended') ctx.resume?.();
    return true;
  }
  function stopAll() {
    token++; clearTimeout(timer); clearTimeout(clipTimer); playing = false; track = null;
    if (src) { try { src.stop(); } catch { /* already stopped */ } src.disconnect(); src = null; }
    if (duck && ctx) { duck.gain.cancelScheduledValues(ctx.currentTime); duck.gain.setValueAtTime(1, ctx.currentTime); }
  }
  async function playTrack(my) {
    const st = station(); if (!st || !st.tracks?.length || !ensureAudio()) return;
    if (!order.length || pos >= order.length) { order = shuffled(st.tracks); pos = 0; }
    const t = order[pos++]; track = t;
    try {
      const buf = await fetchAudio(t.file); if (my !== token) return;
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0; s.loopEnd = Math.min(buf.duration, t.duration || buf.duration);
      const g = ctx.createGain(), fade = pack.playback?.crossfadeSeconds ?? 1.5, now = ctx.currentTime;
      g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(1, now + fade); s.connect(g); g.connect(duck); s.start();
      if (src) { const old = src; try { old.stop(now + fade); } catch { /* */ } }
      src = s; playing = true; error = null; onChange(status());
      timer = setTimeout(() => { if (my === token) playTrack(my); }, playSeconds(t, pack.playback) * 1000);
    } catch (e) { error = String(e.message || e); playing = false; onChange(status()); }
  }
  async function scheduleClip(my) {
    const vc = station()?.voiceClips; if (!vc) return;
    if (!clips) { try { clips = playableClips((await fetchJson(vc.manifest || 'clips.json')).clips); } catch (e) { clips = []; error = String(e.message || e); } }
    if (my !== token || !clips.length) return;
    const [lo, hi] = vc.gapSeconds || [20, 45];
    clipTimer = setTimeout(async () => {
      if (my !== token) return;
      const c = pickClip(clips, lastClip); lastClip = c;
      try {
        const buf = await fetchAudio((vc.base || 'clips/') + c.file); if (my !== token) return;
        const s = ctx.createBufferSource(); s.buffer = buf; s.connect(voice);
        const now = ctx.currentTime, to = Math.pow(10, (vc.duckDb ?? -6) / 20), att = vc.duckAttackSeconds ?? 0.25, rel = vc.duckReleaseSeconds ?? 0.6, at = now + att;
        duck.gain.cancelScheduledValues(now); duck.gain.setValueAtTime(duck.gain.value, now); duck.gain.linearRampToValueAtTime(to, at);
        s.start(at); duck.gain.setValueAtTime(to, at + buf.duration); duck.gain.linearRampToValueAtTime(1, at + buf.duration + rel);
        s.onended = () => { if (my === token) scheduleClip(my); };
      } catch { if (my === token) scheduleClip(my); }
    }, (lo + Math.random() * (hi - lo)) * 1000);
  }
  async function tune() {
    stopAll(); const my = token;
    if (index < 0 || !inside) { onChange(status()); return; }
    if (!packTried) { packTried = true; try { pack = await fetchJson('radio.json'); } catch (e) { pack = null; error = 'no music pack yet'; } }
    if (my !== token) return;
    order = []; pos = 0;
    if (!pack) { onChange(status()); return; }   // silent: the placeholder
    playTrack(my); scheduleClip(my);
    onChange(status());
  }
  function status() {
    const st = station();
    return { on: index >= 0 && inside, index, station: st?.id || null, name: st?.name || '', freq: st ? ['88.1', '94.7', '99.9', '104.5'][index] || '' : '', track: track?.title || null, playing, silent: !pack, error, credit: pack?.credit || null, loads: loads.slice() };
  }
  return {
    /** Off -> each station in turn -> off. */
    next() { const n = stationsOf(pack).length; index = index + 1 >= n ? -1 : index + 1; return tune(); },
    tuneTo(i) { index = Number.isInteger(i) ? Math.max(-1, Math.min(stationsOf(pack).length - 1, i)) : -1; return tune(); },
    off() { index = -1; return tune(); },
    /** The radio only plays while you are inside the saucer; going outside stops it (the station is kept). */
    setInside(on) { if (!!on === inside) return; inside = !!on; return tune(); },
    status,
    get stations() { return stationsOf(pack).map((s) => ({ id: s.id, name: s.name })); },
  };
}
