
/**
 * Import the blog backup into the NEW Supabase project.
 *
 * Reads:
 *   backups/blog-export.json
 *
 * Uses:
 *   .env.import
 *
 * Imports:
 *   Categories
 *   Blog posts
 *   Post-category relationships
 *
 * Preserves original post IDs and sets author_id to null.
 */

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

dotenv.config({ path: join(root, '.env.import') })

const url = process.env.SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!url || !serviceKey) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.import')
  process.exit(1)
}

if (!url.includes('rfjwdlsisjfjhbrqthxx.supabase.co')) {
  console.error('The configured URL is not the expected NEW Supabase project.')
  process.exit(1)
}

const supabase = createClient(url, serviceKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
})

const backupPath = join(root, 'backups', 'blog-export.json')

let backup

try {
  backup = JSON.parse(readFileSync(backupPath, 'utf8'))
} catch (error) {
  console.error('Could not read backups/blog-export.json')
  console.error(error.message)
  process.exit(1)
}

const posts = backup.blog_posts ?? []
const categories = backup.blog_categories ?? []
const relationships = backup.blog_post_categories ?? []

if (!posts.length || !categories.length) {
  console.error('Backup is missing blog posts or categories.')
  process.exit(1)
}

console.log('Starting blog import...')
console.log(`Posts: ${posts.length}`)
console.log(`Categories: ${categories.length}`)
console.log(`Relationships: ${relationships.length}`)

async function getAll(table) {
  const rows = []
  const pageSize = 1000

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from(table)
      .select('id, slug')
      .range(from, from + pageSize - 1)

    if (error) {
      throw new Error(`${table}: ${error.message}`)
    }

    rows.push(...(data ?? []))

    if (!data || data.length < pageSize) break
  }

  return rows
}

async function insertInBatches(table, rows, options = {}) {
  const batchSize = 100

  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize)

    const { error } = await supabase
      .from(table)
      .upsert(batch, options)

    if (error) {
      throw new Error(`${table}: ${error.message}`)
    }
  }
}

async function main() {
  // 1. Read existing categories from the NEW project.
  const existingCategories = await getAll('blog_categories')

  const existingSlugs = new Set(
    existingCategories.map((category) => category.slug)
  )

  const existingCategoryIds = new Set(
    existingCategories.map((category) => category.id)
  )

  // 2. Insert only categories that do not already exist.
  // This prevents duplicates for the four default categories.
  const missingCategories = categories
    .filter((category) => !existingSlugs.has(category.slug))
    .map((category) => {
      const row = {
        name: category.name,
        slug: category.slug,
        description: category.description,
        created_at: category.created_at,
      }

      // Preserve old category ID if it is available.
      // Otherwise, Supabase generates a new UUID.
      if (!existingCategoryIds.has(category.id)) {
        row.id = category.id
      }

      return row
    })

  if (missingCategories.length) {
    const { error } = await supabase
      .from('blog_categories')
      .insert(missingCategories)

    if (error) {
      throw new Error(`Category import failed: ${error.message}`)
    }
  }

  // 3. Get category IDs from the NEW project.
  const newCategories = await getAll('blog_categories')

  const categoryIdBySlug = new Map(
    newCategories.map((category) => [category.slug, category.id])
  )

  // Map old category IDs to their new IDs.
  const categoryIdMap = new Map()

  for (const category of categories) {
    const newId = categoryIdBySlug.get(category.slug)

    if (!newId) {
      throw new Error(`Category not found after import: ${category.slug}`)
    }

    categoryIdMap.set(category.id, newId)
  }

  console.log('Categories imported and mapped successfully.')

  // 4. Check existing posts to prevent accidental slug conflicts.
  const existingPosts = await getAll('blog_posts')

  const postIdBySlug = new Map(
    existingPosts.map((post) => [post.slug, post.id])
  )

  for (const post of posts) {
    const existingId = postIdBySlug.get(post.slug)

    if (existingId && existingId !== post.id) {
      throw new Error(
        `Post slug already exists with a different ID: ${post.slug}. Import stopped to avoid overwriting data.`
      )
    }
  }

  // 5. Prepare blog posts.
  // Preserve original post IDs and clear old author IDs.
  const postRows = posts.map((post) => ({
    id: post.id,
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    content: post.content,
    featured_image_url: post.featured_image_url,
    author_id: null,
    author_name: post.author_name,
    published: post.published,
    published_at: post.published_at,
    created_at: post.created_at,
    updated_at: post.updated_at,
    meta_title: post.meta_title,
    meta_description: post.meta_description,
    tags: post.tags,
    read_time: post.read_time,
  }))

  await insertInBatches('blog_posts', postRows, {
    onConflict: 'id',
  })

  console.log('Blog posts imported successfully.')

  // 6. Rebuild post-category relationships.
  const relationshipRows = relationships.map((link) => {
    const newCategoryId = categoryIdMap.get(link.category_id)

    if (!newCategoryId) {
      throw new Error(
        `Could not map old category ID: ${link.category_id}`
      )
    }

    return {
      blog_post_id: link.blog_post_id,
      category_id: newCategoryId,
    }
  })

  // Remove duplicate relationships from the backup, if any.
  const uniqueRelationships = [
    ...new Map(
      relationshipRows.map((row) => [
        `${row.blog_post_id}:${row.category_id}`,
        row,
      ])
    ).values(),
  ]

  if (uniqueRelationships.length) {
    await insertInBatches(
      'blog_post_categories',
      uniqueRelationships,
      {
        onConflict: 'blog_post_id,category_id',
        ignoreDuplicates: true,
      }
    )
  }

  console.log('Post-category relationships imported successfully.')

  // 7. Verify imported counts.
  const checks = [
    'blog_posts',
    'blog_categories',
    'blog_post_categories',
  ]

  console.log('\nImport completed. Checking database counts...')

  for (const table of checks) {
    const { count, error } = await supabase
      .from(table)
      .select('*', { count: 'exact', head: true })

    if (error) {
      throw new Error(`Could not verify ${table}: ${error.message}`)
    }

    console.log(`${table}: ${count}`)
  }

  console.log('\nBlog backup import finished successfully.')
}

main().catch((error) => {
  console.error('\nIMPORT FAILED:')
  console.error(error.message)
  process.exit(1)
})
