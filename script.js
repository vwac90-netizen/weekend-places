// 주말 어디갈까 — data/places.json 을 읽어 지역 버튼과 장소 카드를 그린다.
const regionsEl = document.getElementById('regions');
const cardsEl = document.getElementById('cards');
const countEl = document.getElementById('count');

let data = { regions: [], places: [] };

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

function showRegion(region) {
  regionsEl.querySelectorAll('button').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.region === region));
  });

  const list = data.places.filter(p => p.region === region);
  cardsEl.replaceChildren();

  if (list.length === 0) {
    countEl.textContent = `${region}`;
    cardsEl.append(el('p', 'empty', '갈 만한 곳이 아직 없어요'));
    return;
  }

  countEl.textContent = `${region} · ${list.length}곳`;
  for (const p of list) {
    const card = el('article', 'card');
    card.append(el('span', 'kind', p.kind), el('h2', '', p.name), el('p', '', p.desc));
    if (p.source) {
      const a = el('a', 'source', '참고한 글 보기 ↗');
      a.href = p.source;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      card.append(a);
    }
    cardsEl.append(card);
  }
}

async function start() {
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
