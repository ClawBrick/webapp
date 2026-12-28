/* ClawBrick-COCO site behaviour. No dependencies, no network requests beyond this site's own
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
  const rnd = s => s[(Math.random() * s.length) | 0];
  const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
  const short = h => `${h.slice(0, 8)}…${h.slice(-4)}`;
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  /* ---------- Nav: highlight the current section ---------- */

  const nav = $('[data-nav]');
  if (nav) {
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
    const items = $$('.head, .card, .checks li, .nums div, .models > li, .flow-in li, .flow-out li');
    items.forEach(i => i.classList.add('reveal'));
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    items.forEach(i => io.observe(i));
  }

  /* ---------- Dot pictures: they decrypt as they arrive, and re-encrypt under the pointer ---------- */

  // Every picture is an SVG with one dot per cell (6 units a cell). The script reads the dots back
  // from the image, plays them in on a canvas, then hands over to the image itself. After that the
  // canvas only draws the scrambled dots around the pointer.
  const PALETTE = ['#bcc7ff', '#1d3fe6', '#0c1440', '#fbf8f1', '#ffe066'];
  const TAU = Math.PI * 2;

  const readDots = img => {
    const K = 12;                                   // pixels sampled per cell
    const cols = Math.round(img.naturalWidth / 6), rows = Math.round(img.naturalHeight / 6);
    const c = document.createElement('canvas');
    c.width = cols * K; c.height = rows * K;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    const at = (px, py) => { const i = (py * c.width + px) * 4; return d[i + 3] < 128 ? 0 : (d[i] << 16 | d[i + 1] << 8 | d[i + 2]) + 1; };
    const near = (a, b) => a && b && Math.abs((a >> 16) - (b >> 16)) + Math.abs((a >> 8 & 255) - (b >> 8 & 255)) < 90;
    const css = v => `#${(v - 1).toString(16).padStart(6, '0')}`;
    const dots = [];
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      // Walk out from the centre: one colour, then maybe a second one around it.
      const cx = q * K + K / 2, cy = r * K + K / 2;
      const inner = at(cx, cy);
      if (!inner) continue;
      let i = 1;
      while (i < K / 2 && near(at(cx + i, cy), inner)) i++;
      const outer = i < K / 2 ? at(Math.min(cx + K / 2 - 2, cx + i + 1), cy) : 0;
      dots.push({ x: q + .5, y: r + .5, r: i / K, c: css(inner), o: outer && !near(outer, inner) ? css(outer) : '', wait: 0, heat: 0 });
    }
    return { cols, rows, dots };
  };

  const paint = (ctx, groups) => {
    for (const [colour, list] of groups) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      for (let i = 0; i < list.length; i += 3) { ctx.moveTo(list[i] + list[i + 2], list[i + 1]); ctx.arc(list[i], list[i + 1], list[i + 2], 0, TAU); }
      ctx.fill();
    }
  };
  const put = (groups, colour, x, y, r) => { let g = groups.get(colour); if (!g) groups.set(colour, g = []); g.push(x, y, r); };

  if (!reduce) $$('[data-dots]').forEach(box => {
    const img = $('img', box);
    const canvas = el('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    box.append(canvas);
    box.classList.add('wait');
    const ctx = canvas.getContext('2d');
    let map = null, arrived = false, running = false, t0 = 0;

    const size = () => {
      const w = img.clientWidth, h = img.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      const k = canvas.width / map.cols;
      ctx.setTransform(k, 0, 0, k, 0, 0);
    };
    const frame = now => {
      ctx.clearRect(0, 0, map.cols, map.rows);
      const under = new Map(), over = new Map();
      let busy = false;
      if (!arrived) {
        const t = now - t0;
        for (const p of map.dots) {
          const age = t - p.wait;
          if (age < 260) busy = true;
          if (age < 0) continue;
          if (age < 260) { put(over, rnd(PALETTE), p.x, p.y, .2 + .24 * Math.min(1, age / 160)); continue; }
          if (p.o) put(under, p.o, p.x, p.y, .47);
          put(over, p.c, p.x, p.y, p.r);
        }
        if (!busy) { arrived = true; box.classList.remove('wait'); ctx.clearRect(0, 0, map.cols, map.rows); running = false; return; }
      } else {
        for (const p of map.dots) {
          if (p.heat < .04) { p.heat = 0; continue; }
          busy = true;
          if (Math.random() < p.heat * 1.5) put(over, rnd(PALETTE), p.x, p.y, .5);
          p.heat *= .9;
        }
      }
      paint(ctx, under); paint(ctx, over);
      if (busy) requestAnimationFrame(frame); else running = false;
    };
    const kick = () => { if (!running) { running = true; requestAnimationFrame(frame); } };

    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      img.decode().then(() => {
        map = readDots(img);
        map.dots.forEach(p => { p.wait = p.y / map.rows * 620 + Math.random() * 380; });
        size();
        t0 = performance.now();
        kick();
      }).catch(() => box.classList.remove('wait'));   // the picture shows on its own
    }, { threshold: .12 });
    io.observe(box);

    if (finePointer) box.addEventListener('pointermove', e => {
      if (!arrived) return;
      if (Math.abs(canvas.clientWidth - img.clientWidth) > 1) size();
      const b = img.getBoundingClientRect(), k = b.width / map.cols;
      const x = (e.clientX - b.left) / k, y = (e.clientY - b.top) / k, R = Math.max(2.4, map.cols * .085);
      for (const p of map.dots) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < R) p.heat = Math.max(p.heat, 1 - d / R);
      }
      kick();
    });
  });

  /* ---------- The film: a scripted product demo with tabs and a row of dots to scrub ---------- */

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
    const time = $('[data-time]', film);
    const timeline = $('[data-timeline]', film);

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

    // Tabs, and a row of dots that fills as the film plays; the first dot of each scene is darker.
    scenes.forEach((s, i) => {
      const li = el('li');
      const b = el('button', '', s.dataset.chapter);
      b.type = 'button';
      b.addEventListener('click', () => jump(i));
      li.append(b);
      chapters.append(li);
    });
    const chapterBtns = $$('button', chapters);
    const bars = Array.from({ length: innerWidth < 800 ? 48 : 96 }, () => { const d = el('i'); timeline.append(d); return d; });
    starts.forEach(s => bars[Math.ceil(s / total * bars.length)]?.classList.add('cut'));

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
      // Keep the current tab in view where the row scrolls, without moving the page.
      const tab = chapterBtns[i];
      chapters.scrollTo({ left: tab.offsetLeft - chapters.offsetLeft - (chapters.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' });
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
      const frac = tt / total;
      const cut = Math.round(frac * bars.length);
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
    const models = $$('.models > li');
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
    b.setAttribute('aria-label', pre.dataset.copyLabel || 'Copy commands');
    b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(pre.dataset.copy); b.textContent = 'Copied'; }
      catch { b.textContent = 'Select to copy'; }
      setTimeout(() => { b.textContent = 'Copy'; }, 1600);
    });
    pre.append(b);
  });
})();
