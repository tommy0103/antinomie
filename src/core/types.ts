/**
 * Shared types for the structure layer.
 *
 * This layer deliberately depends on neither Vue nor markstream. It is the
 * core asset of the product: it has to be able to evolve independently of the
 * renderer, and it has to be testable on its own.
 */

export interface SectionMarks {
  /** Number of ★ in the heading, used for visual ranking */
  stars: number
  /** Short qualifier trailing the ★, e.g. "highest priority" */
  note: string | null
  /** Heading contains a de-emphasising word: optional / as-needed */
  optional: boolean
}

export interface SectionStats {
  /** CJK character count, code blocks excluded */
  cjkChars: number
  /** Latin word count, code blocks excluded */
  latinWords: number
  /** Estimated reading time in minutes (float) */
  readingMinutes: number
  links: number
  codeBlocks: number
  tables: number
  images: number
  listItems: number
}

export interface Section {
  id: string
  /** 1..6. A pseudo-heading takes (nearest real heading level + 1) */
  level: number
  /** Display title, with the ★ and its trailing qualifier stripped */
  title: string
  /** Raw heading text */
  rawTitle: string
  marks: SectionMarks
  /** Pseudo-heading recognised from a whole-line bold paragraph — very common in agent output */
  isPseudo: boolean
  /** This section's own body: no heading line, no child sections */
  body: string
  /** Raw source of the whole subtree, excluding this section's own heading line */
  content: string
  children: Section[]
  /** Ancestor titles plus own title, used to derive a stable id */
  path: string[]
  /** 0-based line number of the heading line */
  startLine: number
  /** End line of the whole subtree, exclusive */
  endLine: number
  /** Stats over the whole subtree */
  stats: SectionStats
}

export interface DocumentStructure {
  /** Document title: only when there is exactly one H1 and it is the first heading */
  title: string | null
  frontmatter: string | null
  /** Preamble before the first heading */
  lead: string
  /** Top-level sections. If a document title was found, these are its children */
  sections: Section[]
  /** Depth-first flattening, for keyboard navigation and global lookup */
  flat: Section[]
  raw: string
  lines: string[]
  stats: SectionStats
}
