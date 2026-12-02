// show: 그림으로 실을 정보가 글에 남은 자리를 찾는다. render 가 페이지를 쓴 뒤 부르고, 찾은 줄은 화면 검사 문제처럼 ✗ 로 나온다.
//   문장 하나에 단위가 붙은 숫자가 셋 이상, 화살표가 둘 이상, 버전이 셋 이상이면 그 정보는 그림의 몫이다
//   문단이 길거나, 절에 그림이 하나도 없거나, 페이지 전체에 그림 하나당 글이 많으면 글이 그림을 대신하고 있다
//   첫 화면(<main> 의 <header>)에 코드 식별자(<code>)나 커밋 해시가 있으면 처음 보는 사람이 결론을 못 읽는다
//   첫 화면(머리말과 바로 뒤의 숫자 카드)이 만든 양(커밋, 파일, 줄, PR, 토큰, 에이전트, 통과한 테스트 수, 빌드 결과)을 세면 무엇이 달라졌는지가 빠진다
//   완결 문장(제목, 문단, 캡션)의 어미가 섞이거나(~입니다, ~한다, ~함), 자판으로 칠 수 없는 글자(·, 「」, →, …)가 있으면 받는 사람이 먼저 그것을 본다
// 접힌 원자료(<details>), 근거 절(.sources), 작업자용 절(#internal), 결정 블록, 그리고 data-prose 를 단 곳은 세지 않는다.
// 글이 주인공인 페이지(에세이, 대필 초안)는 그 절이나 <main> 에 data-prose 를 단다.
import { decode, find, hasClass, kids, parseHtml } from "./html.mjs";

export const LIMITS = { paragraph: 60, section: 90, perFigure: 140, numbers: 3, arrows: 2, versions: 3, list: 7 };

const VISUAL_TAGS = new Set(["figure", "svg", "img", "table", "pre", "canvas", "ve-bars", "ve-waffle", "ve-stack", "ve-flow", "ve-line", "ve-shift", "ve-timeline", "ve-tree", "ve-matrix", "ve-quad", "ve-seq", "ve-canvas", "iframe"]);
const VISUAL_CLASSES = ["frame", "kpis", "cases", "items", "pair", "stats", "ve-table", "tw", "df", "evidence", "ve-tl", "ve-tree", "ve-matrix", "ve-mermaid"];
const isVisual = (n) => VISUAL_TAGS.has(n.name) || VISUAL_CLASSES.some((c) => hasClass(n, c));
const skipped = (n) => "data-prose" in n.attrs || hasClass(n, "sources") || n.attrs.id === "internal" || ["nav", "script", "style", "details", "fieldset", "ve-ask", "aside", "footer"].includes(n.name) || hasClass(n, "ve-dock");

