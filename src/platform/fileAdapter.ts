import sampleRaw from '../assets/sample-writing-a-language.md?raw'

/**
 * File-loading abstraction.
 *
 * Browser-only for now. The layer exists because a browser cannot see a file's
 * real path and cannot watch it for changes — exactly the two things a desktop
 * shell (Tauri) would add first. Keeping them behind one interface means
 * swapping the implementation later touches nothing above.
 */

export interface LoadedDocument {
  /** Used to derive the docId, so reading state survives regeneration of a same-named file */
  name: string
  raw: string
  source: 'builtin' | 'file' | 'paste'
  /** Present only in a desktop implementation */
  path?: string
}

export interface FileAdapter {
  loadBuiltin(): Promise<LoadedDocument>
  loadFromFile(file: File): Promise<LoadedDocument>
  loadFromText(text: string, name?: string): Promise<LoadedDocument>
  /** Whether file changes can be watched. Always false in the browser. */
  readonly canWatch: boolean
}

export const BUILTIN_NAME = 'writing-a-language.md'

export const browserFileAdapter: FileAdapter = {
  canWatch: false,

  async loadBuiltin() {
    return { name: BUILTIN_NAME, raw: sampleRaw, source: 'builtin' }
  },

  async loadFromFile(file: File) {
    const raw = await file.text()
    return { name: file.name, raw, source: 'file' }
  },

  async loadFromText(text: string, name = 'untitled.md') {
    return { name, raw: text, source: 'paste' }
  },
}

export const fileAdapter: FileAdapter = browserFileAdapter

export function isMarkdownFile(file: File): boolean {
  return /\.(md|markdown|mdown|mkd|txt)$/i.test(file.name) || file.type === 'text/markdown'
}
