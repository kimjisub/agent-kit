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
