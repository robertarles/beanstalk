import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { rehypeHighlight } from '../../lib/rehypeHighlight'

function md(src: string) {
  return render(
    <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
      {src}
    </ReactMarkdown>,
  ).container
}

describe('rehypeHighlight', () => {
  it('highlights a yaml block into hljs spans and keeps the text intact', () => {
    const c = md('```yaml\nowner: robert\ncount: 3\n```')
    const code = c.querySelector('pre code')!
    expect(code.className).toContain('hljs')
    expect(code.className).toContain('language-yaml')
    expect(code.querySelectorAll('span[class^="hljs-"]').length).toBeGreaterThan(0)
    expect(code.textContent).toBe('owner: robert\ncount: 3\n')
  })

  it.each(['bash', 'go', 'json', 'python', 'toml', 'diff', 'sh', 'yml'])(
    'highlights %s',
    (lang) => {
      const c = md('```' + lang + '\n# x\nfoo = "a"\n```')
      expect(c.querySelector('pre code')!.className).toContain('hljs')
    },
  )

  it('renders an unknown-language block as plain text without error', () => {
    const c = md('```klingon\nnuqneH\n```')
    const code = c.querySelector('pre code')!
    expect(code.textContent).toBe('nuqneH\n')
    expect(code.className).not.toContain('hljs')
    expect(code.querySelector('span')).toBeNull()
  })

  it('renders a block with no language as plain text', () => {
    const c = md('```\nplain\n```')
    const code = c.querySelector('pre code')!
    expect(code.textContent).toBe('plain\n')
    expect(code.querySelector('span')).toBeNull()
  })

  it('keeps <script> text in a code block as text, not an element', () => {
    for (const lang of ['yaml', 'go', 'klingon']) {
      const c = md('```' + lang + '\n<script>window.__pwned = 1</script>\n```')
      expect(c.querySelector('script')).toBeNull()
      expect(c.querySelector('pre code')!.textContent).toContain('<script>window.__pwned = 1</script>')
      expect((window as unknown as Record<string, unknown>).__pwned).toBeUndefined()
    }
  })

  it('leaves raw HTML in markdown inert', () => {
    const c = md('<script>window.__pwned = 1</script>\n\n<b>hi</b>')
    expect(c.querySelector('script')).toBeNull()
    expect(c.querySelector('b')).toBeNull()
  })

  describe('size guard', () => {
    it.each(['toml', 'bash'])('leaves a 40,000-char single line in %s plain, quickly', (lang) => {
      const start = performance.now()
      const c = md('```' + lang + '\n' + 'a'.repeat(40_000) + '\n```')
      const elapsed = performance.now() - start
      const code = c.querySelector('pre code')!
      expect(code.className).not.toContain('hljs')
      expect(code.querySelector('span')).toBeNull()
      expect(code.textContent).toBe('a'.repeat(40_000) + '\n')
      expect(elapsed).toBeLessThan(500)
    })

    it('leaves a block over the total limit plain', () => {
      const line = 'key: value\n'
      const c = md('```yaml\n' + line.repeat(2_000) + '\n```')
      expect(c.querySelector('pre code')!.className).not.toContain('hljs')
    })

    it('still highlights a block just under both limits', () => {
      const line = 'k: ' + 'v'.repeat(996) // 999 chars, under the line limit
      const body = Array(19).fill(line).join('\n') // ~19,000 chars, under total
      const c = md('```yaml\n' + body + '\n```')
      expect(c.querySelector('pre code')!.className).toContain('hljs')
    })
  })
})
