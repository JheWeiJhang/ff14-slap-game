/* ============================================================
   bgm.js  隨機背景音樂引擎
   ------------------------------------------------------------
   - 11 首全部由程式即時合成的「原創」曲子 (不含任何官方音源/旋律)，
     風格參考 FF14 常見的場景氛圍：酒館、金碟、森林、戰鬥、沙漠、海都、水晶…
   - 進入遊戲會隨機抽一首，播完自動接下一首；洗牌袋機制，一輪播完前不重複
   - 每次播放還會隨機「轉調 + 微調速度」，同一首也不會每次都一樣
   - 每首曲子會逐圈加層次 (旋律+貝斯 → 加鼓 → 加閃爍音 → 加八度疊音)
   - 想加自己的音樂檔：看 data.js 最下面的 BGM_FILES
   ============================================================ */

const MUSIC_DIR = "music/";
const NOTE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function noteToMidi(tok){
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(tok);
  if (!m) return null;
  const pc = NOTE_PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  return (parseInt(m[3], 10) + 1) * 12 + pc;
}
const midiToFreq = m => 440 * Math.pow(2, (m - 69) / 12);

const CHORD_TYPES = {
  "": [0, 4, 7], "m": [0, 3, 7], "7": [0, 4, 7, 10],
  "m7": [0, 3, 7, 10], "maj7": [0, 4, 7, 11], "dim": [0, 3, 6]
};
function parseChord(name){
  const m = /^([A-G])([#b]?)(.*)$/.exec(name);
  const root = (NOTE_PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + 12) % 12;
  const iv = CHORD_TYPES[m[3]] || CHORD_TYPES[""];
  return { root, pcs: iv.map(x => (root + x) % 12) };
}

/* ------------------------------------------------------------
   曲庫。旋律每小節一串字串：音名 = 新音，"." = 休止，"_" = 延長前一音
   每小節的格數 = spb (4/4 為 8 格八分音符，6/8 為 6 格)
   ------------------------------------------------------------ */
const BGM_SONGS = [
  {
    name: "酒館小調・冒險者的午後",
    bpm: 132, spb: 8, swing: 0.08, loops: 4,
    lead: "pluck", leadVol: 0.24, bass: "oompah", bassVol: 0.30,
    comp: ["stab"], compVol: 0.05, drums: "light", echo: 0.18,
    chords: ["C", "Am", "F", "G", "C", "Em", "F", "G7"],
    melody: [
      "E5 . G5 E5 C5 . E5 _",
      "A4 . C5 E5 A5 . G5 _",
      "F5 . A5 F5 C5 . F5 _",
      "B4 . D5 G5 F5 . D5 _",
      "E5 . G5 C6 B5 . G5 _",
      "G5 . E5 B4 E5 . G5 _",
      "A5 . F5 C5 F5 . A5 _",
      "G5 F5 D5 B4 G4 . . ."
    ]
  },
  {
    name: "金碟遊樂場・今晚手氣正旺",
    bpm: 150, spb: 8, swing: 0.22, loops: 4,
    lead: "square", leadVol: 0.17, bass: "walk", bassVol: 0.30,
    comp: ["offbeat"], compVol: 0.045, drums: "bounce", echo: 0.12,
    chords: ["G", "Em", "Am", "D7", "G", "E7", "Am", "D7"],
    melody: [
      "B4 D5 G5 . F#5 G5 B5 _",
      "A5 . G5 E5 G5 . E5 _",
      "C6 . A5 E5 A5 . C6 _",
      "A5 F#5 D5 . F#5 A5 C6 _",
      "B5 . G5 D5 G5 . B5 _",
      "G#5 . B5 E6 D6 . B5 _",
      "C6 B5 A5 G5 E5 . A5 _",
      "F#5 . A5 D6 C6 B5 A5 F#5"
    ]
  },
  {
    name: "黑衣森林・晨霧與鳥鳴",
    bpm: 92, spb: 8, swing: 0, loops: 3,
    lead: "flute", leadVol: 0.26, bass: "half", bassVol: 0.26,
    comp: ["arp", "pad"], compVol: 0.06, drums: "shaker", drumVol: 0.7, echo: 0.34,
    chords: ["Am", "F", "C", "G", "Am", "F", "E7", "Am"],
    melody: [
      "E5 _ _ _ C5 _ D5 E5",
      "F5 _ E5 _ C5 _ _ _",
      "E5 _ G5 _ E5 _ D5 C5",
      "D5 _ _ _ B4 _ _ _",
      "C5 _ E5 _ A5 _ G5 E5",
      "F5 _ A5 _ G5 _ F5 E5",
      "G#4 _ B4 _ E5 _ D5 B4",
      "A4 _ _ _ _ _ _ _"
    ]
  },
  {
    name: "陸行鳥賽道・衝過終點線",
    bpm: 172, spb: 8, swing: 0.12, loops: 5,
    lead: "pluck", leadVol: 0.24, bass: "pulse", bassVol: 0.26,
    comp: ["offbeat"], compVol: 0.045, drums: "bounce", echo: 0.1,
    chords: ["D", "A", "Bm", "G", "D", "A", "G", "A7"],
    melody: [
      "F#5 . A5 F#5 D5 . F#5 _",
      "E5 . A5 E5 C#5 . E5 _",
      "D5 . F#5 B5 A5 . F#5 _",
      "B4 . D5 G5 F#5 . E5 _",
      "F#5 . A5 D6 C#6 . A5 _",
      "E5 . A5 C#6 B5 . A5 _",
      "B5 . A5 G5 F#5 . E5 D5",
      "E5 G5 A5 G5 E5 . . ."
    ]
  },
  {
    name: "熱血討伐・全員集合上！",
    bpm: 168, spb: 8, swing: 0, loops: 5,
    lead: "brass", leadVol: 0.17, bass: "pulse", bassT: "sawbass", bassVol: 0.26,
    comp: ["stab"], compVol: 0.05, drums: "battle", echo: 0.08,
    chords: ["Dm", "Dm", "Bb", "C", "Dm", "Bb", "Gm", "A7"],
    melody: [
      "D5 . D5 F5 A5 . G5 F5",
      "E5 . E5 G5 A5 _ _ .",
      "Bb5 . A5 G5 F5 . G5 A5",
      "G5 . E5 G5 C6 _ B5 A5",
      "D6 . C6 A5 F5 . A5 D6",
      "D6 . C6 Bb5 A5 . G5 F5",
      "G5 . Bb5 D6 C6 . Bb5 G5",
      "A5 G5 F5 E5 C#5 . E5 A5"
    ]
  },
  {
    name: "烏爾達哈・沙漠商隊",
    bpm: 104, spb: 8, swing: 0, loops: 4,
    lead: "oud", leadVol: 0.24, bass: "oompah", bassVol: 0.28,
    comp: ["pad"], compVol: 0.05, drums: "darbuka", echo: 0.24,
    chords: ["A", "Bb", "A", "Dm", "A", "Bb", "E", "A"],
    melody: [
      "E5 . E5 F5 E5 . C#5 _",
      "F5 . F5 E5 D5 . Bb4 _",
      "C#5 . D5 E5 F5 . E5 _",
      "D5 . F5 A5 G5 . F5 E5",
      "E5 . E5 F5 E5 . C#5 _",
      "F5 . F5 G5 F5 . D5 _",
      "B4 . E5 G#5 F5 . E5 D5",
      "E5 . D5 C#5 A4 . . ."
    ]
  },
  {
    name: "海都夜曲・燈塔下的水手",
    bpm: 114, spb: 6, swing: 0, loops: 5,
    lead: "reed", leadVol: 0.2, bass: "oompah", bassVol: 0.28,
    comp: ["stab"], compVol: 0.045, drums: "sea", drumVol: 0.8, echo: 0.2,
    chords: ["F", "Dm", "Bb", "C", "F", "Gm", "C7", "F"],
    melody: [
      "C5 _ F5 A5 _ G5",
      "F5 _ D5 A4 _ D5",
      "D5 _ F5 Bb5 _ A5",
      "G5 _ E5 C5 _ E5",
      "A5 _ F5 C6 _ A5",
      "G5 _ Bb5 D6 _ Bb5",
      "C6 _ Bb5 G5 _ E5",
      "F5 _ _ _ _ ."
    ]
  },
  {
    name: "水晶之光・乙太的呼吸",
    bpm: 76, spb: 8, swing: 0, loops: 3,
    lead: "bell", leadVol: 0.2, bass: "half", bassVol: 0.24,
    comp: ["pad", "arp"], compVol: 0.055, drums: "none", echo: 0.45,
    chords: ["Cmaj7", "Am7", "Fmaj7", "G", "Cmaj7", "Em7", "Fmaj7", "G"],
    melody: [
      "E5 _ _ _ G5 _ B5 _",
      "A5 _ _ _ E5 _ C5 _",
      "C5 _ E5 _ A5 _ _ _",
      "G5 _ D5 _ B4 _ _ _",
      "G5 _ E5 _ B5 _ C6 _",
      "B5 _ G5 _ E5 _ D5 _",
      "C5 _ A5 _ F5 _ E5 _",
      "D5 _ _ _ _ _ _ _"
    ]
  },
  {
    name: "星芒節・雪夜鈴聲",
    bpm: 110, spb: 8, swing: 0, loops: 4,
    lead: "bell", leadVol: 0.22, bass: "oompah", bassVol: 0.27,
    comp: ["stab"], compVol: 0.04, drums: "shaker", drumVol: 0.9, echo: 0.3,
    chords: ["G", "Em", "C", "D", "G", "Em", "Am", "D7"],
    melody: [
      "D5 . G5 . B5 . A5 G5",
      "G5 . E5 . B4 . E5 G5",
      "E5 . G5 . C6 . B5 A5",
      "F#5 . A5 . D6 . C6 A5",
      "B5 . A5 G5 D5 . G5 _",
      "E5 . G5 B5 G5 . E5 _",
      "A5 . C6 . E6 . D6 C6",
      "B5 . A5 . F#5 . D5 ."
    ]
  },
  {
    name: "莫古力派對・庫啵庫啵！",
    bpm: 140, spb: 8, swing: 0.15, loops: 4,
    lead: "pluck", leadVol: 0.24, bass: "walk", bassVol: 0.28,
    comp: ["offbeat"], compVol: 0.045, drums: "bounce", echo: 0.16,
    chords: ["Bb", "Gm", "Eb", "F", "Bb", "Gm", "Cm", "F7"],
    melody: [
      "D5 F5 Bb5 F5 D5 F5 Bb5 _",
      "D5 G5 Bb5 G5 D5 G5 Bb5 _",
      "Eb5 G5 Bb5 G5 Eb5 G5 C6 _",
      "C5 F5 A5 F5 C5 E5 F5 _",
      "Bb5 . A5 Bb5 D6 . C6 _",
      "Bb5 . A5 G5 D5 . G5 _",
      "C6 . Bb5 G5 Eb5 . G5 _",
      "A5 . G5 F5 Eb5 . C5 ."
    ]
  },
  {
    name: "冒險者凱旋・城門前的號角",
    bpm: 120, spb: 8, swing: 0, loops: 4,
    lead: "brass", leadVol: 0.17, bass: "oompah", bassVol: 0.3,
    comp: ["stab"], compVol: 0.05, drums: "march", echo: 0.14,
    chords: ["C", "F", "C", "G", "C", "F", "G", "C"],
    melody: [
      "G4 . C5 . E5 . G5 _",
      "A5 . F5 . A5 . C6 _",
      "E5 . G5 . C6 . G5 _",
      "D5 . B4 . D5 . G5 _",
      "G5 . E5 . G5 . C6 _",
      "C6 . A5 . F5 . A5 _",
      "B5 . D6 . G5 . B5 _",
      "C6 . G5 . E5 . C5 _"
    ]
  }
];

/* 鼓組樣式：x = 正常力度，o = 輕音；k 大鼓 s 小鼓 h 腳踏鈸 z 沙鈴 t 小鼓(高音鼓) */
const DRUM_PATTERNS = {
  light:   { k: "x...x...", h: "..o...o." },
  bounce:  { k: "x...x...", s: "..x...x.", h: "o.o.o.o." },
  rock:    { k: "x..x..x.", s: "..x...x.", h: "xoxoxoxo" },
  battle:  { k: "x.x.x.xx", s: "..x...x.", h: "xoxoxoxo" },
  march:   { k: "x...x...", s: "o.x.o.x." },
  shaker:  { k: "x.......", z: "x.x.x.x." },
  darbuka: { k: "x..x....", t: "....x.x.", z: "o.o.o.o." },
  waltz:   { k: "x.....", s: "...o..", h: "..o.o." },
  sea:     { k: "x..x..", s: "...o..", h: "o.o.o." }
};

const STAB_POS = { 8: [2, 6], 6: [2, 5] };

/* 音色表：parts = [波形, 倍頻, 音量, 失諧cents]，a 起音 d 衰減 s 持續比例 r 釋放 */
const TIMBRES = {
  pluck:     { parts: [["triangle", 1, 1], ["sine", 2, 0.2]], a: 0.005, d: 0.30, s: 0, r: 0.05 },
  softpluck: { parts: [["triangle", 1, 1]], a: 0.005, d: 0.22, s: 0, r: 0.05 },
  flute:     { parts: [["sine", 1, 1], ["sine", 2, 0.12], ["triangle", 1, 0.15]], a: 0.07, d: 0.08, s: 0.85, r: 0.18, vib: [5, 7] },
  bell:      { parts: [["sine", 1, 1], ["sine", 2.76, 0.3], ["sine", 5.4, 0.1], ["sine", 2, 0.2]], a: 0.003, d: 1.4, s: 0, r: 0.1 },
  square:    { parts: [["square", 1, 0.55], ["square", 1, 0.4, 6]], lp: 2600, a: 0.008, d: 0.12, s: 0.55, r: 0.06 },
  brass:     { parts: [["sawtooth", 1, 0.6], ["sawtooth", 1, 0.5, 9]], lp: 2000, q: 1, a: 0.035, d: 0.1, s: 0.75, r: 0.08 },
  oud:       { parts: [["sawtooth", 1, 0.5], ["triangle", 2, 0.3]], lp: 1600, a: 0.004, d: 0.35, s: 0, r: 0.05 },
  reed:      { parts: [["square", 1, 0.4], ["sawtooth", 1, 0.35, 6]], lp: 1700, a: 0.03, d: 0.1, s: 0.8, r: 0.1, vib: [5.5, 6] },
  pad:       { parts: [["sine", 1, 0.6], ["triangle", 1, 0.4, 7], ["triangle", 1, 0.4, -7]], a: 0.45, d: 0.3, s: 0.9, r: 0.9 },
  stab:      { parts: [["square", 1, 0.35], ["triangle", 1, 0.5]], lp: 1800, a: 0.005, d: 0.12, s: 0, r: 0.04 },
  bass:      { parts: [["triangle", 1, 1], ["sine", 2, 0.3]], a: 0.008, d: 0.2, s: 0.4, r: 0.06 },
  sawbass:   { parts: [["sawtooth", 1, 0.7], ["triangle", 1, 0.5]], lp: 700, a: 0.005, d: 0.12, s: 0.5, r: 0.05 }
};

/* ------------------------------------------------------------
   合成：單一音符
   ------------------------------------------------------------ */
function bgmVoice(ctx, dest, freq, t, dur, vol, name){
  const T = TIMBRES[name] || TIMBRES.pluck;
  const env = ctx.createGain();
  if (T.lp){
    const f = ctx.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = T.lp; f.Q.value = T.q || 0.7;
    env.connect(f); f.connect(dest);
  } else env.connect(dest);

  const peak = Math.max(0.0002, vol);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(peak, t + T.a);
  let endT;
  if (T.s <= 0.001){
    env.gain.exponentialRampToValueAtTime(0.0001, t + T.a + T.d);
    endT = t + T.a + T.d + 0.05;
  } else {
    const sus = Math.max(0.0001, vol * T.s);
    env.gain.exponentialRampToValueAtTime(sus, t + T.a + T.d);
    const holdEnd = Math.max(t + dur, t + T.a + T.d + 0.01);
    env.gain.setValueAtTime(sus, holdEnd);
    env.gain.exponentialRampToValueAtTime(0.0001, holdEnd + T.r);
    endT = holdEnd + T.r + 0.05;
  }

  let lfo = null, lfoGain = null;
  if (T.vib){
    lfo = ctx.createOscillator(); lfo.type = "sine"; lfo.frequency.value = T.vib[0];
    lfoGain = ctx.createGain(); lfoGain.gain.value = T.vib[1];
    lfo.connect(lfoGain); lfo.start(t); lfo.stop(endT);
  }
  T.parts.forEach(([type, ratio, level, det]) => {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(freq * ratio, t);
    if (det) o.detune.value = det;
    if (lfoGain) lfoGain.connect(o.detune);
    const g = ctx.createGain(); g.gain.value = level;
    o.connect(g); g.connect(env);
    o.start(t); o.stop(endT);
  });
}

/* ------------------------------------------------------------
   合成：鼓組
   ------------------------------------------------------------ */
let bgmNoise = null;
function bgmNoiseBuf(ctx){
  if (!bgmNoise || bgmNoise.sampleRate !== ctx.sampleRate){
    const len = ctx.sampleRate;
    bgmNoise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = bgmNoise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  return bgmNoise;
}
function bgmNoiseHit(ctx, dest, t, dur, type, freq, q, vol){
  const s = ctx.createBufferSource(); s.buffer = bgmNoiseBuf(ctx);
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
function bgmDrumTone(ctx, dest, t, f0, f1, dur, vol, type){
  const o = ctx.createOscillator(); o.type = type || "sine";
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
}
const bgmDrum = {
  k: (c, d, t, v) => bgmDrumTone(c, d, t, 140, 45, 0.22, 0.85 * v),
  s: (c, d, t, v) => { bgmNoiseHit(c, d, t, 0.14, "highpass", 1800, 0.7, 0.45 * v); bgmDrumTone(c, d, t, 200, 150, 0.09, 0.25 * v, "triangle"); },
  h: (c, d, t, v) => bgmNoiseHit(c, d, t, 0.035, "highpass", 7500, 0.7, 0.2 * v),
  z: (c, d, t, v) => bgmNoiseHit(c, d, t, 0.06, "bandpass", 6000, 0.7, 0.16 * v),
  t: (c, d, t, v) => bgmDrumTone(c, d, t, 230, 120, 0.16, 0.45 * v)
};

/* ------------------------------------------------------------
   曲子預處理 (解析旋律與和弦，只做一次)
   ------------------------------------------------------------ */
function bgmPrepare(S){
  if (S._bars) return S;
  if (S.melody.length !== S.chords.length) console.warn("[bgm] 小節數與和弦數不符:", S.name);
  S._bars = S.melody.map((str, i) => {
    const toks = str.trim().split(/\s+/);
    if (toks.length !== S.spb) console.warn(`[bgm] ${S.name} 第 ${i + 1} 小節格數 ${toks.length} ≠ ${S.spb}`);
    const byPos = new Array(S.spb).fill(null);
    let last = null;
    toks.slice(0, S.spb).forEach((tk, pos) => {
      if (tk === ".") { last = null; return; }
      if (tk === "_") { if (last) last.len++; return; }
      const midi = noteToMidi(tk);
      if (midi == null) { last = null; return; }
      last = { midi, len: 1 };
      byPos[pos] = last;
    });
    return { byPos, chord: parseChord(S.chords[i % S.chords.length]) };
  });
  return S;
}

const bgmBassMidi = pc => 40 + ((pc - 4 + 12) % 12);
function bgmVoicing(pcs){
  return pcs.map(pc => 57 + ((pc - 9 + 12) % 12)).sort((a, b) => a - b);
}

/* ------------------------------------------------------------
   排程：每一格 (八分音符) 要發出的聲音
   ------------------------------------------------------------ */
function bgmScheduleStep(p, t0){
  const S = p.song, ctx = p.ctx, sd = p.stepSec, spb = S.spb, tr = p.tr;
  const loop = Math.floor(p.step / p.loopSteps);
  const inLoop = p.step % p.loopSteps;
  const bar = Math.floor(inLoop / spb), pos = inLoop % spb;
  const t = t0 + ((pos % 2 === 1) ? (S.swing || 0) * sd : 0);

  /* 結尾小節：回到主和弦，長音收尾 */
  if (loop >= p.loops){
    if (pos === 0){
      const ch = S._bars[0].chord;
      const rootPc = (ch.root + tr + 120) % 12;
      const pcs = ch.pcs.map(x => (x + tr + 120) % 12);
      const len = spb * sd;
      bgmVoice(ctx, p.bus, midiToFreq(72 + ((rootPc - 0 + 12) % 12)), t, len * 0.9, S.leadVol, S.lead);
      bgmVoice(ctx, p.bus, midiToFreq(bgmBassMidi(rootPc)), t, len * 0.9, S.bassVol, S.bassT || "bass");
      bgmVoicing(pcs).forEach(m => bgmVoice(ctx, p.bus, midiToFreq(m), t, len * 0.95, (S.compVol || 0.05) * 0.8, "pad"));
      if (p.drumOn) bgmDrum.k(ctx, p.drumBus, t, 0.8 * (S.drumVol || 1));
    }
    return;
  }

  const B = S._bars[bar];
  const rootPc = (B.chord.root + tr + 120) % 12;
  const pcs = B.chord.pcs.map(x => (x + tr + 120) % 12);
  const vcs = bgmVoicing(pcs);

  /* 主旋律 */
  const n = B.byPos[pos];
  if (n){
    const m = n.midi + tr, len = n.len * sd * 0.96;
    bgmVoice(ctx, p.bus, midiToFreq(m), t, len, S.leadVol, S.lead);
    if (loop >= 3 && S.lead !== "bell") bgmVoice(ctx, p.bus, midiToFreq(m + 12), t, len * 0.9, S.leadVol * 0.28, S.lead);
  }

  /* 貝斯 */
  const bT = S.bassT || "bass", bv = S.bassVol;
  const bassHit = (midi, steps, vol) => bgmVoice(ctx, p.bus, midiToFreq(midi), t, steps * sd * 0.9, vol, bT);
  switch (S.bass){
    case "oompah":
      if (pos === 0) bassHit(bgmBassMidi(pcs[0]), 3, bv);
      else if (pos === spb / 2) bassHit(bgmBassMidi((rootPc + 7) % 12), 3, bv * 0.9);
      break;
    case "walk":
      if (pos % 2 === 0) bassHit(bgmBassMidi(pcs[[0, 1, 2, 1][(pos / 2) % 4]] ), 2, bv * (pos === 0 ? 1 : 0.8));
      break;
    case "pulse":
      bassHit(bgmBassMidi(rootPc), 1, bv * (pos % 2 === 0 ? 1 : 0.65));
      break;
    case "half":
      if (pos === 0) bassHit(bgmBassMidi(rootPc), spb, bv);
      break;
  }

  /* 和聲層 */
  const cv = S.compVol || 0.05;
  (S.comp || []).forEach(style => {
    switch (style){
      case "stab":
        if (STAB_POS[spb].includes(pos)) vcs.forEach(m => bgmVoice(ctx, p.bus, midiToFreq(m), t, sd * 1.2, cv, "stab"));
        break;
      case "offbeat":
        if (pos % 2 === 1) vcs.forEach(m => bgmVoice(ctx, p.bus, midiToFreq(m), t, sd * 0.6, cv, "stab"));
        break;
      case "arp": {
        const tones = vcs.concat([vcs[0] + 12]);
        const seq = tones.concat(tones.slice(1, -1).reverse());
        bgmVoice(ctx, p.bus, midiToFreq(seq[pos % seq.length] + 12), t, sd * 1.3, cv * 0.9, "softpluck");
        break;
      }
      case "pad":
        if (pos === 0) vcs.forEach(m => bgmVoice(ctx, p.bus, midiToFreq(m), t, spb * sd * 0.98, cv * 0.7, "pad"));
        break;
    }
  });

  /* 鼓：第二圈開始加入 */
  if (p.drumOn && loop >= 1){
    const D = DRUM_PATTERNS[S.drums], dv = S.drumVol || 1;
    ["k", "s", "h", "z", "t"].forEach(ch => {
      const pat = D[ch];
      if (!pat) return;
      const c = pat[pos % pat.length];
      if (c === "x") bgmDrum[ch](ctx, p.drumBus, t, dv);
      else if (c === "o") bgmDrum[ch](ctx, p.drumBus, t, dv * 0.5);
    });
    if (bar === S._bars.length - 1 && pos >= spb - 2 && Math.random() < 0.7) bgmDrum.s(ctx, p.drumBus, t, dv * 0.55);
  }

  /* 閃爍音：第三圈開始隨機灑亮晶晶的鈴聲，每次聽起來都略有不同 */
  if (loop >= 2 && pos % 2 === 0 && Math.random() < 0.45){
    const m = vcs[Math.floor(Math.random() * vcs.length)] + 24;
    bgmVoice(ctx, p.bus, midiToFreq(m), t, 0.4, 0.05, "bell");
  }
}

/* ------------------------------------------------------------
   播放控制
   ------------------------------------------------------------ */
let bgmTimer = null;
let bgmPlay = null;          // 目前正在合成的曲子
let bgmBag = [];             // 洗牌袋
let bgmLastKey = "";
let bgmFileAudio = null;     // 目前正在播的外部音樂檔
let bgmFileDucked = false;

function bgmEntries(){
  const arr = BGM_SONGS.map((s, i) => ({ kind: "synth", idx: i, name: s.name, key: "s" + i }));
  if (typeof BGM_FILES !== "undefined" && Array.isArray(BGM_FILES)){
    BGM_FILES.forEach((f, i) => {
      const o = typeof f === "string" ? { file: f } : (f || {});
      if (!o.file) return;
      const src = /^(https?:|data:|\/|\.|music\/)/.test(o.file) ? o.file : MUSIC_DIR + o.file;
      const base = decodeURIComponent(o.file.split("/").pop()).replace(/\.[^.]+$/, "");
      arr.push({ kind: "file", src, name: o.name || base, key: "f" + i });
    });
  }
  return arr;
}

function bgmPickEntry(){
  const all = bgmEntries();
  if (!bgmBag.length || bgmBag.some(i => i >= all.length)){
    bgmBag = all.map((_, i) => i);
    for (let k = bgmBag.length - 1; k > 0; k--){
      const j = Math.floor(Math.random() * (k + 1));
      [bgmBag[k], bgmBag[j]] = [bgmBag[j], bgmBag[k]];
    }
    // 洗牌後第一個(=bag 最後一個)不要和上一首相同
    if (bgmBag.length > 1 && all[bgmBag[bgmBag.length - 1]].key === bgmLastKey){
      [bgmBag[0], bgmBag[bgmBag.length - 1]] = [bgmBag[bgmBag.length - 1], bgmBag[0]];
    }
  }
  const e = all[bgmBag.pop()];
  bgmLastKey = e.key;
  return e;
}

function bgmShowNow(name){
  const el = document.getElementById("nowPlaying");
  if (el) el.textContent = name ? "🎼 " + name : "🎼 音樂已停止";
  if (name && typeof addChat === "function") addChat("🎵 正在播放：" + name, "sys");
}

function bgmStopCurrent(retireAt){
  if (bgmFileAudio){
    const a = bgmFileAudio; bgmFileAudio = null;
    a.onended = null; a.onerror = null;
    try { a.pause(); } catch(e){}
  }
  const p = bgmPlay; bgmPlay = null;
  if (p){
    const ctx = p.ctx;
    const t = Math.max(retireAt || 0, ctx.currentTime);
    try {
      p.out.gain.cancelScheduledValues(t);
      p.out.gain.setTargetAtTime(0, t, 0.18);
    } catch(e){}
    setTimeout(() => {
      try { p.out.disconnect(); p.bus.disconnect(); p.drumBus.disconnect(); } catch(e){}
    }, Math.max(0, (t - ctx.currentTime) * 1000) + 3000);
  }
}

function bgmPlaySynth(e, startAt, retireAt){
  const ctx = ensureAudioCtx();
  const S = bgmPrepare(BGM_SONGS[e.idx]);
  bgmStopCurrent(retireAt);

  const tempo = 0.94 + Math.random() * 0.14;
  const trChoices = [-3, -2, 0, 0, 2, 3];
  const stepSec = 60 / (S.bpm * tempo) / 2;
  const start = Math.max(startAt || 0, ctx.currentTime + 0.06);

  const bus = ctx.createGain(), drumBus = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3;
  comp.attack.value = 0.005; comp.release.value = 0.2;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, start);
  out.gain.linearRampToValueAtTime(1, start + 0.25);
  bus.connect(comp); drumBus.connect(comp); comp.connect(out); out.connect(bgmMasterGain);

  // 回音 (附點八分音符延遲)
  const dly = ctx.createDelay(1.5); dly.delayTime.value = Math.min(1.2, stepSec * 3);
  const fb = ctx.createGain(); fb.gain.value = 0.33;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2200;
  const wet = ctx.createGain(); wet.gain.value = S.echo == null ? 0.2 : S.echo;
  bus.connect(dly); dly.connect(lp); lp.connect(fb); fb.connect(dly); lp.connect(wet); wet.connect(comp);

  const loopSteps = S.spb * S._bars.length;
  bgmPlay = {
    ctx, song: S, stepSec, step: 0, nextTime: start,
    tr: trChoices[Math.floor(Math.random() * trChoices.length)],
    loops: S.loops || 4, loopSteps, totalSteps: (S.loops || 4) * loopSteps + S.spb,
    bus, drumBus, out, drumOn: !!S.drums && S.drums !== "none"
  };
  bgmShowNow(e.name);
}

function bgmPlayFile(e, delayMs){
  bgmStopCurrent();
  const a = new Audio(e.src);
  a.volume = bgmFileDucked ? 0.25 : 0.7;
  const next = () => { if (bgmFileAudio === a){ bgmFileAudio = null; bgmAdvance(); } };
  a.onended = next;
  a.onerror = next;       // 檔案壞掉或找不到就直接跳下一首
  bgmFileAudio = a;
  setTimeout(() => { if (bgmFileAudio === a) a.play().catch(() => {}); }, Math.max(0, delayMs || 0));
  bgmShowNow(e.name);
}

/* 換到下一首 (at = 想要開始的音訊時間；沒給就是現在) */
function bgmAdvance(at){
  const e = bgmPickEntry();
  const ctx = ensureAudioCtx();
  if (e.kind === "file") bgmPlayFile(e, at ? Math.max(0, (at - ctx.currentTime) * 1000) : 0);
  else bgmPlaySynth(e, at, at ? at + 0.3 : 0);
}

function bgmTick(){
  if (muted || !bgmEnabled) return;
  const p = bgmPlay;
  if (!p) return;
  const ctx = p.ctx;
  if (ctx.state === "suspended") ctx.resume();
  // 分頁被切到背景導致排程落後時，跳過漏掉的格數，維持節奏對齊
  const behind = ctx.currentTime - p.nextTime;
  if (behind > 0.35){
    const miss = Math.floor(behind / p.stepSec);
    p.step += miss; p.nextTime += miss * p.stepSec;
  }
  while (bgmPlay === p && p.nextTime < ctx.currentTime + 0.6){
    if (p.step >= p.totalSteps){ bgmAdvance(p.nextTime); return; }
    bgmScheduleStep(p, p.nextTime);
    p.step++; p.nextTime += p.stepSec;
  }
}

function bgmDuckFile(ducked){
  bgmFileDucked = ducked;
  if (bgmFileAudio) bgmFileAudio.volume = ducked ? 0.25 : 0.7;
}

function startBgm(){
  if (bgmTimer) return;
  try { ensureAudioCtx(); } catch(e){ return; }
  bgmTimer = setInterval(bgmTick, 120);
  bgmAdvance();
}

function stopBgm(){
  if (bgmTimer){ clearInterval(bgmTimer); bgmTimer = null; }
  bgmStopCurrent();
  bgmShowNow("");
}

function nextBgm(){
  if (muted || !bgmEnabled) return;
  if (!bgmTimer){ startBgm(); return; }
  bgmAdvance();
}

document.addEventListener("keydown", e => {
  if (e.key && e.key.toLowerCase() === "n" && !e.ctrlKey && !e.metaKey && !e.altKey){
    const tag = (document.activeElement && document.activeElement.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    const splash = document.getElementById("splash");
    if (splash && !splash.classList.contains("hide")) return;
    nextBgm();
  }
});
