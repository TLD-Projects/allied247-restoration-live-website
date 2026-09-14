import type { Metadata } from "next";

export const SITE_URL = "https://www.allied247-restoration.com";
export const SITE_NAME = "Allied 24/7 Restoration";
export const SITE_LOCALE = "en_US";
export const DEFAULT_OG_IMAGE = `${SITE_URL}/Favicon.svg`;

export const DEFAULT_KEYWORDS = [
  "Allied 24/7 Restoration",
  "restoration services Montana",
  "Kalispell restoration",
  "24/7 emergency restoration",
  "water damage restoration",
  "fire damage restoration",
  "mold remediation Montana",
  "property restoration Kalispell",
];

const SERVICE_KEYWORDS: Record<string, string[]> = {
  "water-restoration": [
    "water damage restoration",
    "flood cleanup",
    "emergency water extraction",
    "burst pipe cleanup",
    "water restoration contractor",
  ],
  "fire-restoration": [
    "fire damage restoration",
    "smoke damage cleanup",
    "soot removal",
    "fire restoration contractor",
  ],
  "mold-remediation": [
    "mold remediation",
    "mold removal",
    "mold inspection",
    "black mold cleanup",
  ],
  "multi-surface-cleaning": [
    "multi surface cleaning",
    "specialty cleaning",
    "content cleaning",
    "restoration cleaning",
  ],
  "radon-mitigation": [
    "radon mitigation",
    "radon testing",
    "radon reduction system",
    "radon removal",
  ],
  reconstruction: [
    "property reconstruction",
    "structural repair",
    "home rebuilding",
    "restoration reconstruction",
  ],
  "damage-restoration": [
    "damage restoration",
    "property damage repair",
    "emergency restoration services",
  ],
};

const CITY_LABELS: Record<string, string> = {
  "bigfork-mt": "Bigfork MT",
  "columbia-falls-mt": "Columbia Falls MT",
  "kalispell-mt": "Kalispell MT",
  "lakeside-mt": "Lakeside MT",
  "whitefish-mt": "Whitefish MT",
};

const STATIC_PAGE_KEYWORDS: Record<string, string[]> = {
  "/": [
    "Allied 24/7 Restoration",
    "restoration contractor Kalispell",
    "emergency restoration Montana",
  ],
  "/about": [
    "about Allied 24/7 Restoration",
    "Kalispell restoration company",
    "Montana restoration experts",
  ],
  "/contact-us": [
    "contact Allied Restoration",
    "emergency restoration phone number",
    "restoration quote Kalispell",
  ],
  "/serving-areas": [
    "restoration service areas Montana",
    "Kalispell Whitefish Bigfork restoration",
    "Columbia Falls Lakeside restoration",
  ],
  "/service": [
    "restoration services Kalispell",
    "water fire mold restoration",
    "24 hour restoration contractor",
  ],
  "/blog": [
    "restoration blog",
    "water damage tips",
    "fire restoration advice",
  ],
};

type SocialCopy = {
  title?: string;
  description?: string;
};

export type PageMetadataInput = {
  path: string;
  title: string;
  description: string;
  keywords?: string | string[];
  noIndex?: boolean;
  images?: string[];
  openGraph?: SocialCopy & { type?: string };
  twitter?: SocialCopy & { card?: "summary" | "summary_large_image" | "player" | "app"; images?: string[] };
  type?: "website" | "article";
  publishedTime?: string;
  authors?: Metadata["authors"];
  creator?: string;
  publisher?: string;
};

