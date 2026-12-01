#!/usr/bin/env python3
"""check-tree.py - professionalify 문서 트리를 잰다. 내용이 있어도 에이전트가 닿지 못하는 자리를 찾는다.

쓰는 법: python3 check-tree.py <professionalify 스킬 폴더>
재는 것:
  1. 도달성: SKILL.md 에서 마크다운 상대 링크([..](x.md))만 따라가 닿지 않는 md. 관례 경로("켜진 축 improve.md")는 링크로 치지 않는다.
     intent.md, SKILL.intent.md, evals/ 는 실행 중에 읽지 않는 파일이라 뺀다.
  2. 크기: 리프(규칙 본문) 150줄 초과, 인덱스 80줄 초과, 루트 SKILL.md 500줄 초과. 인덱스는 "| 상황 |" 으로 시작하는 표가 있는 파일이다.
     넘쳐도 둘 이유가 있으면 파일 안에 <!-- tree: exempt <이유> --> 를 둔다(원전, grep 으로 찾아보는 사전 등).
  3. 깊이: SKILL.md 에서 몇 번 링크를 타야 닿는지. 3 을 넘으면 알린다.
내는 것: 문제 한 줄씩과 요약. 도달 못 함이나 면제 없는 크기 초과가 있으면 exit 1.
"""
import os, re, sys
from collections import deque

LEAF_MAX, INDEX_MAX, DEPTH_WARN = 150, 80, 3
root = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '.')
link = re.compile(r'\]\(([^)#\s]+\.md)(?:#[^)]*)?\)')
skip = lambda p: p.endswith('intent.md') or '/evals/' in p

files = []
for d, _, fs in os.walk(root):
    for f in fs:
        if f.endswith('.md'):
            files.append(os.path.join(d, f))
text = {f: open(f, encoding='utf-8').read() for f in files}

start = os.path.join(root, 'SKILL.md')
depth = {start: 0}
q = deque([start])
while q:
    cur = q.popleft()
    for m in link.finditer(text.get(cur, '')):
        nxt = os.path.normpath(os.path.join(os.path.dirname(cur), m.group(1)))
        if nxt in text and nxt not in depth:
            depth[nxt] = depth[cur] + 1
            q.append(nxt)

bad = 0
rel = lambda p: os.path.relpath(p, root)
for f in sorted(files):
    if skip(f):
        continue
    t = text[f]
    n = t.count('\n') + 1
    exempt = '<!-- tree: exempt' in t
    is_index = re.search(r'^\| *상황 *\|', t, re.M) is not None
    cap = 500 if f == start else (INDEX_MAX if is_index else LEAF_MAX)
    if f not in depth:
        print(f'도달못함  {rel(f)}  ({n}줄)'); bad += 1
    elif depth[f] > DEPTH_WARN:
        print(f'깊음      {rel(f)}  깊이 {depth[f]}')
    if n > cap and not exempt:
        print(f'넘침      {rel(f)}  {n}줄 > {"인덱스" if is_index else "리프"} {cap}줄'); bad += 1

counted = [f for f in files if not skip(f)]
print(f'문제 {bad}건 / md {len(counted)}개 / 최대 깊이 {max(depth.values())}')
sys.exit(1 if bad else 0)
