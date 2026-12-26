import { describe, expect, it } from 'vitest'
import { docxBytesToHtml, htmlToDocxBytes, importDocumentFile } from '@/lib/doc-io'

describe('doc-io', () => {
  it('roundtrips headings, inline formatting, colors and tables via .docx', () => {
    const html =
      '<h1>Title</h1>' +
      '<p style="text-align: center"><strong>Bold</strong> <em>Italic</em> <u>Under</u> <s>Strike</s> <sup>2</sup> <sub>n</sub> <span style="color: #dc2626">Red</span></p>' +
      '<table><tbody><tr><th>Item</th><th>Qty</th></tr><tr><td>Apples</td><td>3</td></tr></tbody></table>'

    const bytes = htmlToDocxBytes(html)
    expect(bytes.byteLength).toBeGreaterThan(200)

    const back = docxBytesToHtml(bytes)
    expect(back).toContain('<h1>Title</h1>')
    expect(back).toContain('text-align: center')
    expect(back).toContain('<strong>Bold</strong>')
    expect(back).toContain('<em>Italic</em>')
    expect(back).toContain('<u>Under</u>')
    expect(back).toContain('<s>Strike</s>')
    expect(back).toContain('<sup>2</sup>')
    expect(back).toContain('<sub>n</sub>')
    expect(back).toContain('#DC2626')
    expect(back).toContain('<table>')
    expect(back).toContain('Apples')
  })

  it('imports markdown, plain text, and sanitizes html', async () => {
    const mdFile = new File(['# Hello\n\n**World**'], 'notes.md', { type: 'text/markdown' })
    expect(await importDocumentFile(mdFile)).toContain('<h1>Hello</h1>')

    const txtFile = new File(['Line 1\nLine 2'], 'notes.txt', { type: 'text/plain' })
    expect(await importDocumentFile(txtFile)).toBe('<p>Line 1</p><p>Line 2</p>')

    const htmlFile = new File(['<p>Safe</p><script>alert(1)</script>'], 'x.html', { type: 'text/html' })
    const clean = await importDocumentFile(htmlFile)
    expect(clean).toContain('<p>Safe</p>')
    expect(clean).not.toContain('script')
  })
})
