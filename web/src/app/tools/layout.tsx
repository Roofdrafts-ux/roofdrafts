import Link from "next/link";
import {ArrowUpRight} from "lucide-react";
import {roofTools} from "@/lib/roof-tool-catalog";
import "./roof-tools.css";

export default function ToolsLayout({children}:{children:React.ReactNode}){
  return <div className="rt-shell">
    <header className="rt-header">
      <div className="rt-wrap rt-header-content">
        <Link href="/" className="rt-brand"><img src="/assets/roofdrafts-mark.svg" width="38" height="38" alt=""/>Roofdrafts</Link>
        <Link className="rt-button rt-top-order" href="/?order=1"><span>Order roof report ($15)</span><ArrowUpRight size={17} aria-hidden/></Link>
      </div>
      <nav className="rt-wrap rt-nav" aria-label="RoofDrafts tools">
        <Link href="/tools">All tools</Link>{roofTools.map(tool=><Link key={tool.slug} href={`/tools/${tool.slug}`}>{tool.short}</Link>)}
      </nav>
    </header>
    {children}
    <footer className="rt-footer rt-wrap">
      <Link href="/" className="rt-brand">Roofdrafts</Link>
      <p>Roofdrafts Free Tools are independent utilities for viewing and calculating user-supplied estimate and roof geometry data. Not affiliated with or endorsed by Verisk Analytics or any third-party estimating software provider.</p>
      <div><Link href="/legal/privacy">Privacy</Link><Link href="/order-multiple">Bulk orders</Link><Link href="/dashboard">Track reports</Link></div>
    </footer>
  </div>;
}
