import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderViewport } from 'claude-code'

import type { Kind, Size } from '../types'

const PANE = 'image-size'
const STEP = 10
const SMALLEST = 20
const DEFAULT_SIZE: Size = { reply: 100, read: 100 }
// The largest box each kind of picture may take, before the person's percent.
const LIMITS = { reply: { columns: 255, rows: 255 }, read: { columns: 80, rows: 30 } }
const CONTROLS = [
  { kind: 'reply', label: '답변 그림', smaller: '-', larger: '=' },
  { kind: 'read', label: '읽은 그림', smaller: '[', larger: ']' },
] as const
const USAGE = '사용법: /image-size, /image-size 70, /image-size read 50, /image-size reset'

const MAX_IMAGES = 4
const MAX_CACHED = 24
const MAX_BYTES = 2 * 1024 * 1024
const CACHE_DIR = '/tmp/claude-inline-images'

const IMAGE_PATH = /\.(png|jpe?g|gif|webp)$/i
// Fenced blocks and inline code show the markdown itself, so nothing is drawn for them.
const CODE = /```[\s\S]*?```|`[^`\n]*`/g
const MARKDOWN_IMAGE = /!\[[^\]]*\]\(<?(\/[^)>\n]+?\.(?:png|jpe?g|gif|webp))>?\)/gi

const sizeAtom = atom({ plugin: 'inline-images', key: 'size' } as const, DEFAULT_SIZE)

type Picture = { path: string; png: string; width: number; height: number }

type Call = { tool: string; input: unknown; isRunning: boolean; isErrored: boolean }

const cache = new Map<string, Picture>()

async function load($: EngineInterface, path: string): Promise<Picture | undefined> {
  try {
    const source = await $.fs.stat(path)
    const key = `${path}:${source.size}:${source.mtimeMs}`
    const known = cache.get(key)

    if (known) return known

    let file = path
    let size = source.size

    if (!/\.png$/i.test(path) || size > MAX_BYTES) {
      file = `${CACHE_DIR}/${key.replace(/[^A-Za-z0-9]+/g, '_').slice(-180)}.png`
      await $.process.run(['/bin/mkdir', '-p', CACHE_DIR])

      const limits = size > MAX_BYTES ? [1600, 1100, 700] : [undefined, 1600, 1100, 700]

      for (const limit of limits) {
        const resize = limit === undefined ? [] : ['-Z', String(limit)]
        const run = await $.process.run(['/usr/bin/sips', '-s', 'format', 'png', ...resize, path, '--out', file])

        if (run.exitCode !== 0) return undefined

        size = (await $.fs.stat(file)).size

        if (size <= MAX_BYTES) break
      }
    }

    if (size > MAX_BYTES) return undefined

    const { base64 } = await $.fs.read(file, { as: 'bytes' })
    // The first 32 base64 characters hold the PNG width and height.
    const head = Uint8Array.fromBase64(base64.slice(0, 32))
    const view = new DataView(head.buffer, head.byteOffset, head.byteLength)
    const picture = { path, png: base64, width: view.getUint32(16), height: view.getUint32(20) }

    cache.set(key, picture)

    const oldest = cache.keys().next()

    if (cache.size > MAX_CACHED && !oldest.done) cache.delete(oldest.value)

    return picture
  } catch {
    return undefined
  }
}

async function loadAll($: EngineInterface, paths: string[]) {
  const unique = [...new Set(paths)].slice(0, MAX_IMAGES)
  const loaded = await Promise.all(unique.map(path => load($, path)))

  return loaded.filter((picture): picture is Picture => picture !== undefined)
}

function box(picture: Picture, viewport: RenderViewport | undefined, kind: Kind, percent: number) {
  const room = Math.max(1, (viewport?.columns ?? 80) - 2)
  // A terminal cell is about twice as tall as it is wide.
  const ratio = picture.height / picture.width / 2
  const fit = Math.min(room, LIMITS[kind].columns, Math.floor(LIMITS[kind].rows / ratio))
  const columns = Math.max(1, Math.round((fit * percent) / 100))
  const rows = Math.max(1, Math.min(255, Math.round(columns * ratio)))

  return { columns, rows }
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
    const pictures = await loadAll($, paths)

    if (pictures.length === 0) return next(e)

    const { Box, Image } = $.ui.resolve(e)
    const size = await read($, sizeAtom)

    return (
      <Box flexDirection="column">
        {await next(e)}
        {pictures.map(picture => (
          <Image source={{ png: picture.png }} {...box(picture, e.viewport, 'reply', size.reply)} alt={picture.path} />
        ))}
      </Box>
    )
  })

  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)

    const pictures = await loadAll($, readPaths([e.props]))

    if (pictures.length === 0) return next(e)

    const { Box, Image } = $.ui.resolve(e)
    const size = await read($, sizeAtom)

    return (
      <Box flexDirection="column">
        {await next(e)}
        {pictures.map(picture => (
          <Image source={{ png: picture.png }} {...box(picture, e.viewport, 'read', size.read)} alt={picture.path} />
        ))}
      </Box>
    )
  })

  on('ui.render', { component: 'ToolGroup' }, async ($, e, next) => {
    // An expanded group draws ToolUse rows, which the hook above handles.
    if (e.surface !== 'terminal' || e.props.isExpanded) return next(e)

    const pictures = await loadAll($, readPaths(e.props.calls))

    if (pictures.length === 0) return next(e)

    const { Box, Image } = $.ui.resolve(e)
    const size = await read($, sizeAtom)

    return (
      <Box flexDirection="column">
        {await next(e)}
        {pictures.map(picture => (
          <Image source={{ png: picture.png }} {...box(picture, e.viewport, 'read', size.read)} alt={picture.path} />
        ))}
      </Box>
    )
  })
}
