/**
 * Validate that every blog post compiles and renders as MDX.
 * Usage: node scripts/validate-blog-mdx.mjs [--fix-report]
 * Exit 1 if any post is invalid. Run in CI, and in the blog workflows
 * before anything is committed, so a broken post can never reach main.
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { checkMdxFile } from './lib/mdx-safety.mjs'

const BLOG_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'content', 'blog')
const files = fs.readdirSync(BLOG_DIR).filter((f) => f.endsWith('.mdx')).sort()

let failed = 0
for (const f of files) {
  const res = await checkMdxFile(fs.readFileSync(path.join(BLOG_DIR, f), 'utf-8'))
  if (!res.ok) {
    failed++
    console.error(`✗ ${f}: ${res.error}`)
  }
}
console.log(`${files.length - failed}/${files.length} blog posts valid`)
process.exit(failed ? 1 : 0)
