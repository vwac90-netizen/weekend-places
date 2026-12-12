// 주말 어디갈까 — data/places.json 을 읽어 지역 버튼 · 장소 카드 · 지도 마커를 그린다.
const regionsEl = document.getElementById('regions');
const cardsEl = document.getElementById('cards');
const countEl = document.getElementById('count');
const mapEl = document.getElementById('map');

let data = { regions: [], places: [] };
let map = null;
let layer = null;           // 지금 지역 마커 묶음
let shown = [];             // 지금 보이는 { place, card, marker }

// 색은 style.css 의 변수 한 곳에서 읽는다.
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const markerStyle = active => ({
  radius: active ? 11 : 8,
  color: css('--color-surface'),
  weight: 2,
  fillColor: active ? css('--color-primary-dark') : css('--color-primary'),
  fillOpacity: 1,
});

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

// 카드 하나(또는 마커 하나)를 고르면 둘 다 강조한다.
function activate(item, { fly = true, scroll = false } = {}) {
  for (const s of shown) {
    const on = s === item;
    s.card.classList.toggle('is-active', on);
    s.card.setAttribute('aria-pressed', String(on));
    if (s.marker) s.marker.setStyle(markerStyle(on));
  }
  if (item.marker) {
    item.marker.bringToFront();
    if (fly) map.flyTo(item.marker.getLatLng(), Math.max(map.getZoom(), 14), { duration: .6 });
    item.marker.openPopup();
  }
  if (scroll) item.card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function showRegion(region) {
  regionsEl.querySelectorAll('button').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.region === region));
  });

  const list = data.places.filter(p => p.region === region);
  cardsEl.replaceChildren();
  shown = [];
  if (layer) layer.clearLayers();

  if (list.length === 0) {
    countEl.textContent = region;
    cardsEl.append(el('p', 'empty', '갈 만한 곳이 아직 없어요'));
    if (map) map.flyTo([36.3, 127.9], 7, { duration: .6 });
    return;
  }

  countEl.textContent = `${region} · ${list.length}곳`;
  for (const p of list) {
    const card = el('article', 'card');
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-pressed', 'false');
    card.append(el('span', 'kind', p.kind), el('h2', '', p.name), el('p', '', p.desc));
    if (p.source) {
      const a = el('a', 'source', '참고한 글 보기 ↗');
      a.href = p.source;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.addEventListener('click', e => e.stopPropagation());
      card.append(a);
    }
    cardsEl.append(card);

    const item = { place: p, card, marker: null };
    if (map && hasPos(p)) {
      const popup = el('div');
      popup.append(el('b', '', p.name), document.createElement('br'), document.createTextNode(p.desc));
      item.marker = L.circleMarker([p.lat, p.lng], markerStyle(false)).bindPopup(popup).addTo(layer);
      item.marker.on('click', () => activate(item, { fly: false, scroll: true }));
    }
    card.addEventListener('click', () => activate(item));
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(item); }
    });
    shown.push(item);
  }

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

  for (const region of data.regions) {
    const b = el('button', '', region);
    b.type = 'button';
    b.dataset.region = region;
    b.addEventListener('click', () => showRegion(region));
    regionsEl.append(b);
  }
  if (data.regions.length) showRegion(data.regions[0]);
}

start();
