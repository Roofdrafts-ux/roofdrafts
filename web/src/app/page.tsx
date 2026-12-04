import { App } from "@/components/App";
import { SITE } from "@/lib/site";

// Structured data for rich search results (Organization + the report service).
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE.url}/#organization`,
      name: SITE.name,
      url: SITE.url,
      logo: `${SITE.url}/icon.svg`,
      description: SITE.description,
      sameAs: [`https://twitter.com/${SITE.twitter.replace(/^@/, "")}`],
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        telephone: "+1-817-713-1381",
        email: "support@roofdrafts.com",
        areaServed: "US",
      },
    },
    {
      "@type": "Service",
      "@id": `${SITE.url}/#service`,
      name: "Aerial roof-measurement report",
      provider: { "@id": `${SITE.url}/#organization` },
      areaServed: { "@type": "Country", name: "United States" },
      serviceType: "Roof measurement and estimating report",
      description:
        "Outsourced roof measurement, drafting and estimation support — area, squares, pitch and line lengths delivered as a PDF report, with a 6–10 hour target turnaround for standard residential reports.",
    },
    {
      "@type": "WebSite",
      "@id": `${SITE.url}/#website`,
      url: SITE.url,
      name: SITE.name,
      publisher: { "@id": `${SITE.url}/#organization` },
    },
  ],
};

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        // Static, trusted content — safe to inline.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <App />
    </>
  );
}
