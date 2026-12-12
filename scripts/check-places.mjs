// 장소 데이터 검사 — PR마다 GitHub Actions에서 돈다. 내 컴퓨터에서는: node scripts/check-places.mjs
// 규칙: region · name · desc 필수(빈 글자 "" = 없음), desc는 30자 이하, indoor는 true 또는 false,
//       image가 있으면 응답 200 + Content-Type image/* 여야 함(image 칸은 아직 선택 — 이슈 #3)
import { readFile } from 'node:fs/promises';

const data = JSON.parse(await readFile(new URL('../data/places.json', import.meta.url), 'utf8'));
const places = Array.isArray(data) ? data : data.places;
const fails = [];
const bad = (i, p, field, why) => fails.push(`${i + 1}번 ${p.name || '(이름 없음)'} · ${field}: ${why}`);
const empty = v => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

async function opensAsImage(url) {
  for (const method of ['HEAD', 'GET']) {
    try {
      const r = await fetch(url, { method, redirect: 'follow', headers: { 'User-Agent': 'weekend-places-check/0.1 (https://github.com/vwac90-netizen/weekend-places)' }, signal: AbortSignal.timeout(15000) });
      const type = r.headers.get('content-type') || '';
      if (r.status === 200 && type.startsWith('image/')) return null;
      if (method === 'GET') return `열리지 않음(${r.status}, ${type || '형식 없음'})`;
    } catch (e) {
      if (method === 'GET') return `열리지 않음(${e.name})`;
    }
  }
}

let images = 0;
for (const [i, p] of places.entries()) {
  for (const f of ['region', 'name', 'desc']) if (empty(p[f])) bad(i, p, f, '비어 있음');
  if (!empty(p.desc) && [...p.desc].length > 30) bad(i, p, 'desc', `30자 넘음(지금 ${[...p.desc].length}자)`);
  if (p.indoor !== true && p.indoor !== false) bad(i, p, 'indoor', `${JSON.stringify(p.indoor)}임(true / false 여야 함)`);
  if (!empty(p.image)) {
    images++;
    // 저장소 안 임시 그림(SVG 등 상대 경로)은 파일이 있는지만 본다
    if (!/^https?:\/\//.test(p.image)) {
      try { await readFile(new URL('../' + p.image, import.meta.url)); } catch { bad(i, p, 'image', `파일 없음(${p.image})`); }
    } else {
      const why = await opensAsImage(p.image);
      if (why) bad(i, p, 'image', why);
    }
  }
}

console.log(`장소 ${places.length}곳 검사 · 이미지 ${images}개 확인`);
if (fails.length) {
  console.log(`실패 ${fails.length}건:`);
  for (const f of fails) console.log('- ' + f);
  process.exit(1);
}
console.log('통과');
