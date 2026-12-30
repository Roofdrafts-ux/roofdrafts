import Link from "next/link";
import {ArrowUpRight,FileSearch,Ruler,ShieldCheck} from "lucide-react";
import "./roof-tools-feature.css";

export function RoofToolsFeature(){
  return <section className="rdft-feature" aria-labelledby="rdft-title">
    <div className="rdft-frame">
      <div className="rdft-copy">
        <p className="rdft-tag"><Ruler size={15} aria-hidden/> FIELD TOOLKIT · FREE TO USE</p>
        <h2 id="rdft-title">Check the numbers before you order.</h2>
        <p>Open an estimate file, trace a roof from a scaled reference, or work out materials and claim amounts. Start with the free tool. Order a verified report when you need one.</p>
        <Link className="rdft-link" href="/tools">Explore free roofing tools <ArrowUpRight aria-hidden size={18}/></Link>
      </div>
      <div className="rdft-notes">
        <p><FileSearch size={22} aria-hidden/><span><strong>Estimate viewer</strong><br/>Open supported .ESX and .XML files and export the parts you need.</span></p>
        <p><Ruler size={22} aria-hidden/><span><strong>Field calculators</strong><br/>Estimate area, pitch, waste, accessories and depreciation.</span></p>
        <p><ShieldCheck size={22} aria-hidden/><span><strong>Private by design</strong><br/>Files stay in your browser. No account required.</span></p>
      </div>
    </div>
  </section>;
}
