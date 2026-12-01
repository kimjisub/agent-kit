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

터미널 화면은 tmux로 크기별 세션을 띄워 같은 키를 보내고 캡처한다. 150x44, 100x30, 80x24, 60x20이면 나란히 배치, 탭 줄 축약, 한 열 배치가 모두 걸린다. 마우스는 SGR 시퀀스(`\e[<0;열;행M`)를 그대로 보내 클릭을 재현한다. 한글은 두 칸이라 열을 셀 때 틀리기 쉽다.

```bash
for s in 150x44 100x30 80x24 60x20; do tmux new-session -d -s ui${s%x*} -x ${s%x*} -y ${s#*x} "<앱 실행>"; done
tmux send-keys -t ui60 Right; tmux capture-pane -pt ui60
```
