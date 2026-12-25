/* 程式邏輯，資料請到 data.js 修改 */

const IMAGE_DIR = "images/";
const picPath = f => /^(https?:|data:|\/|\.|images\/)/.test(f) ? f : IMAGE_DIR + f;
const SOUND_DIR = "sounds/";
const soundCache = SOUNDS.map(f => { const a = new Audio(SOUND_DIR + f); a.preload = "auto"; return a; });
let soundBag = []; // 洗牌袋機制：所有音效播完一輪前絕不重複
let lastSound = -1;
let activeVoice = null; // 確保同一時間只會播放一個角色語音，不會重疊吵雜
let muted = false;
let voiceEnabled = true;
let bgmEnabled = true;
let hitsSinceLastVoice = 0;

// Web Audio 合成輕快酒館 / 金碟遊樂場風格背景音樂 (BGM) + 武器專屬打擊音效
let audioCtx = null;
let bgmMasterGain = null;

function ensureAudioCtx(){
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
  if (!bgmMasterGain && audioCtx){
    bgmMasterGain = audioCtx.createGain();
    bgmMasterGain.gain.value = 0.36;
    bgmMasterGain.connect(audioCtx.destination);
  }
  return audioCtx;
}

// 語音播放時自動壓低 BGM 音量 (Auto-Ducking)，播完後平滑恢復
function duckBgm(ducked){
  if (typeof bgmDuckFile === "function") bgmDuckFile(ducked);
  if (!bgmMasterGain || !audioCtx) return;
  const now = audioCtx.currentTime;
  bgmMasterGain.gain.cancelScheduledValues(now);
  bgmMasterGain.gain.setTargetAtTime(ducked ? 0.14 : 0.36, now, 0.08);
}

// 背景音樂引擎已搬到 bgm.js (startBgm / stopBgm / nextBgm)

// 擊倒敵人時的 FF14 勝利小號短音
function playVictoryChime(){
  if (muted) return;
  try {
    const ctx = ensureAudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.50];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      const t0 = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.22, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + (i === 3 ? 0.42 : 0.14));
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.45);
    });
  } catch(e){}
}

// 依不同武器造型合成差異化打擊音效（平底鍋噹響、仙人掌針刺、鹹魚濕拍、暴擊重拳等）
function playSynthSlap(type = "normal", handType = "gauntlet"){
  if (muted) return;
  try {
    const ctx = ensureAudioCtx();
    const now = ctx.currentTime;

    // 1. 基礎巴掌脆響 / 鹹魚濕拍
    const dur = type === "lb" ? 0.36 : (type === "crit" ? 0.24 : 0.14);
    const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++){
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * (dur * 0.35)));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    let centerFreq = type === "crit" || type === "lb" ? 950 : 1450;
    if (handType === "fish") centerFreq = 720;     // 鹹魚低沉濕拍聲
    if (handType === "moogle") centerFreq = 1950;  // 絨毛輕脆拍擊聲
    const HAND_TONE = { slipper: 1100, book: 620, hammer: 1000, radish: 2300, card: 3200, coin: 2600, fan: 2700, omega: 800 };
    if (HAND_TONE[handType]) centerFreq = HAND_TONE[handType];
    filter.frequency.setValueAtTime(centerFreq, now);
    filter.Q.value = handType === "fish" ? 2.2 : 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(type === "lb" ? 0.65 : (type === "crit" ? 0.5 : 0.36), now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);

    // 2. 平底鍋專屬金屬「噹！」共鳴
    if (handType === "fryingpan"){
      [880, 1318.5, 1760].forEach((freq, idx) => {
        const panOsc = ctx.createOscillator();
        const panGain = ctx.createGain();
        panOsc.type = idx === 0 ? "triangle" : "sine";
        panOsc.frequency.setValueAtTime(freq, now);
        panGain.gain.setValueAtTime(0.24 / (idx + 1), now);
        panGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        panOsc.connect(panGain);
        panGain.connect(ctx.destination);
        panOsc.start(now);
        panOsc.stop(now + 0.46);
      });
    }

    // 3. 仙人掌千針刺高頻電流針響
    if (handType === "cactuar"){
      const needleOsc = ctx.createOscillator();
      const ng = ctx.createGain();
      needleOsc.type = "sawtooth";
      needleOsc.frequency.setValueAtTime(1600, now);
      needleOsc.frequency.exponentialRampToValueAtTime(3200, now + 0.14);
      ng.gain.setValueAtTime(0.18, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      needleOsc.connect(ng);
      ng.connect(ctx.destination);
      needleOsc.start(now);
      needleOsc.stop(now + 0.16);
    }

    // 5. 新武器專屬音效
    const burst = (t0, d, ftype, fq, q, vol) => {
      const bs = ctx.createBufferSource(); bs.buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * d), ctx.sampleRate);
      const bd = bs.buffer.getChannelData(0);
      for (let i = 0; i < bd.length; i++) bd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bd.length * 0.4));
      const bf = ctx.createBiquadFilter(); bf.type = ftype; bf.frequency.value = fq; bf.Q.value = q;
      const bg = ctx.createGain(); bg.gain.setValueAtTime(vol, t0); bg.gain.exponentialRampToValueAtTime(0.001, t0 + d);
      bs.connect(bf); bf.connect(bg); bg.connect(ctx.destination); bs.start(t0);
    };
    const tone = (t0, f0, f1, d, vol, wave) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = wave || "sine"; o.frequency.setValueAtTime(f0, t0);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + d * 0.8);
      g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + d);
      o.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + d + 0.02);
    };
    if (handType === "slipper"){ burst(now + 0.06, 0.09, "bandpass", 1500, 1.2, 0.28); tone(now, 260, 120, 0.1, 0.18, "triangle"); }
    if (handType === "hammer"){ [520, 780, 1240].forEach((f, i) => tone(now, f, f * 0.98, 0.5, 0.2 / (i + 1), i ? "sine" : "triangle")); tone(now, 110, 50, 0.22, 0.4, "triangle"); }
    if (handType === "coin"){ [2637, 3951, 5274].forEach((f, i) => tone(now + i * 0.03, f, f, 0.55, 0.12 / (i + 1))); }
    if (handType === "book"){ tone(now, 120, 55, 0.2, 0.45, "triangle"); burst(now + 0.04, 0.16, "highpass", 3500, 0.8, 0.15); }
    if (handType === "card"){ tone(now, 2400, 5200, 0.07, 0.12, "square"); burst(now, 0.06, "highpass", 5000, 0.8, 0.2); }
    if (handType === "fan"){ burst(now - 0.0, 0.2, "bandpass", 2200, 0.9, 0.22); tone(now + 0.02, 900, 2400, 0.14, 0.05, "sawtooth"); }
    if (handType === "radish"){ [0, 0.03, 0.06].forEach(d => burst(now + d, 0.04, "bandpass", 3200, 1.6, 0.2)); }
    if (handType === "omega"){ tone(now - 0.0, 300, 1300, 0.26, 0.1, "sawtooth"); tone(now + 0.05, 150, 40, 0.3, 0.5, "triangle"); }

    // 4. 重擊 / 擊飛 / LB3 低頻重拳衝擊波
    if (type === "crit" || type === "lb" || type === "knockback"){
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(type === "lb" ? 180 : 140, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.28);
      og.gain.setValueAtTime(0.55, now);
      og.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
      osc.connect(og);
      og.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.31);
    }
  } catch(e){}
}

// 智慧節奏觸發：每次打擊都有專屬物理打擊音效，但人聲哀號只在「重擊/暴擊/LB3/擊倒」或每 2~3 下才觸發一次，避免連續鬼叫聽覺疲勞
function playHitSfx(sfxType = "normal", allowVoice = false, handType = "gauntlet", isDramatic = false){
  playSynthSlap(sfxType, handType);
  if (!allowVoice || muted || !voiceEnabled || !soundCache.length) return;

  hitsSinceLastVoice++;
  const shouldSpeak = isDramatic || hitsSinceLastVoice >= 3 || (hitsSinceLastVoice >= 2 && Math.random() < 0.45);
  if (!shouldSpeak) return;

  hitsSinceLastVoice = 0;
  if (activeVoice){
    try { activeVoice.pause(); activeVoice.currentTime = 0; } catch(e){}
  }
  if (!soundBag.length){
    soundBag = soundCache.map((_, idx) => idx);
    for (let k = soundBag.length - 1; k > 0; k--){
      const j = Math.floor(Math.random() * (k + 1));
      [soundBag[k], soundBag[j]] = [soundBag[j], soundBag[k]];
    }
    if (soundBag.length > 1 && soundBag[soundBag.length - 1] === lastSound){
      [soundBag[0], soundBag[soundBag.length - 1]] = [soundBag[soundBag.length - 1], soundBag[0]];
    }
  }
  const i = soundBag.pop();
  lastSound = i;
  const a = soundCache[i].cloneNode();
  a.playbackRate = 0.96 + Math.random() * 0.08;
  activeVoice = a;
  duckBgm(true);
  a.onended = () => { if (activeVoice === a) duckBgm(false); };
  a.play().catch(() => duckBgm(false));
}

const $ = id => document.getElementById(id);
const rand = n => Math.floor(Math.random() * n);
const counts = {};
let current = 0, busy = false;
let lbGauge = 0; // 0 ~ 300 (滿 300 = LB3 滿格，直接按賞巴掌就會施放極限巴掌)
let maxHp = 100000;
let targetHp = 100000;
let autoNextPending = false;
let comboStreak = 0;

// 紀錄最近被選中 / 被擊倒的人物索引佇列，避免短時間內重複抽到同一人
const recentTargetQueue = [];
function getTargetCooldownSize(){
  if (DATA.length <= 2) return 1;
  // 至少隔開一半以上的人數（例如 8 人時至少隔 4 人，打死的人不會馬上又出現）
  return Math.max(2, Math.min(DATA.length - 1, Math.ceil(DATA.length * 0.55)));
}
function recordTargetHistory(idx){
  const existingPos = recentTargetQueue.indexOf(idx);
  if (existingPos !== -1) recentTargetQueue.splice(existingPos, 1);
  recentTargetQueue.push(idx);
  const maxKeep = getTargetCooldownSize();
  while (recentTargetQueue.length > maxKeep) recentTargetQueue.shift();
}