// 코드, 경로, 시각 안의 숫자는 그림의 재료가 아니다
const plain = (n) => (n.text !== undefined ? (n.comment ? "" : decode(n.text)) : ["code", "kbd", "time", "samp", "script", "style"].includes(n.name) ? " " : n.children.map(plain).join(""));
const UNIT = "%|퍼센트|ms|초|분|시간|일|주|개월|달|년|건|개|명|원|만원|억|배|x|MB|GB|KB|kB|TB|k|K|M|줄|번|회|점|px|자|어절|장|쪽|곳|개사|대|종|단계|칸|열|행|min|s|m|h";
const NUM = new RegExp(`(?<![\\w.:/#-])[-+]?\\d[\\d,]*(?:\\.\\d+)?\\s?(?:${UNIT})(?![A-Za-z])`, "g");
const ARROW = /->|=>|→|⇒|⟶/g;
const VERSION = /(?<![\w.])(?:v\d+(?:\.\d+)*|\d+\.\d+\.\d+)(?![\w.])/g;
const HASH = /(?<![\w./-])(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}(?![\w.-])/g;
// 만든 양(커밋, 파일, 줄, PR, 토큰, 에이전트, 통과한 테스트 수)은 받는 사람에게 무엇이 달라졌는지 말하지 않는다
const Q = String.raw`\d[\d,.]*\s?(?:만|천|k|K|M)?`, DID = "바꿨|바꾼|고쳤|고친|추가|삭제|지웠|썼|작성|변경|수정";
const OUTPUT = new RegExp([
  String.raw`(?:커밋|commits?)\s?${Q}\s?(?:개|건)`, String.raw`${Q}\s?(?:개|건)?의?\s?(?:커밋|commits?)`,
  String.raw`파일\s?${Q}\s?개`, String.raw`${Q}\s?개?의?\s?(?:바뀐|바꾼|변경된|수정한|고친)?\s?(?:파일|files?)`,
  String.raw`코드\s?${Q}\s?줄`, String.raw`${Q}\s?줄(?=(?:을|의|짜리)?\s?(?:코드|${DID}))`, String.raw`${Q}\s?lines?`,
  String.raw`(?:PR|풀 ?리퀘스트)\s?${Q}\s?(?:개|건)`, String.raw`${Q}\s?(?:개|건)?의?\s?(?:PR|pull requests?)`,
  String.raw`${Q}\s?(?:토큰|tokens?)`, String.raw`토큰\s?${Q}`,
  String.raw`(?:서브)?(?:에이전트|agents?)\s?${Q}\s?(?:개|명)(?=(?:를|을|로|가|이)?\s?(?:병렬|돌려|투입|동원|써))`, String.raw`${Q}\s?(?:개|명)의?\s?(?:서브)?(?:에이전트|agents?)(?=(?:를|로|가)?\s?(?:병렬|돌려|투입|동원|써))`,
  String.raw`(?:테스트|tests?)\s?${Q}\s?(?:개|스위트|suites?|케이스|cases?)?\s?(?=(?:가|를|이)?\s?(?:모두\s?)?(?:통과|pass))`, String.raw`${Q}\s?(?:개|스위트)?의?\s?(?:테스트|tests?)(?=(?:가|를|이)?\s?(?:모두\s?)?(?:통과|pass))`,
  String.raw`${Q}\s?(?:->|→)\s?${Q}\s?줄`, String.raw`(?:빌드|타입\s?체크|린트|typecheck|build|lint)[^\d\n]{0,12}\d+\s?/\s?\d+`,
].map((s) => String.raw`(?<![\w.])(?:${s})`).join("|"), "gi");
// 완결 문장의 어미. 앞에서부터 맞춰 본다(~니다 가 ~다 보다 먼저). 표 칸, 목록 줄, 라벨은 명사로 닫으니 세지 않는다
const ENDINGS = [
  ["~입니다", /(?:니다|세요|까요|어요|아요|해요|예요|에요|네요|군요)$/],
  ["~한다", /[가-힣]다$/],
  ["~함", /(?:[았었였했됐겠]음|[가-힣][함됨]|없음|있음|않음|남음|보임|아님)$/],
];
const NOT_ENDING = /(?:포함|제외|정함)$/;
// 영문 자판과 한글 두벌식에서 바로 칠 수 없는 글자. 받는 사람이 다시 쳐서 찾지 못하고, 글꼴에 따라 □ 가 된다
const UNTYPABLE = /[·・「」『』←→↑↓⇐⇒⇔⟶–—―…“”‘’①-⑳❶-❿✓✔✗✘★☆※]/g;
// 이미지에 넣지 않는 것: 바뀐 파일 경로, 출처 줄과 각주의 날짜, 일한 과정을 말하는 문장. 받는 사람은 머리가 찬 사람이라 안 본다
const PATH = /(?<![\w@/])(?:[\w.-]+\/)*[\w-]+\.(?:m?js|cjs|tsx?|jsx|css|html|md|py|json|ya?ml|sh|go|rs|sql)\b/g;
const NOT_PATH = /^(?:node|next|vue|nuxt|three|d3|chart|express|socket\.io)\.js$/i;
const DATE = /\b20\d\d-\d\d-\d\d\b|\b\d{1,2}-\d{1,2}\s?(?:부터|까지)|\bKST\b/g;
const PROCESS = /오탐|하나씩 대조|대조해 보니|읽기만 했|다시 재니|다시 쟀|다시 돌려 보|직접 확인했|확인했습니다|검증했습니다|검증:/g;
// 문장과 글자를 셀 때 건너뛰는 자리: 코드, 인용, kit 이 그리는 결정 칸, 출처 줄
const NOT_PROSE = new Set(["pre", "code", "kbd", "samp", "script", "style", "blockquote", "q", "fieldset", "ve-ask", "nav", "table"]);
const textBut = (n, skip) => (n.text !== undefined ? (n.comment ? "" : decode(n.text)) : skip(n) ? " " : n.children.map((c) => textBut(c, skip)).join(""));
const wordsOf = (s) => s.trim().split(/\s+/).filter(Boolean).length;
const clip = (s) => { const t = s.replace(/\s+/g, " ").trim(); return t.length > 36 ? `${t.slice(0, 36)}...` : t; };

