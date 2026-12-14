#!/usr/bin/env node
/**
 * GalaxySlide CLI — validate, format, inspect and export .glx decks.
 *
 *   npm run glx -- validate talk.glx
 *   npm run glx -- fmt talk.glx --check
 *   npm run glx -- info talk.glx
 *   npm run glx -- html talk.glx -o talk.html
 *   npm run glx -- new talk.glx --template stats
 *   npm run glx -- new demo.glx --demo
 */

import { promises as fs } from 'node:fs'
import path from 'node:path'
import { parseGlx, serializeGlx } from '../src/model/glx'
import { createDeckFromTemplate, createDemoDeck, TEMPLATES } from '../src/model/templates'
import { THEME_PRESETS } from '../src/model/theme'
import { buildStandaloneHtml } from '../src/lib/exportHtml'
import type { Deck } from '../src/model/types'
import { ICON_NAMES } from '../src/render/icons'
import pkg from '../package.json'

interface ParsedArgs {
  positional: string[]
  flags: Record<string, string | boolean>
}

function parseArgs(argv: string[]): ParsedArgs {
  const positional: string[] = []
  const flags: Record<string, string | boolean> = {}
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--') {
      positional.push(...argv.slice(i + 1))
      break
    }
    if (arg.startsWith('--')) {
      const [key, inline] = arg.slice(2).split('=', 2)
      if (inline !== undefined) {
        flags[key] = inline
      } else if (argv[i + 1] && !argv[i + 1].startsWith('-')) {
        flags[key] = argv[++i]
      } else {
        flags[key] = true
      }
    } else if (arg === '-o' && argv[i + 1]) {
      flags.out = argv[++i]
    } else if (arg === '-t' && argv[i + 1]) {
      flags.title = argv[++i]
    } else {
      positional.push(arg)
    }
  }
  return { positional, flags }
}

const c = {
  bold: (s: string) => `\x1b[1m${s}\x1b[0m`,
  dim: (s: string) => `\x1b[2m${s}\x1b[0m`,
  green: (s: string) => `\x1b[32m${s}\x1b[0m`,
  red: (s: string) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s: string) => `\x1b[33m${s}\x1b[0m`,
  cyan: (s: string) => `\x1b[36m${s}\x1b[0m`,
}

const useColor = process.stdout.isTTY

function paint(fn: (s: string) => string, value: string): string {
  return useColor ? fn(value) : value
}

const help = `GalaxySlide CLI

使い方:
  glx new <file.glx> [--template cover] [--theme midnight] [--title "Title"] [--demo]
  glx validate <file.glx>
  glx fmt <file.glx> [--check]
  glx info <file.glx> [--json]
  glx html <file.glx> [-o output.html]
  glx icons [search]
  glx templates
  glx themes
  glx help

.glx は HTML風のプレーンテキストです。AIエージェントはファイルを直接編集できます。
ドキュメント: docs/glx-format.md
AI向け手順: skills/edit-glx/SKILL.md  /  docs/ai-editing.md

テンプレート: ${TEMPLATES.map((t) => t.id).join(', ')}
テーマ: ${THEME_PRESETS.map((t) => t.id).join(', ')}
`

async function readDeck(file: string): Promise<Deck | null> {
  let text: string
  try {
    text = await fs.readFile(file, 'utf8')
  } catch (err) {
    console.error(paint(c.red, `読み込めません: ${file} (${(err as Error).message})`))
    return null
  }
  const result = parseGlx(text)
  if (!result.ok) {
    console.error(paint(c.red, `✖ ${file} は不正です`))
    for (const issue of result.errors) {
      console.error(`  ${paint(c.red, 'error')} ${paint(c.dim, issue.path)}: ${issue.message}`)
    }
    for (const issue of result.warnings) {
      console.error(`  ${paint(c.yellow, 'warn ')} ${paint(c.dim, issue.path)}: ${issue.message}`)
    }
    return null
  }
  for (const issue of result.warnings) {
    console.error(`  ${paint(c.yellow, 'warn ')} ${paint(c.dim, issue.path)}: ${issue.message}`)
  }
  return result.deck
}

