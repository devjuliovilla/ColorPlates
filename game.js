/* ColorPlates — juego de acomodar colores para niños
 * Regla: arrastra la pieza de arriba de un plato y suéltala en un plato vacío
 * o encima de una pieza del mismo color. Gana cuando cada plato tiene 4 iguales.
 */
(() => {
  'use strict';

  const CAP = 4; // piezas por plato
  // El orden importa: los primeros niveles usan los colores más distintos entre sí
  const COLORS = [
    { c: '#FF6B6B', l: '#FFB3B3', d: '#D94848' }, // rojo
    { c: '#4DABF7', l: '#B5DEFF', d: '#1C7ED6' }, // azul
    { c: '#FFD43B', l: '#FFF3B0', d: '#DDAA00' }, // amarillo
    { c: '#69DB7C', l: '#C3F5CB', d: '#37B24D' }, // verde
    { c: '#B197FC', l: '#E0D6FF', d: '#845EF7' }, // morado
    { c: '#FFA94D', l: '#FFD5A8', d: '#E0822A' }, // naranja
    { c: '#F783AC', l: '#FFC9DE', d: '#D6336C' }, // rosa
    { c: '#38D9A9', l: '#B2F5E0', d: '#0CA678' }, // turquesa
    { c: '#B07A4F', l: '#DDB892', d: '#7F5539' }, // café
    { c: '#ADB5BD', l: '#E9ECEF', d: '#7B838C' }, // gris
  ];
  // Cada nivel tiene más platos y más colores. Siempre sobran 2 platos de espacio.
  const LEVELS = [
    { colors: 3 },  // nivel 1: 5 platos
    { colors: 4 },  // nivel 2: 6 platos
    { colors: 5 },  // nivel 3: 7 platos
    { colors: 6 },  // nivel 4: 8 platos
    { colors: 8 },  // nivel 5: 10 platos
    { colors: 10 }, // nivel 6: 12 platos
  ].map((L, i) => ({ n: i + 1, colors: L.colors, plates: L.colors + 2 }));
  const IDLE_HINT_MS = 12000;

  const $ = (s) => document.querySelector(s);
  const boardEl = $('#board');
  const movesEl = $('#moves');
  const undoBtn = $('#undo');
  const hintBtn = $('#hint');
  const newBtn = $('#new');
  const soundBtn = $('#sound');
  const overlay = $('#overlay');
  const winText = $('#winText');
  const winTitle = $('#winTitle');
  const againBtn = $('#again');
  const nextBtn = $('#next');
  const settings = $('#settings');
  const levelsEl = $('#levels');
  const musicBtn = $('#musicToggle');
  const levelPill = $('#levelPill');
  const mainEl = document.querySelector('main');

  let level = 1;
  try { level = Math.min(LEVELS.length, Math.max(1, parseInt(localStorage.getItem('cp-level'), 10) || 1)); } catch (e) { /* nada */ }
  const cfg = () => LEVELS[level - 1];

  let plates = [];      // cada plato es un arreglo de índices de color (abajo → arriba)
  let history = [];
  let moves = 0;
  let won = false;
  let busy = false;     // hay una animación de movimiento en curso
  let selected = null;  // plato elegido con un toque (modo tocar-tocar)
  let drag = null;
  let idleTimer = 0;
  let plateEls = [];
  let slotEls = [];

  /* ---------------- Utilidades ---------------- */
  const rand = (n) => Math.floor(Math.random() * n);
  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = rand(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const topOf = (p) => p[p.length - 1];
  const isComplete = (p) => p.length === CAP && p.every((x) => x === p[0]);
  const isSolved = (ps) => ps.every((p) => p.length === 0 || isComplete(p));
  const clone = (ps) => ps.map((p) => p.slice());

  function canMove(ps, f, t) {
    if (f === t) return false;
    const a = ps[f], b = ps[t];
    if (!a.length || isComplete(a)) return false;
    if (b.length >= CAP) return false;
    return b.length === 0 || topOf(b) === topOf(a);
  }

  /* ---------------- Solucionador ----------------
   * Búsqueda en profundidad con memoria. Sirve para dos cosas:
   * asegurar que cada juego nuevo tenga solución y dar pistas. */
  function solve(start, limit = 25000) {
    const seen = new Set();
    const path = [];
    let nodes = 0;
    const key = (ps) => ps.map((p) => p.join('')).sort().join('|');

    function candidates(ps) {
      const list = [];
      for (let f = 0; f < ps.length; f++) {
        const a = ps[f];
        if (!a.length || isComplete(a)) continue;
        const uniform = a.every((x) => x === a[0]);
        let usedEmpty = false;
        for (let t = 0; t < ps.length; t++) {
          if (!canMove(ps, f, t)) continue;
          const b = ps[t];
          if (b.length === 0) {
            // mover un montón de un solo color a un plato vacío no ayuda
            if (uniform || usedEmpty) continue;
            usedEmpty = true;
            list.push([f, t, 2]);
          } else {
            // preferir juntar colores en platos que ya son de un solo color
            const bUniform = b.every((x) => x === b[0]);
            list.push([f, t, bUniform ? 0 : 1]);
          }
        }
      }
      return list.sort((x, y) => x[2] - y[2]);
    }

    function dfs(ps) {
      if (isSolved(ps)) return true;
      if (++nodes > limit) return null;
      const k = key(ps);
      if (seen.has(k)) return false;
      seen.add(k);
      for (const [f, t] of candidates(ps)) {
        const next = clone(ps);
        next[t].push(next[f].pop());
        path.push([f, t]);
        const r = dfs(next);
        if (r) return true;
        path.pop();
        if (r === null) return null;
      }
      return false;
    }

    const r = dfs(clone(start));
    // camino = tiene solución · false = no tiene · null = no alcanzó a revisar todo
    return r === true ? path : r;
  }

  /* ---------------- Generar un juego ---------------- */
  function randomCounts() {
    // Empezamos con 6 platos llenos y 2 vacíos, y movemos piezas al azar
    // para que también haya platos a medias.
    const { plates: np, colors: nc } = cfg();
    const counts = [];
    for (let i = 0; i < np; i++) counts.push(i < nc ? CAP : 0);
    const steps = Math.ceil(nc / 2) + rand(nc);
    for (let s = 0; s < steps; s++) {
      const from = counts.map((c, i) => (c > 1 ? i : -1)).filter((i) => i >= 0);
      const to = counts.map((c, i) => (c < CAP ? i : -1)).filter((i) => i >= 0);
      const i = from[rand(from.length)];
      const j = to[rand(to.length)];
      if (i === j) continue;
      counts[i]--;
      counts[j]++;
    }
    return shuffle(counts);
  }

  function generate() {
    const { plates: np, colors: nc } = cfg();
    const palette = COLORS.slice(0, nc);
    const minLen = nc + 2; // ni demasiado fácil
    for (let attempt = 0; attempt < 300; attempt++) {
      const counts = randomCounts();
      const empties = counts.filter((c) => c === 0).length;
      const partial = counts.filter((c) => c > 0 && c < CAP).length;
      if (empties < 1 || partial < 2) continue;

      const pieces = shuffle(palette.flatMap((_, i) => Array(CAP).fill(i)));
      const ps = [];
      let k = 0;
      for (const c of counts) {
        ps.push(pieces.slice(k, k + c));
        k += c;
      }
      if (ps.some(isComplete)) continue;
      const sol = solve(ps);
      if (!sol || sol.length < minLen) continue;
      return ps;
    }
    // Respaldo muy improbable: 6 llenos revueltos + 2 vacíos
    const pieces = shuffle(palette.flatMap((_, i) => Array(CAP).fill(i)));
    const ps = [];
    for (let i = 0; i < np; i++) ps.push(i < nc ? pieces.slice(i * CAP, i * CAP + CAP) : []);
    return ps;
  }

  /* ---------------- Sonidos suaves (Web Audio) ---------------- */
  const sfx = (() => {
    let ctx = null;
    let muted = false;
    try { muted = localStorage.getItem('cp-muted') === '1'; } catch (e) { /* sin almacenamiento */ }

    function unlock() {
      if (!ctx) {
        try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
      }
      if (ctx.state === 'suspended') ctx.resume();
    }
    function tone(freq, dur = 0.12, type = 'sine', vol = 0.16, slideTo = null, when = 0) {
      if (muted || !ctx) return;
      const t = ctx.currentTime + when;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.03);
    }
    return {
      unlock,
      pick: () => tone(480, 0.1, 'sine', 0.12, 760),
      drop: () => { tone(760, 0.14, 'sine', 0.16, 360); tone(1200, 0.06, 'triangle', 0.05, null, 0.02); },
      nope: () => tone(240, 0.22, 'triangle', 0.12, 170),
      complete: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'sine', 0.13, null, i * 0.08)),
      win: () => [523, 659, 784, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, null, i * 0.13)),
      toggle() {
        muted = !muted;
        try { localStorage.setItem('cp-muted', muted ? '1' : '0'); } catch (e) { /* nada */ }
        return muted;
      },
      get muted() { return muted; },
      get ctx() { return ctx; },
    };
  })();

  /* ---------------- Música de fondo (bucle chillwave) ----------------
     music.mp3 trae 2 s extra antes y después del bucle (copias del final y del
     inicio). Así el bucle queda exacto aunque el MP3 agregue silencio al codificar. */
  const music = (() => {
    const PAD = 2;                       // segundos extra a cada lado
    const LOOP = 1992282 / 44100;        // duración exacta del bucle
    const VOL = 0.32;
    let on = true;
    try { on = localStorage.getItem('cp-music') !== '0'; } catch (e) { /* nada */ }
    let data = null;                     // ArrayBuffer descargado
    let buffer = null;                   // AudioBuffer decodificado
    let decoding = false;
    let src = null;
    let gain = null;
    let startedAt = 0;                   // ctx.currentTime cuando la posición era 0
    let pos = 0;                         // posición guardada al pausar

    fetch('music.mp3').then((r) => (r.ok ? r.arrayBuffer() : null)).then((ab) => { data = ab; sync(); }).catch(() => {});

    function decode(ctx) {
      if (buffer || decoding || !data) return;
      decoding = true;
      const done = (b) => { buffer = b; decoding = false; sync(); };
      const fail = () => { decoding = false; };
      const p = ctx.decodeAudioData(data.slice(0), done, fail);
      if (p && p.catch) p.catch(fail);
    }

    function play(ctx) {
      if (src) return;
      if (!gain) { gain = ctx.createGain(); gain.connect(ctx.destination); }
      src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.loopStart = PAD;
      src.loopEnd = PAD + LOOP;
      src.connect(gain);
      const t = ctx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(VOL, t + 1.2);
      src.start(t, PAD + pos);
      startedAt = t - pos;
    }

    function stop(ctx) {
      if (!src) return;
      const t = ctx.currentTime;
      pos = (t - startedAt) % LOOP;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      src.stop(t + 0.45);
      src = null;
    }

    // Pone la música en el estado que corresponde (encendida, sin silencio general)
    function sync() {
      const ctx = sfx.ctx;
      if (!ctx) return;                  // aún no hay toque del usuario
      if (!buffer) { decode(ctx); return; }
      if (on && !sfx.muted && !document.hidden) play(ctx); else stop(ctx);
    }

    return {
      sync,
      toggle() {
        on = !on;
        try { localStorage.setItem('cp-music', on ? '1' : '0'); } catch (e) { /* nada */ }
        sync();
        return on;
      },
      get on() { return on; },
      get playing() { return !!src; },
      get loaded() { return !!buffer; },
    };
  })();

  const vibrate = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* nada */ } };

  /* ---------------- Dibujar ---------------- */
  function buildBoard() {
    boardEl.innerHTML = '';
    plateEls = [];
    slotEls = [];
    for (let i = 0; i < cfg().plates; i++) {
      const plate = document.createElement('div');
      plate.className = 'plate';
      plate.dataset.i = i;
      const inner = document.createElement('div');
      inner.className = 'plate-inner';
      const slots = [];
      for (let s = 0; s < CAP; s++) {
        const slot = document.createElement('div');
        slot.className = 'slot';
        inner.appendChild(slot);
        slots.push(slot);
      }
      plate.appendChild(inner);
      boardEl.appendChild(plate);
      plateEls.push(plate);
      slotEls.push(slots);
    }
    layout();
  }

  /* Acomoda los platos en columnas y calcula el tamaño de las piezas
   * para que todo quepa en la pantalla lo más grande posible. */
  function layout() {
    const n = cfg().plates;
    const availW = mainEl.clientWidth - 24;
    const availH = mainEl.clientHeight - 12;
    let best = { ps: 0, cols: n };
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      if (cols > 1 && Math.ceil(n / (cols - 1)) === rows) continue; // misma cantidad de filas con menos columnas
      const w = cols * 1.36 + (cols - 1) * 0.35;
      const h = rows * 4.66 + (rows - 1) * 0.6 + 0.45;
      const ps = Math.min(availW / w, availH / h, 72);
      if (ps > best.ps + 0.5) best = { ps, cols };
    }
    document.documentElement.style.setProperty('--ps', Math.floor(best.ps) + 'px');
    boardEl.style.gridTemplateColumns = `repeat(${best.cols}, auto)`;
  }

  function makePiece(color) {
    const el = document.createElement('div');
    const k = COLORS[color];
    el.className = 'piece';
    el.style.setProperty('--c', k.c);
    el.style.setProperty('--l', k.l);
    el.style.setProperty('--d', k.d);
    el.style.setProperty('--bd', (Math.random() * 5).toFixed(2) + 's');
    el.innerHTML = '<i class="eye l"></i><i class="eye r"></i><i class="mouth"></i>';
    return el;
  }

  function render(opts = {}) {
    let n = 0;
    plates.forEach((p, i) => {
      slotEls[i].forEach((slot, s) => {
        slot.innerHTML = '';
        if (s < p.length) {
          const pc = makePiece(p[s]);
          if (opts.landing && opts.landing.plate === i && opts.landing.slot === s) pc.classList.add('land');
          if (opts.popIn) {
            pc.classList.add('pop-in');
            pc.style.setProperty('--delay', (n++ * 0.035).toFixed(3) + 's');
          }
          slot.appendChild(pc);
        }
      });
      plateEls[i].classList.toggle('done', isComplete(p));
    });
    movesEl.textContent = moves;
    undoBtn.disabled = history.length === 0;
  }

  const topSlotEl = (i) => slotEls[i][Math.max(0, plates[i].length - 1)];
  const topPieceEl = (i) => {
    const n = plates[i].length;
    return n ? slotEls[i][n - 1].firstChild : null;
  };

  function retrigger(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth; // reinicia la animación
    el.classList.add(cls);
    el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
  }

  function markTargets(f) {
    plateEls.forEach((el, i) => el.classList.toggle('can-drop', canMove(plates, f, i)));
  }
  function clearTargets() {
    plateEls.forEach((el) => el.classList.remove('can-drop', 'hover'));
  }

  /* ---------------- Pieza flotante (la que sigue al dedo) ---------------- */
  function makeGhost(color, rect) {
    const g = makePiece(color);
    g.classList.add('ghost');
    g.style.width = rect.width + 'px';
    g.style.height = rect.height + 'px';
    g._w = rect.width;
    g._x = rect.left;
    g._y = rect.top;
    g._s = 1;
    placeGhost(g);
    document.body.appendChild(g);
    return g;
  }
  function placeGhost(g) {
    g.style.transform = `translate3d(${g._x}px, ${g._y}px, 0) scale(${g._s})`;
  }

  // Vuela la pieza flotante hasta un rectángulo, con un pequeño arco.
  function fly(g, rect, { arc = true, duration = 330 } = {}) {
    const x0 = g._x, y0 = g._y, s0 = g._s;
    // usamos el centro del destino para que no importe si el plato está escalado
    const x1 = rect.left + rect.width / 2 - g._w / 2;
    const y1 = rect.top + rect.height / 2 - g._w / 2;
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const lift = arc ? Math.min(90, 25 + dist * 0.25) : 0;
    const mx = (x0 + x1) / 2;
    const my = Math.min(y0, y1) - lift;
    const frames = [
      { transform: `translate3d(${x0}px, ${y0}px, 0) scale(${s0})` },
      { transform: `translate3d(${mx}px, ${my}px, 0) scale(${Math.max(s0, 1.12)})`, offset: 0.5 },
      { transform: `translate3d(${x1}px, ${y1}px, 0) scale(1)` },
    ];
    if (!arc) frames.splice(1, 1);
    const anim = g.animate(frames, {
      duration: Math.min(duration + dist * 0.25, 520),
      easing: 'cubic-bezier(.45,.05,.35,1)',
      fill: 'forwards',
    });
    g._x = x1; g._y = y1; g._s = 1;
    return anim.finished.catch(() => {});
  }

  /* ---------------- Mover piezas ---------------- */
  function doMove(f, t, ghost) {
    const srcEl = topPieceEl(f);
    if (!ghost) {
      const r = topSlotEl(f).getBoundingClientRect();
      ghost = makeGhost(topOf(plates[f]), r);
      ghost._y -= r.height * 0.22; // empieza "levantada" como en el modo tocar
      ghost._s = 1.1;
      placeGhost(ghost);
    }
    srcEl.classList.remove('lifted');
    srcEl.classList.add('hidden');
    busy = true;
    clearTargets();

    const destRect = slotEls[t][plates[t].length].getBoundingClientRect();
    fly(ghost, destRect).then(() => {
      history.push({ plates: clone(plates), moves });
      plates[t].push(plates[f].pop());
      moves++;
      render({ landing: { plate: t, slot: plates[t].length - 1 } });
      ghost.remove();
      sfx.drop();
      vibrate(10);
      busy = false;

      if (isComplete(plates[t])) celebratePlate(t);
      if (isSolved(plates)) win();
      resetIdle();
    });
  }

  function rejectMove(f, t, ghost) {
    sfx.nope();
    if (t >= 0) retrigger(plateEls[t], 'shake');
    clearTargets();
    returnHome(f, ghost);
  }

  function returnHome(f, ghost) {
    const srcEl = topPieceEl(f);
    if (!ghost) {
      srcEl && srcEl.classList.remove('lifted', 'hidden');
      return;
    }
    busy = true;
    fly(ghost, topSlotEl(f).getBoundingClientRect(), { arc: false, duration: 220 }).then(() => {
      ghost.remove();
      srcEl.classList.remove('hidden');
      retrigger(srcEl, 'land');
      busy = false;
    });
  }

  function tryMove(f, t, ghost) {
    if (canMove(plates, f, t)) doMove(f, t, ghost);
    else rejectMove(f, t, ghost);
  }

  function select(i) {
    selected = i;
    const el = topPieceEl(i);
    el && el.classList.add('lifted');
    markTargets(i);
  }
  function deselect() {
    if (selected === null) return;
    const el = topPieceEl(selected);
    el && el.classList.remove('lifted');
    selected = null;
    clearTargets();
  }

  /* ---------------- Toques y arrastre ---------------- */
  function plateAt(x, y) {
    let best = -1, bestD = Infinity;
    const pad = 16;
    plateEls.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad) {
        const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
        if (d < bestD) { bestD = d; best = i; }
      }
    });
    return best;
  }

  function onDown(e) {
    if (won || busy || drag) return;
    sfx.unlock();
    clearHint();
    resetIdle();

    const i = plateAt(e.clientX, e.clientY);

    // Ya había una pieza elegida con un toque: este toque dice a dónde va
    if (selected !== null) {
      const f = selected;
      if (i < 0 || i === f) { deselect(); return; }
      selected = null;
      tryMove(f, i, null);
      return;
    }

    if (i < 0) return;
    const p = plates[i];
    if (!p.length) { retrigger(plateEls[i], 'nudge'); return; }
    if (isComplete(p)) { retrigger(plateEls[i], 'celebrate'); return; }

    e.preventDefault();
    const src = topPieceEl(i);
    const r = topSlotEl(i).getBoundingClientRect();
    const ghost = makeGhost(topOf(p), r);
    src.classList.add('hidden');

    drag = {
      from: i,
      ghost,
      size: r.width,
      sx: e.clientX,
      sy: e.clientY,
      tx: r.left,
      ty: r.top - r.height * 0.22,
      ts: 1.15,
      moved: false,
      id: e.pointerId,
      hover: -1,
      raf: 0,
    };
    markTargets(i);
    sfx.pick();
    vibrate(8);
    drag.raf = requestAnimationFrame(follow);

    window.addEventListener('pointermove', onMoveEv, { passive: false });
    window.addEventListener('pointerup', onUpEv);
    window.addEventListener('pointercancel', onCancelEv);
  }

  // Movimiento suave: la pieza "persigue" al dedo
  function follow() {
    if (!drag) return;
    const g = drag.ghost;
    g._x += (drag.tx - g._x) * 0.38;
    g._y += (drag.ty - g._y) * 0.38;
    g._s += (drag.ts - g._s) * 0.3;
    placeGhost(g);
    drag.raf = requestAnimationFrame(follow);
  }

  function onMoveEv(e) {
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) drag.moved = true;
    if (!drag.moved) return;
    // la pieza queda un poco arriba del dedo para que se vea
    drag.tx = e.clientX - drag.size / 2;
    drag.ty = e.clientY - drag.size * 1.0;
    const h = plateAt(e.clientX, e.clientY - drag.size * 0.5);
    if (h !== drag.hover) {
      if (drag.hover >= 0) plateEls[drag.hover].classList.remove('hover');
      if (h >= 0 && h !== drag.from) plateEls[h].classList.add('hover');
      drag.hover = h;
    }
  }

  function endDrag() {
    window.removeEventListener('pointermove', onMoveEv);
    window.removeEventListener('pointerup', onUpEv);
    window.removeEventListener('pointercancel', onCancelEv);
    cancelAnimationFrame(drag.raf);
    const d = drag;
    drag = null;
    return d;
  }

  function onUpEv(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = endDrag();

    if (!d.moved) {
      // Fue un toque: la pieza queda levantada y el siguiente toque elige el plato
      d.ghost.remove();
      const src = topPieceEl(d.from);
      src.classList.remove('hidden');
      clearTargets();
      select(d.from);
      return;
    }

    const t = plateAt(e.clientX, e.clientY - d.size * 0.5);
    if (t >= 0 && t !== d.from) tryMove(d.from, t, d.ghost);
    else { clearTargets(); returnHome(d.from, d.ghost); }
  }

  function onCancelEv(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = endDrag();
    clearTargets();
    returnHome(d.from, d.ghost);
  }

  /* ---------------- Celebraciones ---------------- */
  function celebratePlate(i) {
    const el = plateEls[i];
    retrigger(el, 'celebrate');
    sfx.complete();
    vibrate([15, 40, 15]);
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const icons = ['⭐', '✨', '💖', '🌟'];
    for (let k = 0; k < 10; k++) {
      const s = document.createElement('div');
      s.className = 'spark';
      s.textContent = icons[k % icons.length];
      document.body.appendChild(s);
      const ang = (Math.PI * 2 * k) / 10 + Math.random() * 0.4;
      const dist = r.width * (0.9 + Math.random() * 0.6);
      const dx = Math.cos(ang) * dist;
      const dy = Math.sin(ang) * dist * 0.8;
      s.animate(
        [
          { transform: `translate(${cx}px, ${cy}px) translate(-50%, -50%) scale(.3)`, opacity: 1 },
          { transform: `translate(${cx + dx}px, ${cy + dy}px) translate(-50%, -50%) scale(1.1) rotate(${rand(180) - 90}deg)`, opacity: 0 },
        ],
        { duration: 800 + rand(300), easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }
      ).finished.then(() => s.remove()).catch(() => s.remove());
    }
  }

  const confetti = (() => {
    const cv = $('#confetti');
    const ctx = cv.getContext('2d');
    let parts = [];
    let running = false;
    function resize() {
      const dpr = window.devicePixelRatio || 1;
      cv.width = innerWidth * dpr;
      cv.height = innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function burst() {
      resize();
      parts = [];
      for (let i = 0; i < 140; i++) {
        parts.push({
          x: innerWidth / 2 + (Math.random() - 0.5) * 80,
          y: innerHeight * 0.35,
          vx: (Math.random() - 0.5) * 14,
          vy: -Math.random() * 13 - 4,
          r: 5 + Math.random() * 6,
          rot: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 0.3,
          col: COLORS[rand(COLORS.length)].c,
          shape: rand(2),
          life: 0,
        });
      }
      if (!running) { running = true; requestAnimationFrame(tick); }
    }
    function tick() {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      let alive = 0;
      for (const p of parts) {
        p.life++;
        p.vy += 0.28;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        if (p.y < innerHeight + 30) alive++;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.col;
        if (p.shape) {
          ctx.beginPath();
          ctx.arc(0, 0, p.r * 0.6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
        }
        ctx.restore();
      }
      if (alive) requestAnimationFrame(tick);
      else { running = false; ctx.clearRect(0, 0, innerWidth, innerHeight); }
    }
    return { burst };
  })();

  function win() {
    won = true;
    clearTimeout(idleTimer);
    setTimeout(() => {
      sfx.win();
      confetti.burst();
      const last = level >= LEVELS.length;
      winTitle.textContent = last ? '¡Eres un campeón!' : '¡Lo lograste!';
      winText.textContent = `Nivel ${level} completado en ${moves} jugadas`;
      nextBtn.hidden = last;
      againBtn.classList.toggle('alt', !last);
      overlay.classList.add('show');
      overlay.setAttribute('aria-hidden', 'false');
    }, 650);
  }

  /* ---------------- Pistas ---------------- */
  function clearHint() {
    document.querySelectorAll('.hint').forEach((el) => el.classList.remove('hint'));
    document.querySelectorAll('.hint-target').forEach((el) => el.classList.remove('hint-target'));
    undoBtn.classList.remove('hint-btn');
  }

  function showHint() {
    if (won || busy || drag) return;
    clearHint();
    deselect();
    const path = solve(plates, 20000);
    if (path && path.length) {
      const [f, t] = path[0];
      const el = topPieceEl(f);
      el && retrigger(el, 'hint');
      retrigger(plateEls[t], 'hint-target');
    } else if (path === false && history.length) {
      // Se atoró: sugerimos deshacer
      retrigger(undoBtn, 'hint-btn');
    }
  }

  function resetIdle() {
    clearTimeout(idleTimer);
    if (!won) idleTimer = setTimeout(showHint, IDLE_HINT_MS);
  }

  /* ---------------- Botones ---------------- */
  function newGame() {
    if (busy || drag) return;
    deselect();
    clearHint();
    if (plateEls.length !== cfg().plates) buildBoard();
    levelPill.textContent = `Nivel ${level}`;
    plates = generate();
    history = [];
    moves = 0;
    won = false;
    overlay.classList.remove('show');
    overlay.setAttribute('aria-hidden', 'true');
    render({ popIn: true });
    resetIdle();
  }

  function undo() {
    if (busy || drag || !history.length) return;
    deselect();
    clearHint();
    const prev = history.pop();
    plates = prev.plates;
    moves = prev.moves;
    won = false;
    render();
    resetIdle();
  }

  function updateSoundBtn() {
    soundBtn.textContent = sfx.muted ? '🔇' : '🔊';
  }

  function updateMusicBtn() {
    musicBtn.classList.toggle('on', music.on);
    musicBtn.setAttribute('aria-pressed', music.on ? 'true' : 'false');
    musicBtn.querySelector('.state').textContent = music.on ? 'Sí' : 'No';
  }

  /* ---------------- Configuración ---------------- */
  function setLevel(n) {
    level = Math.min(LEVELS.length, Math.max(1, n));
    try { localStorage.setItem('cp-level', String(level)); } catch (e) { /* nada */ }
    renderLevels();
    newGame();
  }

  function renderLevels() {
    levelsEl.innerHTML = '';
    LEVELS.forEach((L) => {
      const b = document.createElement('button');
      b.className = 'level' + (L.n === level ? ' active' : '');
      b.dataset.l = L.n;
      const dots = COLORS.slice(0, L.colors).map((k) => `<i style="background:${k.c}"></i>`).join('');
      b.innerHTML = `<b>Nivel ${L.n}</b><span class="dots">${dots}</span><small>${L.plates} platos</small>`;
      levelsEl.appendChild(b);
    });
  }

  function openSettings() {
    if (busy || drag) return;
    deselect();
    clearHint();
    clearTimeout(idleTimer);
    renderLevels();
    settings.classList.add('show');
    settings.setAttribute('aria-hidden', 'false');
  }
  function closeSettings() {
    settings.classList.remove('show');
    settings.setAttribute('aria-hidden', 'true');
    resetIdle();
  }

  levelsEl.addEventListener('click', (e) => {
    const b = e.target.closest('.level');
    if (!b) return;
    sfx.unlock();
    sfx.pick();
    const n = +b.dataset.l;
    if (n !== level || moves > 0) setLevel(n);
    else renderLevels();
    setTimeout(closeSettings, 250);
  });
  $('#settingsBtn').addEventListener('click', () => { sfx.unlock(); openSettings(); });
  levelPill.addEventListener('click', () => { sfx.unlock(); openSettings(); });
  $('#closeSettings').addEventListener('click', closeSettings);
  settings.addEventListener('click', (e) => { if (e.target === settings) closeSettings(); });
  nextBtn.addEventListener('click', () => { sfx.unlock(); setLevel(level + 1); });

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(layout, 80);
  });

  undoBtn.addEventListener('click', () => { sfx.unlock(); undo(); });
  hintBtn.addEventListener('click', () => { sfx.unlock(); showHint(); });
  newBtn.addEventListener('click', () => { sfx.unlock(); newGame(); });
  againBtn.addEventListener('click', () => { sfx.unlock(); newGame(); });
  soundBtn.addEventListener('click', () => { sfx.unlock(); sfx.toggle(); updateSoundBtn(); music.sync(); });
  musicBtn.addEventListener('click', () => { sfx.unlock(); music.toggle(); updateMusicBtn(); sfx.pick(); });
  // El navegador solo deja sonar audio después de un toque: la música empieza con el primero
  document.addEventListener('pointerdown', () => { sfx.unlock(); music.sync(); }, true);
  document.addEventListener('visibilitychange', () => music.sync());
  boardEl.addEventListener('pointerdown', onDown);
  // Tocar fuera del tablero cancela una selección
  document.addEventListener('pointerdown', (e) => {
    if (selected !== null && !boardEl.contains(e.target) && plateAt(e.clientX, e.clientY) < 0) deselect();
  });
  // Evita el menú de mantener presionado y el zoom con gestos
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  // Exponer lo mínimo para pruebas
  window.ColorPlates = { music, solve, generate, canMove, isSolved, setLevel, LEVELS, get plates() { return plates; }, get level() { return level; } };

  updateSoundBtn();
  updateMusicBtn();
  newGame();
})();
