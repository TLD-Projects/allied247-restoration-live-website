import { getAllCategories, getPublishedBlogPostsPaginated, getPublishedPostsByCategoryPaginated } from '@/lib/blog'
import { Metadata } from 'next'
import { createPageMetadata } from "@/lib/seo";
import BlogPageClient from './BlogPageClient'
import { fetchLandingPageForSSG } from '@/lib/database'

export const metadata: Metadata = createPageMetadata({
  path: "/blog",
    title: 'Blog - Allied 24/7 Restoration',
    description: 'Read our latest articles about restoration, emergency response, and industry insights.',

})

export const revalidate = 60 // Revalidate every 60 seconds

export default async function BlogPage({
    searchParams,
}: {
    searchParams: Promise<{ category?: string }>
}) {
    const { category } = await searchParams
    const categories = await getAllCategories()
    const activeCategory = categories.find((item) => item.slug === category) || null

    const { posts, totalPages } = activeCategory
        ? await getPublishedPostsByCategoryPaginated(activeCategory.slug, 1, 6)
        : await getPublishedBlogPostsPaginated(1, 6)

    const templateId = process.env.NEXT_PUBLIC_TEMPLATE_ID
    const id = process.env.NEXT_PUBLIC_ID
    const landingPageData = templateId && id ? await fetchLandingPageForSSG(templateId, id) : null

    return (
        <BlogPageClient
            key={activeCategory?.slug || 'all'}
            initialPosts={posts}
            initialTotalPages={totalPages}
            landingPageData={landingPageData}
            categories={categories.map((item) => ({ name: item.name, slug: item.slug }))}
            activeCategory={activeCategory?.slug || null}
        />
    )
}
