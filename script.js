// 주말 어디갈까 — data/places.json 을 읽어 지역 버튼 · 장소 카드 · 지도 마커를 그린다.
const regionsEl = document.getElementById('regions');
const cardsEl = document.getElementById('cards');
const countEl = document.getElementById('count');
const mapEl = document.getElementById('map');
const indoorEl = document.getElementById('indoor-only');

let data = { regions: [], places: [] };
let map = null;
let layer = null;           // 지금 지역 마커 묶음
let shown = [];             // 지금 보이는 { place, card, marker }
let region = null;          // 지금 고른 지역

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// 색은 style.css 의 변수 한 곳에서 읽는다.
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const R = { base: 8, active: 11 };
const markerStyle = active => ({
  radius: active ? R.active : R.base,
  color: css('--color-surface'),
  weight: 2,
  fillColor: active ? css('--color-primary-dark') : css('--color-primary'),
  fillOpacity: 1,
});

// 아이콘(16px 선 그림). 글자 라벨과 함께 쓰고, 화면 읽기에서는 숨긴다.
const ICONS = {
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  external: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  roof: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
};
function icon(name) {
  const span = document.createElement('span');
  span.innerHTML = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  return span.firstChild;
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

const hasPos = p => Number.isFinite(p.lat) && Number.isFinite(p.lng);

function initMap() {
  if (!window.L) {
    mapEl.append(el('p', 'map-note', '지도를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'));
    return;
  }
  map = L.map(mapEl, { scrollWheelZoom: false }).setView([36.3, 127.9], 7);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  layer = L.layerGroup().addTo(map);
}

// 고른 마커는 200ms 동안 커진다(움직임 줄이기면 바로).
function growMarker(marker, to) {
  const from = marker.getRadius();
  if (reduceMotion || from === to) { marker.setRadius(to); return; }
  const t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / 200);
    marker.setRadius(from + (to - from) * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// 카드 하나(또는 마커 하나)를 고르면 둘 다 강조한다.
function activate(item, { fly = true, scroll = false } = {}) {
  for (const s of shown) {
    const on = s === item;
    s.card.classList.toggle('is-active', on);
    if (s.mapBtn) s.mapBtn.setAttribute('aria-pressed', String(on));
    if (s.marker) {
      const { radius, ...rest } = markerStyle(on);
      s.marker.setStyle(rest);
      growMarker(s.marker, radius);
    }
  }
  if (item.marker) {
    item.marker.bringToFront();
    if (fly) map.flyTo(item.marker.getLatLng(), Math.max(map.getZoom(), 14), { duration: .6 });
    item.marker.openPopup();
  }
  if (scroll) item.card.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
}

function emptyBox(message, action) {
  const box = el('div', 'empty');
  box.append(icon('search'), el('p', '', message));
  if (action) box.append(action);
  return box;
}

// 장소 종류별 그림(직접 그린 SVG, 160×80). 움직일 부분은 class="m m-이름".
// 색은 style.css 의 .scene 규칙이 변수로 칠한다(c1 대표 색 · c2 진한 색 · cw 흰색 · ca 해 · 불빛).
const WAVE = 'q10 -6 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0';
const SCENES = {
  바다: `<circle class="ca m m-rise" cx="124" cy="26" r="11"/>
    <path class="c1 m m-wave" d="M-20 50 ${WAVE} V80 H-20z"/>
    <path class="c2 m m-wave2" d="M-20 62 ${WAVE} V80 H-20z"/>`,
  산: `<circle class="ca m m-rise" cx="40" cy="30" r="10"/>
    <polygon class="c1" points="0,80 52,26 104,80"/><polygon class="c2" points="58,80 112,18 166,80"/>
    <polygon class="cw" points="112,18 102,30 122,30"/>`,
  궁궐: `<g class="m m-drift"><ellipse class="cw" cx="28" cy="18" rx="13" ry="5"/><ellipse class="cw" cx="40" cy="15" rx="9" ry="5"/></g>
    <path class="c2" d="M28 40 Q80 20 132 40 L124 45 H36z"/><rect class="c1" x="44" y="45" width="72" height="27"/>
    <rect class="cw" x="72" y="54" width="16" height="18"/><rect class="c2" x="20" y="72" width="120" height="8"/>`,
  누각: `<path class="c2" d="M44 30 Q80 14 116 30 L110 34 H50z"/>
    <rect class="c2" x="54" y="34" width="4" height="22"/><rect class="c2" x="78" y="34" width="4" height="22"/><rect class="c2" x="102" y="34" width="4" height="22"/>
    <rect class="c1" x="48" y="56" width="64" height="5"/><rect class="c1" x="0" y="64" width="160" height="16"/>
    <ellipse class="cw m m-ripple" cx="80" cy="72" rx="26" ry="2.5"/>`,
  마을: `<polygon class="c2" points="20,48 40,32 60,48"/><rect class="c1" x="24" y="48" width="32" height="26"/>
    <polygon class="c2" points="62,44 84,26 106,44"/><rect class="c1" x="66" y="44" width="36" height="30"/>
    <polygon class="c2" points="108,50 126,36 144,50"/><rect class="c1" x="112" y="50" width="28" height="24"/>
    <rect class="ca m m-light" x="34" y="56" width="10" height="8"/><rect class="ca m m-light2" x="78" y="52" width="12" height="9"/><rect class="ca m m-light" x="120" y="58" width="10" height="8"/>`,
  박물관: `<g class="m m-drift"><ellipse class="cw" cx="128" cy="16" rx="13" ry="5"/></g>
    <polygon class="c2" points="38,34 80,16 122,34"/><rect class="c2" x="40" y="34" width="80" height="5"/>
    <rect class="c1" x="46" y="40" width="8" height="28"/><rect class="c1" x="62" y="40" width="8" height="28"/><rect class="c1" x="90" y="40" width="8" height="28"/><rect class="c1" x="106" y="40" width="8" height="28"/>
    <rect class="ca m m-light" x="74" y="48" width="12" height="20"/><rect class="c2" x="34" y="68" width="92" height="7"/>`,
  시장: `<rect class="c1" x="34" y="42" width="92" height="32"/><rect class="cw" x="44" y="52" width="72" height="14"/>
    <g class="m m-swing"><path class="c2" d="M28 26 H132 V38 q-6.5 8 -13 0 q-6.5 8 -13 0 q-6.5 8 -13 0 q-6.5 8 -13 0 q-6.5 8 -13 0 q-6.5 8 -13 0 q-6.5 8 -13 0 q-6.5 8 -13 0z"/></g>
    <circle class="ca" cx="56" cy="58" r="5"/><circle class="ca" cx="74" cy="58" r="5"/><circle class="c2" cx="92" cy="58" r="5"/><circle class="ca" cx="104" cy="58" r="5"/>`,
  유적: `<circle class="cw m m-twinkle" cx="24" cy="18" r="2"/><circle class="cw m m-twinkle2" cx="134" cy="14" r="2"/><circle class="cw m m-twinkle" cx="120" cy="34" r="1.6"/>
    <rect class="c2" x="56" y="66" width="48" height="8"/><rect class="c1" x="62" y="52" width="36" height="14"/>
    <rect class="c2" x="58" y="48" width="44" height="4"/><rect class="c1" x="66" y="36" width="28" height="12"/>
    <rect class="c2" x="62" y="32" width="36" height="4"/><rect class="c1" x="70" y="22" width="20" height="10"/><rect class="c2" x="78" y="12" width="4" height="10"/>`,
  전망대: `<polygon class="c1" points="0,80 40,52 84,64 120,46 160,60 160,80"/>
    <rect class="c2" x="77" y="20" width="6" height="44"/><rect class="c2" x="68" y="26" width="24" height="9" rx="3"/>
    <circle class="ca m m-blink" cx="80" cy="14" r="4"/>`,
  공원: `<rect class="c1" x="0" y="68" width="160" height="12"/>
    <g class="m m-sway"><rect class="c2" x="38" y="48" width="5" height="22"/><circle class="c1" cx="40" cy="40" r="15"/></g>
    <g class="m m-sway2"><rect class="c2" x="84" y="44" width="5" height="26"/><circle class="c2" cx="86" cy="34" r="18"/></g>
    <g class="m m-sway"><rect class="c2" x="124" y="52" width="4" height="18"/><circle class="c1" cx="126" cy="46" r="11"/></g>`,
  거리: `<rect class="c1" x="14" y="30" width="30" height="44"/><rect class="c2" x="48" y="18" width="34" height="56"/>
    <rect class="c1" x="86" y="36" width="26" height="38"/><rect class="c2" x="116" y="26" width="30" height="48"/>
    <rect class="ca m m-light" x="22" y="38" width="6" height="6"/><rect class="ca m m-light2" x="58" y="28" width="6" height="6"/><rect class="ca m m-light" x="68" y="46" width="6" height="6"/>
    <rect class="ca m m-light2" x="94" y="44" width="6" height="6"/><rect class="ca m m-light" x="126" y="34" width="6" height="6"/><rect class="c2" x="0" y="74" width="160" height="6"/>`,
};

function sceneButton(p) {
  const b = el('button', 'thumb');
  b.type = 'button';
  // 같은 일을 하는 [지도에서 보기] 버튼이 있으니 키보드 · 화면 읽기에서는 건너뛴다(마우스 · 터치용 큰 누를 곳)
  b.tabIndex = -1;
  b.setAttribute('aria-hidden', 'true');
  b.title = `${p.name} 지도에서 보기`;
  const scene = () => `<svg class="scene" viewBox="0 0 160 80" preserveAspectRatio="xMidYMid slice">${SCENES[p.kind] || SCENES['산']}</svg>`;
  if (!p.image) { b.innerHTML = scene(); return b; }

  // 대표 사진(위키미디어 공용). 안 열리면 종류 그림으로 바꾼다.
  const img = el('img', 'photo');
  img.src = p.image;
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  img.addEventListener('load', () => b.classList.add('is-loaded'));
  img.addEventListener('error', () => { b.innerHTML = scene(); });
  b.append(img);
  return b;
}

function makeCard(p, index) {
  const card = el('article', 'card enter');
  card.style.setProperty('--i', index);
  const thumb = map && hasPos(p) ? sceneButton(p) : null;
  if (thumb) card.append(thumb);

  const meta = el('div', 'meta');
  meta.append(el('span', 'label kind', p.kind));
  if (p.indoor === true || p.indoor === false) {
    const tag = el('span', 'label ' + (p.indoor ? 'indoor' : 'outdoor'));
    tag.append(icon(p.indoor ? 'roof' : 'sun'), document.createTextNode(p.indoor ? '실내' : '바깥'));
    meta.append(tag);
  }
  card.append(meta, el('h2', '', p.name), el('p', '', p.desc));

  const actions = el('div', 'actions');
  let mapBtn = null;
  if (map && hasPos(p)) {
    mapBtn = el('button', 'btn btn-primary');
    mapBtn.type = 'button';
    mapBtn.setAttribute('aria-pressed', 'false');
    mapBtn.append(icon('pin'), document.createTextNode('지도에서 보기'));
    actions.append(mapBtn);
  }
  if (p.source) {
    const a = el('a', 'btn');
    a.href = p.source;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.setAttribute('aria-label', `${p.name} 참고한 글 보기 (새 탭)`);
    a.append(icon('external'), document.createTextNode('참고한 글'));
    actions.append(a);
  }
  card.append(actions);
  return { card, mapBtn, thumb };
}

const regionListeners = [];

function render() {
  regionListeners.forEach(fn => fn(region));
  regionsEl.querySelectorAll('button').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.region === region));
  });

  const all = data.places.filter(p => p.region === region);
  const list = indoorEl.checked ? all.filter(p => p.indoor === true) : all;
  cardsEl.replaceChildren();
  shown = [];
  if (layer) layer.clearLayers();

  if (all.length === 0) {
    countEl.textContent = region;
    cardsEl.append(emptyBox('갈 만한 곳이 아직 없어요'));
    if (map) map.flyTo([36.3, 127.9], 7, { duration: .6 });
    return;
  }
  if (list.length === 0) {
    countEl.textContent = `${region} · 실내 0곳 / 전체 ${all.length}곳`;
    const showAll = el('button', 'btn', '전체 보기');
    showAll.type = 'button';
    showAll.addEventListener('click', () => { indoorEl.checked = false; render(); });
    cardsEl.append(emptyBox(`${region}에는 실내 장소가 아직 없어요`, showAll));
    // 카드는 없어도 지도는 그 지역으로 옮긴다
    const pts = all.filter(hasPos).map(p => [p.lat, p.lng]);
    if (map && pts.length) map.flyToBounds(L.latLngBounds(pts), { padding: [32, 32], maxZoom: 14, duration: .6 });
    return;
  }

  countEl.textContent = indoorEl.checked
    ? `${region} · 실내 ${list.length}곳 / 전체 ${all.length}곳`
    : `${region} · ${list.length}곳`;

  list.forEach((p, i) => {
    const { card, mapBtn, thumb } = makeCard(p, i);
    cardsEl.append(card);

    const item = { place: p, card, mapBtn, marker: null };
    if (map && hasPos(p)) {
      const popup = el('div');
      popup.append(el('b', '', p.name), document.createElement('br'), document.createTextNode(p.desc));
      item.marker = L.circleMarker([p.lat, p.lng], markerStyle(false)).bindPopup(popup).addTo(layer);
      item.marker.on('click', () => activate(item, { fly: false, scroll: true }));
    }
    if (mapBtn) mapBtn.addEventListener('click', () => activate(item));
    if (thumb) thumb.addEventListener('click', () => activate(item));
    // 마우스로는 카드 빈 곳을 눌러도 된다(버튼 · 링크는 각자 동작).
    card.addEventListener('click', e => { if (!e.target.closest('a, button')) activate(item); });
    shown.push(item);
  });

  fitShown(true);
}