// ============================================================
// 14 種經典 FF14 招牌手掌裝備 / 職業護手 / 趣味造型 SVG 庫
// ============================================================
const HAND_SVGS = {
  // 1. 聖騎士白金光之戰士護手 (Paladin Gauntlet)
  gauntlet: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="gPlate" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#f8fafc"/><stop offset=".5" stop-color="#cbd5e1"/><stop offset="1" stop-color="#64748b"/>
        </linearGradient>
        <linearGradient id="gGoldTrim" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#fef08a"/><stop offset=".5" stop-color="#eab308"/><stop offset="1" stop-color="#854d0e"/>
        </linearGradient>
      </defs>
      <path d="M68 292H172L192 455H48Z" fill="#1e293b" stroke="#eab308" stroke-width="3"/>
      <polygon points="120,320 144,365 120,410 96,365" fill="none" stroke="#eab308" stroke-width="3" opacity=".8"/>
      <path d="M74 252 L40 202 Q34 186 48 178 Q62 172 72 188 L90 226 Z" fill="url(#gPlate)" stroke="#334155" stroke-width="3"/>
      <rect x="74" y="156" width="92" height="122" rx="22" fill="url(#gPlate)" stroke="#334155" stroke-width="3.5"/>
      <path d="M74 196 H166 M74 234 H166" stroke="#eab308" stroke-width="4"/>
      <path d="M76 164 V84 L86 64 L96 84 V164 Z" fill="url(#gPlate)" stroke="#334155" stroke-width="3"/>
      <path d="M98 164 V58 L109 36 L120 58 V164 Z" fill="url(#gPlate)" stroke="#334155" stroke-width="3"/>
      <path d="M122 164 V68 L133 46 L144 68 V164 Z" fill="url(#gPlate)" stroke="#334155" stroke-width="3"/>
      <path d="M146 164 V98 L156 78 L166 98 V164 Z" fill="url(#gPlate)" stroke="#334155" stroke-width="3"/>
      <polygon points="120,198 135,216 120,234 105,216" fill="#ef4444" stroke="#fef08a" stroke-width="2.5"/>
      <rect x="64" y="276" width="112" height="24" rx="6" fill="url(#gGoldTrim)" stroke="#713f12" stroke-width="2.5"/>
    </svg>`,

  // 2. 暗黑騎士渾沌黑鐵利爪護手 (Dark Knight Chaos Gauntlets)
  drk: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="drkMetal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#3f3f46"/><stop offset=".55" stop-color="#18181b"/><stop offset="1" stop-color="#09090b"/>
        </linearGradient>
      </defs>
      <path d="M56 280 Q24 190 68 105 Q120 35 172 105 Q216 190 184 280 Z" fill="#7f1d1d" opacity=".45"/>
      <path d="M66 290 H174 L196 455 H44 Z" fill="#09090b" stroke="#dc2626" stroke-width="3"/>
      <polygon points="66,320 40,300 62,355" fill="#27272a" stroke="#dc2626" stroke-width="2"/>
      <polygon points="174,320 200,300 178,355" fill="#27272a" stroke="#dc2626" stroke-width="2"/>
      <rect x="74" y="156" width="92" height="122" rx="18" fill="url(#drkMetal)" stroke="#dc2626" stroke-width="3.5"/>
      <path d="M72 246 L36 194 L54 176 L86 218 Z" fill="url(#drkMetal)" stroke="#dc2626" stroke-width="3"/>
      <polygon points="76,162 84,54 96,162" fill="url(#drkMetal)" stroke="#ef4444" stroke-width="2.5"/>
      <polygon points="99,162 109,28 120,162" fill="url(#drkMetal)" stroke="#ef4444" stroke-width="2.5"/>
      <polygon points="122,162 133,38 144,162" fill="url(#drkMetal)" stroke="#ef4444" stroke-width="2.5"/>
      <polygon points="146,162 157,72 166,162" fill="url(#drkMetal)" stroke="#ef4444" stroke-width="2.5"/>
      <polygon points="120,188 138,216 120,244 102,216" fill="#dc2626" stroke="#fca5a5" stroke-width="2.5"/>
      <rect x="62" y="274" width="116" height="24" rx="5" fill="#27272a" stroke="#ef4444" stroke-width="2.5"/>
    </svg>`,

  // 3. 龍騎士蒼天龍鱗臂甲 (Dragoon Wyrm's Gauntlets)
  dragoon: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="drgScale" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#6366f1"/><stop offset=".5" stop-color="#312e81"/><stop offset="1" stop-color="#1e1b4b"/>
        </linearGradient>
      </defs>
      <polygon points="68,260 18,210 56,305" fill="#4f46e5" stroke="#38bdf8" stroke-width="2.5"/>
      <polygon points="172,260 222,210 184,305" fill="#4f46e5" stroke="#38bdf8" stroke-width="2.5"/>
      <path d="M68 292 H172 L190 455 H50 Z" fill="url(#drgScale)" stroke="#38bdf8" stroke-width="3"/>
      <path d="M84 335 L120 355 L156 335 M80 375 L120 395 L160 375" fill="none" stroke="#38bdf8" stroke-width="3"/>
      <rect x="74" y="156" width="92" height="122" rx="20" fill="url(#drgScale)" stroke="#a5b4fc" stroke-width="3"/>
      <polygon points="72,248 34,192 56,174 88,220" fill="url(#drgScale)" stroke="#38bdf8" stroke-width="2.5"/>
      <polygon points="76,162 85,60 96,162" fill="#818cf8" stroke="#e0e7ff" stroke-width="2.5"/>
      <polygon points="99,162 109,32 120,162" fill="#818cf8" stroke="#e0e7ff" stroke-width="2.5"/>
      <polygon points="122,162 133,44 144,162" fill="#818cf8" stroke="#e0e7ff" stroke-width="2.5"/>
      <polygon points="146,162 156,78 166,162" fill="#818cf8" stroke="#e0e7ff" stroke-width="2.5"/>
      <ellipse cx="120" cy="215" rx="14" ry="22" fill="#38bdf8" stroke="#ffffff" stroke-width="2.5"/>
      <ellipse cx="120" cy="215" rx="4" ry="15" fill="#0f172a"/>
    </svg>`,

  // 4. 莫古力絨毛肉球巨掌 (Moogle Paw + 頭頂庫啵絨球)
  moogle: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <path d="M68 290 Q24 260 16 296 Q38 302 44 318 Q58 312 68 324 Z" fill="#7e22ce" stroke="#f3e8ff" stroke-width="2"/>
      <path d="M172 290 Q216 260 224 296 Q202 302 196 318 Q182 312 172 324 Z" fill="#7e22ce" stroke="#f3e8ff" stroke-width="2"/>
      <path d="M74 286 Q64 360 56 455 H184 Q176 360 166 286 Z" fill="#fff1f2" stroke="#fda4af" stroke-width="4"/>
      <ellipse cx="120" cy="212" rx="62" ry="68" fill="#ffffff" stroke="#fda4af" stroke-width="4"/>
      <circle cx="56" cy="204" r="21" fill="#ffffff" stroke="#fda4af" stroke-width="4"/>
      <circle cx="76" cy="142" r="20" fill="#ffffff" stroke="#fda4af" stroke-width="4"/>
      <circle cx="106" cy="124" r="21" fill="#ffffff" stroke="#fda4af" stroke-width="4"/>
      <circle cx="138" cy="128" r="21" fill="#ffffff" stroke="#fda4af" stroke-width="4"/>
      <circle cx="166" cy="152" r="19" fill="#ffffff" stroke="#fda4af" stroke-width="4"/>
      <ellipse cx="120" cy="222" rx="30" ry="24" fill="#fb7185"/>
      <circle cx="56" cy="204" r="9" fill="#fb7185"/>
      <circle cx="76" cy="142" r="9" fill="#fb7185"/>
      <circle cx="106" cy="124" r="9.5" fill="#fb7185"/>
      <circle cx="138" cy="128" r="9.5" fill="#fb7185"/>
      <circle cx="166" cy="152" r="8.5" fill="#fb7185"/>
      <path d="M120 104 Q124 72 136 56" fill="none" stroke="#f43f5e" stroke-width="4" stroke-linecap="round"/>
      <circle cx="138" cy="52" r="15" fill="#f43f5e" stroke="#ffe4e6" stroke-width="2.5"/>
    </svg>`,

  // 5. 武僧紅蓮燃燒拳套 (Monk Burning Fist)
  monk: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="mFire" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stop-color="#b91c1c"/><stop offset=".55" stop-color="#f97316"/><stop offset="1" stop-color="#fde047"/>
        </linearGradient>
      </defs>
      <path d="M52 270 Q28 190 62 120 Q72 60 104 32 Q122 12 142 40 Q176 72 184 134 Q212 198 186 274 Z" fill="url(#mFire)" opacity=".88"/>
      <path d="M72 288 H168 L184 455 H56 Z" fill="#18181b" stroke="#f97316" stroke-width="3"/>
      <path d="M70 315 L170 335 M66 355 L174 375 M62 395 L178 415" stroke="#dc2626" stroke-width="6"/>
      <rect x="74" y="156" width="92" height="118" rx="24" fill="#ea580c" stroke="#fef08a" stroke-width="3"/>
      <path d="M68 238 L38 188 L56 174 L82 214 Z" fill="#f97316" stroke="#fef08a" stroke-width="2.5"/>
      <rect x="76" y="76" width="19" height="94" rx="9" fill="#fb923c" stroke="#fef08a" stroke-width="2.5"/>
      <rect x="99" y="54" width="20" height="116" rx="9" fill="#fb923c" stroke="#fef08a" stroke-width="2.5"/>
      <rect x="123" y="64" width="20" height="106" rx="9" fill="#fb923c" stroke="#fef08a" stroke-width="2.5"/>
      <rect x="147" y="92" width="18" height="78" rx="9" fill="#fb923c" stroke="#fef08a" stroke-width="2.5"/>
      <circle cx="120" cy="214" r="22" fill="#fef08a" stroke="#dc2626" stroke-width="4"/>
    </svg>`,

  // 6. 機工士蒸氣龐克機械義手 (Machinist Aether-Tech Automaton Hand)
  machinist: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="mchBrass" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#fde68a"/><stop offset=".5" stop-color="#d97706"/><stop offset="1" stop-color="#78350f"/>
        </linearGradient>
      </defs>
      <rect x="44" y="310" width="22" height="58" rx="6" fill="#475569" stroke="#fbbf24" stroke-width="2.5"/>
      <rect x="174" y="310" width="22" height="58" rx="6" fill="#475569" stroke="#fbbf24" stroke-width="2.5"/>
      <path d="M68 290 H172 L188 455 H52 Z" fill="#334155" stroke="#fbbf24" stroke-width="3"/>
      <circle cx="120" cy="360" r="28" fill="url(#mchBrass)" stroke="#1e293b" stroke-width="4"/>
      <circle cx="120" cy="360" r="11" fill="#38bdf8"/>
      <rect x="74" y="158" width="92" height="118" rx="16" fill="url(#mchBrass)" stroke="#451a03" stroke-width="3.5"/>
      <rect x="42" y="182" width="26" height="74" rx="8" transform="rotate(-28 60 245)" fill="#94a3b8" stroke="#1e293b" stroke-width="3"/>
      <rect x="76" y="72" width="18" height="96" rx="6" fill="#cbd5e1" stroke="#1e293b" stroke-width="3"/>
      <rect x="99" y="48" width="19" height="120" rx="6" fill="#cbd5e1" stroke="#1e293b" stroke-width="3"/>
      <rect x="123" y="60" width="19" height="108" rx="6" fill="#cbd5e1" stroke="#1e293b" stroke-width="3"/>
      <rect x="146" y="90" width="18" height="78" rx="6" fill="#cbd5e1" stroke="#1e293b" stroke-width="3"/>
      <path d="M76 115 H164 M76 142 H164" stroke="#d97706" stroke-width="4"/>
      <circle cx="120" cy="216" r="20" fill="#0ea5e9" stroke="#fef08a" stroke-width="3.5"/>
    </svg>`,

  // 7. 忍者影分身苦無忍手甲 (Ninja Koga Tekko + 苦無)
  ninja: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <polygon points="44,210 26,155 62,210 44,245" fill="#94a3b8" stroke="#e2e8f0" stroke-width="2"/>
      <polygon points="196,210 214,155 178,210 196,245" fill="#94a3b8" stroke="#e2e8f0" stroke-width="2"/>
      <path d="M68 290 H172 L188 455 H52 Z" fill="#1e1b4b" stroke="#a855f7" stroke-width="3"/>
      <path d="M72 315 L168 355 M168 315 L72 355 M72 370 L168 410 M168 370 L72 410" stroke="#7e22ce" stroke-width="4"/>
      <rect x="74" y="158" width="92" height="118" rx="22" fill="#27272a" stroke="#a855f7" stroke-width="3.5"/>
      <rect x="44" y="182" width="24" height="74" rx="12" transform="rotate(-28 60 245)" fill="#f6d3b3" stroke="#713f12" stroke-width="2"/>
      <rect x="76" y="76" width="18" height="92" rx="9" fill="#f6d3b3" stroke="#713f12" stroke-width="2"/>
      <rect x="99" y="50" width="19" height="118" rx="9.5" fill="#f6d3b3" stroke="#713f12" stroke-width="2"/>
      <rect x="123" y="62" width="19" height="106" rx="9.5" fill="#f6d3b3" stroke="#713f12" stroke-width="2"/>
      <rect x="146" y="92" width="18" height="76" rx="9" fill="#f6d3b3" stroke="#713f12" stroke-width="2"/>
      <polygon points="120,192 142,216 120,240 98,216" fill="none" stroke="#c084fc" stroke-width="4"/>
      <circle cx="120" cy="216" r="8" fill="#e879f9"/>
    </svg>`,

  // 8. 白魔導士星光天使聖掌 (White Mage Seraphic Hand)
  healer: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="hSilk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#dcfce7"/><stop offset="1" stop-color="#86efac"/>
        </linearGradient>
      </defs>
      <circle cx="120" cy="185" r="92" fill="none" stroke="#fef08a" stroke-width="4" stroke-dasharray="10 6" opacity=".85"/>
      <path d="M62 288 H178 L204 455 H36 Z" fill="#ffffff" stroke="#4ade80" stroke-width="3"/>
      <polygon points="85,455 102,415 119,455 136,415 153,455" fill="#ef4444"/>
      <rect x="78" y="158" width="84" height="124" rx="28" fill="url(#hSilk)" stroke="#4ade80" stroke-width="3"/>
      <rect x="46" y="182" width="24" height="78" rx="12" transform="rotate(-28 62 246)" fill="url(#hSilk)" stroke="#4ade80" stroke-width="3"/>
      <rect x="78" y="74" width="18" height="104" rx="9" fill="url(#hSilk)" stroke="#4ade80" stroke-width="3"/>
      <rect x="99" y="48" width="19" height="130" rx="9.5" fill="url(#hSilk)" stroke="#4ade80" stroke-width="3"/>
      <rect x="121" y="60" width="19" height="118" rx="9.5" fill="url(#hSilk)" stroke="#4ade80" stroke-width="3"/>
      <rect x="143" y="92" width="17" height="86" rx="8.5" fill="url(#hSilk)" stroke="#4ade80" stroke-width="3"/>
      <path d="M120 194 V236 M99 215 H141" stroke="#22c55e" stroke-width="9" stroke-linecap="round"/>
      <circle cx="120" cy="215" r="7" fill="#fef08a"/>
    </svg>`,

  // 9. 海德林母水晶乙太巨神掌 (Hydaelyn Crystal Limit Break Hand)
  crystal: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="cPrism" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#fef08a"/><stop offset=".35" stop-color="#5ce1e6"/><stop offset=".7" stop-color="#a855f7"/><stop offset="1" stop-color="#f43f5e"/>
        </linearGradient>
      </defs>
      <polygon points="62,230 8,165 48,275" fill="#5ce1e6" opacity=".75"/>
      <polygon points="178,230 232,165 192,275" fill="#fde047" opacity=".75"/>
      <polygon points="56,285 4,245 46,330" fill="#c084fc" opacity=".7"/>
      <polygon points="184,285 236,245 194,330" fill="#fb7185" opacity=".7"/>
      <path d="M68 294 H172 L192 455 H48 Z" fill="#1e1b4b" stroke="#fde047" stroke-width="4"/>
      <rect x="60" y="278" width="120" height="24" rx="8" fill="#fde047" stroke="#92400e" stroke-width="2.5"/>
      <polygon points="74,162 120,142 166,162 162,276 78,276" fill="url(#cPrism)" stroke="#ffffff" stroke-width="3.5"/>
      <polygon points="66,244 34,186 58,168 84,222" fill="url(#cPrism)" stroke="#ffffff" stroke-width="3"/>
      <polygon points="76,162 85,68 96,162" fill="url(#cPrism)" stroke="#ffffff" stroke-width="3"/>
      <polygon points="99,154 109,34 120,154" fill="url(#cPrism)" stroke="#ffffff" stroke-width="3"/>
      <polygon points="122,154 133,46 144,154" fill="url(#cPrism)" stroke="#ffffff" stroke-width="3"/>
      <polygon points="146,164 156,82 166,164" fill="url(#cPrism)" stroke="#ffffff" stroke-width="3"/>
      <polygon points="120,178 142,214 120,250 98,214" fill="#ffffff" stroke="#38bdf8" stroke-width="3"/>
    </svg>`,

  // 10. 仙人掌千針刺金針手掌 (Cactuar 10,000 Needles Hand)
  cactuar: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <path d="M72 288 H168 L184 455 H56 Z" fill="#15803d" stroke="#86efac" stroke-width="3"/>
      <rect x="74" y="152" width="92" height="126" rx="34" fill="#22c55e" stroke="#14532d" stroke-width="3.5"/>
      <path d="M68 238 L38 188 Q34 174 48 168 Q62 164 70 180 L86 218 Z" fill="#22c55e" stroke="#14532d" stroke-width="3"/>
      <rect x="76" y="76" width="19" height="92" rx="9.5" fill="#22c55e" stroke="#14532d" stroke-width="3"/>
      <rect x="99" y="50" width="20" height="118" rx="10" fill="#22c55e" stroke="#14532d" stroke-width="3"/>
      <rect x="123" y="62" width="20" height="106" rx="10" fill="#22c55e" stroke="#14532d" stroke-width="3"/>
      <rect x="147" y="92" width="18" height="76" rx="9" fill="#22c55e" stroke="#14532d" stroke-width="3"/>
      <!-- 仙人掌尖刺 -->
      <path d="M64 110 L76 116 M166 125 L178 118 M62 190 L74 195 M166 205 L180 200 M109 34 V48 M133 46 V60" stroke="#fef08a" stroke-width="3.5" stroke-linecap="round"/>
      <!-- 經典仙人掌驚訝臉 -->
      <ellipse cx="106" cy="204" rx="5" ry="9" fill="#052e16"/>
      <ellipse cx="134" cy="204" rx="5" ry="9" fill="#052e16"/>
      <ellipse cx="120" cy="230" rx="8" ry="13" fill="#052e16"/>
    </svg>`,

  // 11. 陸行鳥黃金羽翼巨爪 (Chocobo Winged Paw)
  chocobo: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="chocoGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fef08a"/><stop offset=".6" stop-color="#facc15"/><stop offset="1" stop-color="#eab308"/>
        </linearGradient>
      </defs>
      <path d="M68 290 H172 L188 455 H52 Z" fill="#ca8a04" stroke="#fef08a" stroke-width="3"/>
      <!-- 羽毛翅膀邊緣 -->
      <path d="M74 166 Q44 176 48 206 Q36 226 54 248 Q46 270 74 282 Z" fill="#fde047" stroke="#a16207" stroke-width="3"/>
      <path d="M166 166 Q196 176 192 206 Q204 226 186 248 Q194 270 166 282 Z" fill="#fde047" stroke="#a16207" stroke-width="3"/>
      <rect x="74" y="156" width="92" height="124" rx="30" fill="url(#chocoGold)" stroke="#a16207" stroke-width="3.5"/>
      <path d="M76 164 V86 Q86 64 96 86 V164 Z" fill="url(#chocoGold)" stroke="#a16207" stroke-width="3"/>
      <path d="M99 164 V58 Q109 34 120 58 V164 Z" fill="url(#chocoGold)" stroke="#a16207" stroke-width="3"/>
      <path d="M122 164 V68 Q133 44 144 68 V164 Z" fill="url(#chocoGold)" stroke="#a16207" stroke-width="3"/>
      <path d="M146 164 V96 Q156 76 166 96 V164 Z" fill="url(#chocoGold)" stroke="#a16207" stroke-width="3"/>
      <!-- 陸行鳥紅領巾與小喙標誌 -->
      <path d="M68 282 H172 L166 306 H74 Z" fill="#dc2626" stroke="#fef08a" stroke-width="2"/>
      <polygon points="120,196 138,216 120,232 102,216" fill="#f97316" stroke="#7c2d12" stroke-width="2.5"/>
    </svg>`,

  // 12. 烹調師平底鍋神掌 (Culinarian Frying Pan Slap)
  fryingpan: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="panIron" cx="50%" cy="45%" r="55%">
          <stop offset="0" stop-color="#475569"/><stop offset=".75" stop-color="#1e293b"/><stop offset="1" stop-color="#0f172a"/>
        </radialGradient>
      </defs>
      <!-- 鍋柄 -->
      <rect x="104" y="255" width="32" height="198" rx="12" fill="#78350f" stroke="#fbbf24" stroke-width="3"/>
      <circle cx="120" cy="426" r="7" fill="#0f172a"/>
      <!-- 鑄鐵平底鍋本體 -->
      <circle cx="120" cy="176" r="96" fill="url(#panIron)" stroke="#94a3b8" stroke-width="6"/>
      <circle cx="120" cy="176" r="80" fill="none" stroke="#334155" stroke-width="3"/>
      <!-- 鍋裡的荷包蛋 -->
      <path d="M96 164 Q86 144 108 140 Q126 132 142 146 Q158 160 144 182 Q132 198 108 192 Q86 186 96 164 Z" fill="#ffffff"/>
      <circle cx="120" cy="166" r="16" fill="#f59e0b"/>
      <circle cx="115" cy="161" r="4" fill="#fef08a"/>
    </svg>`,

  // 13. 藍魔導士魚骨頭法杖手掌 (Blue Mage Fish Slap)
  fish: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="fishScale" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#38bdf8"/><stop offset=".5" stop-color="#0284c7"/><stop offset="1" stop-color="#1d4ed8"/>
        </linearGradient>
      </defs>
      <!-- 手握魚尾 -->
      <polygon points="120,285 74,348 120,330 166,348" fill="#0284c7" stroke="#bae6fd" stroke-width="3"/>
      <rect x="78" y="338" width="84" height="116" rx="18" fill="#1e3a8a" stroke="#60a5fa" stroke-width="3"/>
      <!-- 巨無霸鹹魚身體 -->
      <ellipse cx="120" cy="175" rx="54" ry="118" fill="url(#fishScale)" stroke="#e0f2fe" stroke-width="3.5"/>
      <polygon points="66,170 32,145 66,205" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2.5"/>
      <polygon points="174,170 208,145 174,205" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2.5"/>
      <!-- 魚鰓與死魚眼 -->
      <path d="M84 125 Q120 142 156 125" fill="none" stroke="#bae6fd" stroke-width="4"/>
      <circle cx="102" cy="96" r="11" fill="#ffffff" stroke="#0f172a" stroke-width="2.5"/>
      <circle cx="102" cy="96" r="5" fill="#0f172a"/>
      <path d="M108 66 Q120 74 132 66" fill="none" stroke="#0f172a" stroke-width="3.5" stroke-linecap="round"/>
    </svg>`,

  // 14. 賢者浮游炮四連雷射掌 (Sage Nouliths Tech Hand)
  sage: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <path d="M72 290 H168 L184 455 H56 Z" fill="#0f172a" stroke="#2dd4bf" stroke-width="3"/>
      <!-- 四把賢具浮游炮 -->
      <polygon points="52,180 64,72 76,180 64,205" fill="#e2e8f0" stroke="#14b8a6" stroke-width="3"/>
      <polygon points="86,155 98,42 110,155 98,180" fill="#e2e8f0" stroke="#14b8a6" stroke-width="3"/>
      <polygon points="130,155 142,42 154,155 142,180" fill="#e2e8f0" stroke="#14b8a6" stroke-width="3"/>
      <polygon points="164,180 176,72 188,180 176,205" fill="#e2e8f0" stroke="#14b8a6" stroke-width="3"/>
      <!-- 乙太護盾手掌 -->
      <rect x="76" y="168" width="88" height="114" rx="22" fill="#115e59" stroke="#5eead4" stroke-width="3.5"/>
      <polygon points="120,192 142,224 120,256 98,224" fill="#2dd4bf" stroke="#ffffff" stroke-width="3"/>
    </svg>`
};

