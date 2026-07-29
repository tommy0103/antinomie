import designRaw from '../assets/sample-antinomie-design.md?raw'
import listRaw from '../assets/sample-writing-a-language.md?raw'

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
  loadBuiltin(id?: string): Promise<LoadedDocument>
  loadFromFile(file: File): Promise<LoadedDocument>
  loadFromText(text: string, name?: string): Promise<LoadedDocument>
  /** Whether file changes can be watched. Always false in the browser. */
  readonly canWatch: boolean
}

/**
 * The bundled samples.
 *
 * There have to be at least two, and they have to be of different shapes. The
 * whole claim is "a different reader per document shape" — with only one sample
 * a visitor sees a single arrangement and reads it as just another folding view.
 * Switching between these two is the argument.
 */
export interface BuiltinSample {
  id: string
  name: string
  /** Shown on the switcher chip */
  label: string
  /** One line on what makes this document the shape it is */
  note: string
  raw: string
}

export const BUILTIN_SAMPLES: BuiltinSample[] = [
  {
    id: 'list',
    name: 'writing-a-language.md',
    label: '参考清单',
    note: '19 节书单 · 重复 schema · 逐条勾选',
    raw: listRaw,
  },
  {
    id: 'design',
    name: 'antinomie-design.md',
    label: '设计文档',
    note: '本项目的设计记录 · §N 交叉引用 · 自定义术语',
    raw: designRaw,
  },
]

export const BUILTIN_NAME = BUILTIN_SAMPLES[0].name

export const browserFileAdapter: FileAdapter = {
  canWatch: false,

  async loadBuiltin(id?: string) {
    const sample = BUILTIN_SAMPLES.find((s) => s.id === id) ?? BUILTIN_SAMPLES[0]
    return { name: sample.name, raw: sample.raw, source: 'builtin' as const }
  },

  async loadFromFile(file: File) {
    const raw = await file.text()
    return { name: file.name, raw, source: 'file' }
  },

  async loadFromText(text: string, name = '未命名文档.md') {
    return { name, raw: text, source: 'paste' }
  },
}

export const fileAdapter: FileAdapter = browserFileAdapter

export function isMarkdownFile(file: File): boolean {
  return /\.(md|markdown|mdown|mkd|txt)$/i.test(file.name) || file.type === 'text/markdown'
}
