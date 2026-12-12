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

function makeCard(p, index) {
  const card = el('article', 'card enter');
  card.style.setProperty('--i', index);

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
  return { card, mapBtn };
}

function render() {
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
    const { card, mapBtn } = makeCard(p, i);
    cardsEl.append(card);

    const item = { place: p, card, mapBtn, marker: null };
    if (map && hasPos(p)) {
      const popup = el('div');
      popup.append(el('b', '', p.name), document.createElement('br'), document.createTextNode(p.desc));
      item.marker = L.circleMarker([p.lat, p.lng], markerStyle(false)).bindPopup(popup).addTo(layer);
      item.marker.on('click', () => activate(item, { fly: false, scroll: true }));
    }
    if (mapBtn) mapBtn.addEventListener('click', () => activate(item));
    // 마우스로는 카드 빈 곳을 눌러도 된다(버튼 · 링크는 각자 동작).
    card.addEventListener('click', e => { if (!e.target.closest('a, button')) activate(item); });
    shown.push(item);
  });

  const pts = shown.filter(s => s.marker).map(s => s.marker.getLatLng());
  if (map && pts.length) map.flyToBounds(L.latLngBounds(pts), { padding: [32, 32], maxZoom: 14, duration: .6 });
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
  if (data.regions.length) { region = data.regions[0]; render(); }
}

start();