// 지금 보이는 마커가 다 들어오게 지도를 맞춘다.
function fitShown(fly) {
  const pts = shown.filter(s => s.marker).map(s => s.marker.getLatLng());
  if (!map || !pts.length) return;
  const b = L.latLngBounds(pts);
  if (fly) map.flyToBounds(b, { padding: [32, 32], maxZoom: 14, duration: .6 });
  else map.fitBounds(b, { padding: [32, 32], maxZoom: 14 });
}

async function start() {
  initMap();
  try {
    const res = await fetch('data/places.json');
    if (!res.ok) throw new Error(res.status);
    data = await res.json();
  } catch (e) {
    countEl.textContent = '데이터를 읽지 못했어요. 로컬 서버로 열어 주세요.';
    return;
  }

  for (const r of data.regions) {
    const b = el('button', '', r);
    b.type = 'button';
    b.dataset.region = r;
    b.addEventListener('click', () => { region = r; render(); });
    regionsEl.append(b);
  }
  indoorEl.addEventListener('change', render);

  // 사진 출처는 카드에서 가리고 맨 아래 접힌 목록에만 둔다(라이선스상 출처 표시는 필요)
  const credits = document.getElementById('credits');
  for (const p of data.places.filter(x => x.image && x.imageCredit)) {
    credits.append(el('li', '', `${p.region} ${p.name} — ${p.imageCredit}`));
  }
  if (!credits.children.length) credits.closest('footer').hidden = true;
  if (data.regions.length) { region = data.regions[0]; render(); }
  return data;
}

// 책장(shelf.js)이 쓰는 연결: 데이터 · 지역 고르기 · 지도 다시 맞추기 · 지역이 바뀌면 알림
window.WP = {
  ready: start(),
  select(r) { if (r !== region) { region = r; render(); } },
  refreshMap() { if (map) { map.invalidateSize(); fitShown(false); } },
  onRegion(fn) { regionListeners.push(fn); },
};