/** Returns one line per place where prose carries what a figure should. */
export function lookAtProse(html) {
  const doc = typeof html === "string" ? parseHtml(html) : html;
  const main = find(doc, (n) => n.name === "main")[0];
  if (!main || "data-prose" in main.attrs) return [];
  const found = [];
  let words = 0, visuals = 0;
  // 절마다 글과 그림을 따로 센다. 절 밖(머리말)은 페이지 전체에만 들어간다
  const sections = new Map();
  const walk = (n, sec) => {
    for (const c of kids(n)) {
      if (skipped(c)) continue;
      const s = c.name === "section" && kids(c).some((k) => k.name === "h2" || hasClass(k, "sec-head")) ? c : sec;
      if (s !== sec && !sections.has(s)) sections.set(s, { words: 0, visuals: 0, title: (find(s, (k) => k.name === "h2")[0] && plain(find(s, (k) => k.name === "h2")[0])) || "" });
      if (isVisual(c)) { visuals++; if (s) sections.get(s).visuals++; continue; }
      if (c.name === "p" || c.name === "li" || c.name === "dd" || c.name === "blockquote") {
        const text = plain(c), w = wordsOf(text);
        words += w; if (s) sections.get(s).words += w;
        if (c.name === "p" && w > LIMITS.paragraph) found.push(`a paragraph of ${w} words ("${clip(text)}"): keep one or two sentences and move the rest into a figure's labels`);
        const nums = text.match(NUM) ?? [], arrows = text.match(ARROW) ?? [], versions = text.match(VERSION) ?? [];
        if (nums.length >= LIMITS.numbers) found.push(`${nums.length} numbers in one ${c.name} (${nums.slice(0, 4).join(", ")}): draw them (ve-bars, ve-shift, ve-line, ve-stack)`);
        if (arrows.length >= LIMITS.arrows) found.push(`${arrows.length + 1} steps chained with arrows in one ${c.name} ("${clip(text)}"): draw them (ve-flow, ve-seq)`);
        if (versions.length >= LIMITS.versions) found.push(`${versions.length} versions in one ${c.name} (${versions.slice(0, 4).join(", ")}): lay them on a ve-timeline or a ve-matrix`);
        continue;
      }
      if ((c.name === "ul" || c.name === "ol")) {
        const items = kids(c).filter((k) => k.name === "li").length;
        if (items >= LIMITS.list) found.push(`a list of ${items} items ("${clip(plain(kids(c)[0] ?? { children: [] }))}"): group it, or turn it into a ve-matrix, a ve-tree, or a table`);
      }
      walk(c, s);
    }
  };
  walk(main, null);
  // 첫 화면(머리말)은 처음 보는 사람이 반드시 지나는 자리다. 코드 식별자와 커밋 해시는 쓴 사람만 아는 말이라
  // 거기 있으면 결론이 안 읽힌다. 근거 절이나 접힌 칸으로 보내고, 첫 화면은 받는 사람의 말로 쓴다
  const header = kids(main).find((k) => k.name === "header");
  if (header) {
    // 출처 줄(.meta)과 머리표(.eyebrow)는 기준 커밋과 범위를 적으라고 골격이 둔 자리라 세지 않는다
    const provenance = (n) => hasClass(n, "meta") || hasClass(n, "eyebrow");
    const raw = (n) => (n.text !== undefined ? (n.comment ? "" : decode(n.text)) : provenance(n) ? " " : n.children.map(raw).join(" "));
    const codes = find(header, (n) => n.name === "code").filter((n) => !find(header, provenance).some((m) => find(m, (k) => k === n).length)).map((n) => raw(n).trim()).filter(Boolean);
    const hashes = raw(header).match(HASH) ?? [];
    const ids = [...new Set([...codes, ...hashes])];
    if (ids.length) found.push(`the first screen carries code identifiers (${ids.slice(0, 4).join(", ")}): a reader who was not in the work cannot read them. Say what each one is in the reader's words, and move the identifiers to the sources or a <details>`);
    // 머리말 바로 뒤에 붙은 숫자 카드(이미지 골격의 .stats)도 첫 화면이다. 거기서 테스트 수와 줄 수를 세는 일이 가장 잦았다
    const rest = kids(main).slice(kids(main).indexOf(header) + 1), cards = [];
    for (const k of rest) { if (hasClass(k, "stats") || hasClass(k, "kpis")) cards.push(k); else break; }
    const counts = [...new Set(([header, ...cards].map(raw).join(" ").replace(/\s+/g, " ").match(OUTPUT) ?? []).map((s) => s.trim()))];
    if (counts.length) found.push(`the first screen counts output (${counts.slice(0, 5).join(", ")}${counts.length > 5 ? ` and ${counts.length - 5} more` : ""}): how much was made says nothing about what changed. Say what changed for whom, and move the counts to the sources or a <details>`);
  }
  // 완결 문장의 어미가 하나인가. 제목, 문단, 캡션만 본다. 근거 절과 접힌 칸은 원문 인용이 많아 뺀다
  const slots = [];
  const collect = (n) => { for (const c of kids(n)) { if (skipped(c) || NOT_PROSE.has(c.name) || c.name === "svg" || hasClass(c, "meta") || hasClass(c, "eyebrow")) continue; if (["h1", "p", "figcaption"].includes(c.name)) slots.push(textBut(c, (k) => NOT_PROSE.has(k.name) || hasClass(k, "fig-n") || hasClass(k, "chip"))); else collect(c); } };
  collect(main);
  const tally = ENDINGS.map(([name]) => ({ name, n: 0, ex: "" }));
  for (const slot of slots) for (const piece of slot.split(/(?<=[.!?])\s+/)) {
    const t = piece.replace(/\s+/g, " ").trim().replace(/[\s.!?)"'\]]+$/, "");
    if (wordsOf(t) < 3 || NOT_ENDING.test(t)) continue;
    const i = ENDINGS.findIndex(([, re]) => re.test(t));
    if (i >= 0) { tally[i].n++; tally[i].ex ||= t; }
  }
  const used = tally.filter((t) => t.n);
  if (used.length > 1) { const few = [...used].sort((a, b) => a.n - b.n)[0]; found.push(`sentence endings mix (${used.map((t) => `${t.name} ${t.n}`).join(", ")}; "${clip(few.ex)}"): write every sentence of the page with one ending (~입니다 unless the conversation set another), and close cells, list lines and labels with a noun, not with ~함 or ~됨`); }
  // 자판 밖 글자. 그림 속 라벨(SVG)까지 본다. 코드와 인용은 원문 그대로 둔다
  const odd = textBut(main, (k) => NOT_PROSE.has(k.name) || hasClass(k, "sources")).match(UNTYPABLE) ?? [];
  if (odd.length) { const by = {}; for (const ch of odd) by[ch] = (by[ch] ?? 0) + 1; found.push(`${odd.length} characters you cannot type on a keyboard (${Object.entries(by).map(([c, k]) => `${c} ${k}`).join(", ")}): write · as a comma, → as ->, … as ..., numbers as 1. 2., and drop 「」 and curly quotes`); }
  // 이미지는 한 번 보고 끝나는 그림이라, 판단에 안 쓰이는 근거를 넣지 않는다(SKILL 핵심 원칙 4)
  const htmlEl = find(doc, (n) => n.name === "html")[0];
  if (htmlEl && "data-image" in htmlEl.attrs) {
    const all = textBut(main, (k) => ["script", "style"].includes(k.name));
    const paths = [...new Set((all.match(PATH) ?? []).filter((p) => !NOT_PATH.test(p)))];
    const prov = find(main, (n) => hasClass(n, "meta") || hasClass(n, "foot")).map((n) => textBut(n, () => false)).join(" ");
    const dates = [...new Set(prov.match(DATE) ?? [])];
    const steps = [...new Set(all.match(PROCESS) ?? [])];
    const what = [paths.length && `paths ${paths.slice(0, 3).join(", ")}`, dates.length && `dates in the source line or footnote ${dates.slice(0, 2).join(", ")}`, steps.length && `how the work was checked ("${steps.slice(0, 2).join('", "')}")`].filter(Boolean);
    if (what.length) found.push(`the image carries what the reader does not use (${what.join("; ")}): cut file paths, commands, source and date lines, and sentences about how the work was done or checked. Keep a date only when the value depends on it`);
  }
  for (const s of sections.values()) if (!s.visuals && s.words > LIMITS.section) found.push(`the section "${clip(s.title)}" has ${s.words} words and no figure`);
  if (!visuals && words > LIMITS.section) found.push(`the page has ${words} words and no figure`);
  else if (visuals && words / visuals > LIMITS.perFigure) found.push(`${Math.round(words / visuals)} words per figure across the page (${words} words, ${visuals} figures); draw what the prose is carrying, or cut it`);
  return found;
}

// node prose.mjs page.html ... : 렌더한 페이지를 다시 잰다
import { readFileSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  for (const f of process.argv.slice(2)) {
    const lines = lookAtProse(readFileSync(f, "utf8"));
    console.log(`${f}: ${lines.length}`);
    for (const l of lines) console.log(`  ✗ text: ${l}`);
  }
}
