import { expect, test } from 'claude-code/testing'

// The header of a 200x100 PNG: the mod reads only the signature and size.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAMgAAABkCAYAAAAAAAAA'

test('a reply with a local image draws it', async ($, on) => {
  on('fs.stat', () => ({ value: { kind: 'file', size: 33, mtimeMs: 1, isLink: false } }))
  on('fs.read', () => ({ value: { base64: PNG } }))
  on('ui.render', () => ({ type: 'Text', props: {}, children: ['reply'] }))

  const ui = await $.ui.mount({
    plugin: 'inline-images',
    surface: 'terminal',
    component: 'AssistantMessage',
    props: { text: '![shot](/tmp/shot.png)', isFirstOfReply: true },
  })

  const image = await ui.find({ type: 'Image' })
  expect(image?.props.columns).toEqual(78)
  await ui.unmount()
})

test('the size command and the pane change how wide a picture is', async ($, on) => {
  let stored: unknown
  on('store.set', (_, e) => {
    stored = e.value

    return { value: undefined }
  })
  on('ui.render', () => ({ type: 'Text', props: {}, children: ['reply'] }))
  on('fs.stat', () => ({ value: { kind: 'file', size: 33, mtimeMs: 1, isLink: false } }))
  on('fs.read', () => ({ value: { base64: PNG } }))

  await $.command.run({ command: 'image-size', args: '50', origin: { kind: 'composer' }, presentation: { isInteractive: true } } as never)

  const reply = await $.ui.mount({
    plugin: 'inline-images',
    surface: 'terminal',
    component: 'AssistantMessage',
    props: { text: '![shot](/tmp/shot.png)', isFirstOfReply: true },
    viewport: { columns: 44, rows: 40 } as never,
  })
  expect((await reply.find({ type: 'Image' }))?.props.columns).toEqual(21)

  const pane = await $.ui.mount({
    plugin: 'inline-images',
    surface: 'terminal',
    component: 'Pane',
    requestId: 'image-size',
    props: { title: '그림 크기', isFocused: true, bodyColumns: 40, placement: 'inline', scroll: { offset: 0, bodyRows: 5 }, view: {} } as never,
  })
  await pane.press({ key: 'reply-larger' })
  expect(stored).toEqual({ reply: 60, read: 100 })
  await pane.press({ key: 'reset' })
  expect(stored).toEqual({ reply: 100, read: 100 })

  await pane.unmount()
  await reply.unmount()
})

test('an image written inside code is left as text', async ($, on) => {
  on('ui.render', () => ({ type: 'Text', props: {}, children: ['reply'] }))
  on('fs.stat', () => ({ value: { kind: 'file', size: 33, mtimeMs: 1, isLink: false } }))
  on('fs.read', () => ({ value: { base64: PNG } }))

  const ui = await $.ui.mount({
    plugin: 'inline-images',
    surface: 'terminal',
    component: 'AssistantMessage',
    props: { text: 'Write `![shot](/tmp/shot.png)` to show it.', isFirstOfReply: true },
  })

  expect(await ui.find({ type: 'Image' })).toBeUndefined()
  await ui.unmount()
})

// The header of a 1400x3000 PNG: taller than wide, as a report page is.
const TALL = 'iVBORw0KGgoAAAANSUhEUgAABXgAAAu4CAYAAABb3NDe'

test('no picture is taller than 20 rows, and a large one is sent smaller', async ($, on) => {
  const runs: string[][] = []
  on('process.run', (_, e) => {
    runs.push([...e.argv])

    return { value: { exitCode: 0, stdout: '', stderr: '' } } as never
  })
  on('fs.stat', () => ({ value: { kind: 'file', size: 33, mtimeMs: 1, isLink: false } }))
  on('fs.read', () => ({ value: { base64: TALL } }))
  on('ui.render', () => ({ type: 'Text', props: {}, children: ['reply'] }))

  for (const component of ['AssistantMessage', 'ToolUse'] as const) {
    const props =
      component === 'AssistantMessage'
        ? { text: '![page](/tmp/page.png)', isFirstOfReply: true }
        : { tool_use_id: 't1', tool: 'Read', input: { file_path: '/tmp/page.png' }, isRunning: false, isErrored: false, isInterrupted: false }
    const ui = await $.ui.mount({
      plugin: 'inline-images',
      surface: 'terminal',
      component,
      props: props as never,
      viewport: { columns: 200, rows: 60 } as never,
    })
    const image = await ui.find({ type: 'Image' })
    expect(image?.props.rows).toBeLessThanOrEqual(20)
    await ui.unmount()
  }

  expect(runs.some(argv => argv.includes('-Z'))).toBe(true)
})

test('off screen a picture leaves a blank box of its size, and is sent again on screen', async ($, on) => {
  on('fs.stat', () => ({ value: { kind: 'file', size: 33, mtimeMs: 1, isLink: false } }))
  on('fs.read', () => ({ value: { base64: PNG } }))
  on('ui.render', () => ({ type: 'Text', props: {}, children: ['reply'] }))

  const mount = (onScreen: unknown) =>
    $.ui.mount({
      plugin: 'inline-images',
      surface: 'terminal',
      component: 'AssistantMessage',
      props: { text: '![shot](/tmp/shot.png)', isFirstOfReply: true, onScreen } as never,
    })

  const away = await mount(null)
  expect(await away.find({ type: 'Image' })).toBeUndefined()
  await away.unmount()

  const back = await mount({ first: 0, last: 5, of: 10 })
  expect(await back.find({ type: 'Image' })).toBeDefined()
  await back.unmount()
})
