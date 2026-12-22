# Session Log — 2026-12-22

## Incident: Regression #499–#503 failing, site not deploying since 2026-12-18

**Symptom:** Regression workflow red on every run since the 2026-12-18 "blog: publish post" commit (#499, #500, #501, #502, #503). Prepare/Publish/Watchdog workflows themselves were green. `/blog/cheap-ai-beats-enterprise-tools` returned 404 in production.

**Root cause:** `content/blog/cheap-ai-beats-enterprise-tools.mdx` contained `<10,000 queries/month` and `<30% need frontier reasoning`. In MDX `<` starts a JSX tag and a digit cannot start a tag name -> `next build` fails prerendering that page ("Unexpected character `1` before name"). Vercel builds fail the same way, so nothing has deployed since the post was published.

**Why it was not caught earlier:** `scheduled` posts are not prerendered, so the prepare-time Regression run (#498) was green. The break only appears once publish flips the post to `published`. Pipeline had no MDX validation, only quality/fact/link checks.

**Fix (PR: fix/mdx-lt-digit-and-compile-gate):**
1. Post content: removed the `<`/`>` thresholds. The numbers (10k / 20k / 50k queries/month, 70%/30%) were LLM-invented with no source, so replaced with qualitative wording (no-fabrication rule). Other stats in that post (71%, 20-40%, 40-60%) are still unverified — left for a content review.
2. `scripts/lib/mdx-safety.mjs`: `sanitizeMdxBody()` (escapes `<` before non-tags, `{}` in prose, converts `<https://>` autolinks, strips HTML comments; code fences/inline code untouched) + `checkMdxBody()` (real compile AND render with @mdx-js/mdx + remark-gfm, same as the blog page — also catches undefined components like `<Your Brand>`).
3. `blog-pipeline.mjs`: prepare sanitizes then gates (unfixable -> status `rejected`, fallback moves to next topic); publish skips + marks `rejected` any scheduled post that fails MDX (`findValidScheduledPost`); prompt tells the generator not to emit `<`, `{}`, placeholders, HTML comments.
4. `scripts/validate-blog-mdx.mjs` run in blog-prepare, blog-publish (before commit) and PR CI.
5. `@mdx-js/mdx` added as a direct dependency (was transitive via next-mdx-remote).

**Verified on localhost:** validator reproduces the prod error on the old file (line 34, col 21) and passes 91/91 after; `npm run build` + `tsc` pass; production build serves the post (200); negative test with a deliberately broken scheduled post exits 1.

**Follow-ups:** after merge confirm a Vercel deployment fires and the post + `ai-privacy-problem-data-goes` (scheduled) resolve. Bluesky/Blogger/Leaflet syndication already posted links to the 404 URL on 12-18 — they will resolve once deployed.
