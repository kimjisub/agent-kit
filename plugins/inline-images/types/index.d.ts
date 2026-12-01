export type Kind = 'reply' | 'read'

/** Percent of the largest box each kind of picture may take. */
export type Size = Record<Kind, number>

declare module 'claude-code' {
  interface PluginState {
    'inline-images': { size: Size }
  }
}
