// v0.127 — Sound and movement, first pass.
//
// Sounds are made in code with the browser's Web Audio API: no sound files.
// They are driven by new lines in the action log, so they play the same way
// for local moves, the bot and other players' moves arriving online.
//
// Movement: a unit slides tile by tile along its path, with one click for
// each AP spent (Water's extra AP clicks twice). New units drop in, and
// units that die fade out. Pushes and pulls slide too.
//
// A small sound button (bottom left) mutes, sets the volume, and turns
// motion off; settings are kept between visits. Motion is off by default
// when the system asks for reduced motion.
(function () {
  "use strict";

  const VERSION = "0.127.0";
  const KEY = "cornSoundMotionV1";
  const STEP_MS = 190;
  const MAX_BACKLOG_S = 2.5;
  const reducedBySystem = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const settings = Object.assign({ muted: false, volume: 0.6, motion: !reducedBySystem }, readSettings());
  function readSettings() {
    try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (error) { return {}; }
  }
  function saveSettings() {
    try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (error) { /* private mode */ }
  }

  // ---------------------------------------------------------------- audio
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let cursor = 0;

  function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.connect(ctx.destination);
      applyVolume();
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }
  function applyVolume() {
    if (master) master.gain.value = settings.muted ? 0 : Math.pow(settings.volume, 1.6) * 0.9;
  }
  // Browsers only start audio after the player has clicked or pressed a key.
  const unlock = () => { audio(); };
  window.addEventListener("pointerdown", unlock, { capture: true });
  window.addEventListener("keydown", unlock, { capture: true });

  function tone(t, { freq = 440, to = null, dur = 0.12, type = "sine", gain = 0.3, attack = 0.005 }) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
  // A snake's hiss: a sibilant band of noise that swells, holds and trails off, with a quick flutter.
  function hiss(t, v, dur = 0.5, freq = 5000, attack = 0.06) {
    noise(t, { dur, filter: "bandpass", freq, to: freq * 0.82, q: 2.2, gain: 0.34 * v, attack });
    noise(t, { dur: dur * 0.9, filter: "highpass", freq: freq * 1.3, gain: 0.16 * v, attack: attack * 1.5 });
    for (let i = 0; i < Math.round(dur * 14); i++) noise(t + i * 0.07, { dur: 0.05, filter: "bandpass", freq: freq * 0.7, q: 4, gain: 0.06 * v, attack: 0.01 });
  }
  function noise(t, { dur = 0.1, filter = "bandpass", freq = 1200, to = null, q = 1, gain = 0.25, attack = 0.004 }) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const biquad = ctx.createBiquadFilter();
    biquad.type = filter;
    biquad.frequency.setValueAtTime(freq, t);
    if (to) biquad.frequency.exponentialRampToValueAtTime(to, t + dur);
    biquad.Q.value = q;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(biquad).connect(amp).connect(master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  // A sung "ah": a sawtooth through two vowel filters, with a slow swell and vibrato.
  function voice(t, { freq = 220, dur = 1.1, gain = 0.1, attack = 0.2 }) {
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(freq, t);
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 5.2;
    depth.gain.value = freq * 0.012;
    lfo.connect(depth).connect(osc.frequency);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + attack);
    amp.gain.setValueAtTime(gain, t + dur * 0.6);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [f, q] of [[730, 7], [1090, 9]]) {
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = f;
      band.Q.value = q;
      osc.connect(band).connect(amp);
    }
    amp.connect(master);
    osc.start(t); lfo.start(t);
    osc.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
  }
  const rand = (a, b) => a + Math.random() * (b - a);
  function arrow(t, v) {
    tone(t, { freq: 210, to: 140, dur: 0.18, type: "triangle", gain: 0.26 * v, attack: 0.002 });
    tone(t, { freq: 420, dur: 0.05, type: "square", gain: 0.05 * v, attack: 0.002 });
    noise(t + 0.03, { dur: 0.3, freq: 3800, to: 1700, q: 6, gain: 0.16 * v, attack: 0.06 });
    tone(t + 0.34, { freq: 170, to: 60, dur: 0.1, type: "sine", gain: 0.36 * v });
    noise(t + 0.34, { dur: 0.05, filter: "lowpass", freq: 900, gain: 0.28 * v });
  }
  function crackles(t, v, count, span, gain) {
    for (let i = 0; i < count; i++) noise(t + rand(0, span), { dur: rand(0.012, 0.035), filter: "highpass", freq: rand(1500, 5500), gain: gain * v * rand(0.5, 1) });
  }

  const SPELL_SOUNDS = {
    spellArrow: (t, v) => arrow(t, v),
    spellVolley: (t, v) => { [0, 0.07, 0.15, 0.24, 0.3].forEach((d) => arrow(t + d, v * 0.6)); },
    spellChant: (t, v) => {
      [220, 277.2, 329.6, 440].forEach((f, i) => voice(t + i * 0.04, { freq: f, dur: 1.3, gain: (i === 3 ? 0.05 : 0.09) * v }));
      [1760, 2217, 2637].forEach((f, i) => tone(t + 0.25 + i * 0.12, { freq: f, dur: 0.7, type: "sine", gain: 0.035 * v, attack: 0.1 }));
    },
    spellWater: (t, v) => {
      noise(t, { dur: 0.32, freq: 400, to: 1800, q: 0.9, gain: 0.24 * v, attack: 0.06 });
      noise(t + 0.3, { dur: 0.4, filter: "highpass", freq: 1200, gain: 0.32 * v, attack: 0.004 });
      noise(t + 0.3, { dur: 0.25, filter: "lowpass", freq: 500, gain: 0.25 * v, attack: 0.004 });
      for (let i = 0; i < 6; i++) { const f = rand(800, 1700); tone(t + 0.36 + rand(0, 0.35), { freq: f, to: f * 1.7, dur: 0.06, type: "sine", gain: 0.08 * v }); }
    },
    spellWaterHeal: (t, v) => {
      for (let i = 0; i < 8; i++) { const f = rand(300, 700); tone(t + i * 0.07 + rand(0, 0.03), { freq: f, to: f * 2.2, dur: 0.07, type: "sine", gain: 0.1 * v }); }
      tone(t + 0.1, { freq: 520, to: 790, dur: 0.5, type: "sine", gain: 0.1 * v, attack: 0.08 });
    },
    spellDeep: (t, v) => {
      tone(t, { freq: 48, to: 32, dur: 1.4, type: "sine", gain: 0.5 * v, attack: 0.2 });
      tone(t, { freq: 96, to: 60, dur: 1.2, type: "sawtooth", gain: 0.05 * v, attack: 0.3 });
      noise(t + 0.4, { dur: 0.9, filter: "lowpass", freq: 300, to: 1400, gain: 0.3 * v, attack: 0.2 });
    },
    spellFire: (t, v) => {
      noise(t, { dur: 0.35, freq: 300, to: 1400, q: 1, gain: 0.18 * v, attack: 0.08 });
      noise(t + 0.25, { dur: 0.8, filter: "lowpass", freq: 250, to: 900, gain: 0.38 * v, attack: 0.1 });
      noise(t + 0.3, { dur: 0.6, freq: 1100, q: 0.7, gain: 0.12 * v, attack: 0.08 });
      crackles(t + 0.25, v, 14, 0.8, 0.2);
    },
    spellDark: (t, v) => {
      tone(t, { freq: 70, dur: 0.9, type: "sawtooth", gain: 0.07 * v, attack: 0.25 });
      tone(t, { freq: 73.5, dur: 0.9, type: "sawtooth", gain: 0.07 * v, attack: 0.25 });
      tone(t, { freq: 140, to: 60, dur: 0.8, type: "sine", gain: 0.25 * v, attack: 0.2 });
      crackles(t + 0.3, v, 6, 0.5, 0.12);
    },
    spellLightning: (t, v) => {
      crackles(t, v, 16, 0.35, 0.22);
      tone(t + 0.08, { freq: 1500, to: 90, dur: 0.26, type: "sawtooth", gain: 0.1 * v });
      noise(t + 0.1, { dur: 0.06, filter: "highpass", freq: 2500, gain: 0.45 * v, attack: 0.002 });
      noise(t + 0.16, { dur: 0.9, filter: "lowpass", freq: 220, gain: 0.4 * v, attack: 0.04 });
      tone(t + 0.16, { freq: 60, to: 34, dur: 0.7, type: "sine", gain: 0.3 * v });
      crackles(t + 0.2, v, 8, 0.5, 0.1);
    },
    spellGust: (t, v) => {
      noise(t, { dur: 0.6, freq: 300, to: 1700, q: 1.6, gain: 0.3 * v, attack: 0.25 });
      noise(t + 0.3, { dur: 0.5, freq: 1700, to: 450, q: 1.4, gain: 0.22 * v, attack: 0.1 });
    },
    spellBreeze: (t, v) => {
      noise(t, { dur: 0.7, freq: 600, to: 1400, q: 1.2, gain: 0.16 * v, attack: 0.3 });
      [1568, 2093, 2637].forEach((f, i) => tone(t + 0.15 + i * 0.1, { freq: f, dur: 0.5, type: "triangle", gain: 0.06 * v }));
    },
    spellQuake: (t, v) => {
      tone(t, { freq: 55, to: 30, dur: 1.0, type: "sine", gain: 0.5 * v, attack: 0.05 });
      noise(t, { dur: 0.9, filter: "lowpass", freq: 260, gain: 0.38 * v, attack: 0.08 });
      for (let i = 0; i < 6; i++) noise(t + rand(0.1, 0.7), { dur: 0.05, filter: "lowpass", freq: rand(600, 1200), gain: 0.2 * v });
    },
    spellRoots: (t, v) => {
      tone(t, { freq: 68, to: 96, dur: 0.5, type: "sawtooth", gain: 0.06 * v, attack: 0.1 });
      noise(t, { dur: 0.45, filter: "highpass", freq: 3000, gain: 0.15 * v, attack: 0.05 });
      noise(t + 0.38, { dur: 0.03, filter: "highpass", freq: 2000, gain: 0.32 * v });
      noise(t + 0.46, { dur: 0.03, filter: "highpass", freq: 2400, gain: 0.25 * v });
    },
    spellPoison: (t, v) => {
      for (let i = 0; i < 9; i++) { const f = rand(180, 480); tone(t + 0.1 + i * 0.06 + rand(0, 0.03), { freq: f, to: f * 2.4, dur: 0.06, type: "sine", gain: 0.13 * v }); }
      noise(t, { dur: 0.5, filter: "highpass", freq: 4200, gain: 0.07 * v, attack: 0.1 });
    },
    spellNature: (t, v) => {
      noise(t, { dur: 0.35, filter: "highpass", freq: 3500, gain: 0.1 * v, attack: 0.05 });
      [1047, 1319, 1568, 2093].forEach((f, i) => tone(t + 0.05 + i * 0.07, { freq: f, dur: 0.55, type: "triangle", gain: 0.09 * v }));
    }
  };

  const SOUNDS = {
    click: (t, v) => { noise(t, { dur: 0.035, filter: "highpass", freq: 2400, gain: 0.32 * v }); tone(t, { freq: 1900, dur: 0.03, type: "square", gain: 0.05 * v }); },
    settle: (t, v) => { tone(t, { freq: 190, to: 120, dur: 0.09, type: "triangle", gain: 0.22 * v }); },
    splash: (t, v) => { noise(t, { dur: 0.28, freq: 700, to: 2200, q: 0.8, gain: 0.22 * v, attack: 0.02 }); },
    rustle: (t, v) => { noise(t, { dur: 0.2, filter: "highpass", freq: 3500, gain: 0.12 * v, attack: 0.03 }); },
    turnMine: (t) => { [660, 880, 1320].forEach((f, i) => tone(t + i * 0.09, { freq: f, dur: 0.35, type: "triangle", gain: 0.22 })); },
    turnOther: (t) => { tone(t, { freq: 440, dur: 0.3, type: "sine", gain: 0.16 }); tone(t + 0.12, { freq: 330, dur: 0.4, type: "sine", gain: 0.14 }); },
    draw: (t, v) => { noise(t, { dur: 0.08, freq: 2600, to: 5000, q: 1.5, gain: 0.18 * v }); },
    thud: (t, v) => { tone(t, { freq: 130, to: 48, dur: 0.22, type: "sine", gain: 0.5 * v }); noise(t, { dur: 0.1, filter: "lowpass", freq: 600, gain: 0.25 * v }); },
    whoosh: (t, v) => { noise(t, { dur: 0.38, freq: 400, to: 2600, q: 2, gain: 0.28 * v, attack: 0.08 }); },
    clink: (t, v) => { tone(t, { freq: 2350, dur: 0.18, type: "triangle", gain: 0.16 * v }); tone(t + 0.05, { freq: 3150, dur: 0.22, type: "triangle", gain: 0.12 * v }); },
    mana: (t, v) => { tone(t, { freq: 1480, dur: 0.12, type: "sine", gain: 0.12 * v }); tone(t + 0.05, { freq: 1980, dur: 0.16, type: "sine", gain: 0.1 * v }); },
    swing: (t, v) => { noise(t, { dur: 0.14, freq: 1800, to: 500, q: 1.2, gain: 0.25 * v, attack: 0.03 }); },
    hit: (t, v) => { tone(t, { freq: 170, to: 70, dur: 0.14, type: "square", gain: 0.13 * v }); noise(t, { dur: 0.09, filter: "lowpass", freq: 1800, gain: 0.35 * v }); },
    clank: (t, v) => { tone(t, { freq: 1150, dur: 0.3, type: "triangle", gain: 0.16 * v }); tone(t, { freq: 1730, dur: 0.24, type: "triangle", gain: 0.1 * v }); noise(t, { dur: 0.06, filter: "highpass", freq: 3000, gain: 0.2 * v }); },
    leaderHit: (t, v) => { tone(t, { freq: 95, to: 38, dur: 0.42, type: "sine", gain: 0.6 * v }); noise(t, { dur: 0.2, filter: "lowpass", freq: 900, gain: 0.35 * v }); },
    zap: (t, v) => { tone(t, { freq: 950, to: 180, dur: 0.18, type: "sawtooth", gain: 0.09 * v }); },
    fire: (t, v) => { for (let i = 0; i < 5; i++) noise(t + i * 0.04 + Math.random() * 0.03, { dur: 0.05, filter: "highpass", freq: 1500 + Math.random() * 2000, gain: 0.14 * v }); noise(t, { dur: 0.3, filter: "lowpass", freq: 500, gain: 0.12 * v, attack: 0.05 }); },
    heal: (t, v) => { tone(t, { freq: 520, to: 790, dur: 0.32, type: "sine", gain: 0.14 * v, attack: 0.04 }); },
    death: (t, v) => { tone(t, { freq: 420, to: 70, dur: 0.5, type: "triangle", gain: 0.24 * v }); },
    fallen: (t) => { tone(t, { freq: 110, to: 52, dur: 1.0, type: "sawtooth", gain: 0.12 }); tone(t, { freq: 165, to: 78, dur: 1.0, type: "sine", gain: 0.25 }); },
    fanfare: (t, v) => { [[0, 784], [0.09, 1047], [0.18, 1568]].forEach(([d, f]) => { tone(t + d, { freq: f, dur: 0.7, type: "triangle", gain: 0.12 * v }); tone(t + d, { freq: f * 2.76, dur: 0.3, type: "sine", gain: 0.03 * v }); }); }, // a puzzle solved, the guided match won
    heartbeat: (t, v) => { tone(t, { freq: 62, dur: 0.14, gain: 0.55 * v }); tone(t + 0.2, { freq: 55, dur: 0.16, gain: 0.45 * v }); },
    buzz: (t) => { tone(t, { freq: 140, dur: 0.16, type: "square", gain: 0.07 }); tone(t, { freq: 147, dur: 0.16, type: "square", gain: 0.05 }); },
    win: (t) => { [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.13, { freq: f, dur: i === 3 ? 0.8 : 0.3, type: "triangle", gain: 0.22 })); },
    // v0.190.2: the turn timer turns red: two quick bell strikes and a low tick under them.
    timerWarn: (t) => {
      [0, 0.22].forEach((d) => { tone(t + d, { freq: 988, dur: 0.5, type: "triangle", gain: 0.2 }); tone(t + d, { freq: 1976, dur: 0.3, type: "sine", gain: 0.07 }); });
      tone(t, { freq: 220, dur: 0.12, type: "square", gain: 0.05 });
    },
    lose: (t) => { [392, 311, 262].forEach((f, i) => tone(t + i * 0.22, { freq: f, dur: i === 2 ? 0.9 : 0.35, type: "triangle", gain: 0.18 })); }
  };

  // v0.184: Leader strikes in the battle close-ups. ls_<id>_start plays as the move begins (its
  // charge-up and travel); ls_<id>_hit plays on each blow, louder for a bigger one.
  const boom = (t, v, f = 85, dur = 0.6) => { tone(t, { freq: f, to: 30, dur, type: "sine", gain: 0.6 * v, attack: 0.003 }); noise(t, { dur: dur * 0.7, filter: "lowpass", freq: 520, to: 120, gain: 0.45 * v }); };
  const crack = (t, v) => { noise(t, { dur: 0.07, filter: "highpass", freq: 2200, gain: 0.55 * v, attack: 0.001 }); noise(t + 0.02, { dur: 0.9, filter: "lowpass", freq: 700, to: 90, gain: 0.45 * v, attack: 0.02 }); };
  const ring = (t, v, fs, dur = 0.7, g = 0.1) => fs.forEach((f) => tone(t, { freq: f, dur, type: "triangle", gain: g * v, attack: 0.002 }));
  const rise = (t, v, from, to, dur, g = 0.08) => { tone(t, { freq: from, to, dur, type: "sawtooth", gain: g * v, attack: dur * 0.8 }); noise(t, { dur, freq: from * 4, to: to * 6, q: 3, gain: 0.12 * v, attack: dur * 0.8 }); };
  const LEADER_SOUNDS = {
    // v0.185.4 "a sword slicing air": steel rings as he draws, then the blade cuts the air in a sharp rising swish
    // right before each blow (the swishes are in the hit sound).
    ls_humanum_darius_start: (t, v) => { rise(t, v, 300, 900, 0.18, 0.04); tone(t + 0.02, { freq: 2600, to: 3100, dur: 0.25, type: "triangle", gain: 0.035 * v, attack: 0.05 }); },
    ls_humanum_darius_hit: (t, v) => { noise(t - 0.12, { dur: 0.13, freq: 700, to: 7500, q: 4, gain: 0.4 * v, attack: 0.09 }); noise(t - 0.05, { dur: 0.08, filter: "highpass", freq: 6000, gain: 0.22 * v, attack: 0.04 }); ring(t, v, [1870, 2490, 3320], 0.6, 0.09); noise(t, { dur: 0.06, filter: "highpass", freq: 3000, gain: 0.4 * v }); boom(t, v * 0.9, 110, 0.45); tone(t + 0.05, { freq: 3730, dur: 1.4, type: "sine", gain: 0.03 * v, attack: 0.02 }); tone(t + 0.05, { freq: 3745, dur: 1.4, type: "sine", gain: 0.03 * v, attack: 0.02 }); },
    // v0.185.4 "holy chant then beam": a choir chants (two swelling chords, voices a little apart, with a bell),
    // then the light rises into the beam. The strike waits 0.76 s for the chant (lead in leader-strikes.js).
    ls_humanum_seraphine_start: (t, v) => { [[220, 277, 330, 440], [247, 294, 370, 494]].forEach((ch, j) => ch.forEach((f, i) => voice(t + j * 0.38 + i * 0.012, { freq: f, dur: 0.55, gain: (i ? 0.045 : 0.06) * v, attack: 0.18 }))); tone(t + 0.02, { freq: 1318, dur: 1.2, type: "sine", gain: 0.05 * v, attack: 0.003 }); voice(t + 0.7, { freq: 554, dur: 0.6, gain: 0.05 * v, attack: 0.15 }); rise(t + 0.82, v, 600, 2400, 0.32, 0.04); },
    ls_humanum_seraphine_hit: (t, v) => { ring(t, v, [523, 659, 784, 1047], 1.2, 0.08); boom(t, v * 0.8, 90, 0.5); noise(t, { dur: 0.8, filter: "highpass", freq: 4000, gain: 0.08 * v, attack: 0.05 }); },
    // v0.185.3 "more watery": a surge of rushing water as the trident flies; it lands in a wave crash, a big
    // splash and a spray, then drops patter and water runs off.
    ls_nereid_leader_start: (t, v) => { noise(t, { dur: 0.5, filter: "lowpass", freq: 300, to: 1600, gain: 0.38 * v, attack: 0.25 }); noise(t + 0.05, { dur: 0.35, freq: 700, to: 3000, q: 1.2, gain: 0.28 * v, attack: 0.2 }); for (let i = 0; i < 5; i++) tone(t + 0.05 + i * rand(0.04, 0.07), { freq: rand(220, 420), to: rand(600, 900), dur: 0.06, type: "sine", gain: 0.06 * v }); },
    ls_nereid_leader_hit: (t, v) => { boom(t, v, 70, 0.6); noise(t, { dur: 0.25, filter: "highpass", freq: 3500, gain: 0.35 * v, attack: 0.003 }); noise(t, { dur: 1.1, filter: "lowpass", freq: 2400, to: 250, gain: 0.55 * v, attack: 0.01 }); noise(t + 0.12, { dur: 0.9, freq: 900, to: 2600, q: 0.6, gain: 0.3 * v, attack: 0.08 }); noise(t + 0.35, { dur: 0.8, filter: "highpass", freq: 2500, to: 5000, gain: 0.14 * v, attack: 0.1 }); for (let i = 0; i < 18; i++) tone(t + 0.2 + i * rand(0.03, 0.08), { freq: rand(600, 1600), to: rand(1500, 2800), dur: 0.04, type: "sine", gain: 0.055 * v }); },
    // v0.185.2 "more water slicing sound": water gathers with a gurgle as the blade forms; each cut is a wet swish
    // through the air, a sharp hissing slice and a splash with droplets pattering down; the last cut is a big wave crash.
    ls_nereid_ondine_start: (t, v) => { noise(t, { dur: 0.4, freq: 400, to: 2400, q: 1.4, gain: 0.26 * v, attack: 0.2 }); for (let i = 0; i < 6; i++) tone(t + 0.05 + i * rand(0.03, 0.06), { freq: rand(250, 500), to: rand(700, 1100), dur: 0.05, type: "sine", gain: 0.07 * v }); noise(t + 0.22, { dur: 0.2, freq: 900, to: 5200, q: 3, gain: 0.22 * v, attack: 0.08 }); },
    ls_nereid_ondine_hit: (t, v) => {
      const big = v > 1.1;
      noise(t - 0.09, { dur: 0.11, freq: 1200, to: 6500, q: 3.5, gain: 0.3 * v, attack: 0.05 }); // the swish of the blade
      noise(t, { dur: 0.14, filter: "highpass", freq: 5200, gain: 0.45 * v, attack: 0.002 }); // the slice
      noise(t, { dur: 0.2, freq: 4200, to: 900, q: 2.5, gain: 0.38 * v, attack: 0.004 });
      noise(t + 0.02, { dur: big ? 0.9 : 0.45, filter: "lowpass", freq: big ? 2200 : 1600, to: 300, gain: (big ? 0.5 : 0.32) * v, attack: 0.01 }); // the splash
      tone(t, { freq: 140, to: 60, dur: 0.2, gain: 0.3 * v });
      for (let i = 0; i < (big ? 14 : 6); i++) tone(t + 0.08 + i * rand(0.03, 0.07), { freq: rand(600, 1500), to: rand(1500, 2600), dur: 0.04, type: "sine", gain: 0.06 * v }); // droplets
    },
    // v0.185.1: Nyx'a: the bow creaks as she draws, the string snaps; a heavy thunk as the arrow sinks in; then poison hisses and boils.
    ls_elphin_nyxa_start: (t, v) => { noise(t, { dur: 0.18, freq: 900, to: 500, q: 9, gain: 0.12 * v, attack: 0.12 }); tone(t + 0.19, { freq: 220, to: 110, dur: 0.18, type: "triangle", gain: 0.35 * v, attack: 0.002 }); noise(t + 0.19, { dur: 0.16, freq: 5200, to: 1500, q: 5, gain: 0.22 * v, attack: 0.004 }); },
    ls_elphin_nyxa_hit: (t, v) => { tone(t, { freq: 140, to: 42, dur: 0.2, gain: 0.6 * v }); noise(t, { dur: 0.12, filter: "lowpass", freq: 1600, to: 250, gain: 0.55 * v }); tone(t + 0.02, { freq: 480, to: 300, dur: 0.18, type: "triangle", gain: 0.12 * v }); },
    ls_elphin_nyxa_poison: (t, v) => { noise(t, { dur: 0.6, freq: 2600, to: 900, q: 2, gain: 0.14 * v, attack: 0.04 }); for (let i = 0; i < 8; i++) tone(t + 0.05 + i * rand(0.04, 0.09), { freq: rand(300, 800), to: rand(800, 1400), dur: 0.06, type: "sine", gain: 0.07 * v }); },
    // v0.185.4 "root crawl then the current sound": the roots crawl first: a deep rumble of earth, creaking wood
    // groaning as it bends, and dirt crackling as it tears along. The hits (the burst of vines) are unchanged.
    ls_elphin_oakheart_start: (t, v) => { noise(t, { dur: 0.75, filter: "lowpass", freq: 140, to: 380, gain: 0.5 * v, attack: 0.25 }); for (let i = 0; i < 4; i++) { const f = rand(90, 160); tone(t + 0.04 + i * 0.15, { freq: f, to: f * rand(0.6, 0.8), dur: 0.2, type: "sawtooth", gain: 0.06 * v, attack: 0.05 }); noise(t + 0.04 + i * 0.15, { dur: 0.18, freq: rand(500, 900), q: 8, gain: 0.08 * v, attack: 0.06 }); } for (let i = 0; i < 26; i++) noise(t + 0.05 + i * rand(0.018, 0.03), { dur: 0.025, filter: "bandpass", freq: rand(1200, 3500), q: 2, gain: rand(0.04, 0.1) * v, attack: 0.002 }); },
    ls_elphin_oakheart_hit: (t, v) => { if (v < 0.6) { noise(t, { dur: 0.25, filter: "lowpass", freq: 300, gain: 0.3 * v }); return; } boom(t, v, 65, 0.8); crackles(t, v, 14, 0.3, 0.3); noise(t, { dur: 0.3, freq: 1500, to: 400, q: 1, gain: 0.3 * v }); },
    ls_sylph_zephyra_start: (t, v) => { noise(t, { dur: 1.1, freq: 500, to: 1400, q: 3, gain: 0.18 * v, attack: 0.3 }); noise(t + 0.1, { dur: 1.0, freq: 900, to: 600, q: 5, gain: 0.1 * v, attack: 0.2 }); for (let i = 0; i < 14; i++) noise(t + 0.2 + i * 0.05, { dur: 0.06, freq: rand(2500, 6000), to: 900, q: 2, gain: 0.16 * v, attack: 0.005 }); },
    ls_sylph_zephyra_hit: (t, v) => { noise(t, { dur: 0.2, freq: 6000, to: 700, q: 2, gain: 0.35 * v, attack: 0.003 }); if (v > 1) { boom(t, v * 0.7, 100, 0.4); ring(t, v, [2100, 2800], 0.4, 0.05); } },
    ls_sylph_voltaris_start: (t, v) => { crackles(t, v, 30, 0.32, 0.18); rise(t, v, 120, 520, 0.3, 0.06); noise(t, { dur: 0.35, filter: "lowpass", freq: 100, to: 300, gain: 0.3 * v, attack: 0.25 }); },
    ls_sylph_voltaris_hit: (t, v) => { crack(t, v); crackles(t, v, 10, 0.15, 0.25); if (v > 1) boom(t + 0.03, v * 0.8, 60, 1.0); },
    ls_daemon_malgrith_start: (t, v) => { noise(t, { dur: 0.7, filter: "lowpass", freq: 250, to: 1200, gain: 0.45 * v, attack: 0.5 }); crackles(t, v, 18, 0.6, 0.16); },
    ls_daemon_malgrith_hit: (t, v) => { if (v < 0.8) return; boom(t, v, 70, 1.1); noise(t, { dur: 1.2, filter: "lowpass", freq: 1800, to: 200, gain: 0.5 * v, attack: 0.005 }); crackles(t + 0.1, v, 24, 0.9, 0.18); },
    // v0.185.5 "a flaming fist, then it explodes in pyres": fire roars up round his fist and it whooshes in; a
    // heavy punch lands; the brand sizzles and crackles, hissing louder as it builds; then the old eruption (boom).
    ls_daemon_karzul_start: (t, v) => { noise(t, { dur: 0.35, filter: "lowpass", freq: 200, to: 900, gain: 0.4 * v, attack: 0.2 }); noise(t + 0.15, { dur: 0.16, freq: 600, to: 2500, q: 1.5, gain: 0.3 * v, attack: 0.12 }); crackles(t, v, 8, 0.3, 0.1); },
    ls_daemon_karzul_hit: (t, v) => { tone(t, { freq: 110, to: 38, dur: 0.3, gain: 0.7 * v, attack: 0.002 }); noise(t, { dur: 0.15, filter: "lowpass", freq: 1500, to: 200, gain: 0.55 * v, attack: 0.002 }); noise(t + 0.05, { dur: 0.62, filter: "bandpass", freq: 900, to: 2600, q: 0.8, gain: 0.16 * v, attack: 0.5 }); crackles(t + 0.08, v, 20, 0.56, 0.12); },
    ls_daemon_karzul_boom: (t, v) => { boom(t, v, v < 1 ? 70 : 55, v < 1 ? 0.5 : 1.2); noise(t, { dur: 1.0, filter: "lowpass", freq: 900, to: 150, gain: 0.45 * v }); if (v >= 1) { noise(t + 0.1, { dur: 1.0, filter: "highpass", freq: 3000, to: 6000, gain: 0.12 * v, attack: 0.2 }); crackles(t, v, 20, 0.8, 0.2); } },
    // v0.185.1 "snakes should hiss more": each hydra head hisses as it rears (three heads, each a little
    // apart in pitch), a sharp hiss right before every bite, and a long angry hiss to finish.
    ls_dune_sehkara_start: (t, v) => { hiss(t, v * 1.1, 0.75, 5200); hiss(t + 0.1, v, 0.6, 3900); hiss(t + 0.2, v * 0.9, 0.5, 6400); },
    ls_dune_sehkara_hit: (t, v) => { hiss(t - 0.13, v * 0.9, 0.16, 4800, 0.03); tone(t, { freq: 900, to: 300, dur: 0.06, type: "square", gain: 0.12 * v }); noise(t, { dur: 0.05, filter: "highpass", freq: 2000, gain: 0.5 * v, attack: 0.001 }); tone(t, { freq: 140, to: 50, dur: 0.25, gain: 0.5 * v }); hiss(t + 0.05, v * (v > 1.2 ? 1.2 : 0.6), v > 1.2 ? 0.9 : 0.35, 4400); },
    // v0.185.1: Yusef: sand pours with a dry rushing hiss and grains pattering; the hit is a heavy sand splash (a whump, a gritty spray, then grains raining down) under the sun-disc chord.
    ls_dune_yusef_start: (t, v) => { noise(t, { dur: 0.75, filter: "bandpass", freq: 1800, to: 3200, q: 0.8, gain: 0.2 * v, attack: 0.3 }); for (let i = 0; i < 18; i++) noise(t + 0.1 + i * rand(0.025, 0.04), { dur: 0.02, filter: "highpass", freq: rand(3000, 6000), gain: 0.07 * v, attack: 0.002 }); [330, 440, 554].forEach((f, i) => tone(t + 0.15 + i * 0.1, { freq: f, to: f * 1.5, dur: 0.5, type: "sine", gain: 0.05 * v, attack: 0.25 })); },
    ls_dune_yusef_hit: (t, v) => { boom(t, v, 70, 0.8); noise(t, { dur: 0.5, filter: "lowpass", freq: 1400, to: 300, gain: 0.45 * v, attack: 0.005 }); noise(t + 0.02, { dur: 0.7, filter: "bandpass", freq: 2600, to: 1200, q: 0.7, gain: 0.25 * v, attack: 0.01 }); for (let i = 0; i < 30; i++) noise(t + 0.2 + i * rand(0.02, 0.05), { dur: 0.02, filter: "highpass", freq: rand(2500, 6000), gain: rand(0.03, 0.08) * v, attack: 0.002 }); ring(t, v, [392, 523, 659, 784], 1.2, 0.05); },
    // v0.208.0 Motsognir: the hammer whistles down, then an anvil blow: a low thud, bright iron ringing on, and hot metal spitting.
    ls_dwarf_motsognir_start: (t, v) => { rise(t, v, 90, 240, 0.4, 0.06); noise(t + 0.2, { dur: 0.24, freq: 500, to: 1800, q: 1.4, gain: 0.3 * v, attack: 0.2 }); crackles(t, v, 8, 0.35, 0.1); },
    ls_dwarf_motsognir_hit: (t, v) => { boom(t, v, 60, 0.9); ring(t, v, [523, 1180, 1960, 2870], 1.3, 0.08); noise(t, { dur: 0.05, filter: "highpass", freq: 3000, gain: 0.5 * v, attack: 0.001 }); crackles(t + 0.05, v, 22, 0.8, 0.16); noise(t + 0.1, { dur: 0.9, filter: "highpass", freq: 5000, gain: 0.07 * v, attack: 0.05 }); },
    // v0.216 Magda, Stonecaller: her staff strikes the ground and the crack runs away from her, snapping and grinding; two
    // spires punch through, then the great one tears up with a deep groan of rock, a boom, and rubble raining down.
    // v0.217 Shift: a Mountain dragged over bedrock, then set down.
    grind: (t, v) => { noise(t, { dur: 0.95, filter: "lowpass", freq: 170, to: 340, gain: 0.6 * v, attack: 0.12 }); for (let i = 0; i < 15; i++) noise(t + 0.05 + i * 0.056 + rand(0, 0.02), { dur: rand(0.03, 0.07), freq: rand(420, 1100), gain: rand(0.05, 0.13) * v, attack: 0.002 }); boom(t + 0.88, v * 0.5, 80, 0.3); },
    ls_dwarf_magda_start: (t, v) => { boom(t, v * 0.55, 75, 0.35); noise(t + 0.04, { dur: 0.55, filter: "lowpass", freq: 130, to: 520, gain: 0.6 * v, attack: 0.3 }); for (let i = 0; i < 11; i++) noise(t + 0.05 + i * 0.026 + rand(0, 0.012), { dur: rand(0.02, 0.05), freq: rand(700, 1300) + i * 90, q: 2.5, gain: (0.12 + i * 0.014) * v, attack: 0.001 }); tone(t + 0.05, { freq: 58, to: 92, dur: 0.5, type: "sawtooth", gain: 0.05 * v, attack: 0.3 }); },
    ls_dwarf_magda_hit: (t, v) => { noise(t, { dur: 0.05, filter: "highpass", freq: 1700, gain: 0.42 * v, attack: 0.001 }); tone(t, { freq: 120, to: 42, dur: 0.22, gain: 0.55 * v, attack: 0.002 }); noise(t, { dur: 0.2, filter: "lowpass", freq: 1300, to: 180, gain: 0.55 * v, attack: 0.002 }); if (v < 0.8) return; boom(t, v, 46, 1.3); tone(t - 0.04, { freq: 70, to: 118, dur: 0.4, type: "sawtooth", gain: 0.07 * v, attack: 0.12 }); noise(t, { dur: 1.4, filter: "lowpass", freq: 420, to: 80, gain: 0.55 * v, attack: 0.02 }); ring(t + 0.06, v, [392, 587, 1046], 1.1, 0.035); for (let i = 0; i < 16; i++) noise(t + 0.15 + i * rand(0.04, 0.08), { dur: rand(0.03, 0.06), freq: rand(300, 1300), q: 4, gain: 0.16 * v * (1 - i / 22), attack: 0.002 }); },
    // Skidbladnir: a horn over the water, timbers creaking, then the ram and a wash of gold spray.
    ls_dwarf_skidbladnir_start: (t, v) => { [98, 147, 196].forEach((f, i) => tone(t + i * 0.01, { freq: f, to: f * 1.02, dur: 0.6, type: "sawtooth", gain: 0.07 * v, attack: 0.14 })); noise(t + 0.15, { dur: 0.45, filter: "lowpass", freq: 300, to: 1500, gain: 0.35 * v, attack: 0.3 }); tone(t + 0.3, { freq: 240, to: 170, dur: 0.18, type: "triangle", gain: 0.1 * v, attack: 0.05 }); },
    ls_dwarf_skidbladnir_hit: (t, v) => { boom(t, v, 58, 0.9); noise(t, { dur: 0.2, filter: "lowpass", freq: 1300, to: 260, gain: 0.55 * v, attack: 0.002 }); noise(t + 0.04, { dur: 1.1, filter: "lowpass", freq: 2600, to: 300, gain: 0.35 * v, attack: 0.02 }); ring(t + 0.02, v, [392, 587, 784, 1175], 1.4, 0.06); },
  };
  // v0.186.5 the Harvest Mother's Masks. mask_on: as she lifts a Mask, a low drone swells under a dissonant
  // choir, a breath is drawn in, and it lands with a deep boom and a dark bell. Then each Mask's own sound.
  const MASK_SOUNDS = {
    mask_on: (t, v) => {
      tone(t, { freq: 55, dur: 1.3, type: "sawtooth", gain: 0.05 * v, attack: 0.9 });
      tone(t, { freq: 58, dur: 1.3, type: "sawtooth", gain: 0.04 * v, attack: 0.9 });
      [[196, 233], [208, 247, 311]].forEach((ch, j) => ch.forEach((f, i) => voice(t + 0.15 + j * 0.35 + i * 0.015, { freq: f, dur: 0.75, gain: 0.04 * v, attack: 0.35 })));
      noise(t + 0.3, { dur: 0.7, freq: 600, to: 2200, q: 1.5, gain: 0.12 * v, attack: 0.6 });
      boom(t + 1.1, v, 60, 0.9);
      ring(t + 1.1, v, [147, 175, 208], 1.6, 0.07);
    },
    mask_Daemons: (t, v) => { noise(t, { dur: 0.9, filter: "lowpass", freq: 300, to: 1400, gain: 0.4 * v, attack: 0.15 }); crackles(t, v, 26, 0.9, 0.18); boom(t + 0.1, v * 0.7, 80, 0.5); },
    mask_Nereids: (t, v) => { noise(t, { dur: 1.0, filter: "lowpass", freq: 2400, to: 250, gain: 0.5 * v, attack: 0.08 }); noise(t, { dur: 0.3, filter: "highpass", freq: 3500, gain: 0.25 * v, attack: 0.01 }); for (let i = 0; i < 10; i++) tone(t + 0.15 + i * rand(0.04, 0.08), { freq: rand(600, 1400), to: rand(1500, 2500), dur: 0.04, type: "sine", gain: 0.05 * v }); },
    mask_Elphin: (t, v) => { noise(t, { dur: 0.6, filter: "highpass", freq: 3000, gain: 0.14 * v, attack: 0.1 }); [523, 659, 784, 1047].forEach((f, i) => tone(t + 0.1 + i * 0.09, { freq: f, dur: 0.6, type: "sine", gain: 0.08 * v, attack: 0.03 })); tone(t + 0.1, { freq: 520, to: 790, dur: 0.5, type: "sine", gain: 0.12 * v, attack: 0.05 }); },
    mask_Humanum: (t, v) => { for (let i = 0; i < 3; i++) { tone(t + i * 0.12, { freq: 1150, dur: 0.3, type: "triangle", gain: 0.14 * v }); tone(t + i * 0.12, { freq: 1730, dur: 0.24, type: "triangle", gain: 0.09 * v }); noise(t + i * 0.12, { dur: 0.05, filter: "highpass", freq: 3000, gain: 0.25 * v }); } [262, 330, 392].forEach((f) => tone(t + 0.4, { freq: f, dur: 0.7, type: "sawtooth", gain: 0.04 * v, attack: 0.05 })); },
    mask_Sylphs: (t, v) => { noise(t, { dur: 1.3, freq: 500, to: 1800, q: 3, gain: 0.3 * v, attack: 0.35 }); noise(t + 0.2, { dur: 1.1, freq: 1200, to: 700, q: 6, gain: 0.14 * v, attack: 0.3 }); for (let i = 0; i < 3; i++) noise(t + 0.5 + i * 0.18, { dur: 0.16, freq: 5500, to: 800, q: 2, gain: 0.22 * v, attack: 0.01 }); },
    mask_Duneborn: (t, v) => { noise(t, { dur: 1.0, filter: "bandpass", freq: 1800, to: 3200, q: 0.8, gain: 0.22 * v, attack: 0.3 }); for (let i = 0; i < 16; i++) noise(t + 0.1 + i * rand(0.025, 0.05), { dur: 0.02, filter: "highpass", freq: rand(3000, 7000), gain: 0.08 * v }); hiss(t + 0.3, v * 0.6, 0.5, 4200); }
  };
  // v0.186.8 her defeat: the Mask cracks (three snaps), a shard breaks away, then the victory fanfare.
  Object.assign(MASK_SOUNDS, {
    mask_groan: (t, v) => { tone(t, { freq: 62, to: 44, dur: 2.2, type: "sawtooth", gain: 0.05 * v, attack: 0.6 }); voice(t + 0.2, { freq: 147, dur: 1.8, gain: 0.05 * v, attack: 0.5 }); voice(t + 0.25, { freq: 139, dur: 1.8, gain: 0.04 * v, attack: 0.5 }); },
    mask_crack: (t, v) => {
      noise(t, { dur: 0.05, filter: "highpass", freq: 2500, gain: 0.55 * v, attack: 0.001 });
      noise(t + 0.01, { dur: 0.12, freq: 900, q: 2, gain: 0.3 * v, attack: 0.002 });
      tone(t, { freq: 180, to: 70, dur: 0.18, type: "triangle", gain: 0.3 * v, attack: 0.002 });
      crackles(t + 0.02, v, 12, 0.35, 0.22);
    },
    mask_shatter: (t, v) => {
      noise(t, { dur: 0.09, filter: "highpass", freq: 1800, gain: 0.7 * v, attack: 0.001 });
      boom(t, v, 55, 1.1);
      crackles(t + 0.03, v, 30, 0.6, 0.26);
      for (let i = 0; i < 7; i++) { const f = rand(2200, 4200); tone(t + 0.35 + i * rand(0.05, 0.11), { freq: f, dur: 0.25, type: "sine", gain: 0.05 * v }); }
      noise(t + 0.15, { dur: 1.4, freq: 3000, to: 6000, q: 0.7, gain: 0.08 * v, attack: 0.3 });
    },
    hr_victory: (t, v) => {
      // a rising call, then the full chord held with bells over it
      [392, 523.3, 659.3].forEach((f, i) => { tone(t + i * 0.16, { freq: f, dur: 0.22, type: "sawtooth", gain: 0.06 * v, attack: 0.01 }); tone(t + i * 0.16, { freq: f, dur: 0.22, type: "triangle", gain: 0.14 * v, attack: 0.01 }); });
      [261.6, 329.6, 392, 523.3, 784].forEach((f) => { tone(t + 0.5, { freq: f, dur: 2.2, type: "sawtooth", gain: 0.035 * v, attack: 0.05 }); tone(t + 0.5, { freq: f, dur: 2.4, type: "triangle", gain: 0.09 * v, attack: 0.04 }); });
      [261.6, 329.6, 392].forEach((f) => voice(t + 0.5, { freq: f, dur: 2.4, gain: 0.05 * v, attack: 0.3 }));
      boom(t + 0.5, v * 0.8, 65, 0.9);
      ring(t + 0.55, v, [1047, 1319, 1568, 2093], 2.0, 0.06);
    },
    hr_ach: (t, v) => { tone(t, { freq: 1319, dur: 0.35, type: "sine", gain: 0.12 * v }); tone(t + 0.09, { freq: 1976, dur: 0.6, type: "sine", gain: 0.1 * v }); tone(t, { freq: 659, dur: 0.4, type: "triangle", gain: 0.08 * v }); },
    hr_tick: (t, v) => tone(t, { freq: 1800, dur: 0.03, type: "square", gain: 0.03 * v })
  });
  Object.assign(SOUNDS, SPELL_SOUNDS, LEADER_SOUNDS, MASK_SOUNDS);

  // Play now, or `delay` seconds from now. Sounds from one batch are spread
  // out so a bot turn doesn't play as one blare; a long backlog is dropped.
  const history = [];  // the last sounds asked for, for checking by hand
  function play(name, delay = 0, volume = 1) {
    if (window.CORN_TRIAL_RUN) return; // v0.153: the planning bot's trial runs are silent
    history.push({ name, delay: +delay.toFixed(2) });
    if (history.length > 40) history.shift();
    if (settings.muted || !SOUNDS[name]) return;
    const ac = audio();
    if (!ac || ac.state !== "running") return;
    if (delay > MAX_BACKLOG_S) return;
    try { SOUNDS[name](ac.currentTime + 0.01 + delay, volume); } catch (error) { /* ignore a bad node */ }
  }

  // ---------------------------------------------------------------- motion
  const known = new Map();  // unit id -> { pos, name, owner, alive, token }
  const paths = new Map();  // unit id -> [{ from, to, start, dur }] (ms, performance.now)
  let firstFrame = true;
  let lastLogLength = 0;

  // v0.151: the game log is capped (it drops its oldest line once full), so its length
  // stops growing late in a match. Find the new lines by matching the old log's tail
  // against the new log's start, so sounds and effects keep playing all game.
  let lastLog = null;
  function newLogLines(log) {
    const prev = lastLog;
    lastLog = log.slice();
    if (!prev) return null;
    if (log.length >= prev.length && prev.every((l, i) => log[i] === l)) return log.slice(prev.length);
    for (let s = 1; s < prev.length; s++) {
      const n = prev.length - s;
      if (n > log.length) continue;
      let same = true;
      for (let i = 0; i < n; i++) if (prev[s + i] !== log[i]) { same = false; break; }
      if (same) return log.slice(n);
    }
    return null; // a new match or a resync: take things as they are
  }

  const keyOf = (p) => `${p.q},${p.r}`;
  const px = (p) => axialToPixel(p);

  function viewTurn() {
    try { return window.CornOnline?.turnView?.() || { viewer: state.activePlayer, personal: false }; } catch (error) { return { viewer: state?.activePlayer, personal: false }; }
  }

  function addSegment(id, from, to, dur) {
    const list = paths.get(id) || [];
    const now = performance.now();
    const lastEnd = list.length ? list[list.length - 1].start + list[list.length - 1].dur : now;
    const start = Math.max(now, lastEnd);
    list.push({ from, to, start, dur });
    paths.set(id, list);
    return (start - now) / 1000;
  }

  // Re-apply each unit's remaining path to its freshly drawn token.
  function animateTokens(board) {
    const now = performance.now();
    for (const [id, list] of paths) {
      const live = list.filter((s) => s.start + s.dur > now);
      if (!live.length) { paths.delete(id); continue; }
      paths.set(id, live);
      const token = board.querySelector(`g.unit-token[data-v067-unit-id="${CSS.escape(id)}"]`);
      if (!token) continue;
      const end = px(live[live.length - 1].to);
      const begin = Math.min(now, live[0].start);
      const total = live[live.length - 1].start + live[live.length - 1].dur - begin;
      const frames = [];
      const at = (p, time) => {
        const c = px(p);
        frames.push({ transform: `translate(${(c.x - end.x).toFixed(1)}px, ${(c.y - end.y).toFixed(1)}px)`, offset: Math.min(1, Math.max(0, (time - begin) / total)) });
      };
      at(live[0].from, begin);
      for (const s of live) { at(s.from, s.start); at(s.to, s.start + s.dur); }
      // Keyframe offsets must not go backwards.
      for (let i = 1; i < frames.length; i++) frames[i].offset = Math.max(frames[i].offset, frames[i - 1].offset);
      const wrap = wrapToken(token);
      const anim = wrap.animate(frames, { duration: total, easing: "linear", fill: "both" });
      anim.currentTime = now - begin;
      anim.onfinish = () => anim.cancel();
    }
  }

  function wrapToken(token) {
    if (token.parentNode?.classList?.contains("sm-wrap")) return token.parentNode;
    const wrap = document.createElementNS("http://www.w3.org/2000/svg", "g");
    wrap.setAttribute("class", "sm-wrap");
    token.replaceWith(wrap);
    wrap.appendChild(token);
    return wrap;
  }

  function dropIn(board, id) {
    const token = board.querySelector(`g.unit-token[data-v067-unit-id="${CSS.escape(id)}"]`);
    if (!token) return;
    const wrap = wrapToken(token);
    wrap.style.transformBox = "fill-box";
    wrap.style.transformOrigin = "center";
    wrap.animate([
      { transform: "translateY(-26px) scale(1.25)", opacity: 0 },
      { transform: "translateY(0) scale(0.94)", opacity: 1, offset: 0.7 },
      { transform: "translateY(0) scale(1)", opacity: 1 }
    ], { duration: 320, easing: "ease-out" });
  }

  function fadeOut(board, record) {
    const host = board.querySelector("g.unit-token")?.closest("g:not(.unit-token):not(.sm-wrap)") || board.querySelector("#boardOrientationGroupV053") || board;
    if (!record.token) return;
    const ghost = record.token.cloneNode(true);
    ghost.style.pointerEvents = "none";
    ghost.style.transformBox = "fill-box";
    ghost.style.transformOrigin = "center";
    host.appendChild(ghost);
    const anim = ghost.animate([
      { opacity: 1, transform: "scale(1)", filter: "none" },
      { opacity: 0, transform: "scale(0.55)", filter: "grayscale(1) brightness(0.6)" }
    ], { duration: 520, easing: "ease-in" });
    anim.onfinish = () => ghost.remove();
  }

  // ---------------------------------------------------------------- events
  function lineSounds(lines) {
    const { viewer, personal } = viewTurn();
    const loud = (seat) => (!personal || !seat || seat === viewer ? 1 : 0.7);
    const leaders = {};
    for (const u of state.units || []) if (u.type === "Leader") leaders[u.name] = u;
    let t = 0;
    const step = (name, gap = 0.12, volume = 1) => { play(name, t, volume); t += gap; };
    const moves = [];

    for (const raw of lines) {
      const line = String(raw || "");
      let m;
      if ((m = /^(P[1-6]) starts turn\./.exec(line))) {
        step(personal && m[1] !== viewer ? "turnOther" : "turnMine", 0.35);
      } else if ((m = /^(P[1-6]) draws /.exec(line))) {
        step("draw", 0.08, loud(m[1]) * 0.8);
      } else if ((m = /^(P[1-6]) gains \+\d+ Mana from /.exec(line))) {
        step("mana", 0.12, loud(m[1]));
      } else if ((m = /^(P[1-6]) plays .+ for \d+ Mana\./.exec(line))) {
        step("mana", 0.06, loud(m[1]) * 0.7); step("thud", 0.18, loud(m[1]));
      } else if ((m = /^(P[1-6]) casts (.+?)(?: from .+?)? for \d+ Mana\./.exec(line))) {
        let spellSound = "whoosh";
        try { spellSound = window.CornSpellFx?.soundFor?.(m[2]) || "whoosh"; } catch { /* default */ }
        step("mana", 0.06, loud(m[1]) * 0.7); step(spellSound, spellSound === "whoosh" ? 0.25 : 0.45, loud(m[1]));
      } else if ((m = /^(P[1-6]) equips .+ for \d+ Mana\./.exec(line))) {
        step("mana", 0.06, loud(m[1]) * 0.7); step("clink", 0.18, loud(m[1]));
      } else if ((m = /^(.+?) moves from \((-?\d+),(-?\d+)\) to \((-?\d+),(-?\d+)\), spending (\d+) AP\./.exec(line))) {
        moves.push({ name: m[1], from: { q: +m[2], r: +m[3] }, to: { q: +m[4], r: +m[5] }, ap: Math.max(1, +m[6]) });
      } else if (/ attacks /.test(line)) {
        step("swing", 0.12);
      } else if (/(Shield|Armour) reduces/.test(line)) {
        step("clank", 0.1);
      } else if ((m = /^(.+?) takes (\d+) (.+?) damage \((-?\d+)\/(\d+)\)\./.exec(line))) {
        const leader = leaders[m[1]];
        const kind = m[3];
        if (/flame/i.test(kind)) step("fire", 0.15);
        else if (leader) step("leaderHit", 0.2);
        else if (/combat/.test(kind)) step("hit", 0.14, kind.includes("retaliation") ? 0.7 : 1);
        else step("zap", 0.14);
        if (leader && +m[4] > 0 && +m[4] <= +m[5] / 3) step("heartbeat", 0.45);
      } else if (/ shifts a (Mountain|Stone Spire) from /.test(line)) {
        step("grind", 0.3);
      } else if (/ heals \d+/.test(line)) {
        step("heal", 0.16);
      } else if (/aflame|sets .* tiles aflame/.test(line)) {
        step("fire", 0.15);
      } else if (/floods |Flood/.test(line) && !/put out/.test(line)) {
        step("splash", 0.15);
      } else if (/ dies\./.test(line)) {
        step("death", 0.22);
      } else if (/Leader has fallen/.test(line)) {
        step("fallen", 0.6);
      } else if ((m = /^(P[1-6]) is the last Leader standing|^(P[1-6]) wins/.exec(line))) {
        const winner = m[1] || m[2];
        step(personal && winner !== viewer ? "lose" : "win", 0.5);
      }
    }
    return moves;
  }

  function terrainSound(pos) {
    try {
      const cls = terrainClass(terrainAt(pos));
      if (/water|flood/.test(cls)) return "splash";
      if (/forest/.test(cls)) return "rustle";
    } catch (error) { /* no terrain */ }
    return null;
  }

  function update() {
    const board = document.getElementById("boardSvg");
    if (!board || !state?.units) return;
    const log = state.log || [];
    // A new match (log restarted) or the first frame: take things as they are.
    const fresh = newLogLines(log);
    const reset = firstFrame || fresh === null;
    const lines = reset ? [] : fresh;
    lastLogLength = log.length;
    if (reset) { known.clear(); paths.clear(); }

    const moves = lines.length ? lineSounds(lines) : [];
    const byName = {};
    for (const mv of moves) (byName[mv.name] ||= []).push(mv);

    const seen = new Set();
    for (const unit of state.units) {
      const before = known.get(unit.id);
      seen.add(unit.id);
      if (!unit.alive) {
        if (before?.alive && settings.motion && !reset) fadeOut(board, before);
        known.set(unit.id, { ...before, alive: false });
        continue;
      }
      if (!before?.alive && !reset && !firstFrame) {
        if (settings.motion) dropIn(board, unit.id);
      } else if (before && keyOf(before.pos) !== keyOf(unit.pos)) {
        // The logged steps for this unit, if they lead to where it is now.
        const steps = byName[unit.name] || [];
        const chain = steps.length && keyOf(steps[0].from) === keyOf(before.pos) && keyOf(steps[steps.length - 1].to) === keyOf(unit.pos) ? steps : null;
        if (chain) {
          delete byName[unit.name];
          for (const mv of chain) {
            const dur = STEP_MS * mv.ap * (Number(settings.speed) || 1); // v0.165: Settings → animation speed
            const delay = settings.motion ? addSegment(unit.id, mv.from, mv.to, dur) : 0;
            for (let i = 0; i < mv.ap; i++) play("click", delay + (i * dur) / mv.ap / 1000);
            const land = terrainSound(mv.to);
            play(land || "settle", delay + dur / 1000 - 0.03, land ? 0.8 : 1);
          }
        } else if (settings.motion) {
          // Pushed, pulled or otherwise moved without a step: slide straight there.
          addSegment(unit.id, before.pos, unit.pos, window.CornDwarfLeaders?.slideMs?.(before.pos, unit.pos) || 260); // v0.217: riding a shifted Mountain takes as long as the Mountain
        }
      }
      known.set(unit.id, { pos: { ...unit.pos }, name: unit.name, owner: unit.owner, alive: true, token: before?.token || null });
    }
    // Units taken off the board (an eliminated player's army) fade out too.
    for (const [id, record] of known) {
      if (!seen.has(id) && record.alive) {
        if (settings.motion && !reset) fadeOut(board, record);
        record.alive = false;
      }
    }
    if (settings.motion) animateTokens(board);
    // Remember each token as drawn, to fade it out if the unit dies.
    board.querySelectorAll("g.unit-token[data-v067-unit-id]").forEach((token) => {
      const record = known.get(token.dataset.v067UnitId);
      if (record) record.token = token;
    });
    firstFrame = false;
  }

  // ---------------------------------------------------------------- controls
  function installControls() {
    if (document.getElementById("smControls")) return;
    const style = document.createElement("style");
    style.textContent = `
      #smControls { position: fixed; left: 12px; bottom: 12px; z-index: 140; font: 600 12px system-ui, sans-serif; color: #f4e6c4; }
      /* Normally it sits at the start of the board's Overlay bar, above the hand. */
      #smControls.sm-docked { position: relative; left: auto; bottom: auto; display: inline-block; margin-right: 8px; vertical-align: middle; }
      #smControls.sm-docked > button { width: 26px !important; height: 26px !important; min-height: 0 !important; }
      #smControls.sm-docked > button svg { width: 15px; height: 15px; }
      #smControls > button { width: 38px; height: 38px; border-radius: 50%; padding: 0; display: grid; place-items: center; cursor: pointer;
        background: linear-gradient(180deg, #3c2d14, #1d150a) !important; border: 1px solid rgba(233, 200, 115, .7); box-shadow: 0 4px 12px rgba(0,0,0,.55); }
      #smControls > button svg { width: 20px; height: 20px; fill: none; stroke: #f2d488; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
      .sm-panel { position: fixed; z-index: 150; width: 210px; font: 600 12px system-ui, sans-serif; color: #f4e6c4; padding: 12px; border-radius: 12px; display: grid; gap: 10px;
        background: rgba(20, 15, 9, .97); border: 1px solid rgba(233, 200, 115, .55); box-shadow: 0 10px 28px rgba(0,0,0,.6); }
      .sm-panel[hidden] { display: none; }
      .sm-panel label { display: flex; align-items: center; gap: 8px; }
      .sm-panel input[type=range] { flex: 1; accent-color: #d9a93e; }
      .sm-panel input[type=checkbox] { accent-color: #d9a93e; }
      .sm-panel .sm-title { font: 700 13px Georgia, serif; color: #ffe39a; }
      .sm-panel .sm-more { all: unset; cursor: pointer; font-size: 12px; color: #ffe39a; text-decoration: underline; }
    `;
    document.head.appendChild(style);
    const box = document.createElement("div");
    box.id = "smControls";
    box.innerHTML = `
      <button type="button" aria-label="Sound and motion settings" aria-expanded="false" aria-controls="smPanel"></button>`;
    // The panel lives outside the Overlay bar: that bar sits in the hand
    // panel's fold-away header, which swallows clicks on checkboxes.
    const panel = document.createElement("div");
    panel.id = "smPanel";
    panel.className = "sm-panel";
    panel.hidden = true;
    panel.innerHTML = `
        <div class="sm-title">Sound and motion</div>
        <label><input type="checkbox" data-sm="sound"> Sound</label>
        <label>Volume <input type="range" min="0" max="1" step="0.05" data-sm="volume"></label>
        <label><input type="checkbox" data-sm="motion"> Movement animation</label>
        <button type="button" class="sm-more" data-sm="more">All settings and keyword glossary</button>`;
    document.body.appendChild(panel);
    dock(box);
    setInterval(() => dock(box), 1500);
    const button = box.querySelector("button");
    const sound = panel.querySelector('[data-sm="sound"]');
    const volume = panel.querySelector('[data-sm="volume"]');
    const motion = panel.querySelector('[data-sm="motion"]');
    const icon = () => {
      button.innerHTML = settings.muted
        ? `<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>`
        : `<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>`;
      button.title = settings.muted ? "Sound off" : "Sound on";
      sound.checked = !settings.muted;
      volume.value = settings.volume;
      motion.checked = settings.motion;
    };
    icon();
    button.addEventListener("click", () => {
      panel.hidden = !panel.hidden;
      button.setAttribute("aria-expanded", String(!panel.hidden));
      follow();
    });
    // The hand panel grows when the pointer is over it, moving the button:
    // keep the panel just above the button while it is open.
    function follow() {
      if (panel.hidden) return;
      const r = button.getBoundingClientRect();
      panel.style.left = `${Math.max(8, Math.round(r.left))}px`;
      panel.style.bottom = `${Math.round(window.innerHeight - r.top + 8)}px`;
      requestAnimationFrame(follow);
    }
    document.addEventListener("click", (event) => {
      if (!box.contains(event.target) && !panel.contains(event.target)) { panel.hidden = true; button.setAttribute("aria-expanded", "false"); }
    });
    sound.addEventListener("change", () => { settings.muted = !sound.checked; applyVolume(); saveSettings(); icon(); if (!settings.muted) play("click"); });
    volume.addEventListener("input", () => { settings.volume = +volume.value; if (settings.muted) settings.muted = false; applyVolume(); saveSettings(); icon(); });
    volume.addEventListener("change", () => play("thud"));
    motion.addEventListener("change", () => { settings.motion = motion.checked; saveSettings(); if (!settings.motion) paths.clear(); });
    panel.querySelector('[data-sm="more"]').addEventListener("click", () => { panel.hidden = true; window.CornSettings?.open(); });
  }

  function dock(box) {
    const bar = document.getElementById("boardOverlayBar");
    if (bar && bar.getClientRects().length) {
      if (box.parentNode !== bar) { bar.prepend(box); box.classList.add("sm-docked"); }
    } else if (box.parentNode !== document.body) {
      document.body.appendChild(box);
      box.classList.remove("sm-docked");
    }
  }

  // ---------------------------------------------------------------- hooks
  if (typeof render === "function" && !render.__smWrapped) {
    const previous = render;
    render = function () {
      const result = previous.apply(this, arguments);
      try { update(); } catch (error) { console.warn("Sound/motion:", error); }
      return result;
    };
    render.__smWrapped = true;
  }

  // A board click that changed nothing (an illegal tile or target) buzzes.
  if (typeof onHexClick === "function" && !onHexClick.__smWrapped) {
    const previous = onHexClick;
    onHexClick = function () {
      const snap = () => JSON.stringify([state?.log?.length, mode, selectedUnitId, selectedCardIndex]);
      const before = snap();
      const holding = selectedUnitId != null || selectedCardIndex != null;
      const result = previous.apply(this, arguments);
      if (holding && snap() === before) play("buzz");
      return result;
    };
    onHexClick.__smWrapped = true;
  }

  installControls();
  // v0.165: the Settings menu (settings.js) changes these and calls apply().
  const apply = () => { applyVolume(); saveSettings(); };
  // v0.214.0: how many ms until every Unit on the move has arrived (0: none, or Movement animation is off).
  function moving() {
    if (!settings.motion) return 0;
    let end = 0;
    for (const list of paths.values()) for (const s of list) end = Math.max(end, s.start + s.dur);
    return Math.max(0, end - performance.now());
  }
  // The live audio and the point where the volume is applied, for the menu sounds (ui-sounds.js).
  const output = () => (audio() ? { ctx, out: master } : null);
  window.CornSoundMotion = { version: VERSION, output, play, settings, update, history, apply, moving };
})();
