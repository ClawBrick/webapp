/* COCO-Lite site behaviour. No dependencies, no network requests, no cookies, no storage.
   Everything here is an enhancement: the page reads in full without it, and motion
   switches off under prefers-reduced-motion. */
(() => {
  'use strict';

  const root = document.documentElement;
  root.classList.add('js');

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
  const short = h => `${h.slice(0, 8)}…${h.slice(-4)}`;
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  // One animation frame for all scroll-driven work.
  const frameJobs = [];
  const resizeJobs = [];
  let queued = false;
  const request = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; frameJobs.forEach(f => f()); });
  };
  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', () => { resizeJobs.forEach(f => f()); request(); });

  /* ---------- Floating section bar ---------- */

  const dock = $('.dock');
  const hero = $('.hero');
  if (dock && hero) {
    dock.hidden = false;
    dock.inert = true;
    new IntersectionObserver(([e]) => {
      const show = !e.isIntersecting;
      dock.classList.toggle('show', show);
      dock.inert = !show;
    }, { rootMargin: '-64px 0px 0px 0px' }).observe(hero);

    const links = $$('.dock-links a', dock);
    const byId = new Map(links.map(a => [a.hash.slice(1), a]));
    // Highlight the section crossing the middle of the screen; none between them.
    const visible = new Set();
    const spy = new IntersectionObserver(entries => {
      for (const e of entries) visible[e.isIntersecting ? 'add' : 'delete'](e.target.id);
      links.forEach(a => {
        if (visible.has(a.hash.slice(1))) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    byId.forEach((_, id) => { const t = document.getElementById(id); if (t) spy.observe(t); });
  }

  /* ---------- Hero: tilt the appliance, replay the boot ---------- */

  const frame = $('.hero-frame');
  const device = $('.device');
  if (frame && device && !reduce && matchMedia('(pointer: fine)').matches) {
    frame.addEventListener('pointermove', e => {
      const r = frame.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - .5;
      const y = (e.clientY - r.top) / r.height - .5;
      device.style.setProperty('--ry', `${(x * 12).toFixed(2)}deg`);
      device.style.setProperty('--rx', `${(-y * 9).toFixed(2)}deg`);
    });
    frame.addEventListener('pointerleave', () => {
      device.style.setProperty('--ry', '0deg');
      device.style.setProperty('--rx', '0deg');
    });
  }
  const replay = $('.replay');
  if (replay && device && !reduce) {
    replay.hidden = false;
    replay.addEventListener('click', () => {
      // Re-inserting the nodes restarts their CSS animations.
      for (const sel of ['.boot', '.led']) {
        const node = $(sel, device);
        node.replaceWith(node.cloneNode(true));
      }
    });
  }

  /* ---------- Scroll story: files get sealed one by one ---------- */

  const story = $('.story');
  if (story && !reduce) {
    story.classList.add('is-live');
    const cards = $$('.sc', story);
    const pill = $('.seal-pill', story);
    const text = $('.seal-text', story);
    const slots = $$('.seal-slots li', story);
    const count = $('.story-count b', story);
    const intro = $('.story-intro', story);
    const end = $('.story-end', story);
    const status = [
      'waiting for proof',
      'challenge sent · fresh nonce',
      'hashes match the registration',
      'single-use token issued',
      'model key released over mTLS',
      'model decrypted into RAM',
      'chat saved encrypted',
      'agent gets a receipt',
    ];
    let offsets = [];
    let shown = -1;

    const measure = () => {
      cards.forEach(c => { c.style.transform = ''; });
      const p = pill.getBoundingClientRect();
      const px = p.left + p.width / 2;
      const py = p.top + p.height / 2;
      offsets = cards.map(c => {
        const r = c.getBoundingClientRect();
        return [px - (r.left + r.width / 2), py - (r.top + r.height / 2)];
      });
    };

    const update = () => {
      const r = story.getBoundingClientRect();
      const total = story.offsetHeight - innerHeight;
      const p = total > 0 ? clamp(-r.top / total) : 1;
      let sealed = 0;
      cards.forEach((c, i) => {
        const t = clamp((p - .07 - i * .095) / .12);
        const e = ease(t);
        const [dx, dy] = offsets[i] || [0, 0];
        c.style.transform = e ? `translate(${(dx * e).toFixed(1)}px, ${(dy * e).toFixed(1)}px) scale(${(1 - .88 * e).toFixed(3)})` : '';
        c.style.opacity = (1 - clamp((t - .55) / .45)).toFixed(3);
        if (t >= 1) sealed++;
      });
      intro.style.opacity = (1 - clamp((p - .02) / .06)).toFixed(3);
      const done = p > .86;
      story.classList.toggle('done', done);
      end.classList.toggle('on', done);
      count.textContent = String(cards.length - sealed);
      slots.forEach((s, i) => s.classList.toggle('on', i < sealed));
      const key = done ? 99 : sealed;
      if (key !== shown) {
        text.textContent = done ? 'sealed · 0 routes out' : status[sealed];
        if (shown !== -1) {
          pill.classList.remove('tick');
          void pill.offsetWidth; // restart the pulse
          pill.classList.add('tick');
        }
        shown = key;
      }
    };

    measure();
    resizeJobs.push(measure);
    frameJobs.push(update);
    document.fonts?.ready.then(() => { measure(); request(); });
  }

  /* ---------- Manifesto: words light up as it scrolls through ---------- */

  const manifesto = $('.manifesto-text');
  if (manifesto && !reduce) {
    const words = manifesto.textContent.trim().split(/\s+/);
    manifesto.textContent = '';
    const spans = words.map((w, i) => {
      const s = el('span', 'w', w);
      manifesto.append(s);
      if (i < words.length - 1) manifesto.append(' ');
      return s;
    });
    manifesto.parentElement.classList.add('is-live');
    frameJobs.push(() => {
      const r = manifesto.getBoundingClientRect();
      const p = clamp((innerHeight * .82 - r.top) / (r.height + innerHeight * .28));
      const lit = Math.round(p * spans.length);
      spans.forEach((s, i) => s.classList.toggle('on', i < lit));
    });
  }

  /* ---------- Attestation playground ---------- */

  const sim = $('.sim');
  if (sim) {
    sim.classList.add('is-live');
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
      result.textContent = 'Press Run attestation.';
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
      sim.classList.add('busy');
      clearSteps();
      result.textContent = 'Running…';

      const secretsFail = on('token')
        ? { note: '401: invalid or already used token. Each token works once.', log: null }
        : on('secret')
          ? { note: 'prod-db-password is not in this workload’s allowed secrets', log: ['SECRETS_REJECTED', 'not allowed: prod-db-password'] }
          : null;
      const plan = [
        { ok: !on('nonce'),
          pass: `nonce ${short(hex(32))}, fresh`,
          fail: `nonce ${short(hex(32))} was already used. Rejected before any check.`,
          log: ['ATTEST_REJECTED', 'invalid, expired or reused nonce'] },
        { ok: true, pass: '3 hashes computed inside the workload' },
        { ok: !on('lib'),
          pass: '3 of 3 match the signed registration',
          fail: `app_hash ${BAD_APP} differs from the registered ${REG_APP}`,
          log: ['ATTEST_REJECTED', 'app_hash mismatch'] },
        { ok: true, pass: `token ${short(hex(32))}, expires in 120 s`, after: ['ATTEST_TRUSTED', 'demo-llm'] },
        { ok: !secretsFail,
          pass: 'model-key and inference-api-key released',
          fail: secretsFail?.note,
          log: secretsFail?.log,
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
      sim.classList.remove('busy');
    });
  }

  /* ---------- Plain llama.cpp vs COCO: situations become tabs ---------- */

  const cmp = $('.cmp');
  if (cmp) {
    const bar = $('.cmp-picks', cmp);
    const picks = $$('.cmp-pick', cmp);
    const rows = $$('.cmp-row', cmp);
    bar.hidden = false;
    cmp.classList.add('is-live');
    picks.forEach((b, i) => {
      b.id = `cmp-tab-${i}`;
      rows[i].id = `cmp-panel-${i}`;
      rows[i].setAttribute('role', 'tabpanel');
      rows[i].setAttribute('aria-labelledby', b.id);
      b.setAttribute('aria-controls', rows[i].id);
    });
    const select = (i, focus) => {
      picks.forEach((b, j) => {
        const sel = i === j;
        b.setAttribute('aria-selected', String(sel));
        b.tabIndex = sel ? 0 : -1;
        rows[j].hidden = !sel;
      });
      if (focus) picks[i].focus();
    };
    picks.forEach((b, i) => {
      b.addEventListener('click', () => select(i));
      b.addEventListener('keydown', e => {
        const n = picks.length;
        const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        select((to + n) % n, true);
      });
    });
    select(0);
  }

  /* ---------- Models: which presets fit your memory ---------- */

  const fit = $('.fit');
  if (fit) {
    fit.hidden = false;
    const opts = $$('[data-gb]', fit);
    const out = $('.fit-out', fit);
    const models = $$('.models .m');
    opts.forEach(b => b.addEventListener('click', () => {
      const gb = Number(b.dataset.gb);
      opts.forEach(o => o.setAttribute('aria-pressed', String(o === b)));
      let n = 0;
      models.forEach(m => {
        const ok = Number(m.dataset.need) <= gb;
        m.classList.toggle('nofit', !ok);
        if (ok) n++;
      });
      out.textContent = `${gb} GB runs ${n} of ${models.length} presets`;
    }));
  }

  /* ---------- Copy buttons on commands ---------- */

  $$('pre[data-copy]').forEach(pre => {
    const b = el('button', 'copy', 'Copy');
    b.type = 'button';
    b.setAttribute('aria-label', 'Copy command');
    b.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(pre.dataset.copy);
        b.textContent = 'Copied';
      } catch {
        b.textContent = 'Select to copy';
      }
      setTimeout(() => { b.textContent = 'Copy'; }, 1600);
    });
    pre.append(b);
  });

  request();
})();
