import sampleRaw from '../assets/sample-writing-a-language.md?raw'

/**
 * 文件读取抽象层。
 *
 * 现在只有浏览器实现。之所以要这一层，是因为浏览器拿不到文件的真实路径，
 * 也监听不了文件变化——这两件事恰好是把原型套进桌面壳（Tauri）之后最先要补的。
 * 把它们收在一个接口后面，将来换实现不用动上层任何代码。
 */

export interface LoadedDocument {
  /** 用于生成 docId：同名文件重新生成时阅读状态得以保留 */
  name: string
  raw: string
  source: 'builtin' | 'file' | 'paste'
  /** 桌面实现里才会有 */
  path?: string
}

export interface FileAdapter {
  loadBuiltin(): Promise<LoadedDocument>
  loadFromFile(file: File): Promise<LoadedDocument>
  loadFromText(text: string, name?: string): Promise<LoadedDocument>
  /** 能否监听文件变化并热重载。浏览器实现恒为 false。 */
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

  async loadFromText(text: string, name = '未命名文档.md') {
    return { name, raw: text, source: 'paste' }
  },
}

export const fileAdapter: FileAdapter = browserFileAdapter

export function isMarkdownFile(file: File): boolean {
  return /\.(md|markdown|mdown|mkd|txt)$/i.test(file.name) || file.type === 'text/markdown'
}
