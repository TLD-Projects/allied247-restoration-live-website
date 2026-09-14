import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createPageMetadata } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  path: "/service",
  title: "Service Not Found | Allied 24/7 Restoration",
  description: "This service page is no longer available.",
  noIndex: true,
});

// The project no longer uses dynamic service detail pages. This stub ensures the
// old /services/[id] route compiles cleanly and always returns 404, so all
// traffic should go through the new static service pages under /services.
export default function ServiceDetailPage() {
  notFound();
}
