import { ReactNode } from 'react';
import { SEOData, ThemeData, LandingPageData } from '@/types/template';
import { absoluteUrl } from '@/lib/seo';

interface LayoutProps {
  children: ReactNode;
  title?: string;
  description?: string;
  theme?: ThemeData;
  seoData?: SEOData;
  landingPageData?: LandingPageData;
}

export default function Layout({ 
  children, 
  description = 'Professional business website template',
  seoData,
  landingPageData
}: LayoutProps) {
  const logoImage = landingPageData?.images?.find((img) => img.slotName === 'logo-image')?.imageUrl;
  const heroImage = landingPageData?.images?.find((img) => img.slotName === 'hero-image-1' || img.category === 'hero')?.imageUrl;
  const ogImage = logoImage || heroImage;
  
  const generateStructuredData = () => {
    if (!landingPageData) return null;
    
    const structuredData: Record<string, unknown> = {
      "@context": "https://schema.org",
      "@type": "LocalBusiness",
      "name": landingPageData.businessName,
      "description": seoData?.description || description,
      "url": seoData?.canonicalUrl || absoluteUrl("/"),
      "telephone": landingPageData.businessData?.phone,
      "email": landingPageData.businessData?.email,
      "address": landingPageData.businessData?.address ? {
        "@type": "PostalAddress",
        "streetAddress": landingPageData.businessData.address.street,
        "addressLocality": landingPageData.businessData.address.city,
        "addressRegion": landingPageData.businessData.address.state,
        "postalCode": landingPageData.businessData.address.zipCode
      } : undefined,
      "geo": landingPageData.businessData?.coordinates ? {
        "@type": "GeoCoordinates",
        "latitude": landingPageData.businessData.coordinates.latitude,
        "longitude": landingPageData.businessData.coordinates.longitude
      } : undefined,
      "openingHours": landingPageData.businessData?.businessHours?.filter(h => !h.isClosed).map(h => `${h.day} ${h.hours}`),
      "sameAs": landingPageData.businessData?.socialLinks?.map(link => link.url) || [],
      "areaServed": landingPageData.businessData?.serviceAreas?.map(area => ({
        "@type": "City",
        "name": area.city
      })) || [],
      "image": ogImage,
      "logo": logoImage
    };
    
    if (landingPageData.content?.services?.services) {
      structuredData["hasOfferCatalog"] = {
        "@type": "OfferCatalog",
        "name": "Services",
        "itemListElement": landingPageData.content.services.services.map((service, index) => ({
          "@type": "Offer",
          "name": service.name,
          "description": service.description,
          "price": service.price,
          "position": index + 1
        }))
      };
    }
    
    return JSON.stringify(structuredData);
  };

  const structuredData = generateStructuredData();
  
  return (
    <>
      {structuredData && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: structuredData
          }}
        />
      )}
      
      <div className="min-h-screen">
        {children}
      </div>
    </>
  );
}
