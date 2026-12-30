// ════════════════════════════════════════════════════════════════
// Roofdrafts — marketing app shell (server component)
// Static sections render on the server; the OrderModalProvider client
// island owns the order-modal state, floating CTA, and chat widget.
// ════════════════════════════════════════════════════════════════
import { OrderModalProvider } from "./marketing/OrderModalProvider";
import { Nav } from "./marketing/Nav";
import { FAQ } from "./marketing/FAQ";
import { Hero, TrustBar, HowItWorks, Formats, ReportDiagrams } from "./Marketing";
import { SLA, Coverage, Pricing, CTAFooter } from "./Marketing2";
import { RoofToolsFeature } from "./marketing/RoofToolsFeature";

export function App() {
  return (
    <div className="rd-public"><OrderModalProvider>
      <a href="#content" className="rd-skip-link">Skip to content</a>
      <Nav />
      <main id="content">
        <Hero headline="Precision roof measurements," variant="default" />
        <TrustBar />
        <HowItWorks />
        <Formats />
        <ReportDiagrams />
        <RoofToolsFeature />
        <SLA />
        <Coverage />
        <Pricing />
        <FAQ />
        <CTAFooter />
      </main>
    </OrderModalProvider></div>
  );
}
