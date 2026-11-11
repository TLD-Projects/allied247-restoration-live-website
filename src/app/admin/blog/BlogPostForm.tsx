'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import RichTextEditor from '@/components/RichTextEditor'
import CategoryField from '@/components/admin/CategoryField'
import { createClient } from '@/lib/supabase/client'
import { generateSlug } from '@/lib/utils'
import { BlogPost, BlogCategory } from '@/types/blog'
import { FaArrowLeft, FaClock, FaUpload } from 'react-icons/fa'
import Link from 'next/link'

interface BlogPostFormProps {
    post?: BlogPost
}

export default function BlogPostForm({ post }: BlogPostFormProps) {
    const [title, setTitle] = useState(post?.title || '')
    const [slug, setSlug] = useState(post?.slug || '')
    const [excerpt, setExcerpt] = useState(post?.excerpt || '')
    const [content, setContent] = useState(post?.content || '')
    const [featuredImageUrl, setFeaturedImageUrl] = useState(post?.featured_image_url || '')
    const [metaTitle, setMetaTitle] = useState(post?.meta_title || '')
    const [metaDescription, setMetaDescription] = useState(post?.meta_description || '')
    const [tags, setTags] = useState(post?.tags?.join(', ') || '')
    const [publishAt, setPublishAt] = useState(() =>
        post?.published
            ? toDatetimeLocalValue(post.published_at) || toDatetimeLocalValue(new Date().toISOString())
            : ''
    )
    const [saving, setSaving] = useState<'now' | 'schedule' | null>(null)
    const [autoSlug, setAutoSlug] = useState(!post)
    const [currentPostId, setCurrentPostId] = useState<string | null>(post?.id || null)
    const [selectedCategories, setSelectedCategories] = useState<BlogCategory[]>([])
    const [uploadingImage, setUploadingImage] = useState(false)
    const [imageError, setImageError] = useState('')
    const fileInputRef = useRef<HTMLInputElement>(null)

    const router = useRouter()

    const handleImageUpload = async (file: File) => {
        setImageError('')

        if (!file.type.startsWith('image/')) {
            setImageError('Choose an image file (JPG, PNG, WEBP, or GIF).')
            return
        }

        if (file.size > 8 * 1024 * 1024) {
            setImageError('Image must be 8 MB or smaller.')
            return
        }

        setUploadingImage(true)

        try {
            const imageFile = await prepareFeaturedImage(file)
            const supabase = createClient()
            const ext = imageFile.name.split('.').pop()?.toLowerCase() || 'jpg'
            const path = `featured/${crypto.randomUUID()}.${ext}`

            const { error } = await supabase.storage.from('blog-images').upload(path, imageFile, {
                cacheControl: '3600',
                contentType: imageFile.type,
                upsert: false,
            })

            if (error) {
                const missingBucket = /bucket not found/i.test(error.message)
                setImageError(
                    missingBucket
                        ? 'Image storage is not set up yet. Run database/blog-images-storage.sql in the Supabase SQL editor, then try again.'
                        : 'Upload failed: ' + error.message
                )
                return
            }

            const { data } = supabase.storage.from('blog-images').getPublicUrl(path)
            setFeaturedImageUrl(data.publicUrl)
        } catch {
            setImageError('Could not read that image. Try a different file.')
        } finally {
            setUploadingImage(false)
        }
    }

    const handleTitleChange = (newTitle: string) => {
        setTitle(newTitle)
        if (autoSlug) {
            setSlug(generateSlug(newTitle))
        }
    }

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
        const action = submitter?.value === 'schedule' ? 'schedule' : submitter?.value === 'now' ? 'now' : null
        if (!action) return
        setSaving(action)

        console.log('=== SEO Debug Info ===')
        console.log('metaTitle state:', metaTitle)
        console.log('metaDescription state:', metaDescription)
        console.log('metaTitle length:', metaTitle?.length || 0)

        const supabase = createClient()
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
            alert('You must be logged in to create a post')
            setSaving(null)
            return
        }

        // Calculate read time
        const wordCount = content.split(/\s+/).length
        const readTime = Math.ceil(wordCount / 200)

        let publishedAt = new Date()
        if (action === 'schedule') {
            publishedAt = new Date(publishAt)
            if (!publishAt || Number.isNaN(publishedAt.getTime())) {
                alert('Pick a date and time, then click Schedule.')
                setSaving(null)
                return
            }
            if (publishedAt.getTime() <= Date.now()) {
                alert('That time has already passed. Pick a future time, or click Post now.')
                setSaving(null)
                return
            }
        }

        const blogPostData = {
            title,
            slug,
            excerpt,
            content,
            featured_image_url: featuredImageUrl || null,
            meta_title: metaTitle || null,
            meta_description: metaDescription || null,
            tags: tags ? tags.split(',').map(t => t.trim()) : null,
            published: true,
            read_time: readTime,
            author_id: user.id,
            author_name: user.email?.split('@')[0] || 'Admin',
            published_at: publishedAt.toISOString(),
        }

        console.log('blogPostData.meta_title:', blogPostData.meta_title)
        console.log('Full blogPostData:', blogPostData)

        let error

        if (post) {
            // Update existing post
            console.log('Updating existing post with ID:', post.id)
            const result = await supabase
                .from('blog_posts')
                .update(blogPostData)
                .eq('id', post.id)
                .select()
                .single()
            error = result.error
            
            console.log('Update result:', result)
            console.log('Update error:', error)
            
            if (!error && result.data) {
                console.log('Post updated successfully with data:', result.data)
                
                // Verify the update by fetching the post again
                const { data: updatedPost, error: verifyError } = await supabase
                    .from('blog_posts')
                    .select('*')
                    .eq('id', post.id)
                    .single()
                
                if (!verifyError && updatedPost) {
                    console.log('Verification successful - updated post from DB:', updatedPost)
                    console.log('Meta title in DB:', updatedPost.meta_title)
                    console.log('Meta description in DB:', updatedPost.meta_description)
                } else {
                    console.error('Verification failed:', verifyError)
                }
            }
        } else {
            // Create new post
            console.log('Creating new post')
            const result = await supabase
                .from('blog_posts')
                .insert(blogPostData)
                .select()
                .single()
            error = result.error
            console.log('Insert result:', result)
            console.log('Insert error:', error)
            
            if (!error && result.data) {
                setCurrentPostId(result.data.id)
                // Save categories for new post
                if (selectedCategories.length > 0) {
                    const categoryIds = selectedCategories.map(cat => cat.id)
                    await supabase
                        .from('blog_post_categories')
                        .insert(categoryIds.map(categoryId => ({
                            blog_post_id: result.data.id,
                            category_id: categoryId,
                        })))
                }
            }
        }

        // Update categories for existing post
        if (!error && currentPostId && selectedCategories.length > 0) {
            // Remove existing categories
            await supabase
                .from('blog_post_categories')
                .delete()
                .eq('blog_post_id', currentPostId)
            
            // Add new categories
            const categoryIds = selectedCategories.map(cat => cat.id)
            await supabase
                .from('blog_post_categories')
                .insert(categoryIds.map(categoryId => ({
                    blog_post_id: currentPostId,
                    category_id: categoryId,
                })))
        }

        if (error) {
            console.error('Database operation failed:', error)
            alert('Error saving post: ' + error.message)
            setSaving(null)
        } else {
            const when = publishedAt.toLocaleString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
            })
            alert(action === 'schedule'
                ? `Scheduled. This post will appear on the website at ${when}.`
                : 'Posted. This post is on the website now.')
            if (post) {
                setSaving(null)
            } else {
                router.push('/admin/blog')
                router.refresh()
            }
        }
    }

    return (
        <form
            onSubmit={handleSubmit}
            onKeyDown={(e) => {
                const tag = (e.target as HTMLElement).tagName
                if (e.key === 'Enter' && tag !== 'TEXTAREA' && tag !== 'BUTTON') {
                    e.preventDefault()
                }
            }}
            className="bg-white rounded-lg shadow-sm p-6 space-y-6"
        >
            {/* Back Button */}
            <Link
                href="/admin/blog"
                className="inline-flex items-center gap-2 text-black hover:text-gray-900"
            >
                <FaArrowLeft /> Back to Blog Management
            </Link>

            {/* Title */}
            <div>
                <label htmlFor="title" className="block text-sm font-medium text-black mb-2">
                    Title *
                </label>
                <input
                    id="title"
                    type="text"
                    value={title}
                    onChange={(e) => handleTitleChange(e.target.value)}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-black"
                    placeholder="Enter blog post title"
                />
            </div>

            {/* Slug */}
            <div>
                <label htmlFor="slug" className="block text-sm font-medium text-black mb-2">
                    URL Slug *
                </label>
                <div className="flex gap-2">
                    <input
                        id="slug"
                        type="text"
                        value={slug}
                        onChange={(e) => {
                            setSlug(e.target.value)
                            setAutoSlug(false)
                        }}
                        required
                        className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-black"
                        placeholder="url-friendly-slug"
                    />
                    <button
                        type="button"
                        onClick={() => {
                            setSlug(generateSlug(title))
                            setAutoSlug(true)
                        }}
                        className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition"
                    >
                        Auto-generate
                    </button>
                </div>
                <p className="text-xs text-black mt-1">URL: /blog/{slug}</p>
            </div>

            {/* Excerpt */}
            <div>
                <label htmlFor="excerpt" className="block text-sm font-medium text-gray-700 mb-2">
                    Excerpt *
                </label>
                <textarea
                    id="excerpt"
                    value={excerpt}
                    onChange={(e) => setExcerpt(e.target.value)}
                    required
                    rows={3}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-black"
                    placeholder="Brief summary of the blog post"
                />
            </div>

            {/* Featured Image */}
            <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                    Featured Image
                </label>
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) handleImageUpload(file)
                        e.target.value = ''
                    }}
                />
                <div className="flex flex-wrap items-center gap-3 mb-3">
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingImage}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <FaUpload />
                        {uploadingImage ? 'Uploading...' : 'Upload from your computer'}
                    </button>
                    {featuredImageUrl && (
                        <button
                            type="button"
                            onClick={() => setFeaturedImageUrl('')}
                            className="px-3 py-2 text-sm text-red-600 hover:text-red-700"
                        >
                            Remove image
                        </button>
                    )}
                </div>
                {imageError && (
                    <p className="text-sm text-red-600 mb-2">{imageError}</p>
                )}
                <label htmlFor="featuredImage" className="block text-xs font-medium text-gray-500 mb-2">
                    Or paste an image URL
                </label>
                <input
                    id="featuredImage"
                    type="url"
                    value={featuredImageUrl}
                    onChange={(e) => setFeaturedImageUrl(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-black"
                    placeholder="https://example.com/image.jpg"
                />
                {featuredImageUrl && (
                    <img
                        src={featuredImageUrl}
                        alt="Featured preview"
                        className="mt-2 max-w-xs rounded-lg"
                    />
                )}
            </div>

            {/* Content */}
            <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                    Content *
                </label>
                <RichTextEditor
                    content={content}
                    onChange={setContent}
                    placeholder="Write your blog post content here..."
                />
            </div>

            {/* Tags */}
            <div>
                <label htmlFor="tags" className="block text-sm font-medium text-gray-700 mb-2">
                    Tags
                </label>
                <input
                    id="tags"
                    type="text"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-black"
                    placeholder="restoration, tips, emergency (comma-separated)"
                />
            </div>

            {/* Categories */}
            <div>
                <CategoryField 
                    selectedCategories={selectedCategories}
                    onCategoriesChange={setSelectedCategories}
                    postId={currentPostId || undefined}
                />
            </div>

            {/* SEO Fields */}
            <div className="border-t pt-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">SEO Settings</h3>

                <div className="space-y-4">
                    <div>
                        <label htmlFor="metaTitle" className="block text-sm font-medium text-gray-700 mb-2">
                            Meta Title
                        </label>
                        <input
                            id="metaTitle"
                            type="text"
                            value={metaTitle}
                            onChange={(e) => {
                                console.log('Meta title input changed:', e.target.value)
                                setMetaTitle(e.target.value)
                            }}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-black"
                            placeholder="SEO title (defaults to post title)"
                        />
                    </div>

                    <div>
                        <label htmlFor="metaDescription" className="block text-sm font-medium text-gray-700 mb-2">
                            Meta Description
                        </label>
                        <textarea
                            id="metaDescription"
                            value={metaDescription}
                            onChange={(e) => setMetaDescription(e.target.value)}
                            rows={2}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-black"
                            placeholder="SEO description (defaults to excerpt)"
                        />
                    </div>
                </div>
            </div>

            <div className="border-t pt-6 space-y-4">
                <div>
                    <label htmlFor="publishAt" className="block text-sm font-medium text-gray-700 mb-2">
                        Schedule date and time
                    </label>
                    <input
                        id="publishAt"
                        type="datetime-local"
                        value={publishAt}
                        onChange={(e) => setPublishAt(e.target.value)}
                        className="w-full max-w-sm px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-black"
                    />
                    <p className="mt-2 text-sm text-gray-500">
                        Pick a future time, then click Schedule. The post goes on the website by itself. Post now skips the date and publishes immediately.
                    </p>
                </div>

                <div className="flex flex-wrap gap-3">
                    <button
                        type="submit"
                        name="publishAction"
                        value="now"
                        disabled={saving !== null}
                        className="flex-1 min-w-[10rem] bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {saving === 'now' ? 'Posting...' : 'Post now'}
                    </button>
                    <button
                        type="submit"
                        name="publishAction"
                        value="schedule"
                        disabled={saving !== null}
                        className="flex-1 min-w-[10rem] bg-white hover:bg-blue-50 text-blue-700 font-semibold py-3 px-6 rounded-lg border border-blue-600 transition disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                    >
                        <FaClock />
                        {saving === 'schedule' ? 'Scheduling...' : 'Schedule'}
                    </button>
                    <Link
                        href="/admin/blog"
                        className="px-6 py-3 bg-gray-200 hover:bg-gray-300 text-gray-700 font-semibold rounded-lg transition"
                    >
                        Cancel
                    </Link>
                </div>
            </div>
        </form>
    )
}

function toDatetimeLocalValue(iso?: string | null): string {
    if (!iso) return ''
    const date = new Date(iso)
    if (Number.isNaN(date.getTime())) return ''
    const pad = (value: number) => String(value).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

async function prepareFeaturedImage(file: File): Promise<File> {
    if (file.type === 'image/gif' || file.size < 700_000) return file

    const bitmap = await createImageBitmap(file)
    const maxEdge = 1600
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return file

    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()

    const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, 'image/jpeg', 0.82)
    })
    if (!blob) return file

    const name = file.name.replace(/\.[^.]+$/, '') || 'featured'
    return new File([blob], `${name}.jpg`, { type: 'image/jpeg' })
}
