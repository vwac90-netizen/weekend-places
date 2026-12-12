// 지역 책장 — 지역 하나 = 책 한 권. 고른 책이 3D로 돌아 나와 표지를 보이고, 표지를 누르면 종이가 펼쳐진다.
// 움직임: requestAnimationFrame 하나 + Web Animations. 투명도로 사라지는 효과는 쓰지 않는다(마스크 · 잘라내기 · 크기만).
(() => {
  const $ = id => document.getElementById(id);
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = matchMedia('(pointer: fine)').matches;
  const EASE = 'cubic-bezier(.2,.8,.2,1)';
  const SHEET_EASE = 'cubic-bezier(.76,0,.18,1)';
  const LEAN = -3;                       // 꺼낸 책이 기우는 각도(도)

  const EN = { 서울: 'SEOUL', 부산: 'BUSAN', 강릉: 'GANGNEUNG', 경주: 'GYEONGJU', 제주도: 'JEJU' };
  // 책 천 색: 인쇄물 느낌의 탁한 색. 서울은 사이트 초록.
  const COLORS = { 서울: '#2e7d32', 부산: '#27479b', 강릉: '#b0452f', 경주: '#9a6b1f', 제주도: '#2b2a27' };
  const FALLBACK = ['#2e7d32', '#27479b', '#b0452f', '#9a6b1f', '#2b2a27', '#5b4a7a'];

  const shelf = $('shelf'), stage = $('stage'), tabsEl = $('tabs'), ind = tabsEl.querySelector('.tab-ind');
  const ring = $('open-ring'), cursor = $('cursor'), detail = $('detail');
  const capLines = [...document.querySelectorAll('#caption [data-line]')];
  const root = document.documentElement;

  let regions = [], info = [], books = [], tabs = [];
  let H = 0, ws = 0, d = 0, gap = 0, W = innerWidth, VH = innerHeight;
  let s = 0, T = 0, active = -1, hover = -1;
  let mx = W / 2, my = VH / 2, cx = mx, cy = my, tiltX = 0, tiltY = 0, onCover = false;
  let isOpen = false, dragging = false, drag = null, suppressClick = false, wheelTimer = 0;
  let inkRaf = 0;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = x => x * x * (3 - 2 * x);
  const last = () => regions.length - 1;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  // 책 높이 H 는 CSS 변수 --H 를 그대로 잰다(화면 크기에 따라 바뀜).
  function measure() {
    const probe = el('div');
    probe.style.cssText = 'position:absolute;visibility:hidden;height:var(--H);width:1px';
    document.body.append(probe);
    H = probe.getBoundingClientRect().height;
    probe.remove();
    W = innerWidth; VH = innerHeight;
    ws = H * 0.17; d = H * 0.68; gap = H * 0.035;
    stage.style.setProperty('--h', H + 'px');
    stage.style.setProperty('--ws', ws + 'px');
    stage.style.setProperty('--d', d + 'px');
    moveIndicator();
  }

  // 책 가로 위치: 책등 폭 + 틈만큼 띄우고, 펼친 표지가 양옆을 표지 폭만큼 밀어낸다(끊김 없는 계단 함수 B).
  const B = r => Math.abs(r) < 1 ? (r + Math.sin(Math.PI * r) / Math.PI) / 2 : Math.sign(r) * 0.5;
  const F = r => r * (ws + gap) + (d - ws + 1.6 * gap) * B(r);

  function build(data) {
    regions = data.regions;
    info = regions.map((r, i) => {
      const list = data.places.filter(p => p.region === r);
      const cover = list.find(p => p.image) || null;
      const indoor = list.filter(p => p.indoor === true).length;
      return { region: r, en: EN[r] || r.toUpperCase(), color: COLORS[r] || FALLBACK[i % FALLBACK.length], list, cover, indoor };
    });

    $('totals').textContent = `지역 ${regions.length}곳 / 장소 ${data.places.length}곳`;

    info.forEach((b, i) => {
      const book = el('div', 'book');
      book.style.setProperty('--c', b.color);
      book.setAttribute('role', 'button');
      book.tabIndex = -1;                 // 키보드는 탭 · 화살표 · Enter 로
      book.setAttribute('aria-label', `${b.region} 책`);

      const sp = el('div', 'face sp');
      sp.append(el('span', 'lbl sp-top', '주말'), el('span', 'sp-title', b.region), el('span', 'lbl sp-en', b.en), el('span', 'box lbl sp-n', `${b.list.length}곳`));

      const cv = el('div', 'face cv');
      const top = el('div', 'lbl cv-top');
      top.append(el('span', '', '주말 어디갈까'), el('span', '', `No.${String(i + 1).padStart(2, '0')}`));
      const photo = el('div', 'cv-photo');
      if (b.cover) photo.style.backgroundImage = `url("${b.cover.image}")`;
      const foot = el('div', 'lbl cv-foot');
      foot.append(el('span', '', `장소 ${b.list.length}곳`), el('span', 'box lbl', `실내 ${b.indoor}`));
      cv.append(top, el('div', 'cv-title', b.region), el('div', 'lbl cv-en', b.en), photo, foot);

      book.append(sp, cv);
      book.addEventListener('pointerenter', () => { hover = i; });
      book.addEventListener('pointerleave', () => { if (hover === i) hover = -1; });
      book.addEventListener('click', () => {
        if (suppressClick) return;
        if (Math.abs(i - s) < 0.5) openDetail(); else T = i;
      });
      stage.append(book);
      books.push({ el: book, sp, cv, lift: 0 });

      const t = el('button', 'lbl', b.region);
      t.type = 'button';
      t.addEventListener('click', () => { T = i; });
      tabsEl.append(t);
      tabs.push(t);
    });

    // 표지 사진 출처(라이선스상 표시 필요)
    const ul = $('cover-credits-list');
    info.filter(b => b.cover && b.cover.imageCredit).forEach(b => ul.append(el('li', '', `${b.region} 표지 · ${b.cover.name} — ${b.cover.imageCredit}`)));
    if (!ul.children.length) $('cover-credits-btn').hidden = true;

    // 사진은 미리 불러 둬서 처음 돌 때 빈 표지가 안 보이게
    info.forEach(b => { if (b.cover) { const im = new Image(); im.referrerPolicy = 'no-referrer'; im.src = b.cover.image; } });
  }

  // 아래 글: 새 글은 dir 쪽에서 들어오고, 있던 글은 반대쪽으로 나간다(마스크 안에서만 보임).
  function swapLine(box, text, dir) {
    const span = el('span', '', text);
    const old = [...box.children].filter(x => !x.dataset.leaving);
    box.append(span);
    if (RM || !old.length) { old.forEach(x => x.remove()); return; }
    span.animate([{ transform: `translateY(${dir * 105}%)` }, { transform: 'translateY(0)' }], { duration: 650, easing: EASE, fill: 'both' });
    old.forEach(x => {
      x.dataset.leaving = '1';
      const from = getComputedStyle(x).transform;
      x.getAnimations().forEach(a => a.cancel());
      x.animate([{ transform: from === 'none' ? 'translateY(0)' : from }, { transform: `translateY(${-dir * 105}%)` }], { duration: 650, easing: EASE, fill: 'both' })
        .finished.then(() => x.remove(), () => {});
    });
  }

  function setActive(i, dir) {
    active = i;
    const b = info[i];
    const texts = {
      title: b.region,
      sub: `${b.en} / 장소 ${b.list.length}곳`,
      meta: `실내 ${b.indoor}곳 · 바깥 ${b.list.length - b.indoor}곳`,
    };
    capLines.forEach(line => swapLine(line, texts[line.dataset.line], dir || 1));
    tabs.forEach((t, k) => t.setAttribute('aria-current', String(k === i)));
    $('prev').disabled = i === 0;
    $('next').disabled = i === last();
    moveIndicator();
  }

  function moveIndicator() {
    const t = tabs[active];
    if (!t) return;
    ind.style.width = t.offsetWidth + 'px';
    ind.style.transform = `translateX(${t.offsetLeft}px)`;
  }

  // ── 한 프레임 ──
  let prev = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    if (!H) { requestAnimationFrame(frame); return; }

    const k = RM ? 1 : 1 - Math.exp(-(dragging ? 18 : 5.2) * dt);
    s += (T - s) * k;
    if (Math.abs(T - s) < 1e-4) s = T;

    const now_i = clamp(Math.round(s), 0, last());
    if (now_i !== active) setActive(now_i, Math.sign(T - s) || (now_i > active ? 1 : -1));

    const shelfCy = VH / 2;
    onCover = !isOpen && Math.abs(T - s) < 0.3 && Math.abs(mx - W / 2) < 0.55 * d && Math.abs(my - shelfCy) < 0.55 * H;
    const kt = 1 - Math.exp(-7 * dt);
    const tyT = onCover ? (mx - W / 2) / (0.55 * d) * 9 : (mx - W / 2) / W * 5;
    const txT = onCover ? -(my - shelfCy) / (H / 2) * 6 : 0;
    tiltY += (tyT - tiltY) * (RM ? 1 : kt);
    tiltX += (txT - tiltX) * (RM ? 1 : kt);

    const kl = RM ? 1 : 1 - Math.exp(-12 * dt);
    books.forEach((b, i) => {
      const r = i - s;
      const x = F(r);
      if (Math.abs(x) > W / 2 + 1.5 * d) { b.el.style.visibility = 'hidden'; return; }
      b.el.style.visibility = '';
      const o = smooth(Math.max(0, 1 - Math.abs(r)));
      b.lift += ((hover === i && Math.abs(r) > 0.5 ? 1 : 0) - b.lift) * kl;
      const ry = -90 * o + tiltY * o, rx = tiltX * o, rz = LEAN * o;
      const tz = o * 0.2 * H, ty = -o * 0.025 * H - b.lift * 0.045 * H;
      b.el.style.transform = `translate3d(${x}px,${ty}px,${tz}px) rotateZ(${rz}deg) rotateX(${rx}deg) rotateY(${ry}deg)`;
      b.el.style.zIndex = Math.round(100 - Math.abs(r) * 4);
      b.sp.style.setProperty('--shade', (o * 0.55).toFixed(3));
      b.cv.style.setProperty('--shade', ((1 - o) * 0.5).toFixed(3));
    });

    // 펼치기 동그라미: 책장이 멈추면 표지 왼쪽 아래에 나타난다
    const rs = isOpen ? 0 : smooth(Math.max(0, 1 - Math.abs(T - s) * 3));
    ring.style.left = (W / 2 - 0.5 * d - 6) + 'px';
    ring.style.top = (shelfCy + 0.36 * H) + 'px';
    ring.style.transform = `scale(${rs})`;

    // 마우스 동그라미
    if (FINE) {
      const kc = RM ? 1 : 1 - Math.exp(-16 * dt);
      cx += (mx - cx) * kc; cy += (my - cy) * kc;
      cursor.style.transform = `translate3d(${cx}px,${cy}px,0)`;
      const over = document.elementFromPoint(mx, my);
      const overBook = over && over.closest('.book');
      cursor.classList.toggle('open', onCover);
      cursor.classList.toggle('spine', !onCover && !!overBook && !isOpen);
      cursor.classList.toggle('btn', !onCover && !overBook && !!(over && over.closest('button, a')));
    }
    requestAnimationFrame(frame);
  }

  // ── 펼치기 · 닫기 ──
  const coverRect = () => books[active].cv.getBoundingClientRect();
  const insetOf = r => `inset(${r.top}px ${W - r.right}px ${VH - r.bottom}px ${r.left}px round 3px)`;

  function fillHead(i) {
    const b = info[i];
    $('d-sub').textContent = `${b.en} / ${b.region}`;
    $('d-title').textContent = b.region;
    $('d-meta').textContent = `장소 ${b.list.length}곳 / 실내 ${b.indoor}곳 / 바깥 ${b.list.length - b.indoor}곳`;
    $('d-desc').textContent = b.list.map(p => p.name).join(' · ');
    $('poster-bg').setAttribute('fill', b.color);
    const img = $('poster-img');
    if (b.cover) img.setAttribute('href', b.cover.image); else img.removeAttribute('href');
  }

  function riseText(delay) {
    [...detail.querySelectorAll('.d-mask > *')].forEach((n, k) => {
      n.getAnimations().forEach(a => a.cancel());
      n.animate([{ transform: 'translateY(110%)' }, { transform: 'translateY(0)' }],
        { duration: RM ? 1 : 900, delay: RM ? 0 : delay + k * 75, easing: EASE, fill: 'both' });
    });
  }

  // 표지가 잉크 번지듯 나타난다: 흰 원 7개가 거친 가장자리로 커진다.
  const BLOBS = [[150, 220, 0], [340, 400, 120], [250, 80, 220], [90, 506, 300], [400, 166, 360], [260, 573, 420], [230, 313, 180]];
  const blobsEl = $('blobs');
  BLOBS.forEach(([x, y]) => {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', 0);
    blobsEl.append(c);
  });
  function inkIn(startDelay) {
    cancelAnimationFrame(inkRaf);
    const circles = [...blobsEl.children];
    circles.forEach(c => c.setAttribute('r', 0));
    const t0 = performance.now() + (RM ? -5000 : startDelay);
    const step = now => {
      const t = now - t0;
      circles.forEach((c, k) => {
        const p = clamp((t - BLOBS[k][2]) / 1250, 0, 1);
        c.setAttribute('r', (720 * (1 - (1 - p) ** 3)).toFixed(1));
      });
      if (t < 2400) inkRaf = requestAnimationFrame(step);
    };
    inkRaf = requestAnimationFrame(step);
  }

  let opener = null;
  function openDetail() {
    if (isOpen || active < 0) return;
    T = active; s = active;
    opener = document.activeElement;
    isOpen = true;
    root.classList.add('is-open');
    fillHead(active);
    window.WP.select(regions[active]);

    const r = coverRect();
    detail.scrollTop = 0;
    detail.getAnimations().forEach(a => a.cancel());
    detail.classList.add('is-shown');
    detail.style.transformOrigin = `${(r.left + r.right) / 2}px ${(r.top + r.bottom) / 2}px`;
    const anim = detail.animate(
      [{ clipPath: insetOf(r), transform: `rotate(${LEAN}deg)` }, { clipPath: 'inset(0px 0px 0px 0px round 0px)', transform: 'rotate(0deg)' }],
      { duration: RM ? 1 : 1050, easing: SHEET_EASE, fill: 'both' });
    riseText(620);
    inkIn(520);
    anim.finished.then(() => {
      window.WP.refreshMap();
      $('d-close').focus({ preventScroll: true });
    }, () => {});
  }

  function closeDetail() {
    if (!isOpen) return;
    const r = coverRect();
    detail.getAnimations().forEach(a => a.cancel());
    detail.style.transformOrigin = `${(r.left + r.right) / 2}px ${(r.top + r.bottom) / 2}px`;
    const anim = detail.animate(
      [{ clipPath: 'inset(0px 0px 0px 0px round 0px)', transform: 'rotate(0deg)' }, { clipPath: insetOf(r), transform: `rotate(${LEAN}deg)` }],
      { duration: RM ? 1 : 850, easing: SHEET_EASE, fill: 'both' });
    anim.finished.then(() => {
      detail.classList.remove('is-shown');
      detail.getAnimations().forEach(a => a.cancel());
      isOpen = false;
      root.classList.remove('is-open');
      (opener && opener !== document.body ? opener : ring).focus({ preventScroll: true });
    }, () => {});
  }

  // 펼친 종이 안에서 지역 버튼을 바꾸면 머리글 · 포스터 · 책장 위치도 따라간다.
  function onRegion(r) {
    const i = regions.indexOf(r);
    if (i < 0 || !isOpen || i === active) return;
    T = i; s = i;
    setActive(i, 1);
    fillHead(i);
    riseText(0);
    inkIn(0);
  }

  // ── 입력 ──
  function bindInputs() {
    $('prev').addEventListener('click', () => { T = clamp(Math.round(T) - 1, 0, last()); });
    $('next').addEventListener('click', () => { T = clamp(Math.round(T) + 1, 0, last()); });
    ring.addEventListener('click', openDetail);
    $('d-close').addEventListener('click', closeDetail);

    const cbtn = $('cover-credits-btn'), cbox = $('cover-credits');
    cbtn.addEventListener('click', () => {
      cbox.hidden = !cbox.hidden;
      cbtn.setAttribute('aria-expanded', String(!cbox.hidden));
    });

    addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; }, { passive: true });

    addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (isOpen) { closeDetail(); return; }
        if (!cbox.hidden) { cbox.hidden = true; cbtn.setAttribute('aria-expanded', 'false'); }
        return;
      }
      if (isOpen) return;
      if (e.key === 'ArrowLeft') { T = clamp(Math.round(T) - 1, 0, last()); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { T = clamp(Math.round(T) + 1, 0, last()); e.preventDefault(); }
      else if (e.key === 'Enter' && (document.activeElement === document.body || document.activeElement === ring)) { openDetail(); e.preventDefault(); }
    });

    addEventListener('wheel', e => {
      if (isOpen) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      T = clamp(T + delta / (ws + gap) * 0.5, 0, last());
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => { T = Math.round(T); }, 160);
    }, { passive: true });

    shelf.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      drag = { x: e.clientX, T0: T, id: e.pointerId };
      suppressClick = false;
    });
    addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      if (!dragging && Math.abs(dx) > 5) { dragging = true; suppressClick = true; }
      if (dragging) T = clamp(drag.T0 - dx / (ws + gap), 0, last());
    });
    const end = () => {
      if (!drag) return;
      drag = null;
      if (dragging) { dragging = false; T = Math.round(T); setTimeout(() => { suppressClick = false; }, 0); }
    };
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);

    addEventListener('resize', measure);
    if (!FINE) $('hint').textContent = '밀어서 고르기 · 표지를 눌러 펼치기';
  }

  // 예전 script.js 가 캐시에 남아 WP 가 없으면 책장을 그리지 않는다(오류로 멈추지 않게).
  if (!window.WP || !window.WP.ready) { console.warn('script.js 가 예전 판입니다. 새로고침해 주세요.'); return; }
  window.WP.ready.then(data => {
    if (!data || !data.regions || !data.regions.length) return;
    build(data);
    measure();
    window.WP.onRegion(onRegion);
    bindInputs();
    if (document.fonts) document.fonts.ready.then(moveIndicator);
    requestAnimationFrame(frame);
  });
})();
