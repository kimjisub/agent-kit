import { atom, read, update } from 'claude-code'
import type { Elements, EngineInterface, Register, RenderElement, RenderViewport } from 'claude-code'

import type { Kind, Size } from '../types'

const PANE = 'image-size'
const STEP = 10
const SMALLEST = 20
const DEFAULT_SIZE: Size = { reply: 100, read: 100 }
// The largest box each kind of picture may take, before the person's percent.
// No picture is taller than 20 rows, so one never fills the screen; its width follows its shape.
const LIMITS = { reply: { columns: 255, rows: 20 }, read: { columns: 80, rows: 20 } }
const CONTROLS = [
  { kind: 'reply', label: '답변 그림', smaller: '-', larger: '=' },
  { kind: 'read', label: '읽은 그림', smaller: '[', larger: ']' },
] as const
const USAGE = '사용법: /image-size, /image-size 70, /image-size read 50, /image-size reset'

const MAX_IMAGES = 4
const MAX_CACHED = 24
const MAX_BYTES = 2 * 1024 * 1024
const CACHE_DIR = '/tmp/claude-inline-images'
// A terminal keeps every picture it was sent in one budget and drops the oldest past it:
// Orca's is 8 million pixels a terminal (32 MB), and a resized copy counts again. A picture
// larger than what its cells show only spends that budget, so it is sent at about that size.
const CELL_PIXELS = { width: 9, height: 18 }
const MAX_PIXELS = 2_000_000
const SIZE_STEP = 100

