import type { Metadata } from "next";
import type { ReactNode } from "react";
import { createPageMetadata, SITE_NAME } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  path: "/admin",
  title: `Admin | ${SITE_NAME}`,
  description: "Private administration area for Allied 24/7 Restoration.",
  noIndex: true,
});

export default function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
