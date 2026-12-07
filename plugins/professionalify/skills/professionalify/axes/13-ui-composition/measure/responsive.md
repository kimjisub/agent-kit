# 축 13. UI 구성: 좁은 폭 측정

**로드 시점: 좁은 폭과 반응형(분할 화면, 터미널 화면 포함)을 다룰 때.** 부모: [measure.md](../measure.md)

같은 상황의 처방은 [improve/responsive.md](../improve/responsive.md).

## 신호

| 신호 | 어떻게 보이나 | 심각도 |
|---|---|---|
| 반응형 깨짐 | 좁은 폭에서 겹치거나 잘림 | S1 |
| 좁은 폭에서 판단 값 사라짐 | 이름은 남는데 금액, 상태, 시각이 화면 밖으로 밀린다. 첫 화면이 페이지 이름의 대상이 아니라 경고와 카드로 시작한다 | S1 |
| 좁은 폭에서 진입점 사라짐 | 패널을 접으면서 그 패널로 가는 탭, 메뉴까지 숨겨 기능에 닿을 수 없음. 키로는 가지만 화면에 표시가 없음 | S1 |
| 한 줄 막대의 말줄임 | 단축키 줄, 탭 줄이 폭에서 잘려 뒤쪽 항목이 있는지조차 안 보임 | S2 |
| 전역 기능이 화면마다의 상단 바에 | 넓은 폭에서 사이드바 아래에 서던 전역 기능(전역 검색, 계정, 알림)이 좁은 폭에서는 화면마다의 상단 바로 올라와 상세와 설정 화면에도 선다. 또는 좁은 폭에서만 쓰는 새 자리를 지었다. 사용자는 "이 화면에 이 단추가 뜰 필요가 없다", "넓은 화면처럼 메뉴 아래에 있으면 된다" 로 지적한다. 재는 법: 전역 기능마다 넓은 폭의 자리와 좁은 폭의 자리를 적어 서로 다른 것을 센다. 0 이어야 한다 | S2 |
| 조작 줄의 위아래 여백이 다름 | 상단 바 아래 조작 줄(보기 띠, 필터)의 컨트롤 위 여백과 아래 여백이 다르다(12px 와 4px). 페이지 틀의 위 여백이 줄 자신의 여백에 더해져 생긴다. 눈으로는 어딘가 어색하다로만 보이고 사용자는 원인을 짚지 않고 "여백이 다듬어진 게 맞나", "개판" 으로 지적한다. 재는 법: 아래 "조작 줄의 상자" | S2 |
| 시트를 열면 키보드가 올라옴 | 손가락 기기에서 고르기 시트(필터, 선택)가 열리자마자 안쪽 찾기 칸에 포커스가 가서 키보드가 선택지를 가린다. 넓은 폭의 팝오버에서 맞던 자동 포커스가 시트로 바뀐 뒤에도 남아 생긴다. 좁힌 데스크톱 창에서는 안 보인다 | S2 |

## 측정 방법

**반응형.** 375px, 768px, 1440px에서 스크린샷. 겹침과 잘림. 폭마다 기능 목록(탭, 메뉴, 단축키)을 하나씩 눌러 닿는지 본다. 보이는지가 아니라 닿는지다.

**레이아웃 점검.** 폭마다 브라우저에서 세어 회귀를 막는다. 스크롤 영역과 문장 속 링크는 걸러서 보고, 글자 단위 줄바꿈과 혼자 줄을 차지한 "더 보기" 단추는 찍어서 눈으로 본다.

```js
// Playwright page.evaluate 안에서
const els = [...document.querySelectorAll('body *')];
({
  hOverflow: document.documentElement.scrollWidth > innerWidth,   // 가로 넘침
  clipped: els.filter(e => { const s = getComputedStyle(e); return e.scrollWidth > e.clientWidth + 1 && s.overflowX === 'hidden' && s.textOverflow !== 'ellipsis'; }).length,   // 말줄임 없이 잘림
  smallTargets: [...document.querySelectorAll('button,[role=button],input,select')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.width < 44 || r.height < 44); }).length,
  firstRowTop: document.querySelector('tbody tr')?.getBoundingClientRect().top,   // 첫 데이터 행 위치
})
```

**조작 줄의 상자.** 좁은 폭의 여백은 눈으로 맞추지 않고 요소의 상자로 잰다. 상단 바, 그 아래 조작 줄의 컨트롤, 첫 데이터 줄을 골라 넷을 적는다: 상단 바 아래에 선 조작 줄 수(조건을 건 상태로도), 컨트롤 위 여백과 아래 여백(같은 값이어야 한다), 누를 자리의 높이, 고르기 시트를 연 직후 포커스가 입력 칸에 있는지. 고치기 전과 뒤를 같은 기기에서 재서 수로 적는다.

```js
const box = s => document.querySelector(s).getBoundingClientRect();
const top = box('<상단 바>'), ctl = box('<조작 줄의 컨트롤>'), row = box('<첫 데이터 줄>');
({ above: ctl.top - top.bottom, below: row.top - ctl.bottom, target: ctl.height,   // above 와 below 가 같은지
   focusInInput: ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName) })   // 시트를 연 직후에
```

손가락 기기에서 재야 한다. 데스크톱 브라우저를 좁힌 창은 마우스 기기라, 손가락 기기에서만 커지는 단추(`pointer: coarse` 로 누를 자리를 키우는 제품)와 키보드가 나오지 않아 줄 높이와 여백이 다른 값으로 나온다. 실기기의 웹뷰에 원격 디버깅으로 붙거나 터치 에뮬레이션을 켜고 재고, 키보드는 화면을 찍어 눈으로 확인한다.

터미널 화면은 tmux로 크기별 세션을 띄워 같은 키를 보내고 캡처한다. 150x44, 100x30, 80x24, 60x20이면 나란히 배치, 탭 줄 축약, 한 열 배치가 모두 걸린다. 마우스는 SGR 시퀀스(`\e[<0;열;행M`)를 그대로 보내 클릭을 재현한다. 한글은 두 칸이라 열을 셀 때 틀리기 쉽다.

```bash
for s in 150x44 100x30 80x24 60x20; do tmux new-session -d -s ui${s%x*} -x ${s%x*} -y ${s#*x} "<앱 실행>"; done
tmux send-keys -t ui60 Right; tmux capture-pane -pt ui60
```
