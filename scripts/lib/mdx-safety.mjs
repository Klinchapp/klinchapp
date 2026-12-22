/**
 * MDX safety for blog posts.
 *
 * Why this exists (2026-12-18 incident): the LLM wrote "<10,000 queries/month".
 * In MDX, `<` begins a JSX tag, and a digit can't start a tag name, so the page
 * failed to compile. The post was published, `next build` failed on every
 * deploy afterwards, and the post (plus every later deploy) never went live.
 * Plain Markdown tolerates `<`, `{`, `}` in prose; MDX does not.
 *
 * Two layers:
 *   1. sanitizeMdxBody()  — deterministic repair of known-unsafe prose characters
 *   2. checkMdxBody()     — ground truth: compile AND render the body with the
 *                           same MDX engine + plugins the blog page uses. If this
 *                           passes, `next build` will pass for the post.
 *
 * Keep MDX_OPTIONS in sync with mdxOptions in app/blog/[slug]/page.tsx.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as runtime from 'react/jsx-runtime'
import { evaluate } from '@mdx-js/mdx'
import remarkGfm from 'remark-gfm'
import matter from 'gray-matter'

const MDX_OPTIONS = { remarkPlugins: [remarkGfm] }

/**
 * Escape characters that MDX would misread as JSX/expressions, in prose only.
 * Fenced code blocks and inline code spans are left untouched.
 *  - `<!-- -->` comments (stripped) and `<https://…>` autolinks (→ [url](url)): not valid MDX
 *  - `<` not starting a real tag                   → `&lt;`   (e.g. "<10,000", "<30%", "a < b")
 *  - `{` / `}`                                       → `\{` / `\}` (would be evaluated as JS)
 */
export function sanitizeMdxBody(body) {
  const lines = body.split('\n')
  let fence = null // the opening fence marker while inside a fenced block

  return lines.map((line) => {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/)
    if (fenceMatch) {
      if (!fence) fence = fenceMatch[1][0]
      else if (fenceMatch[1][0] === fence) fence = null
      return line
    }
    if (fence) return line

    // Split on inline code spans; only touch the segments outside them.
    return line
      .split(/(`+[^`]*`+)/)
      .map((seg, i) => {
        if (i % 2 === 1) return seg // inline code
        return seg
          // HTML comments and <https://...> autolinks are valid Markdown but invalid MDX
          .replace(/<!--[\s\S]*?-->/g, '')
          .replace(/(?<!\]\()<((?:https?:\/\/|mailto:)[^>\s]+)>/g, '[$1]($1)')
          // `<` followed by anything other than a tag name or `/`
          .replace(/<(?![A-Za-z/])/g, '&lt;')
          .replace(/(?<!\\)\{/g, '\\{')
          .replace(/(?<!\\)\}/g, '\\}')
      })
      .join('')
  }).join('\n')
}

/**
 * Compile + render the body. Returns { ok: true } or { ok: false, error }.
 * Rendering (not just compiling) also catches undefined components such as a
 * stray "<Your Brand>" placeholder, which compiles but throws at render.
 */
export async function checkMdxBody(body) {
  try {
    const { default: Content } = await evaluate(body, { ...runtime, ...MDX_OPTIONS })
    renderToStaticMarkup(createElement(Content))
    return { ok: true }
  } catch (err) {
    const line = err?.line ? ` (line ${err.line}, col ${err.column})` : ''
    return { ok: false, error: `${err?.reason || err?.message || String(err)}${line}` }
  }
}

/** Check a full .mdx file (frontmatter + body), as the blog page would see it. */
export async function checkMdxFile(raw) {
  let body
  try {
    body = matter(raw).content
  } catch (err) {
    return { ok: false, error: `frontmatter: ${err.message}` }
  }
  return checkMdxBody(body)
}