async function main() {
  const argv = process.argv.slice(2)
  const { positional, flags } = parseArgs(argv)
  const command = positional[0] ?? 'help'

  switch (command) {
    case 'help':
    case '--help':
    case '-h':
      console.log(help)
      return

    case 'new': {
      let file = positional[1] ?? 'presentation.glx'
      if (!/\.glx$/i.test(file)) file += '.glx'
      const title =
        typeof flags.title === 'string'
          ? flags.title
          : path.basename(file, '.glx').replace(/[_-]+/g, ' ')
      const theme = typeof flags.theme === 'string' ? flags.theme : 'midnight'
      if (!THEME_PRESETS.some((t) => t.id === theme)) {
        console.error(paint(c.red, `未知のテーマ: ${theme}`))
        console.error(`利用可能: ${THEME_PRESETS.map((t) => t.id).join(', ')}`)
        process.exitCode = 1
        return
      }
      const deck = flags.demo
        ? createDemoDeck(theme)
        : createDeckFromTemplate(
            typeof flags.template === 'string' ? flags.template : 'cover',
            title,
            theme,
          )
      await fs.mkdir(path.dirname(path.resolve(file)), { recursive: true })
      await fs.writeFile(file, serializeGlx(deck), 'utf8')
      console.log(
        `${paint(c.green, '✓')} ${paint(c.bold, file)} を作成しました ${paint(
          c.dim,
          `(${deck.slides.length} slides, ${theme})`,
        )}`,
      )
      return
    }

    case 'validate':
    case 'check': {
      const file = positional[1]
      if (!file) {
        console.error('ファイルを指定してください: glx validate <file.glx>')
        process.exitCode = 1
        return
      }
      const text = await fs.readFile(file, 'utf8').catch((err) => {
        console.error(paint(c.red, `読み込めません: ${(err as Error).message}`))
        return null
      })
      if (text === null) {
        process.exitCode = 1
        return
      }
      const result = parseGlx(text)
      if (result.errors.length) {
        console.error(paint(c.red, `✖ ${file}`))
        for (const issue of result.errors) {
          console.error(`  ${paint(c.red, 'error')} ${paint(c.dim, issue.path)}: ${issue.message}`)
        }
      }
      for (const issue of result.warnings) {
        console.error(`  ${paint(c.yellow, 'warn ')} ${paint(c.dim, issue.path)}: ${issue.message}`)
      }
      if (result.errors.length) {
        process.exitCode = 1
        return
      }
      console.log(
        `${paint(c.green, '✓')} ${paint(c.bold, file)} ${paint(
          c.dim,
          `— ${result.deck.slides.length} slides, ${result.deck.slides.reduce(
            (n, s) => n + s.elements.length,
            0,
          )} elements`,
        )}`,
      )
      return
    }

    case 'fmt': {
      const file = positional[1]
      if (!file) {
        console.error('ファイルを指定してください: glx fmt <file.glx>')
        process.exitCode = 1
        return
      }
      const deck = await readDeck(file)
      if (!deck) {
        process.exitCode = 1
        return
      }
      const next = serializeGlx(deck)
      if (flags.check) {
        const current = await fs.readFile(file, 'utf8')
        if (current !== next) {
          console.error(paint(c.red, `✖ ${file} はフォーマットされていません`))
          process.exitCode = 1
        } else {
          console.log(`${paint(c.green, '✓')} ${file} はフォーマット済みです`)
        }
        return
      }
      await fs.writeFile(file, next, 'utf8')
      console.log(`${paint(c.green, '✓')} ${paint(c.bold, file)} を整形しました`)
      return
    }

    case 'info': {
      const file = positional[1]
      if (!file) {
        console.error('ファイルを指定してください: glx info <file.glx>')
        process.exitCode = 1
        return
      }
      const deck = await readDeck(file)
      if (!deck) {
        process.exitCode = 1
        return
      }
      if (flags.json) {
        console.log(JSON.stringify(deck, null, 2))
        return
      }
      const total = deck.slides.reduce((n, s) => n + s.elements.length, 0)
      console.log(paint(c.bold, deck.meta.title))
      console.log(
        paint(
          c.dim,
          `${file} · ${deck.size.width}×${deck.size.height} · ${deck.slides.length} slides · ${total} elements`,
        ),
      )
      if (deck.meta.author) console.log(paint(c.dim, `author: ${deck.meta.author}`))
      if (deck.meta.description) console.log(paint(c.dim, `description: ${deck.meta.description}`))
      console.log('')
      deck.slides.forEach((slide, i) => {
        const counts = slide.elements.reduce<Record<string, number>>((acc, el) => {
          acc[el.type] = (acc[el.type] ?? 0) + 1
          return acc
        }, {})
        const breakdown = Object.entries(counts)
          .map(([type, n]) => `${type}×${n}`)
          .join(' ')
        console.log(
          `${paint(c.cyan, String(i + 1).padStart(2, '0'))}  ${paint(
            c.bold,
            slide.name || `Slide ${i + 1}`,
          )}  ${paint(c.dim, breakdown)}`,
        )
        if (slide.notes?.trim()) {
          const first = slide.notes.trim().split('\n')[0]
          console.log(`    ${paint(c.dim, `notes: ${first.slice(0, 90)}${first.length > 90 ? '…' : ''}`)}`)
        }
      })
      return
    }

    case 'html': {
      const file = positional[1]
      if (!file) {
        console.error('ファイルを指定してください: glx html <file.glx> [-o out.html]')
        process.exitCode = 1
        return
      }
      const deck = await readDeck(file)
      if (!deck) {
        process.exitCode = 1
        return
      }
      const out =
        typeof flags.out === 'string'
          ? flags.out
          : file.replace(/\.glx$/i, '') + '.html'
      const html = buildStandaloneHtml(deck)
      await fs.mkdir(path.dirname(path.resolve(out)), { recursive: true })
      await fs.writeFile(out, html, 'utf8')
      console.log(`${paint(c.green, '✓')} ${paint(c.bold, out)} を書き出しました`)
      return
    }

    case 'icons': {
      const query = positional[1]?.toLowerCase()
      const list = query ? ICON_NAMES.filter((n) => n.includes(query)) : ICON_NAMES
      console.log(list.join('\n'))
      return
    }

    case 'templates': {
      for (const t of TEMPLATES) console.log(`${t.id.padEnd(12)} ${t.label} — ${t.hint}`)
      return
    }

    case 'themes': {
      for (const t of THEME_PRESETS) console.log(`${t.id.padEnd(12)} ${t.label}`)
      return
    }

    case 'version':
    case '--version':
    case '-v':
      console.log(pkg.version)
      return

    default:
      console.error(paint(c.red, `未知のコマンド: ${command}`))
      console.log('')
      console.log(help)
      process.exitCode = 1
  }
}

main().catch((err) => {
  console.error(paint(c.red, (err as Error).stack ?? String(err)))
  process.exitCode = 1
})
