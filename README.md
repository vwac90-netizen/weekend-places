# github-lab

지역을 고르면 갈 만한 곳을 카드와 지도로 보여 주는 웹 앱 **「주말 어디갈까」** 입니다.

만든 계기: AI Next Circle 1기 3주차 세미나 「Vibe Coding을 통한 GitHub 코드 배포와 활용법」 실습(2026-12-12)

## 접속 주소

| 무엇 | 주소 | 누가 열 수 있나 |
|---|---|---|
| **앱(바로 써 보기)** | **https://vwac90-netizen.github.io/weekend-places/** | 누구나 · PC와 휴대폰 브라우저 |
| 공개 코드 저장소 | https://github.com/vwac90-netizen/weekend-places | 누구나 |
| 실습 저장소(원본) | https://github.com/vwac90-netizen/github-lab | 나만(비공개) |
| 내 컴퓨터 미리 보기 | http://localhost:8080/ | 로컬 서버를 켠 내 컴퓨터에서만(아래 "내 컴퓨터에서 보기") |

- 앱 주소는 휴대폰에서 링크만 눌러도 열립니다. 설치는 필요 없습니다.
- 코드를 바꿔 `weekend-places`에 올리면 1~2분 뒤 앱 주소에 반영됩니다. 바로 안 바뀌어 보이면 새로고침하세요(최대 10분 정도 예전 화면이 남을 수 있음).

## 할 수 있는 것

- 지역 버튼(서울 · 부산 · 강릉 · 경주 · 제주도)을 누르면 그 지역 장소만 카드로 나옵니다.
- 카드를 누르면 지도가 그 장소로 이동하고, 마커를 누르면 해당 카드가 강조됩니다.
- 카드마다 [참고한 글 보기]로 장소 정보를 가져온 원문을 열 수 있습니다.
- 장소가 하나도 없는 지역은 "갈 만한 곳이 아직 없어요"가 나옵니다.

## 파일

| 파일 | 역할 |
|---|---|
| `index.html` | 화면 뼈대(제목 · 지역 버튼 · 카드 · 지도 자리) |
| `style.css` | 모양. 색은 맨 위 `--color-*` 변수 한 곳에서 정함 |
| `script.js` | `data/places.json`을 읽어 버튼 · 카드 · 지도 마커를 그림 |
| `data/places.json` | 지역 목록(`regions`)과 장소(`places`) 데이터 |

## 데이터 모양

```json
{
  "region": "서울",
  "name": "경복궁",
  "desc": "한복 입고 걷기 좋은 조선 대표 궁궐",
  "kind": "궁궐",
  "indoor": false,
  "source": "장소 설명을 확인한 웹 주소",
  "lat": 37.57975,
  "lng": 126.97668,
  "geo": "좌표를 찾은 OpenStreetMap 주소"
}
```

- `desc`는 30자 이내 한 줄, 영업시간 · 가격처럼 자주 바뀌는 정보는 넣지 않습니다.
- `image` · `imageCredit` · `imagePage`는 카드 대표 사진입니다. 한국어 위키백과 문서의 대표 이미지(위키미디어 공용, CC BY · CC BY-SA · 공공누리 1유형 · 퍼블릭 도메인)를 쓰고, 작가 · 라이선스는 화면 맨 아래 [사진 출처]에 모아 둡니다. 사진이 없거나 안 열리면 장소 종류 그림(SVG)이 대신 나옵니다(2026-12-12).
- `indoor`는 실내 여부입니다. `true` 실내 · `false` 바깥 · `null` 확인 필요(시장처럼 지붕 있는 곳과 바깥이 섞였거나 확실하지 않은 곳). 바다 · 산처럼 종류로 분명한 곳은 종류와 설명으로 정했고, 시장 · 박물관 · 석굴암처럼 헷갈리는 곳은 글을 찾아 확인해 `indoorSource`에 그 주소를 적었습니다. 현장 확인은 하지 않았습니다(2026-12-12).
- 좌표는 OpenStreetMap 장소 검색(Nominatim, 제주도는 같은 OSM 데이터를 쓰는 Photon)으로 찾았습니다(2026-12-12). 마린시티 · 강릉중앙시장은 그 지역 도로 위치라 대략적인 위치입니다.

## 내 컴퓨터에서 보기

`data/places.json`을 읽어야 해서 파일을 더블클릭하면 데이터가 안 나옵니다. 간단한 로컬 서버로 엽니다.

```bash
python -m http.server 8080
```

브라우저에서 `http://localhost:8080/` 을 엽니다.

## 사용한 것

- HTML · CSS · JavaScript만 사용(서버 · DB 없음)
- 지도: [Leaflet](https://leafletjs.com/) 1.9.4 + [OpenStreetMap](https://www.openstreetmap.org/copyright) 타일(API 키 필요 없음)
- 배포: GitHub Pages(main 브랜치 맨 위 폴더)

- 테스트 줄