const IMAGE_PATH = /\.(png|jpe?g|gif|webp)$/i
// Fenced blocks and inline code show the markdown itself, so nothing is drawn for them.
const CODE = /```[\s\S]*?```|`[^`\n]*`/g
const MARKDOWN_IMAGE = /!\[[^\]]*\]\(<?(\/[^)>\n]+?\.(?:png|jpe?g|gif|webp))>?\)/gi

const sizeAtom = atom({ plugin: 'inline-images', key: 'size' } as const, DEFAULT_SIZE)

type Source = { path: string; key: string; size: number; width: number; height: number; png?: string }
type Picture = { source: Source; png: string; columns: number; rows: number }

type Call = { tool: string; input: unknown; isRunning: boolean; isErrored: boolean }

const sources = new Map<string, Source>()
const encoded = new Map<string, string>()

function remember<T>(map: Map<string, T>, key: string, value: T) {
  map.set(key, value)

  const oldest = map.keys().next()

  if (map.size > MAX_CACHED && !oldest.done) map.delete(oldest.value)
}

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function pngSize(base64: string) {
  // The first 32 base64 characters are the first 24 bytes; bytes 16 to 23 hold width and height.
  const bytes: number[] = []

  for (let i = 0; i < 32; i += 4) {
    const n = [0, 1, 2, 3].reduce((sum, j) => sum * 64 + Math.max(0, BASE64.indexOf(base64[i + j] ?? 'A')), 0)
    bytes.push((n >> 16) & 255, (n >> 8) & 255, n & 255)
  }

  const word = (at: number) => (((bytes[at] ?? 0) << 24) >>> 0) + ((bytes[at + 1] ?? 0) << 16) + ((bytes[at + 2] ?? 0) << 8) + (bytes[at + 3] ?? 0)

  return { width: word(16), height: word(20) }
}

async function probe($: EngineInterface, path: string): Promise<Source | undefined> {
  try {
    const stat = await $.fs.stat(path)
    const key = `${path}:${stat.size}:${stat.mtimeMs}`
    const known = sources.get(key)

    if (known) return known

    let source: Source

    if (/\.png$/i.test(path) && stat.size <= MAX_BYTES) {
      const { base64 } = await $.fs.read(path, { as: 'bytes' })
      source = { path, key, size: stat.size, ...pngSize(base64), png: base64 }
    } else {
      const run = await $.process.run(['/usr/bin/sips', '-g', 'pixelWidth', '-g', 'pixelHeight', path])
      const width = Number(/pixelWidth: (\d+)/.exec(run.stdout)?.[1])
      const height = Number(/pixelHeight: (\d+)/.exec(run.stdout)?.[1])

      if (run.exitCode !== 0 || !width || !height) return undefined

      source = { path, key, size: stat.size, width, height }
    }

    remember(sources, key, source)

    return source
  } catch {
    return undefined
  }
}

// The longest side to send: what the cells show, at most MAX_PIXELS, rounded so a small
// change of width reuses the last conversion.
function longSide(source: Source, columns: number, rows: number) {
  const fit = Math.min(1, (columns * CELL_PIXELS.width) / source.width, (rows * CELL_PIXELS.height) / source.height)
  const budget = Math.min(1, Math.sqrt(MAX_PIXELS / (source.width * source.height)))
  const side = Math.max(source.width, source.height) * Math.min(fit, budget)

  return Math.max(SIZE_STEP, Math.ceil(side / SIZE_STEP) * SIZE_STEP)
}

async function encode($: EngineInterface, source: Source, side: number): Promise<string | undefined> {
  if (source.png && side >= Math.max(source.width, source.height)) return source.png

  const key = `${source.key}:${side}`
  const known = encoded.get(key)

  if (known) return known

  try {
    const file = `${CACHE_DIR}/${key.replace(/[^A-Za-z0-9]+/g, '_').slice(-180)}.png`
    await $.process.run(['/bin/mkdir', '-p', CACHE_DIR])

    const run = await $.process.run(['/usr/bin/sips', '-s', 'format', 'png', '-Z', String(side), source.path, '--out', file])

    if (run.exitCode !== 0 || (await $.fs.stat(file)).size > MAX_BYTES) return undefined

    const { base64 } = await $.fs.read(file, { as: 'bytes' })
    remember(encoded, key, base64)

    return base64
  } catch {
    return undefined
  }
}

function box(source: Source, viewport: RenderViewport | undefined, kind: Kind, percent: number) {
  const room = Math.max(1, (viewport?.columns ?? 80) - 2)
  // A terminal cell is about twice as tall as it is wide.
  const ratio = source.height / source.width / 2
  const fit = Math.min(room, LIMITS[kind].columns, Math.floor(LIMITS[kind].rows / ratio))
  const columns = Math.max(1, Math.round((fit * percent) / 100))
  const rows = Math.max(1, Math.min(255, Math.round(columns * ratio)))

  return { columns, rows }
}

async function loadAll($: EngineInterface, paths: string[], viewport: RenderViewport | undefined, kind: Kind) {
  const percent = (await read($, sizeAtom))[kind]
  const unique = [...new Set(paths)].slice(0, MAX_IMAGES)
  const loaded = await Promise.all(
    unique.map(async path => {
      const source = await probe($, path)

      if (!source) return undefined

      const { columns, rows } = box(source, viewport, kind, percent)
      const png = await encode($, source, longSide(source, columns, rows))

      return png ? { source, png, columns, rows } : undefined
    }),
  )

  return loaded.filter((picture): picture is Picture => picture !== undefined)
}

function clamp(percent: number) {
  return Math.max(SMALLEST, Math.min(100, Math.round(percent)))
}

async function save($: EngineInterface, change: Partial<Size>) {
  await update($, sizeAtom, size => ({ ...size, ...change }))
  await $.store.set('size', await read($, sizeAtom))
}

async function step($: EngineInterface, kind: Kind, delta: number) {
  const size = await read($, sizeAtom)
  await save($, { [kind]: clamp(size[kind] + delta) })
}

function readPaths(calls: readonly Call[]) {
  return calls.flatMap(call => {
    const path = (call.input as { file_path?: unknown } | undefined)?.file_path
    const isImageRead = call.tool === 'Read' && !call.isRunning && !call.isErrored

    return isImageRead && typeof path === 'string' && IMAGE_PATH.test(path) ? [path] : []
  })
}

// Off screen (`onScreen` null) the terminal holds the rows it last laid out, so a blank box
// of the same size stands in and the terminal can let go of the picture. Back on screen,
// a new Image is sent again, so a picture the terminal dropped is never left blank.
type Terminal = Elements['terminal']

async function under(
  $: EngineInterface,
  { Box, Image }: Terminal,
  viewport: RenderViewport | undefined,
  onScreen: unknown,
  row: RenderElement,
  paths: string[],
  kind: Kind,
) {
  const pictures = await loadAll($, paths, viewport, kind)

  if (pictures.length === 0) return row

  const offScreen = onScreen === null

  return (
    <Box flexDirection="column">
      {row}
      {pictures.map(picture =>
        offScreen ? (
          <Box width={picture.columns} height={picture.rows} />
        ) : (
          <Image source={{ png: picture.png }} columns={picture.columns} rows={picture.rows} alt={picture.source.path} />
        ),
      )}
    </Box>
  )
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const stored = (await $.store.get('size')) as Partial<Size> | undefined
    await update($, sizeAtom, () => ({ ...DEFAULT_SIZE, ...stored }))
    await $.command.register({
      name: 'image-size',
      description: '터미널에 그리는 그림의 크기를 바꿉니다',
      argumentHint: '[read] [20-100] | reset',
      immediate: true,
    })

    return next(e)
  })

  on('command.run', { command: 'image-size' }, async ($, e) => {
    const words = e.args.trim().split(/\s+/).filter(Boolean)

    if (words.length === 0) {
      await $.ui.open({ id: PANE, title: '그림 크기', focus: true, closeOnEscape: true, holdToasts: true, rows: 5 })

      return { text: '그림 크기 창을 열었습니다.' }
    }

    if (words[0] === 'reset') {
      await save($, DEFAULT_SIZE)

      return { text: '그림 크기를 100% 로 되돌렸습니다.' }
    }

    const kind: Kind = words[0] === 'read' ? 'read' : 'reply'
    const value = words[0] === 'read' || words[0] === 'reply' ? words[1] : words[0]
    const percent = Number(value?.replace('%', ''))

    if (!Number.isFinite(percent)) return { text: USAGE }

    await save($, { [kind]: clamp(percent) })

    return { text: `${kind === 'read' ? '읽은' : '답변'} 그림 크기: ${clamp(percent)}%` }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const size = await read($, sizeAtom)

    return (
      <Box flexDirection="column">
        {CONTROLS.map(({ kind, label, smaller, larger }) => (
          <Box gap={1}>
            <Text>{label}</Text>
            <Button key={`${kind}-smaller`} label="작게" hotkey={smaller} onPress={() => step($, kind, -STEP)} />
            <Text bold>{size[kind]}%</Text>
            <Button key={`${kind}-larger`} label="크게" hotkey={larger} onPress={() => step($, kind, STEP)} />
          </Box>
        ))}
        <Button key="reset" label="초기화" hotkey="0" onPress={() => save($, DEFAULT_SIZE)} />
        <Text dimColor>100% 는 터미널 폭에 맞춘 크기입니다.</Text>
      </Box>
    )
  })

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)

    const prose = e.props.text.replace(CODE, '')
    const paths = [...prose.matchAll(MARKDOWN_IMAGE)].map(match => match[1] as string)

    if (paths.length === 0) return next(e)

    return under($, $.ui.resolve(e), e.viewport, e.props.onScreen, await next(e), paths, 'reply')
  })

  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const paths = readPaths([e.props])

    if (e.surface !== 'terminal' || paths.length === 0) return next(e)

    return under($, $.ui.resolve(e), e.viewport, e.props.onScreen, await next(e), paths, 'read')
  })

  on('ui.render', { component: 'ToolGroup' }, async ($, e, next) => {
    // An expanded group draws ToolUse rows, which the hook above handles.
    const paths = e.props.isExpanded ? [] : readPaths(e.props.calls)

    if (e.surface !== 'terminal' || paths.length === 0) return next(e)

    return under($, $.ui.resolve(e), e.viewport, e.props.onScreen, await next(e), paths, 'read')
  })
}
