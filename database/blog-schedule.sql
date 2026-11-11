-- Hide scheduled posts from the public until published_at.
-- Run this in the Supabase SQL editor on the existing project.
-- Authenticated admins still read every post through the existing admin policy.

DROP POLICY IF EXISTS "Public can view published blog posts" ON blog_posts;
CREATE POLICY "Public can view published blog posts"
  ON blog_posts FOR SELECT
  USING (
    published = true
    AND (published_at IS NULL OR published_at <= now())
  );
