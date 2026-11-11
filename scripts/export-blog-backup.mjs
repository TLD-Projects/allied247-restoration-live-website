/**
 * One-off backup of published blog data from the current Supabase project.
 * Reads NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY from .env.
 *
 * Writes:
 *   backups/blog-export.json
 *   backups/images/<files hosted on that project>
 *
 * External featured_image_url values are left as URLs in the JSON.
 */
import { createClient } from '@supabase/supabase-js'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
dotenv.config({ path: join(root, '.env') })

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

if (!url || !key) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY in .env')
  process.exit(1)
}

let projectHost
try {
  projectHost = new URL(url).host
} catch {
  console.error('NEXT_PUBLIC_SUPABASE_URL is not a valid URL')
  process.exit(1)
}

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function selectAll(table, apply) {
  const pageSize = 1000
  const rows = []
  for (let from = 0; ; from += pageSize) {
    let query = supabase.from(table).select('*').range(from, from + pageSize - 1)
    if (apply) query = apply(query)
    const { data, error } = await query
    if (error) {
      throw new Error(`${table}: ${error.message} (${error.code ?? 'no code'})`)
    }
    rows.push(...(data ?? []))
    if (!data || data.length < pageSize) break
  }
  return rows
}

function safeFileName(value) {
  return value.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180) || 'image'
}

function collectProjectUrls(post) {
  const found = []
  if (post.featured_image_url) {
    found.push({ source_url: post.featured_image_url, field: 'featured_image_url' })
  }
  if (typeof post.content === 'string') {
    const matches = post.content.match(/https?:\/\/[^\s"'<>]+/g) ?? []
    for (const source_url of matches) {
      found.push({ source_url: source_url.replace(/[),.;]+$/, ''), field: 'content' })
    }
  }
  return found
}

const backupDir = join(root, 'backups')
const imageDir = join(backupDir, 'images')
mkdirSync(imageDir, { recursive: true })

let posts
let categories
try {
  posts = await selectAll('blog_posts', (q) => q.eq('published', true).order('published_at', { ascending: false }))
  categories = await selectAll('blog_categories', (q) => q.order('name'))
} catch (error) {
  console.error('Old Supabase API did not return blog data.')
  console.error(error instanceof Error ? error.message : error)
  console.error('Skip this backup and start the new project empty if the project is already locked.')
  process.exit(1)
}

const postIds = posts.map((post) => post.id)
let links = []
if (postIds.length > 0) {
  links = await selectAll('blog_post_categories', (q) => q.in('blog_post_id', postIds))
}

const downloaded = []
const skippedExternal = []
const failed = []
const seen = new Set()

for (const post of posts) {
  for (const item of collectProjectUrls(post)) {
    if (seen.has(item.source_url)) continue
    seen.add(item.source_url)

    let parsed
    try {
      parsed = new URL(item.source_url)
    } catch {
      continue
    }

    if (parsed.host !== projectHost) {
      if (item.field === 'featured_image_url') {
        skippedExternal.push({ post_id: post.id, slug: post.slug, source_url: item.source_url })
      }
      continue
    }

    const response = await fetch(item.source_url)
    if (!response.ok) {
      failed.push({ post_id: post.id, slug: post.slug, source_url: item.source_url, status: response.status })
      console.warn(`image failed ${response.status} ${item.source_url}`)
      continue
    }

    const bytes = Buffer.from(await response.arrayBuffer())
    let ext = extname(parsed.pathname)
    if (!ext) {
      const type = response.headers.get('content-type') ?? ''
      if (type.includes('png')) ext = '.png'
      else if (type.includes('webp')) ext = '.webp'
      else if (type.includes('gif')) ext = '.gif'
      else ext = '.jpg'
    }

    const fileName = safeFileName(`${post.slug}-${parsed.pathname.split('/').pop() || 'image'}${extname(parsed.pathname) ? '' : ext}`)
    const localPath = join(imageDir, fileName)
    writeFileSync(localPath, bytes)
    downloaded.push({
      post_id: post.id,
      slug: post.slug,
      field: item.field,
      source_url: item.source_url,
      local_path: `backups/images/${fileName}`,
      bytes: bytes.length,
    })
    console.log(`saved ${fileName} (${bytes.length} bytes)`)
  }
}

const payload = {
  exported_at: new Date().toISOString(),
  source_url: url,
  blog_posts: posts,
  blog_categories: categories,
  blog_post_categories: links,
  downloaded_images: downloaded,
  skipped_external_images: skippedExternal,
  failed_images: failed,
}

const jsonPath = join(backupDir, 'blog-export.json')
writeFileSync(jsonPath, JSON.stringify(payload, null, 2))

console.log('')
console.log(`posts: ${posts.length}`)
console.log(`categories: ${categories.length}`)
console.log(`post-category links: ${links.length}`)
console.log(`images saved: ${downloaded.length}`)
console.log(`external featured images left as URLs: ${skippedExternal.length}`)
console.log(`images that failed to download: ${failed.length}`)
console.log(`wrote ${jsonPath}`)
