import type {Metadata} from "next";
import Link from "next/link";
import {ArrowUpRight, Calculator, FileSearch, Layers3, Ruler, ShieldCheck, Waypoints} from "lucide-react";
import {roofTools} from "@/lib/roof-tool-catalog";
const title="Free Roofing & Insurance Estimate Tools";
const description="Five free Roofdrafts tools: estimate file viewer, roof area and pitch, supplement quantities, shingles and waste, and RCV/ACV depreciation.";
export const metadata:Metadata={title,description,alternates:{canonical:"/tools"},openGraph:{title,description,url:"/tools",type:"website"}};
const icons=[FileSearch,Waypoints,Layers3,Ruler,Calculator];
export default function ToolsHub(){
  return <main className="rt-wrap rt-main" id="content">
    <section className="rt-hero rt-hub-hero">
      <div className="rt-hero-copy"><p className="rt-kicker">ROOFDRAFTS / FIELD TOOLKIT</p><h1>Good estimates start with better inputs.</h1>
      <p>Five practical tools for roofing contractors and adjusters. Check a claim file, run the numbers, or scope your next report. No account needed.</p>
      <div className="rt-controls"><Link href="/tools/esx-xml-viewer" className="rt-button">Open estimate viewer <ArrowUpRight size={18} aria-hidden/></Link><span className="rt-privacy"><ShieldCheck size={19} aria-hidden/> Estimate files stay on your device</span></div></div>
      <div className="rt-hero-art" aria-hidden="true"><svg viewBox="0 0 390 250"><defs><pattern id="rgrid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M 20 0 L 0 0 0 20" fill="none" stroke="#8296aa" opacity=".3"/></pattern></defs><rect width="390" height="250" fill="url(#rgrid)"/><path d="M70 144L184 78L319 132L208 199Z M70 144L73 176L208 230L319 165L319 132 M184 78L176 30L319 132 M176 30L208 199L208 230" fill="none" stroke="#f4ba55" strokeWidth="2"/><g fill="#fbcb6e"><circle cx="70" cy="144" r="4"/><circle cx="176" cy="30" r="4"/><circle cx="319" cy="132" r="4"/><circle cx="208" cy="199" r="4"/></g><text x="15" y="23" fill="#d7e2f0" fontSize="11" fontFamily="monospace">FIELD NOTES / 05</text><text x="270" y="225" fill="#d7e2f0" fontSize="11" fontFamily="monospace">ILLUSTRATION</text></svg></div>
    </section>
    <section className="rt-directory" aria-label="Free roofing tools">
      {roofTools.map((tool,i)=>{const Icon=icons[i];return <Link key={tool.slug} className="rt-card rt-tool-link" href={`/tools/${tool.slug}`}>
        <span className="rt-card-top"><Icon size={24} aria-hidden/><span>{tool.label}</span></span>
        <h2>{tool.name}</h2><p>{tool.description}</p><span className="rt-card-cta">Open tool <ArrowUpRight size={16} aria-hidden/></span>
      </Link>})}
    </section>
    <section className="rt-strip"><div><h2>Need verified measurements?</h2><p>Choose a single report or upload a list of properties for bulk ordering.</p></div><div className="rt-controls"><Link className="rt-button" href="/?order=1">Order a report</Link><Link className="rt-button rt-outline" href="/order-multiple">Bulk orders</Link></div></section>
  </main>;
}
