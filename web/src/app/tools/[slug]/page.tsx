import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {ChevronRight,ShieldCheck} from "lucide-react";
import {roofTools} from "@/lib/roof-tool-catalog";
import {ToolFunnelLayout} from "@/components/ToolFunnelLayout";
const getTool=(slug:string)=>roofTools.find(tool=>tool.slug===slug);
export const dynamicParams=false;
export function generateStaticParams(){return roofTools.map(tool=>({slug:tool.slug}));}
export async function generateMetadata({params}:{params:Promise<{slug:string}>}):Promise<Metadata>{
  const tool=getTool((await params).slug);
  if(!tool)return {};
  const path=`/tools/${tool.slug}`;
  return {title:tool.name,description:tool.description,alternates:{canonical:path},openGraph:{title:tool.name,description:tool.description,url:path,type:"website"}};
}
export default async function ToolPage({params}:{params:Promise<{slug:string}>}){
  const tool=getTool((await params).slug);
  if(!tool)notFound();
  const url=`https://roofdrafts.com/tools/${tool.slug}`;
  const data={"@context":"https://schema.org","@graph":[
    {"@type":"SoftwareApplication",name:tool.name,description:tool.description,applicationCategory:"BusinessApplication",operatingSystem:"Any with a current browser",url,offers:{"@type":"Offer",price:"0",priceCurrency:"USD"}},
    {"@type":"FAQPage",mainEntity:tool.faqs.map(([name,text])=>({"@type":"Question",name,acceptedAnswer:{"@type":"Answer",text}}))},
  ]};
  return <main className="rt-wrap rt-main" id="content">
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(data).replace(/</g,"\\u003c")}}/>
    <div className="rt-crumb"><Link href="/tools">Free tools</Link><ChevronRight size={14} aria-hidden/>{tool.short}</div>
    <section className="rt-hero rt-tool-hero"><p className="rt-kicker">{tool.label}</p><h1>{tool.name}</h1><p>{tool.description}</p><span className="rt-privacy"><ShieldCheck size={18} aria-hidden/> No sign-in to use this tool</span></section>
    <ToolFunnelLayout slug={tool.slug}/>
    <section className="rt-card rt-faq"><p className="rt-kicker">FIELD NOTES</p><h2>Common questions</h2>{tool.faqs.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>
  </main>;
}
