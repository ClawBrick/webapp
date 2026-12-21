/* COCO site behaviour. No dependencies, no network requests beyond this site's own
   files, no cookies, no storage. The page reads in full without it; motion switches
   off under prefers-reduced-motion. */
(() => {
  'use strict';

  const root = document.documentElement;
  root.classList.add('js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(pointer: fine)').matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const HEX = '0123456789abcdef';
  const rnd = s => s[(Math.random() * s.length) | 0];
  const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
  const short = h => `${h.slice(0, 8)}…${h.slice(-4)}`;
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const inkColor = () => getComputedStyle(root).getPropertyValue('--ink').trim() || '#1d3fe6';

  /* ---------- Nav: shadow once scrolled, highlight the current section ---------- */

  const nav = $('[data-nav]');
  if (nav) {
    const onScroll = () => nav.classList.toggle('scrolled', scrollY > 8);
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    const links = $$('.nav-links a', nav);
    const visible = new Set();
    const spy = new IntersectionObserver(entries => {
      entries.forEach(e => visible[e.isIntersecting ? 'add' : 'delete'](e.target.id));
      const cur = links.find(a => visible.has(a.hash.slice(1)));
      links.forEach(a => {
        if (a === cur) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    links.forEach(a => { const t = document.getElementById(a.hash.slice(1)); if (t) spy.observe(t); });
  }

  /* ---------- Reveal headings and cards as they arrive ---------- */

  if (!reduce) {
    const items = $$('.head, .case, .steps li, .nums div, .ledger tbody tr');
    items.forEach(i => i.classList.add('reveal'));
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    items.forEach(i => io.observe(i));
  }

  /* ---------- Hero: cipher streaks in the background ---------- */

  const field = $('.cipher-field');
  const hero = $('.hero');
  if (field && hero) {
    const streak = () => {
      const n = 10 + ((Math.random() * 26) | 0);
      let s = '';
      for (let i = 0; i < n; i++) s += Math.random() < .55 ? 'x' : rnd('=+-xX:');
      return s;
    };
    const spans = [];
    for (let i = 0; i < 9; i++) {
      const s = el('span', '', streak());
      s.style.left = `${(54 + Math.random() * 40).toFixed(1)}%`;
      s.style.top = `${(6 + Math.random() * 86).toFixed(1)}%`;
      s.style.opacity = (.07 + Math.random() * .14).toFixed(2);
      field.append(s);
      spans.push(s);
    }
    if (!reduce) {
      let on = true;
      new IntersectionObserver(([e]) => { on = e.isIntersecting; }).observe(hero);
      setInterval(() => {
        if (!on || document.hidden) return;
        for (let k = 0; k < 3; k++) {
          const s = rnd(spans);
          const t = [...s.textContent];
          for (let j = 0; j < 4; j++) t[(Math.random() * t.length) | 0] = rnd('=+-xX:01');
          s.textContent = t.join('');
        }
      }, 140);
    }
  }

  /* ---------- Hero statue: ciphertext that decrypts into an engraving ---------- */

  // The engraving itself is CSS (the ink image masked through line hatching). The canvas
  // lays a sheet of hex ciphertext over it that clears top-down; a pointer lens
  // re-encrypts the part of him under it.
  const statue = $('[data-statue]');
  if (statue) {
    const canvas = $('.statue-canvas', statue);
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.src = '/assets/harpocrates-ink.webp';
    let grid = null;
    let ink = inkColor();
    let paper = getComputedStyle(root).getPropertyValue('--paper').trim();
    let t0 = 0;
    const lens = { x: -999, y: -999, k: 0, target: 0 };
    let running = false;

    const layout = () => {
      if (!img.naturalWidth) return;
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(box.width * dpr);
      canvas.height = Math.round(box.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Same placement as the CSS mask: contain, centred, at the bottom.
      const s = Math.min(box.width / img.naturalWidth, box.height / img.naturalHeight);
      const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
      const cw = clamp(Math.round(dw / 64), 6, 11);
      const ch = Math.round(cw * 1.25);
      const cols = Math.ceil(dw / cw), rows = Math.ceil(dh / ch);
      const off = document.createElement('canvas');
      off.width = cols; off.height = rows;
      const o = off.getContext('2d', { willReadFrequently: true });
      o.drawImage(img, 0, 0, cols, rows);
      const data = o.getImageData(0, 0, cols, rows).data;
      const v = new Float32Array(cols * rows);
      const reveal = new Float32Array(cols * rows);
      for (let i = 0; i < v.length; i++) {
        v[i] = data[i * 4 + 3] / 255;
        reveal[i] = 300 + (((i / cols) | 0) / rows) * 1300 + Math.random() * 700;
      }
      grid = { cols, rows, cw, ch, ox: (box.width - dw) / 2, oy: box.height - dh, v, reveal, w: box.width, h: box.height };
    };

    const draw = now => {
      if (!grid) return false;
      const { cols, rows, cw, ch, ox, oy, v, reveal, w, h } = grid;
      ctx.clearRect(0, 0, w, h);
      ctx.font = `600 ${Math.round(ch * .9)}px ui-monospace, "SF Mono", Menlo, monospace`;
      ctx.textBaseline = 'top';
      const t = now - t0;
      const R = Math.max(70, cw * 9), R2 = R * R;
      const cells = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          if (v[i] < .06) continue;
          const x = ox + c * cw, y = oy + r * ch;
          let on = !reduce && t < reveal[i];
          if (!on && lens.k > .01) {
            const dx = x - lens.x, dy = y - lens.y, d2 = dx * dx + dy * dy;
            if (d2 < R2 && Math.random() < lens.k * (1 - d2 / R2) * 1.4) on = true;
          }
          if (on) cells.push(x, y, v[i]);
        }
      }
      if (!cells.length) return false;
      ctx.fillStyle = paper;
      for (let j = 0; j < cells.length; j += 3) ctx.fillRect(cells[j], cells[j + 1], cw, ch);
      ctx.fillStyle = ink;
      for (let j = 0; j < cells.length; j += 3) {
        ctx.globalAlpha = .35 + .65 * cells[j + 2];
        ctx.fillText(rnd(HEX), cells[j] + cw * .12, cells[j + 1] + ch * .08);
      }
      ctx.globalAlpha = 1;
      return true;
    };

    const loop = now => {
      lens.k += (lens.target - lens.k) * .14;
      const busy = draw(now);
      if (busy || Math.abs(lens.target - lens.k) > .01) requestAnimationFrame(loop);
      else running = false;
    };
    const kick = () => { if (!running && !reduce) { running = true; requestAnimationFrame(loop); } };

    if (!reduce) {
      img.decode().then(() => {
        layout();
        t0 = performance.now();
        kick();
      }).catch(() => { /* the engraving shows on its own */ });
      new ResizeObserver(() => { layout(); kick(); }).observe(canvas);
      matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        ink = inkColor();
        paper = getComputedStyle(root).getPropertyValue('--paper').trim();
      });
      if (finePointer) {
        $('.statue-hint', statue).hidden = false;
        statue.addEventListener('pointermove', e => {
          const b = canvas.getBoundingClientRect();
          lens.x = e.clientX - b.left; lens.y = e.clientY - b.top; lens.target = 1;
          kick();
        });
        statue.addEventListener('pointerleave', () => { lens.target = 0; kick(); });
      }
    }
  }

  /* ---------- The film: a scripted product demo with an edit-style deck ---------- */

  const film = $('[data-film]');
  if (film) {
    const scenes = $$('.scene', film);
    const durs = scenes.map(s => Number(s.dataset.dur));
    const starts = durs.map((_, i) => durs.slice(0, i).reduce((a, b) => a + b, 0));
    const total = durs.reduce((a, b) => a + b, 0);
    const HOLD = 1800;              // hold the last frame before looping
    const playBtn = $('[data-play]', film);
    const chapters = $('[data-chapters]', film);
    const title = $('.deck-title', film);
    const meta = $('.deck-meta', film);
    const now = $('[data-now]', film);
    const time = $('[data-time]', film);
    const clips = $('[data-clips]', film);
    const wave = $('[data-wave]', film);
    const head = $('[data-head]', film);
    const timeline = $('[data-timeline]', film);
    title.removeAttribute('aria-live');

    // Prepare every timed element once.
    const prep = scenes.map(scene => {
      const timed = $$('[data-at], [data-out]', scene).map(e => ({
        e, at: e.dataset.at != null ? Number(e.dataset.at) : null,
        out: e.dataset.out != null ? Number(e.dataset.out) : Infinity,
      }));
      const typed = $$('[data-type]', scene).map(e => {
        const text = e.textContent; e.textContent = '';
        return { e, text, at: Number(e.dataset.at || 0), dur: Number(e.dataset.type), shown: -1 };
      });
      const streams = $$('[data-stream]', scene).map(p => {
        // Wrap each word (keeping <b> and other inline tags) so it can appear in turn.
        const words = [];
        const walk = node => {
          [...node.childNodes].forEach(n => {
            if (n.nodeType === 3) {
              const frag = document.createDocumentFragment();
              n.textContent.split(/(\s+)/).forEach(part => {
                if (!part) return;
                if (/^\s+$/.test(part)) frag.append(part);
                else { const w = el('span', 'w', part); words.push(w); frag.append(w); }
              });
              n.replaceWith(frag);
            } else if (n.nodeType === 1) {
              if (n.classList.contains('cite')) { n.classList.add('w'); words.push(n); }
              else walk(n);
            }
          });
        };
        walk(p);
        const host = p.closest('[data-at]');
        return { words, at: host ? Number(host.dataset.at) : 0, dur: Number(p.dataset.stream), shown: -1 };
      });
      const presses = $$('[data-press]', scene).map(e => ({ e, at: Number(e.dataset.press) }));
      const hits = $$('[data-hit]', scene).map(e => ({ e, at: Number(e.dataset.hit) }));
      const cursors = $$('.cursor', scene).map(e => {
        const keys = [], clicks = [];
        e.dataset.path.split(';').forEach(tok => {
          const [what, at] = tok.split('@');
          if (what === 'click') clicks.push(Number(at));
          else { const [x, y] = what.split(',').map(Number); keys.push({ x, y, at: Number(at) }); }
        });
        return { e, keys, clicks };
      });
      return { timed, typed, streams, presses, hits, cursors };
    });

    // Deck: chapters, clips and a waveform.
    scenes.forEach((s, i) => {
      const li = el('li');
      const b = el('button');
      b.type = 'button';
      b.append(el('span', '', String(i + 1).padStart(2, '0')), s.dataset.chapter);
      b.addEventListener('click', () => jump(i));
      li.append(b);
      chapters.append(li);
      const c = el('span', '', `${String(i + 1).padStart(2, '0')} ${s.dataset.chapter}`);
      c.style.flexGrow = durs[i];
      clips.append(c);
    });
    const chapterBtns = $$('button', chapters);
    const clipEls = [...clips.children];
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const bars = Array.from({ length: 120 }, (_, i) => {
      const b = el('i');
      const beat = Math.abs(Math.sin(i * .9)) * .5 + rand() * .5;
      b.style.height = `${(12 + beat * 88).toFixed(0)}%`;
      wave.append(b);
      return b;
    });

    let t = 0, playing = false, last = 0, current = -1, userPaused = false, inView = false;

    const sceneAt = tt => {
      let i = scenes.length - 1;
      while (i > 0 && tt < starts[i]) i--;
      return i;
    };

    const setScene = i => {
      if (i === current) return;
      scenes.forEach((s, j) => s.classList.toggle('on', j === i));
      chapterBtns.forEach((b, j) => {
        if (j === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      });
      const s = scenes[i];
      now.textContent = String(i + 1).padStart(2, '0');
      title.textContent = s.dataset.title;
      meta.replaceChildren(...s.dataset.meta.split(';').map(pair => {
        const [k, v] = pair.split('|');
        const d = el('div');
        d.append(el('dt', '', k), el('dd', '', v));
        return d;
      }));
      // Reset the scene so its elements replay from the start.
      prep[i].timed.forEach(x => x.e.classList.remove('in', 'gone'));
      current = i;
    };

    const render = () => {
      const tt = Math.min(t, total - 1);
      const i = sceneAt(tt);
      setScene(i);
      const lt = tt - starts[i];
      const p = prep[i];
      // Before its moment an element keeps its space (so nothing jumps); after it, it leaves.
      p.timed.forEach(({ e, at, out }) => {
        const gone = lt >= out;
        if (gone !== e.classList.contains('gone')) e.classList.toggle('gone', gone);
        if (at != null) {
          const show = lt >= at && !gone;
          if (show !== e.classList.contains('in')) e.classList.toggle('in', show);
        }
      });
      p.typed.forEach(x => {
        const n = Math.round(x.text.length * clamp((lt - x.at) / x.dur));
        if (n !== x.shown) { x.e.textContent = x.text.slice(0, n); x.shown = n; }
      });
      p.streams.forEach(x => {
        const n = Math.ceil(x.words.length * clamp((lt - x.at) / x.dur));
        if (n !== x.shown) { x.words.forEach((w, k) => w.classList.toggle('shown', k < n)); x.shown = n; }
      });
      p.presses.forEach(({ e, at }) => {
        e.classList.toggle('pressed', lt >= at && lt < at + 180);
        e.classList.toggle('was', lt >= at + 180);
      });
      p.hits.forEach(({ e, at }) => e.classList.toggle('lit', lt >= at));
      p.cursors.forEach(({ e, keys, clicks }) => {
        if (!keys.length || lt < keys[0].at) { e.classList.remove('show'); return; }
        let k = 0;
        while (k < keys.length - 1 && lt >= keys[k + 1].at) k++;
        const a = keys[k], b = keys[Math.min(k + 1, keys.length - 1)];
        const f = b.at > a.at ? ease(clamp((lt - a.at) / (b.at - a.at))) : 1;
        e.style.left = `${(a.x + (b.x - a.x) * f).toFixed(2)}%`;
        e.style.top = `${(a.y + (b.y - a.y) * f).toFixed(2)}%`;
        e.classList.add('show');
        const clicking = clicks.some(c => lt >= c && lt < c + 450);
        if (clicking !== e.classList.contains('click')) e.classList.toggle('click', clicking);
      });
      // Deck
      const frac = tt / total;
      head.style.left = `${(frac * 100).toFixed(3)}%`;
      clipEls.forEach((c, j) => { c.classList.toggle('on', j === i); c.classList.toggle('done', j < i); });
      const cut = Math.floor(frac * bars.length);
      bars.forEach((b, j) => b.classList.toggle('past', j < cut));
      const secs = Math.floor(tt / 1000);
      time.textContent = `00:${String(secs).padStart(2, '0')} / 00:${String(Math.round(total / 1000)).padStart(2, '0')}`;
    };

    const tick = ts => {
      if (!playing) return;
      t += Math.min(ts - last, 100);
      last = ts;
      if (t >= total + HOLD) t = 0;
      render();
      requestAnimationFrame(tick);
    };
    const play = () => {
      if (playing) return;
      playing = true;
      film.classList.add('playing');
      playBtn.setAttribute('aria-label', 'Pause the film');
      last = performance.now();
      requestAnimationFrame(tick);
    };
    const pause = () => {
      playing = false;
      film.classList.remove('playing');
      playBtn.setAttribute('aria-label', 'Play the film');
    };
    // Paused or reduced motion: show each scene's finished state, which reads on its own.
    const jump = i => {
      t = playing ? starts[i] : starts[i] + durs[i] - 1;
      current = -1;
      render();
    };

    playBtn.addEventListener('click', () => {
      if (playing) { pause(); userPaused = true; }
      else { if (t >= total - 1) t = 0; userPaused = false; play(); }
    });
    const seek = e => {
      const r = timeline.getBoundingClientRect();
      t = clamp((e.clientX - r.left) / r.width) * total;
      current = -1;
      render();
    };
    timeline.addEventListener('pointerdown', e => {
      seek(e);
      timeline.setPointerCapture(e.pointerId);
      const move = ev => seek(ev);
      timeline.addEventListener('pointermove', move);
      timeline.addEventListener('pointerup', () => timeline.removeEventListener('pointermove', move), { once: true });
    });

    new IntersectionObserver(([e]) => {
      inView = e.isIntersecting;
      if (reduce) return;
      if (inView && !userPaused) play(); else if (!inView) pause();
    }, { threshold: .45 }).observe(film);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) pause(); else if (inView && !userPaused && !reduce) play();
    });

    if (reduce) jump(0); else render();
  }

  /* ---------- Attestation playground ---------- */

  const sim = $('.sim');
  if (sim) {
    const toggles = $$('.tog', sim);
    const runBtn = $('[data-run]', sim);
    const resetBtn = $('[data-reset]', sim);
    const steps = $$('.sim-steps li', sim);
    const result = $('.sim-result', sim);
    const log = $('.sim-log', sim);
    const runCell = $('.sim-run', sim);
    const appRow = $('.sim-app', sim);
    const REG_APP = '77c2b4e1…19fd';
    const BAD_APP = 'c3f0e8a2…5d17';
    const notes = steps.map(li => $('span', li).textContent);
    let seq = 41;
    let prev = hex(32);
    let busy = false;

    const on = t => toggles.find(b => b.dataset.t === t).getAttribute('aria-pressed') === 'true';
    const wait = ms => new Promise(r => setTimeout(r, reduce ? 60 : ms));
    const clearSteps = () => {
      steps.forEach((li, i) => { li.className = ''; $('span', li).textContent = notes[i]; });
      result.className = 'sim-result';
      result.textContent = 'Break something, then press Run attestation.';
    };
    const syncHashes = () => {
      const bad = on('lib');
      runCell.textContent = bad ? BAD_APP : REG_APP;
      appRow.classList.toggle('bad', bad);
    };
    const addLog = (event, detail) => {
      seq++;
      const li = el('li', event.endsWith('REJECTED') ? 'bad' : '');
      li.append(el('span', '', `#${String(seq).padStart(4, '0')}`), ` ${event} `, el('i', '', detail), el('em', '', `prev ${prev.slice(0, 6)}`));
      prev = hex(32);
      log.append(li);
      while (log.children.length > 5) log.firstElementChild.remove();
    };

    toggles.forEach(b => b.addEventListener('click', () => {
      if (busy) return;
      b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
      syncHashes();
      clearSteps();
    }));
    resetBtn.addEventListener('click', () => {
      if (busy) return;
      toggles.forEach(b => b.setAttribute('aria-pressed', 'false'));
      syncHashes();
      clearSteps();
    });
    runBtn.addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      runBtn.disabled = true;
      clearSteps();
      result.textContent = 'Running…';
      const secretsFail = on('token')
        ? { note: '401: invalid or already used token. Each token works once.', log: null }
        : on('secret')
          ? { note: 'prod-db-password is not in this workload’s allowed secrets', log: ['SECRETS_REJECTED', 'not allowed: prod-db-password'] }
          : null;
      const plan = [
        { ok: !on('nonce'), pass: `nonce ${short(hex(32))}, fresh`,
          fail: `nonce ${short(hex(32))} was already used. Rejected before any check.`,
          log: ['ATTEST_REJECTED', 'invalid, expired or reused nonce'] },
        { ok: true, pass: '3 hashes computed inside the workload' },
        { ok: !on('lib'), pass: '3 of 3 match the signed registration',
          fail: `app_hash ${BAD_APP} differs from the registered ${REG_APP}`,
          log: ['ATTEST_REJECTED', 'app_hash mismatch'] },
        { ok: true, pass: `token ${short(hex(32))}, expires in 120 s`, after: ['ATTEST_TRUSTED', 'demo-llm'] },
        { ok: !secretsFail, pass: 'model-key and inference-api-key released',
          fail: secretsFail?.note, log: secretsFail?.log,
          after: ['SECRETS_DELIVERED', 'model-key, inference-api-key'] },
        { ok: true, pass: 'model in RAM, server sealed, 0 routes out' },
      ];
      let failedAt = -1;
      for (const [i, step] of plan.entries()) {
        const li = steps[i];
        li.className = 'run';
        await wait(460);
        $('span', li).textContent = step.ok ? step.pass : step.fail;
        li.className = step.ok ? 'ok' : 'fail';
        if (!step.ok) {
          failedAt = i;
          if (step.log) addLog(...step.log);
          steps.slice(i + 1).forEach(s => { s.className = 'skip'; });
          break;
        }
        if (step.after) addLog(...step.after);
      }
      if (failedAt < 0) {
        result.className = 'sim-result ok';
        result.textContent = 'Trusted. Keys released and the model is sealed.';
      } else {
        result.className = 'sim-result fail';
        result.textContent = `Refused at “${$('b', steps[failedAt]).textContent}”. No key left the control plane.`;
      }
      busy = false;
      runBtn.disabled = false;
    });
  }

  /* ---------- Models: which ones fit your memory ---------- */

  const fit = $('.fit');
  if (fit) {
    fit.hidden = false;
    const opts = $$('[data-gb]', fit);
    const out = $('.fit-out', fit);
    const models = $$('.models li');
    const apply = b => {
      const gb = Number(b.dataset.gb);
      opts.forEach(o => o.setAttribute('aria-pressed', String(o === b)));
      let n = 0;
      models.forEach(m => {
        const ok = Number(m.dataset.need) <= gb;
        m.classList.toggle('nofit', !ok);
        if (ok) n++;
      });
      out.textContent = `${gb} GB runs ${n} of ${models.length}`;
    };
    opts.forEach(b => b.addEventListener('click', () => apply(b)));
    apply(opts.find(o => o.getAttribute('aria-pressed') === 'true') || opts[0]);
  }

  /* ---------- Copy buttons on commands ---------- */

  $$('pre[data-copy]').forEach(pre => {
    const b = el('button', 'copy', 'Copy');
    b.type = 'button';
    b.setAttribute('aria-label', 'Copy commands');
    b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(pre.dataset.copy); b.textContent = 'Copied'; }
      catch { b.textContent = 'Select to copy'; }
      setTimeout(() => { b.textContent = 'Copy'; }, 1600);
    });
    pre.append(b);
  });
})();