export function absoluteUrl(path = "/"): string {
  if (!path || path === "/") {
    return SITE_URL;
  }

  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export function normalizeKeywords(keywords?: string | string[]): string[] {
  if (!keywords) {
    return [];
  }

  const values = Array.isArray(keywords) ? keywords : keywords.split(",");
  return values
    .map((keyword) => keyword.trim())
    .filter(Boolean)
    .filter((keyword, index, list) => list.indexOf(keyword) === index);
}

export function keywordsForPath(path: string, extra?: string | string[]): string[] {
  const normalizedPath = path === "/" ? "/" : path.replace(/\/$/, "");
  const keywords = [...DEFAULT_KEYWORDS];

  const staticKeywords = STATIC_PAGE_KEYWORDS[normalizedPath];
  if (staticKeywords) {
    keywords.push(...staticKeywords);
  }

  const serviceMatch = normalizedPath.match(/^\/service\/([^/]+)/);
  const serviceSlug = serviceMatch?.[1];
  if (serviceSlug && SERVICE_KEYWORDS[serviceSlug]) {
    keywords.push(...SERVICE_KEYWORDS[serviceSlug]);
  }

  const citySlug = normalizedPath.split("/").pop()?.toLowerCase();
  if (citySlug && CITY_LABELS[citySlug]) {
    const city = CITY_LABELS[citySlug];
    keywords.push(`${city} restoration`, `${city} emergency restoration`);

    if (serviceSlug && SERVICE_KEYWORDS[serviceSlug]?.[0]) {
      keywords.push(`${SERVICE_KEYWORDS[serviceSlug][0]} ${city}`);
    }
  }

  keywords.push(...normalizeKeywords(extra));

  return keywords.filter((keyword, index, list) => list.indexOf(keyword) === index);
}

function isPlaceholderCopy(value?: string): boolean {
  if (!value) {
    return true;
  }

  const lower = value.toLowerCase();
  return (
    lower.includes("junks butlers") ||
    lower.includes("junk butlers") ||
    lower.includes("glendale az") ||
    lower.includes("garbage &") ||
    lower.includes("junk clean") ||
    lower.includes("junk removal")
  );
}

function humanizeSlug(slug: string): string {
  return slug
    .replace(/-/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function titleFromPath(path: string): string {
  if (!path || path === "/") {
    return `${SITE_NAME} | Restoration Services in Montana`;
  }

  const label = path
    .split("/")
    .filter(Boolean)
    .map((segment) => CITY_LABELS[segment.toLowerCase()] || humanizeSlug(segment))
    .join(" - ");

  return `${label} | ${SITE_NAME}`;
}

function descriptionFromPath(path: string): string {
  const citySlug = path.split("/").pop()?.toLowerCase();
  const city = (citySlug && CITY_LABELS[citySlug]) || "Kalispell, MT and surrounding Montana communities";
  const serviceMatch = path.match(/^\/service\/([^/]+)/);
  const service = serviceMatch ? humanizeSlug(serviceMatch[1]).toLowerCase() : "restoration";

  return `${SITE_NAME} provides professional ${service} services in ${city}. Certified 24/7 emergency response for homes and businesses.`;
}

function resolveCopy(value: string | undefined, fallback: string): string {
  return isPlaceholderCopy(value) ? fallback : value!;
}

function indexableRobots(noIndex: boolean): Metadata["robots"] {
  if (noIndex) {
    return {
      index: false,
      follow: false,
      nocache: true,
      googleBot: {
        index: false,
        follow: false,
        noimageindex: true,
      },
    };
  }

  return {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  };
}

export function createPageMetadata({
  path,
  title,
  description,
  keywords,
  noIndex = false,
  images,
  openGraph,
  twitter,
  type = "website",
  publishedTime,
  authors = [{ name: SITE_NAME }],
  creator = SITE_NAME,
  publisher = SITE_NAME,
}: PageMetadataInput): Metadata {
  const canonical = absoluteUrl(path);
  const resolvedTitle = resolveCopy(title, titleFromPath(path));
  const resolvedDescription = resolveCopy(description, descriptionFromPath(path));
  const resolvedKeywords = noIndex
    ? normalizeKeywords(keywords)
    : keywordsForPath(path, keywords);
  const ogImages = (images?.length ? images : [DEFAULT_OG_IMAGE]).map((url) => ({
    url,
    alt: `${SITE_NAME} - ${resolvedTitle}`,
  }));
  const ogTitle = resolveCopy(openGraph?.title, resolvedTitle);
  const ogDescription = resolveCopy(openGraph?.description, resolvedDescription);
  const twitterTitle = resolveCopy(twitter?.title, resolvedTitle);
  const twitterDescription = resolveCopy(twitter?.description, resolvedDescription);

  return {
    title: resolvedTitle,
    description: resolvedDescription,
    keywords: resolvedKeywords,
    authors,
    creator,
    publisher,
    metadataBase: new URL(SITE_URL),
    robots: indexableRobots(noIndex),
    alternates: {
      canonical,
    },
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: canonical,
      siteName: SITE_NAME,
      locale: SITE_LOCALE,
      type,
      images: ogImages,
      ...(publishedTime ? { publishedTime } : {}),
    },
    twitter: {
      card: twitter?.card || "summary_large_image",
      title: twitterTitle,
      description: twitterDescription,
      images: images?.length ? images : [DEFAULT_OG_IMAGE],
    },
    category: "restoration services",
  };
}