// ============================================================
// 新增 8 種造型：藍白拖、舞者鐵扇、學者魔導書、鍛造大鐵鎚、大白蘿蔔、占星塔羅牌、金碟金幣、歐米茄火箭拳
// ============================================================
const _sleeve = (fill, stroke, trim) =>
  `<path d="M68 292H172L192 455H48Z" fill="${fill}" stroke="${stroke}" stroke-width="3"/>` +
  `<rect x="62" y="276" width="116" height="24" rx="6" fill="${trim}" stroke="${stroke}" stroke-width="2.5"/>`;
const _fist = () =>
  `<rect x="82" y="214" width="76" height="66" rx="24" fill="#f6cba5" stroke="#b9805a" stroke-width="3.5"/>` +
  `<path d="M98 222V262M120 220V264M142 222V262" stroke="#d29c73" stroke-width="3" stroke-linecap="round"/>` +
  `<ellipse cx="86" cy="246" rx="12" ry="20" fill="#f6cba5" stroke="#b9805a" stroke-width="3"/>`;

Object.assign(HAND_SVGS, {
  // 15. 台灣限定・藍白拖
  slipper: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="slBlue" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#60a5fa"/><stop offset=".6" stop-color="#2563eb"/><stop offset="1" stop-color="#1e3a8a"/></linearGradient></defs>
      ${_sleeve("#334155", "#0f172a", "#94a3b8")}
      <ellipse cx="120" cy="124" rx="62" ry="114" fill="#f8fafc" stroke="#94a3b8" stroke-width="4"/>
      <ellipse cx="120" cy="128" rx="50" ry="100" fill="url(#slBlue)"/>
      <path d="M120 56 L86 150 M120 56 L154 150" stroke="#f8fafc" stroke-width="13" stroke-linecap="round" fill="none"/>
      <circle cx="120" cy="56" r="10" fill="#f8fafc" stroke="#94a3b8" stroke-width="3"/>
      <path d="M92 188 Q120 204 148 188" stroke="#93c5fd" stroke-width="4" fill="none" opacity=".7"/>
      <path d="M96 40 Q110 30 128 34" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".55" fill="none"/>
      ${_fist()}
    </svg>`,

  // 16. 舞者・鐵扇
  fan: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="fnRed" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#7f1d1d"/><stop offset=".6" stop-color="#dc2626"/><stop offset="1" stop-color="#fb7185"/></linearGradient></defs>
      ${_sleeve("#831843", "#500724", "#fbbf24")}
      <path d="M120 232 L-13.8 83.4 A200 200 0 0 1 253.8 83.4 Z" fill="url(#fnRed)" stroke="#fbbf24" stroke-width="5" stroke-linejoin="round"/>
      <path d="M120 232 L120 32 M120 232 L168.4 37.9 M120 232 L71.6 37.9 M120 232 L213.9 55.4 M120 232 L26.1 55.4" stroke="#fde68a" stroke-width="3" opacity=".85"/>
      <path d="M-4 96 A190 190 0 0 1 244 96" stroke="#fde68a" stroke-width="3" fill="none" opacity=".6"/>
      <circle cx="120" cy="96" r="22" fill="none" stroke="#fde68a" stroke-width="3"/>
      <path d="M120 80 L126 92 L140 94 L130 104 L133 118 L120 110 L107 118 L110 104 L100 94 L114 92Z" fill="#fde68a"/>
      <circle cx="72" cy="150" r="5" fill="#fde68a"/><circle cx="168" cy="150" r="5" fill="#fde68a"/>
      <circle cx="120" cy="232" r="14" fill="#fbbf24" stroke="#92400e" stroke-width="3"/>
      ${_fist()}
    </svg>`,

  // 17. 學者・魔導書
  book: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="bkCover" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c3aed"/><stop offset="1" stop-color="#3b0764"/></linearGradient></defs>
      ${_sleeve("#4c1d95", "#2e1065", "#fcd34d")}
      <rect x="186" y="42" width="10" height="180" rx="3" fill="#fef3c7" stroke="#d97706" stroke-width="2"/>
      <path d="M190 62H194M190 82H194M190 102H194M190 122H194M190 142H194M190 162H194M190 182H194M190 202H194" stroke="#d97706" stroke-width="1.5"/>
      <rect x="48" y="30" width="140" height="200" rx="10" fill="url(#bkCover)" stroke="#fcd34d" stroke-width="4"/>
      <rect x="48" y="30" width="22" height="200" rx="8" fill="#2e1065" stroke="#fcd34d" stroke-width="3"/>
      <path d="M48 56H70M48 100H70M48 144H70M48 188H70" stroke="#fcd34d" stroke-width="3"/>
      <rect x="82" y="46" width="94" height="168" rx="6" fill="none" stroke="#fcd34d" stroke-width="2.5"/>
      <circle cx="129" cy="118" r="42" fill="none" stroke="#fde68a" stroke-width="3.5"/>
      <polygon points="129,84 138,108 164,108 143,123 151,148 129,133 107,148 115,123 94,108 120,108" fill="none" stroke="#fde68a" stroke-width="3"/>
      <circle cx="129" cy="118" r="8" fill="#a5f3fc" stroke="#fff" stroke-width="2"/>
      <path d="M88 60l4 8 8 4-8 4-4 8-4-8-8-4 8-4z M168 196l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill="#fde68a"/>
      ${_fist()}
    </svg>`,

  // 18. 鍛冶師・大鐵鎚
  hammer: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="hmMetal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2e8f0"/><stop offset=".5" stop-color="#94a3b8"/><stop offset="1" stop-color="#475569"/></linearGradient></defs>
      ${_sleeve("#7c2d12", "#431407", "#f59e0b")}
      <rect x="102" y="100" width="36" height="150" rx="8" fill="#a16207" stroke="#451a03" stroke-width="3.5"/>
      <path d="M110 118V240M120 112V244M130 118V240" stroke="#713f12" stroke-width="2" opacity=".6"/>
      <rect x="28" y="22" width="184" height="92" rx="12" fill="url(#hmMetal)" stroke="#1e293b" stroke-width="4.5"/>
      <rect x="28" y="22" width="30" height="92" rx="10" fill="#334155" stroke="#1e293b" stroke-width="3"/>
      <rect x="182" y="22" width="30" height="92" rx="10" fill="#334155" stroke="#1e293b" stroke-width="3"/>
      <path d="M72 38H168" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".6"/>
      <polygon points="120,48 128,66 148,68 133,80 138,100 120,89 102,100 107,80 92,68 112,66" fill="#fbbf24" stroke="#92400e" stroke-width="2.5"/>
      ${_fist().replace('y="214"', 'y="196"').replace('M98 222V262M120 220V264M142 222V262', 'M98 204V244M120 202V246M142 204V244').replace('cy="246"', 'cy="228"')}
    </svg>`,

  // 19. 園藝師・大白蘿蔔
  radish: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="rdBody" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e2e8f0"/><stop offset=".45" stop-color="#ffffff"/><stop offset="1" stop-color="#cbd5e1"/></linearGradient></defs>
      ${_sleeve("#166534", "#052e16", "#bef264")}
      <path d="M96 240 Q62 214 54 176 Q74 190 100 226Z M144 240 Q178 214 186 176 Q166 190 140 226Z M120 236 Q104 190 108 150 Q120 192 132 150 Q136 190 120 236Z" fill="#22c55e" stroke="#14532d" stroke-width="3"/>
      <path d="M120 10 C148 54 170 108 164 166 C160 206 138 236 120 236 C102 236 80 206 76 166 C70 108 92 54 120 10Z" fill="url(#rdBody)" stroke="#94a3b8" stroke-width="4"/>
      <path d="M120 10 Q124 -4 130 -8" stroke="#94a3b8" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M92 190Q86 186 80 190M150 150Q158 148 164 152M96 120Q90 116 84 120M148 96Q154 94 160 98" stroke="#94a3b8" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      <circle cx="104" cy="110" r="5" fill="#1e293b"/><circle cx="136" cy="110" r="5" fill="#1e293b"/>
      <ellipse cx="120" cy="132" rx="7" ry="9" fill="#1e293b"/>
      <circle cx="92" cy="126" r="8" fill="#fda4af" opacity=".7"/><circle cx="148" cy="126" r="8" fill="#fda4af" opacity=".7"/>
      ${_fist()}
    </svg>`,

  // 20. 占星術士・命運塔羅牌
  card: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="cdBack" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fefce8"/><stop offset="1" stop-color="#fde68a"/></linearGradient></defs>
      ${_sleeve("#1e1b4b", "#0f172a", "#a5b4fc")}
      <g transform="rotate(-8 120 130)">
        <rect x="54" y="14" width="132" height="204" rx="12" fill="url(#cdBack)" stroke="#b45309" stroke-width="5"/>
        <rect x="66" y="26" width="108" height="180" rx="8" fill="none" stroke="#b45309" stroke-width="2.5"/>
        <circle cx="120" cy="116" r="30" fill="#f59e0b" stroke="#b45309" stroke-width="3"/>
        <path d="M120 66V82M120 150V166M70 116H86M154 116H170M84 80L95 91M156 80L145 91M84 152L95 141M156 152L145 141" stroke="#b45309" stroke-width="4" stroke-linecap="round"/>
        <circle cx="120" cy="116" r="14" fill="#fef3c7" stroke="#b45309" stroke-width="2.5"/>
        <text x="120" y="46" text-anchor="middle" font-family="serif" font-size="15" font-weight="700" fill="#92400e">THE BALANCE</text>
        <text x="120" y="198" text-anchor="middle" font-family="serif" font-size="13" font-weight="700" fill="#92400e">XVII</text>
        <path d="M78 190l3 6 6 3-6 3-3 6-3-6-6-3 6-3z M162 40l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill="#b45309"/>
      </g>
      ${_fist()}
    </svg>`,

  // 21. 金碟遊樂場・金幣
  coin: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs><radialGradient id="cnGold" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#fef9c3"/><stop offset=".45" stop-color="#facc15"/><stop offset="1" stop-color="#a16207"/></radialGradient></defs>
      ${_sleeve("#0f766e", "#042f2e", "#fde047")}
      <ellipse cx="128" cy="130" rx="96" ry="96" fill="#854d0e"/>
      <circle cx="120" cy="122" r="96" fill="url(#cnGold)" stroke="#a16207" stroke-width="5"/>
      <circle cx="120" cy="122" r="76" fill="none" stroke="#a16207" stroke-width="4"/>
      <circle cx="120" cy="122" r="68" fill="none" stroke="#fef08a" stroke-width="2" stroke-dasharray="4 6"/>
      <text x="120" y="138" text-anchor="middle" font-family="Impact, Arial Black, sans-serif" font-size="46" font-weight="900" fill="#854d0e" stroke="#fef9c3" stroke-width="1.5">MGP</text>
      <path d="M64 70 Q90 40 128 38" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none" opacity=".65"/>
      <path d="M44 20l4 9 9 4-9 4-4 9-4-9-9-4 9-4z M204 190l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#fef08a"/>
      ${_fist()}
    </svg>`,

  // 22. 歐米茄・火箭拳
  omega: `
    <svg viewBox="0 0 240 460" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="omSteel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e2e8f0"/><stop offset=".5" stop-color="#94a3b8"/><stop offset="1" stop-color="#334155"/></linearGradient></defs>
      <path d="M62 292H178L198 455H42Z" fill="#1e293b" stroke="#22d3ee" stroke-width="3"/>
      <path d="M92 330H148M86 370H154" stroke="#22d3ee" stroke-width="4" opacity=".8"/>
      <rect x="56" y="274" width="128" height="28" rx="6" fill="#475569" stroke="#22d3ee" stroke-width="3"/>
      <rect x="62" y="112" width="116" height="164" rx="22" fill="url(#omSteel)" stroke="#0f172a" stroke-width="4"/>
      <rect x="56" y="46" width="30" height="82" rx="12" fill="url(#omSteel)" stroke="#0f172a" stroke-width="3.5"/>
      <rect x="90" y="30" width="30" height="98" rx="12" fill="url(#omSteel)" stroke="#0f172a" stroke-width="3.5"/>
      <rect x="124" y="34" width="30" height="94" rx="12" fill="url(#omSteel)" stroke="#0f172a" stroke-width="3.5"/>
      <rect x="156" y="52" width="28" height="76" rx="12" fill="url(#omSteel)" stroke="#0f172a" stroke-width="3.5"/>
      <path d="M71 62V108M105 48V108M139 52V108M170 68V108" stroke="#22d3ee" stroke-width="4" stroke-linecap="round"/>
      <circle cx="120" cy="190" r="26" fill="#0e7490" stroke="#a5f3fc" stroke-width="4"/>
      <text x="120" y="201" text-anchor="middle" font-family="Arial Black, sans-serif" font-size="30" font-weight="900" fill="#ecfeff">Ω</text>
      <circle cx="80" cy="132" r="4" fill="#0f172a"/><circle cx="160" cy="132" r="4" fill="#0f172a"/>
      <circle cx="80" cy="256" r="4" fill="#0f172a"/><circle cx="160" cy="256" r="4" fill="#0f172a"/>
    </svg>`
});

// 惡搞話語拆解
const splitGoofy = v => (Array.isArray(v) ? v : String(v).split(/[,|\n]/))
  .map(t => String(t).trim()).filter(Boolean);

// 一個人可以有多組造型
let currentLook = null;
const lastLook = {};
function pickLook(p, i){
  const looks = p.looks && p.looks.length ? p.looks : [p];
  let k = rand(looks.length);
  if (looks.length > 1 && k === lastLook[i]) k = (k + 1 + rand(looks.length - 1)) % looks.length;
  lastLook[i] = k;
  return looks[k];
}

// 目標最大血量會隨挑戰者不同而有差異（80,000 ~ 140,000），讓每場戰鬥節奏不同
function resetTargetHp(){
  const hpPool = [80000, 100000, 120000, 140000];
  maxHp = hpPool[rand(hpPool.length)];
  targetHp = maxHp;
  autoNextPending = false;
  $("targetHp").style.width = "100%";
  $("targetHpText").textContent = `${targetHp.toLocaleString()} / ${maxHp.toLocaleString()}`;
  $("targetStatus").textContent = "";
}

// 真實扣血：直接扣除該巴掌跳出來的實際傷害值！
function applyDamageToHp(dmgAmount){
  targetHp = Math.max(0, targetHp - dmgAmount);
  const pct = Math.max(0, Math.min(100, (targetHp / maxHp) * 100));
  $("targetHp").style.width = pct + "%";
  $("targetHpText").textContent = `${targetHp.toLocaleString()} / ${maxHp.toLocaleString()}`;
  if (targetHp <= 0){
    $("targetStatus").textContent = "💀 擊倒";
    autoNextPending = true;
  } else {
    $("targetStatus").textContent = pct < 35 ? "⚠️ 殘血" : "";
  }
}

function updateLbGauge(add = 0){
  lbGauge = Math.min(300, Math.max(0, lbGauge + add));
  for (let s = 1; s <= 3; s++){
    const seg = $("lbSeg" + s);
    const fill = seg.querySelector(".lb-fill");
    const val = Math.max(0, Math.min(100, lbGauge - (s - 1) * 100));
    fill.style.width = val + "%";
    seg.classList.toggle("full", val >= 100);
  }

  const isMax = lbGauge >= 300;
  const wrap = $("lbWrap");
  const status = $("lbStatus");
  const btn = $("slapBtn");

  wrap.classList.toggle("ready", isMax);
  btn.classList.toggle("lb-ready", isMax);

  if (isMax){
    status.textContent = "MAX 滿格！";
    btn.textContent = "⚡ 極限巴掌 (LB3)";
  } else {
    const pct = Math.floor((lbGauge / 300) * 100);
    status.textContent = `${pct}%`;
    btn.textContent = "賞巴掌";
  }
}

function updateDebuffTray(){
  const tray = $("debuffTray");
  if (!tray) return;
  const n = counts[current] || 0;
  const icons = [];
  if (n >= 1) icons.push({ icon: "💢", title: "臉頰紅腫" });
  if (n >= 2) icons.push({ icon: "🔻", title: "物理易傷提升" });
  if (n >= 4) icons.push({ icon: "💫", title: "腦震盪暈眩" });
  tray.innerHTML = icons.map(d => `<span class="debuff-icon" title="${d.title}">${d.icon}</span>`).join("");
}

function render(i){
  current = i;
  recordTargetHistory(i);
  const p = DATA[i];
  const looks = p.looks && p.looks.length ? p.looks : [p];
  currentLook = pickLook(p, i);
  const lookIdx = looks.indexOf(currentLook);
  $("name").textContent = p.usr_name;
  $("lookPill").textContent = looks.length > 1 ? `造型 ${lookIdx + 1}/${looks.length}` : "";
  $("content").textContent = currentLook.user_content;
  $("goofy").classList.remove("show");
  resetTargetHp();
  $("overheadMarker").classList.remove("show");
  updateCount();
  updateDebuffTray();

  const wrap = $("photoWrap");
  wrap.querySelectorAll(".photo-frame,.photo,.fallback").forEach(e => e.remove());

  const frame = document.createElement("div");
  frame.className = "photo-frame";

  const src = picPath(currentLook.user_picture);
  const bgImg = new Image();
  bgImg.className = "photo-bg";
  bgImg.alt = "";
  bgImg.src = src;

  const img = new Image();
  img.className = "photo";
  img.alt = p.usr_name;
  img.src = src;

  img.onerror = () => {
    frame.innerHTML = "";
    const fb = document.createElement("div");
    fb.className = "fallback";
    fb.textContent = [...p.usr_name][0] || "?";
    frame.appendChild(fb);
  };

  frame.append(bgImg, img);
  wrap.prepend(frame);
}

function updateCount(){
  const n = counts[current] || 0;
  $("count").textContent = n ? `已被賞了 ${n} 巴掌` : "";
}

// ---------- 聊天視窗 (仿 FF14 聊天室) ----------
let playerName = "無名光之戰士";
const hhmm = () => { const d = new Date(); return String(d.getHours()).padStart(2,"0") + ":" + String(d.getMinutes()).padStart(2,"0"); };
function addChat(text, cls = ""){
  if (!text) return;
  const log = $("chatLog"), row = document.createElement("div");
  row.className = "line new " + cls;
  const t = document.createElement("span"); t.className = "time"; t.textContent = "[" + hhmm() + "] ";
  const m = document.createElement("span"); m.textContent = text;
  row.append(t, m); log.appendChild(row);
  log.scrollTop = log.scrollHeight;
  while (log.children.length > 60) log.removeChild(log.firstChild);
}

// ---------- Canvas 乙太粒子特效系統 ----------
const canvas = $("fxCanvas");
const ctx = canvas.getContext("2d");
let particles = [];
function resizeCanvas(){
  const st = $("stage");
  if (!st) return;
  canvas.width = st.offsetWidth;
  canvas.height = st.offsetHeight;
}
window.addEventListener("resize", resizeCanvas);

function spawnParticles(theme = "cyan", count = 26){
  resizeCanvas();
  const cx = canvas.width * 0.5;
  const cy = canvas.height * 0.34;
  const palettes = {
    cyan: ["#5ce1e6", "#38bdf8", "#ffffff", "#a5f3fc"],
    crit: ["#ffbe0b", "#fb5607", "#ff006e", "#ffffff"],
    fire: ["#ff4d6d", "#ff9e00", "#ffd166", "#ffffff"],
    heal: ["#4ade80", "#a7f3d0", "#fef08a", "#ffffff"],
    lb:   ["#fde047", "#5ce1e6", "#ff5d8f", "#ffffff"]
  };
  const cols = palettes[theme] || palettes.cyan;
  for (let i = 0; i < count; i++){
    const angle = Math.random() * Math.PI * 2;
    const speed = 2.5 + Math.random() * 7.5;
    particles.push({
      x: cx + (Math.random() - 0.5) * 40,
      y: cy + (Math.random() - 0.5) * 40,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.2,
      size: 3 + Math.random() * 5,
      color: cols[rand(cols.length)],
      alpha: 1,
      decay: 0.02 + Math.random() * 0.02,
      shape: Math.random() > 0.45 ? "diamond" : "circle"
    });
  }
}

function tickParticles(){
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  particles = particles.filter(p => p.alpha > 0.02);
  for (const p of particles){
    p.x += p.vx;
    p.y += p.vy;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.alpha -= p.decay;
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha);
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 10;
    ctx.translate(p.x, p.y);
    if (p.shape === "diamond"){
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  requestAnimationFrame(tickParticles);
}
requestAnimationFrame(tickParticles);

// ---------- FF14 飄浮傷害字效 ----------
function spawnDamageText({ label, damage, style = "normal", offsetX = 0 }){
  const layer = $("dmgLayer");
  const el = document.createElement("div");
  el.className = "ff-dmg " + style;
  el.style.setProperty("--ox", `calc(-50% + ${offsetX}px)`);
  el.style.top = (65 + rand(45)) + "px";

  const tag = document.createElement("span");
  tag.className = "tag";
  tag.textContent = label;

  const num = document.createElement("span");
  num.className = "num";
  num.textContent = damage;

  el.append(tag, num);
  layer.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

// 讓對話框貼著照片下緣，並在句子太長時自動縮小字級
function fitGoofy(){
  const g = $("goofy"), wrap = $("photoWrap"), btn = $("slapBtn");
  const top = wrap.offsetTop + wrap.offsetHeight - 4;
  g.style.top = top + "px";
  const avail = btn.offsetTop - top - 12;
  g.style.fontSize = "";
  let size = parseFloat(getComputedStyle(g).fontSize);
  while (g.offsetHeight > avail && size > 15){ size -= 2; g.style.fontSize = size + "px"; }
}

const clearFx = stage => stage.querySelectorAll(".hand.clone,.swoosh").forEach(e => e.remove());

// 13 種不同傷害檔位與職業流派的 FF14 巴掌招式
const SLAP_STYLES = [
  {
    name: "聖騎士・盾牌輕拍情感巴掌",
    handType: "gauntlet",
    castTime: 0,
    hits: [{ anim: "anim-right", delay: 0, dur: 1050, impact: 500, y: 0, swoosh: "cyan" }],
    marker: "💢",
    particle: "cyan",
    hitClass: "hit",
    bumpClass: "bump",
    lbGain: 45,
    dmgRange: [6500, 12800],
    tagText: "輕拍試探",
    sfx: "normal",
    emote: (p, t) => `${p}戴上聖騎士白金護手，對${t}輕拍了一記情感巴掌！`
  },
  {
    name: "白魔導士・天降聖光醒腦巴掌！",
    handType: "healer",
    castTime: 0,
    hits: [{ anim: "anim-overhead", delay: 0, dur: 1180, impact: 560, y: 0, swoosh: "cyan" }],
    marker: "✚",
    particle: "heal",
    hitClass: "hit",
    bumpClass: "bump",
    lbGain: 50,
    dmgRange: [11000, 21500],
    tagText: "聖光醒腦制裁",
    sfx: "normal",
    emote: (p, t) => `${p}戴上白魔天使聖手套，從天而降把吃滿機制的${t}拍醒！`
  },
  {
    name: "莫古力・絨毛肉球連拍庫啵！",
    handType: "moogle",
    castTime: 0,
    hits: [
      { anim: "anim-right", delay: 0,   dur: 960, impact: 450, y: -12, swoosh: "cyan", handType: "moogle" },
      { anim: "anim-left",  delay: 240, dur: 960, impact: 450, y: 14,  swoosh: "gold", handType: "moogle" }
    ],
    marker: "🎀",
    particle: "cyan",
    hitClass: "hit",
    bumpClass: "bump",
    lbGain: 55,
    dmgRange: [14500, 24000],
    tagText: "KUPO HIT!!",
    sfx: "normal",
    emote: (p, t) => `${p}戴上莫古力肉球手套，左右開弓拍了${t}兩巴掌庫啵！`
  },
  {
    name: "陸行鳥・黃金羽翼疾風連拍！",
    handType: "chocobo",
    castTime: 0,
    hits: [
      { anim: "anim-left",  delay: 0,   dur: 920, impact: 430, y: -10, swoosh: "gold", handType: "chocobo" },
      { anim: "anim-right", delay: 220, dur: 920, impact: 430, y: 12,  swoosh: "cyan", handType: "chocobo" }
    ],
    marker: "🐥",
    particle: "crit",
    hitClass: "hit",
    bumpClass: "bump",
    lbGain: 55,
    dmgRange: [16000, 26000],
    tagText: "KWEH SLAP!!",
    sfx: "normal",
    emote: (p, t) => `${p}套上陸行鳥黃金羽翼巨爪，對${t}賞出高速拍翅巴掌！`
  },
  {
    name: "賢者・浮游炮四連雷射醒腦！",
    handType: "sage",
    castTime: 0,
    hits: [
      { anim: "anim-right", delay: 0,   dur: 880, impact: 410, y: -16, swoosh: "cyan", handType: "sage" },
      { anim: "anim-left",  delay: 190, dur: 880, impact: 410, y: 16,  swoosh: "cyan", handType: "sage" }
    ],
    marker: "💠",
    particle: "heal",
    hitClass: "hit",
    bumpClass: "bump",
    lbGain: 55,
    dmgRange: [17500, 27500],
    tagText: "PNEUMA SLAP!!",
    sfx: "normal",
    emote: (p, t) => `${p}展開四把賢具浮游炮，對${t}施展精準乙太巴掌制裁！`
  },
  {
    name: "忍者・影分身苦無連環巴掌！",
    handType: "ninja",
    castTime: 0,
    hits: [
      { anim: "anim-right", delay: 0,   dur: 860, impact: 400, y: -14, swoosh: "cyan", handType: "ninja" },
      { anim: "anim-left",  delay: 170, dur: 860, impact: 400, y: 14,  swoosh: "fire", handType: "ninja" },
      { anim: "anim-right", delay: 340, dur: 860, impact: 400, y: -2,  swoosh: "gold", handType: "ninja" }
    ],
    marker: "🌀",
    particle: "cyan",
    hitClass: "hit",
    bumpClass: "bump",
    lbGain: 65,
    dmgRange: [15500, 25500],
    tagText: "影分身連擊",
    sfx: "normal",
    emote: (p, t) => `${p}結印召喚影分身，戴著甲賀忍手甲對${t}賞出高速連環巴掌！`
  },
  {
    name: "仙人掌・千針刺麻痺痛擊！",
    handType: "cactuar",
    castTime: 0,
    hits: [{ anim: "anim-right", delay: 0, dur: 1080, impact: 520, y: 0, swoosh: "gold" }],
    marker: "🌵",
    particle: "heal",
    hitClass: "hit-crit",
    bumpClass: "bump",
    lbGain: 60,
    dmgRange: [30000, 48000],
    tagText: "10,000 NEEDLES!!",
    sfx: "normal",
    emote: (p, t) => `${p}舉起帶刺仙人掌巨掌，一巴掌把${t}拍得全身發麻！`
  },
  {
    name: "藍魔導士・巨無霸鹹魚甩臉！",
    handType: "fish",
    castTime: 0,
    hits: [{ anim: "anim-left", delay: 0, dur: 1120, impact: 540, y: 0, swoosh: "cyan" }],
    marker: "🐟",
    particle: "cyan",
    hitClass: "hit-knockback",
    bumpClass: "bump-heavy",
    lbGain: 60,
    dmgRange: [36000, 56000],
    tagText: "FLYING SARDINE!!",
    sfx: "knockback",
    emote: (p, t) => `${p}掏出一整條藍魔導士大鹹魚，朝${t}臉上狠狠甩了一記巴掌！`
  },
  {
    name: "烹調師・鑄鐵平底鍋天降制裁！",
    handType: "fryingpan",
    castTime: 260,
    hits: [{ anim: "anim-overhead", delay: 0, dur: 1180, impact: 560, y: 0, swoosh: "fire" }],
    marker: "🍳",
    particle: "fire",
    hitClass: "hit-crit",
    bumpClass: "bump-heavy",
    lbGain: 65,
    dmgRange: [42000, 65000],
    tagText: "CULINARIAN SMASH!!",
    sfx: "knockback",
    emote: (p, t) => `${p}抄起剛煎好荷包蛋的鑄鐵平底鍋，當頭給${t}來了一記清脆響聲！`
  },
  {
    name: "龍騎士・蒼天龍鱗昇龍擊飛！",
    handType: "dragoon",
    castTime: 340,
    hits: [{ anim: "anim-uppercut", delay: 0, dur: 1150, impact: 540, y: 10, swoosh: "cyan" }],
    marker: "🐉",
    particle: "cyan",
    hitClass: "hit-knockback",
    bumpClass: "bump-heavy",
    lbGain: 65,
    dmgRange: [44000, 68000],
    tagText: "DRAGON KNOCKBACK!!",
    sfx: "knockback",
    emote: (p, t) => `${p}穿著蒼天龍鱗臂甲，一記昇龍巴掌把${t}直接拍飛上天！`
  },
  {
    name: "武僧・紅蓮夢幻鬥舞三連擊！",
    handType: "monk",
    castTime: 0,
    hits: [
      { anim: "anim-right",    delay: 0,   dur: 880, impact: 410, y: -18, swoosh: "fire", handType: "monk" },
      { anim: "anim-left",     delay: 190, dur: 880, impact: 410, y: 16,  swoosh: "fire", handType: "monk" },
      { anim: "anim-uppercut", delay: 380, dur: 960, impact: 460, y: 0,   swoosh: "gold", handType: "monk" }
    ],
    marker: "🔥",
    particle: "fire",
    hitClass: "hit-uppercut",
    bumpClass: "bump-heavy",
    lbGain: 75,
    dmgRange: [26000, 42000],
    tagText: "紅蓮疾風連擊",
    sfx: "crit",
    emote: (p, t) => `${p}開啟紅蓮極意，用燃燒拳套對${t}使出超高速夢幻鬥舞巴掌！`
  },
  {
    name: "機工士・過熱整備鑽頭重巴掌！",
    handType: "machinist",
    castTime: 300,
    hits: [{ anim: "anim-crit", delay: 0, dur: 1180, impact: 580, y: 0, swoosh: "gold" }],
    marker: "⚙️",
    particle: "crit",
    hitClass: "hit-knockback",
    bumpClass: "bump-heavy",
    lbGain: 70,
    dmgRange: [58000, 89000],
    tagText: "OVERHEAT DRILL!!",
    sfx: "knockback",
    emote: (p, t) => `${p}啟動整備過熱模式，用黃銅機械義手對${t}轟出一發必中暴擊巴掌！`
  },
  {
    name: "暗黑騎士・渾沌利爪一擊必殺！！",
    handType: "drk",
    castTime: 460,
    hits: [{ anim: "anim-crit", delay: 0, dur: 1280, impact: 660, y: -6, swoosh: "fire" }],
    marker: "💀",
    particle: "crit",
    hitClass: "hit-crit",
    bumpClass: "bump-heavy",
    lbGain: 85,
    dmgRange: [98000, 159999],
    tagText: "DIRECT CRITICAL!!",
    sfx: "crit",
    emote: (p, t) => `${p}釋放暗黑血氣，揮動渾沌利爪護手對${t}打出毀滅性暴擊直擊！！`
  }
];

// ============================================================
// 新增招式 (使用新手掌造型 + 新動作軌道)
// 新動作：anim-spin 旋風 / anim-diag 斜劈 / anim-jab 直拳 / anim-zoom 由遠而近 / anim-pat 連拍 / anim-slam 斜角重砸
// 新受擊：hit-squash 壓扁 / hit-spin 轉圈 / hit-dizzy 頭暈冒星
// ============================================================
SLAP_STYLES.push(
  {
    name: "台灣限定・藍白拖教育連拍！",
    handType: "slipper", castTime: 0,
    hits: [
      { anim: "anim-diag", delay: 0,   dur: 1100, impact: 570, y: -6, swoosh: "cyan", handType: "slipper" },
      { anim: "anim-diag", delay: 260, dur: 1100, impact: 570, y: 10, swoosh: "gold", handType: "slipper" }
    ],
    marker: "🩴", particle: "cyan", hitClass: "hit-spin", bumpClass: "bump",
    lbGain: 60, dmgRange: [20000, 33000], tagText: "BLUE-WHITE SLAP!!", sfx: "normal",
    ono: ["啪嘰！", "啪啪！", "拖鞋掌！"],
    emote: (p, t) => `${p}脫下一隻藍白拖，朝${t}臉上連甩兩下，熟悉的阿嬤式教育聲響起！`
  },
  {
    name: "舞者・鐵扇華爾滋三連拍！",
    handType: "fan", castTime: 0,
    hits: [
      { anim: "anim-spin",  delay: 0,   dur: 1200, impact: 600, y: -8, swoosh: "fire", handType: "fan" },
      { anim: "anim-left",  delay: 330, dur: 940,  impact: 450, y: 12, swoosh: "gold", handType: "fan" },
      { anim: "anim-right", delay: 620, dur: 940,  impact: 450, y: -4, swoosh: "fire", handType: "fan" }
    ],
    marker: "💃", particle: "crit", hitClass: "hit-dizzy", bumpClass: "bump",
    lbGain: 70, dmgRange: [17000, 28000], tagText: "STANDARD FINISH!!", sfx: "normal",
    ono: ["唰！", "啪唰！", "咻啪！"],
    emote: (p, t) => `${p}展開鐵扇跳起標準舞步，對${t}華麗地拍出三連巴掌，還附贈華爾滋旋轉！`
  },
  {
    name: "學者・厚重魔導書砸臉！",
    handType: "book", castTime: 300,
    hits: [{ anim: "anim-slam", delay: 0, dur: 1150, impact: 530, y: 0, swoosh: "cyan", handType: "book" }],
    marker: "📖", particle: "heal", hitClass: "hit-squash", bumpClass: "bump-heavy",
    lbGain: 65, dmgRange: [38000, 60000], tagText: "BOOK OF KNOWLEDGE!!", sfx: "knockback",
    ono: ["咚！", "啪沙！", "知識的重量！"],
    emote: (p, t) => `${p}翻開三公斤重的魔導書，把${t}的臉當成書籤夾進去了！`
  },
  {
    name: "鍛冶師・大鐵鎚叮噹校正！",
    handType: "hammer", castTime: 380,
    hits: [{ anim: "anim-overhead", delay: 0, dur: 1200, impact: 570, y: 0, swoosh: "fire", handType: "hammer" }],
    marker: "🔨", particle: "fire", hitClass: "hit-squash", bumpClass: "bump-heavy",
    lbGain: 75, dmgRange: [55000, 85000], tagText: "FORGE HAMMER!!", sfx: "knockback",
    ono: ["叮噹！", "噹——！", "鏘！！"],
    emote: (p, t) => `${p}掄起鍛冶師大鐵鎚，叮噹一聲把${t}的腦袋校正回正確的形狀！`
  },
  {
    name: "園藝師・大白蘿蔔連環拍！",
    handType: "radish", castTime: 0,
    hits: [
      { anim: "anim-pat", delay: 0,   dur: 640, impact: 190, y: -4, swoosh: "gold", handType: "radish" },
      { anim: "anim-pat", delay: 230, dur: 640, impact: 190, y: 6,  swoosh: "cyan", handType: "radish" },
      { anim: "anim-pat", delay: 460, dur: 640, impact: 190, y: -2, swoosh: "gold", handType: "radish" }
    ],
    marker: "🌱", particle: "heal", hitClass: "hit-dizzy", bumpClass: "bump",
    lbGain: 65, dmgRange: [14000, 23000], tagText: "TURNIP PAT!!", sfx: "normal",
    ono: ["脆啪！", "蘿蔔！", "啪蘿蔔！"],
    emote: (p, t) => `${p}從菜園拔出一條大白蘿蔔，對${t}啪啪啪連拍三下，蘿蔔還一臉無辜！`
  },
  {
    name: "占星術士・命運塔羅牌彈臉！",
    handType: "card", castTime: 0,
    hits: [
      { anim: "anim-jab", delay: 0,   dur: 800, impact: 400, y: -10, swoosh: "gold", handType: "card" },
      { anim: "anim-jab", delay: 200, dur: 800, impact: 400, y: 8,   swoosh: "cyan", handType: "card" },
      { anim: "anim-jab", delay: 400, dur: 800, impact: 400, y: -2,  swoosh: "gold", handType: "card" }
    ],
    marker: "🃏", particle: "crit", hitClass: "hit-spin", bumpClass: "bump",
    lbGain: 70, dmgRange: [16000, 26000], tagText: "ARCANA DRAW!!", sfx: "normal",
    ono: ["咻咻！", "嘶啪！", "抽牌！"],
    emote: (p, t) => `${p}抽出三張塔羅牌「命運之輪」，唰唰唰朝${t}臉上彈飛過去！`
  },
  {
    name: "金碟遊樂場・MGP 金幣雨！",
    handType: "coin", castTime: 0,
    hits: [
      { anim: "anim-pat", delay: 0,   dur: 640, impact: 190, y: -8, swoosh: "gold", handType: "coin" },
      { anim: "anim-pat", delay: 180, dur: 640, impact: 190, y: 8,  swoosh: "gold", handType: "coin" },
      { anim: "anim-pat", delay: 360, dur: 640, impact: 190, y: -4, swoosh: "gold", handType: "coin" },
      { anim: "anim-pat", delay: 540, dur: 640, impact: 190, y: 4,  swoosh: "gold", handType: "coin" }
    ],
    marker: "💰", particle: "crit", hitClass: "hit-dizzy", bumpClass: "bump",
    lbGain: 75, dmgRange: [13000, 21000], tagText: "MGP +9999!!", sfx: "normal",
    ono: ["叮鈴鈴！", "鏘！", "MGP！"],
    emote: (p, t) => `${p}把一整袋 MGP 金幣一枚一枚甩到${t}臉上，這就是有錢人的巴掌！`
  },
  {
    name: "歐米茄・火箭拳超電磁砲！！",
    handType: "omega", castTime: 520,
    hits: [{ anim: "anim-zoom", delay: 0, dur: 1000, impact: 520, y: 0, swoosh: "cyan", handType: "omega" }],
    marker: "🚀", particle: "crit", hitClass: "hit-knockback", bumpClass: "bump-heavy",
    lbGain: 85, dmgRange: [92000, 145000], tagText: "ROCKET PUNCH!!", sfx: "crit",
    ono: ["轟——！", "BZZT!", "BOOM!"],
    emote: (p, t) => `${p}啟動歐米茄火箭拳，鑽頭似的鐵拳破空而來把${t}轟出畫面！！`
  },
  {
    name: "冒險者小隊・全員集合巴掌！",
    handType: "gauntlet", castTime: 240,
    hits: [
      { anim: "anim-right", delay: 0,   dur: 900,  impact: 420, y: -14, swoosh: "cyan", handType: "chocobo" },
      { anim: "anim-left",  delay: 200, dur: 900,  impact: 420, y: 14,  swoosh: "gold", handType: "moogle" },
      { anim: "anim-jab",   delay: 400, dur: 800,  impact: 400, y: 0,   swoosh: "fire", handType: "cactuar" },
      { anim: "anim-diag",  delay: 620, dur: 1100, impact: 570, y: -6,  swoosh: "gold", handType: "slipper" }
    ],
    marker: "🎉", particle: "lb", hitClass: "hit-uppercut", bumpClass: "bump-heavy",
    lbGain: 80, dmgRange: [72000, 112000], tagText: "PARTY FINISHER!!", sfx: "crit",
    ono: ["全員集合！", "啪啪啪啪！", "團隊合作！"],
    emote: (p, t) => `${p}召喚陸行鳥、莫古力、仙人掌和藍白拖大軍，對${t}打出全員集合巴掌！`
  },
  {
    name: "聖騎士・先鋒旋風盾拍！",
    handType: "gauntlet", castTime: 0,
    hits: [{ anim: "anim-spin", delay: 0, dur: 1200, impact: 600, y: -6, swoosh: "cyan", handType: "gauntlet" }],
    marker: "🛡️", particle: "cyan", hitClass: "hit-spin", bumpClass: "bump-heavy",
    lbGain: 60, dmgRange: [28000, 44000], tagText: "VANGUARD SPIN!!", sfx: "crit",
    ono: ["旋風啪！", "咻咻啪！"],
    emote: (p, t) => `${p}原地轉了三圈蓄滿離心力，一記旋風護手拍把${t}轉成陀螺！`
  },
  {
    name: "莫古力・肉球鼓點連打庫啵！",
    handType: "moogle", castTime: 0,
    hits: [
      { anim: "anim-pat", delay: 0,   dur: 640, impact: 190, y: -6, swoosh: "cyan", handType: "moogle" },
      { anim: "anim-pat", delay: 170, dur: 640, impact: 190, y: 8,  swoosh: "gold", handType: "moogle" },
      { anim: "anim-pat", delay: 340, dur: 640, impact: 190, y: -2, swoosh: "cyan", handType: "moogle" },
      { anim: "anim-pat", delay: 510, dur: 640, impact: 190, y: 6,  swoosh: "gold", handType: "moogle" }
    ],
    marker: "🎀", particle: "cyan", hitClass: "hit-squash", bumpClass: "bump",
    lbGain: 70, dmgRange: [15000, 24000], tagText: "KUPO DRUMROLL!!", sfx: "normal",
    ono: ["庫啵！", "啵啵啵！", "咚咚！"],
    emote: (p, t) => `${p}戴上肉球手套對${t}打起了莫古力鼓點，庫啵庫啵庫啵庫啵！`
  },
  {
    name: "陸行鳥・俯衝撲擊 KWEH！",
    handType: "chocobo", castTime: 0,
    hits: [{ anim: "anim-zoom", delay: 0, dur: 1000, impact: 520, y: 0, swoosh: "gold", handType: "chocobo" }],
    marker: "🐥", particle: "crit", hitClass: "hit-knockback", bumpClass: "bump-heavy",
    lbGain: 65, dmgRange: [40000, 62000], tagText: "KWEH DIVE!!", sfx: "knockback",
    ono: ["KWEH！！", "撲通！", "啪咚！"],
    emote: (p, t) => `${p}駕著陸行鳥從天而降，連人帶鳥整個撲在${t}臉上！`
  }
);

// ============================================================
// 打擊特效：擬聲文字 / 紅色手印 / 頭暈冒星
// ============================================================
const ONO_DEFAULT = {
  normal:    ["啪！", "啪啪！", "咻——啪！", "啵！", "啪嘰！"],
  crit:      ["砰！！", "KAPOW!", "轟！", "啪轟！"],
  knockback: ["轟隆！", "BOOM!", "砰砰！！", "飛啦～"],
  lb:        ["究極啪！！", "天崩地裂！", "KO!!!"]
};
const ONO_COLORS = [
  ["#fde047", "#b91c1c"], ["#ffffff", "#7c3aed"], ["#fb7185", "#1e1b4b"],
  ["#5eead4", "#134e4a"], ["#fdba74", "#7f1d1d"], ["#a5b4fc", "#1e1b4b"]
];

function spawnImpactText(cfg, isLb, offsetX = 0){
  const layer = $("dmgLayer");
  if (!layer) return;
  const pool = (cfg.ono && cfg.ono.length) ? cfg.ono : (ONO_DEFAULT[isLb ? "lb" : cfg.sfx] || ONO_DEFAULT.normal);
  const el = document.createElement("div");
  el.className = "impact-text";
  el.textContent = pool[rand(pool.length)];
  const [fill, stroke] = ONO_COLORS[rand(ONO_COLORS.length)];
  el.style.setProperty("--fill", fill);
  el.style.setProperty("--stroke", stroke);
  el.style.setProperty("--rot", (rand(41) - 20) + "deg");
  el.style.left = `calc(50% + ${offsetX + rand(180) - 90}px)`;
  el.style.top = (60 + rand(150)) + "px";
  if (isLb || cfg.sfx === "crit" || cfg.sfx === "knockback") el.classList.add("big");
  layer.appendChild(el);
  setTimeout(() => el.remove(), 900);
}

const PALM_SVG = `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg"><g fill="rgba(239,35,60,.78)">
  <ellipse cx="50" cy="82" rx="30" ry="30"/>
  <ellipse cx="22" cy="48" rx="8" ry="20" transform="rotate(-14 22 48)"/>
  <ellipse cx="40" cy="30" rx="8" ry="23" transform="rotate(-4 40 30)"/>
  <ellipse cx="60" cy="30" rx="8" ry="23" transform="rotate(4 60 30)"/>
  <ellipse cx="78" cy="48" rx="8" ry="20" transform="rotate(14 78 48)"/>
  <ellipse cx="86" cy="82" rx="8" ry="18" transform="rotate(48 86 82)"/></g></svg>`;

function spawnPalmPrint(){
  const wrap = $("photoWrap");
  if (!wrap || Math.random() > 0.8) return;
  const el = document.createElement("div");
  el.className = "palm-print";
  el.innerHTML = PALM_SVG;
  el.style.left = (22 + rand(40)) + "%";
  el.style.top = (18 + rand(36)) + "%";
  el.style.setProperty("--rot", (rand(70) - 35) + "deg");
  el.style.setProperty("--sz", (70 + rand(40)) + "px");
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 1900);
}

function spawnDizzyStars(){
  const wrap = $("photoWrap");
  if (!wrap) return;
  wrap.querySelectorAll(".dizzy-stars").forEach(e => e.remove());
  const el = document.createElement("div");
  el.className = "dizzy-stars";
  ["⭐", "💫", "⭐", "💫", "✨"].forEach((ch, i) => {
    const s = document.createElement("span");
    s.textContent = ch;
    s.style.setProperty("--a", (i * 72) + "deg");
    el.appendChild(s);
  });
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 1600);
}

let lastStyleIdx = -1;

function runSlapSequence(cfg, isLb = false){
  if (busy) return;
  busy = true;
  $("slapBtn").disabled = true;

  const stage = $("stage"), wrap = $("photoWrap"), card = $("card");
  const goofy = $("goofy"), tpl = $("hand");
  goofy.classList.remove("show");
  clearFx(stage);

  $("aetherRing").classList.add("active");
  const marker = $("overheadMarker");
  marker.textContent = cfg.marker;
  marker.classList.remove("show"); void marker.offsetWidth; marker.classList.add("show");

  const startAttack = () => {
    $("castbar").classList.remove("active");
    if (isLb){
      document.body.classList.add("lb-flash");
      setTimeout(() => document.body.classList.remove("lb-flash"), 480);
    }

    const totalHits = cfg.hits.length;
    let maxEnd = 0;

    cfg.hits.forEach((step, idx) => {
      const h = idx === 0 ? tpl : document.createElement("div");
      if (idx > 0) stage.appendChild(h);

      const svgKey = step.handType || cfg.handType || "gauntlet";
      h.innerHTML = HAND_SVGS[svgKey] || HAND_SVGS.gauntlet;
      h.className = "hand" + (idx > 0 ? " clone" : "");
      h.style.setProperty("--d", (step.delay / 1000) + "s");
      h.style.setProperty("--dur", (step.dur / 1000) + "s");
      h.style.setProperty("--y", (step.y || 0) + "px");
      void h.offsetWidth;
      h.classList.add(step.anim);

      const sw = document.createElement("div");
      sw.className = `swoosh ${step.swoosh || "cyan"} run`;
      sw.style.setProperty("--d", (step.delay / 1000) + "s");
      sw.style.setProperty("--dur", (step.dur / 1000) + "s");
      sw.style.setProperty("--y", (step.y || 0) + "px");
      stage.appendChild(sw);

      const hitAt = step.delay + step.impact;
      maxEnd = Math.max(maxEnd, step.delay + step.dur);

      setTimeout(() => {
        const target = DATA[current];
        wrap.classList.remove("hit", "hit-crit", "hit-knockback", "hit-uppercut", "hit-squash", "hit-spin", "hit-dizzy");
        void wrap.offsetWidth;
        wrap.classList.add(cfg.hitClass || "hit");

        card.classList.remove("bump", "bump-heavy");
        void card.offsetWidth;
        card.classList.add(cfg.bumpClass || "bump");

        let dmgVal = cfg.dmgRange[0] + rand(cfg.dmgRange[1] - cfg.dmgRange[0]);
        const luckyCrit = !isLb && cfg.sfx !== "crit" && Math.random() < 0.18;
        if (luckyCrit) dmgVal = Math.round(dmgVal * 1.65);

        const willKo = (targetHp - dmgVal) <= 0;
        const isDramatic = isLb || cfg.sfx === "crit" || cfg.sfx === "knockback" || luckyCrit || willKo;
        playHitSfx(cfg.sfx, idx === 0, svgKey, isDramatic);
        if (willKo) setTimeout(playVictoryChime, 260);
        spawnParticles(cfg.particle, isLb ? 52 : 26);
        spawnImpactText(cfg, isLb, (idx - (totalHits - 1) / 2) * 52);
        spawnPalmPrint();
        if ((cfg.hitClass || "") === "hit-dizzy") spawnDizzyStars();

        const dmgStyle = isLb ? "lb" : ((cfg.sfx === "crit" || luckyCrit) ? "crit" : "normal");
        spawnDamageText({
          label: luckyCrit ? `LUCKY CRIT!! ${cfg.tagText}` : cfg.tagText,
          damage: dmgVal.toLocaleString() + (dmgStyle === "crit" || dmgStyle === "lb" ? "!" : ""),
          style: dmgStyle,
          offsetX: (idx - (totalHits - 1) / 2) * 52
        });

        counts[current] = (counts[current] || 0) + 1;
        comboStreak += 1;
        const badge = $("comboBadge");
        if (badge){
          badge.textContent = `🔥 ${comboStreak} 連擊`;
          badge.classList.toggle("show", comboStreak >= 2);
        }
        updateCount();
        updateDebuffTray();
        applyDamageToHp(dmgVal);

        if (idx === 0){
          addChat(cfg.emote(playerName, target.usr_name), isLb ? "lb" : "emote");
        }

        if (idx === totalHits - 1){
          const lines = splitGoofy(currentLook.user_Goofy);
          const line = lines[rand(lines.length)] || "啪！";
          goofy.textContent = "";
          const who = document.createElement("span");
          who.className = "who"; who.textContent = `${playerName} [${cfg.name.split("・")[0]}]：`;
          goofy.append(who, line);
          fitGoofy();
          goofy.classList.add("show");
          if (totalHits > 1) addChat(`★ ${totalHits} 連巴掌達成！`, "combo");
          addChat(`${playerName}：${line}`, "tell");
        }
      }, hitAt);
    });

    setTimeout(() => {
      tpl.className = "hand";
      clearFx(stage);
      $("aetherRing").classList.remove("active");
      if (!isLb) updateLbGauge(cfg.lbGain);
      else updateLbGauge(0);

      // 若目標血量歸零 (<= 0)，停留短暫時間讓玩家看完吐槽後自動切換到冷卻佇列之外的新目標
      if (autoNextPending && DATA.length > 1){
        const defeatedName = DATA[current].usr_name;
        addChat(`💀 ${defeatedName} 體力歸零倒地，暫時下場休息，切換下一位挑戰者！`, "sys");
        setTimeout(() => {
          render(randomIndex());
          addChat(`已將 ${DATA[current].usr_name} 設為新目標（HP ${maxHp.toLocaleString()}）。`, "sys");
          busy = false;
          $("slapBtn").disabled = false;
        }, 1250);
      } else {
        busy = false;
        $("slapBtn").disabled = false;
      }
    }, maxEnd + 60);
  };

  if (cfg.castTime > 0){
    const cb = $("castbar"), cf = $("castFill");
    $("castName").textContent = `詠唱：${cfg.name}`;
    cf.style.transition = "none";
    cf.style.width = "0%";
    cb.classList.add("active");
    void cf.offsetWidth;
    cf.style.transition = `width ${cfg.castTime}ms linear`;
    cf.style.width = "100%";
    setTimeout(startAttack, cfg.castTime);
  } else {
    startAttack();
  }
}

function slap(){
  if (busy) return;
  if (lbGauge >= 300){
    lbGauge = 0;
    updateLbGauge(0);
    const lbConfig = {
      name: "LB3・海德林水晶究極巴掌！！",
      handType: "crystal",
      castTime: 620,
      hits: [
        { anim: "anim-right",    delay: 0,   dur: 860,  impact: 400, y: -20, swoosh: "cyan", handType: "drk" },
        { anim: "anim-left",     delay: 180, dur: 860,  impact: 400, y: 18,  swoosh: "fire", handType: "fryingpan" },
        { anim: "anim-uppercut", delay: 360, dur: 900,  impact: 430, y: 0,   swoosh: "gold", handType: "fish" },
        { anim: "anim-overhead", delay: 560, dur: 1180, impact: 550, y: 0,   swoosh: "gold", handType: "crystal" }
      ],
      marker: "👑",
      particle: "lb",
      hitClass: "hit-crit",
      bumpClass: "bump-heavy",
      lbGain: 0,
      dmgRange: [120000, 249999],
      tagText: "LIMIT BREAK LV.3!!",
      sfx: "lb",
      emote: (p, t) => `⚡ ${p}消耗滿格極限技量表，召喚「海德林母水晶巨神掌」對${t}轟出究極巴掌！！`
    };
    runSlapSequence(lbConfig, true);
    return;
  }

  let idx = rand(SLAP_STYLES.length);
  if (SLAP_STYLES.length > 1 && idx === lastStyleIdx){
    idx = (idx + 1 + rand(SLAP_STYLES.length - 1)) % SLAP_STYLES.length;
  }
  lastStyleIdx = idx;
  runSlapSequence(SLAP_STYLES[idx], false);
}

// 隨機選人：優先排除最近登場或剛被打倒的對象，確保被打死的人不會很快又出現
function randomIndex(){
  if (DATA.length < 2) return 0;
  const candidates = [];
  for (let idx = 0; idx < DATA.length; idx++){
    if (idx !== current && !recentTargetQueue.includes(idx)){
      candidates.push(idx);
    }
  }
  if (candidates.length > 0){
    return candidates[rand(candidates.length)];
  }
  // 若所有人都已在冷卻佇列中，挑最早下場（最久沒出現）的那位
  const oldest = recentTargetQueue.find(idx => idx !== current);
  if (oldest !== undefined) return oldest;
  let i;
  do { i = rand(DATA.length); } while (i === current);
  return i;
}

$("randomBtn").onclick = () => {
  if (busy) return;
  render(randomIndex());
  addChat(`已將 ${DATA[current].usr_name} 設為目標（HP ${maxHp.toLocaleString()}）。`, "sys");
};

document.addEventListener("keydown", e => {
  if (e.code === "Space" && document.activeElement !== $("playerName") && $("splash").classList.contains("hide")){
    e.preventDefault();
    slap();
  }
});

$("bgmBtn").onclick = () => {
  bgmEnabled = !bgmEnabled;
  if (bgmEnabled && !muted) startBgm();
  else stopBgm();
  $("bgmBtn").textContent = bgmEnabled ? "🎵 音樂開" : "🎵 音樂關";
};

$("nextBgmBtn").onclick = () => { if (!muted && bgmEnabled) nextBgm(); };

$("voiceBtn").onclick = () => {
  voiceEnabled = !voiceEnabled;
  if (!voiceEnabled && activeVoice){
    try { activeVoice.pause(); activeVoice.currentTime = 0; duckBgm(false); } catch(e){}
  }
  $("voiceBtn").textContent = voiceEnabled ? "🗣️ 哀號開" : "🤐 哀號關";
};

$("muteBtn").onclick = () => {
  muted = !muted;
  if (muted){
    stopBgm();
    if (activeVoice){
      try { activeVoice.pause(); activeVoice.currentTime = 0; duckBgm(false); } catch(e){}
    }
  } else if (bgmEnabled){
    startBgm();
  }
  $("muteBtn").textContent = muted ? "🔇 總音量關" : "🔊 總音量開";
};

$("slapBtn").onclick = () => {
  if (!muted && bgmEnabled && !bgmTimer) startBgm();
  slap();
};

// 進入大賽
try { playerName = localStorage.getItem("slapPlayerName") || playerName; } catch(e){}
$("playerName").value = playerName === "無名光之戰士" ? "" : playerName;
function enterGame(){
  playerName = $("playerName").value.trim() || "無名光之戰士";
  try { localStorage.setItem("slapPlayerName", playerName); } catch(e){}
  $("splash").classList.add("hide");
  resizeCanvas();
  if (!muted && bgmEnabled) startBgm();
  addChat("歡迎來到 FF14自己打不要噗街 惡搞賞巴掌大賽。純屬惡搞，不要放在心上。", "sys");
  addChat(`已將 ${DATA[current].usr_name} 設為目標（HP ${maxHp.toLocaleString()}）。`, "sys");
}
$("enter").onclick = enterGame;
$("playerName").addEventListener("keydown", e => { if (e.key === "Enter") enterGame(); });
render(Math.floor(Math.random() * DATA.length));
updateLbGauge(0);
