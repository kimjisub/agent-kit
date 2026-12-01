# 축 13. UI 구성: 키보드와 접근성 측정

**로드 시점: 키보드, 단축키, 누를 자리와 포커스, 색 대비, 모션을 다룰 때.** 부모: [measure.md](../measure.md)

같은 상황의 처방은 [improve/accessibility.md](../improve/accessibility.md).

## 신호

| 신호 | 어떻게 보이나 | 심각도 |
|---|---|---|
| 접근성 하한 미달 | 누를 자리 44px 미만, 포커스 표시 제거, 덮개가 닫기 버튼에 포커스를 두고 열림, 제목 모양인데 제목 요소가 아님 | S1 |
| 키로만 되는 동작 | 버튼 없이 단축키로만 되는 동작, 단축키 있는 버튼에 키 표기 없음 | S2 |
| 색 대비 부족 | 텍스트와 배경 대비 4.5:1 미만 | S1 |
| 장식 모션 | 업무 화면의 입장 연출, 오류에 흔들기, 동작 줄이기 설정 무시 | S3 |

## 측정 방법

**색 대비.** 텍스트와 배경의 대비를 잰다. WCAG AA는 본문 4.5:1, 큰 글자 3:1.

```bash
# 축 8의 팔레트 검증기가 대비도 본다
node <dataviz 스킬 경로>/scripts/validate_palette.js "<텍스트색,배경색>" --mode light
```

**접근성과 확인창.** 키보드만으로 화면을 한 바퀴 돌고, 코드에서 포커스 제거와 브라우저 기본 확인창을 센다.

```bash
# 포커스 표시를 지운 곳 (focus-visible 로 대체했는지 본다)
grep -rnE "outline:\s*none|outline-none" src | grep -v focus-visible | head
# 대상 이름을 못 넣는 브라우저 기본 확인창
grep -rnE "window\.confirm\(|[^.a-zA-Z]confirm\(" src | head
```
