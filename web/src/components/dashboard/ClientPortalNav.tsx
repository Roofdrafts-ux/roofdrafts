import Link from "next/link";
import { ClipboardList, ReceiptText, ShieldCheck, Users } from "lucide-react";
import { RoofMark } from "@/components/primitives";
import { SignOutButton } from "@/components/dashboard/SignOutButton";
import { orgAtLeast, type CurrentMembership } from "@/lib/org";

export function ClientPortalNav({active, membership, user}:{
  active:"reports"|"billing"|"team"|"account"|"checkout";
  membership:CurrentMembership|null;
  user:string|null|undefined;
}) {
  const company=membership?.orgType==="COMPANY";
  const sections=[
    {key:"reports",href:"/dashboard",label:"Reports",icon:ClipboardList,visible:true},
    {key:"billing",href:"/dashboard/billing",label:"Billing",icon:ReceiptText,visible:!!company&&orgAtLeast(membership.role,"ADMIN")},
    {key:"team",href:"/dashboard/team",label:"Team",icon:Users,visible:!!company||active==="team"},
    {key:"account",href:"/dashboard/account",label:"Account",icon:ShieldCheck,visible:true},
  ];
  return <>
    <a className="rd-client-skip" href="#client-main">Skip to portal content</a>
    <header className="rd-dash-header rd-client-header" data-theme="light">
      <div className="rd-dash-header-inner">
        <Link href="/dashboard" className="rd-dash-brand" aria-label="RoofDrafts client portal">
          <RoofMark size={27}/>
          <span className="rd-client-wordmark">roof<span>drafts</span></span>
        </Link>
        <div className="rd-client-identity">
          <span className="rd-client-avatar" aria-hidden="true">{(company?membership.orgName:user)?.trim().charAt(0).toUpperCase()||"R"}</span>
          {company&&<span className="rd-dash-user">{membership.orgName}</span>}
          {!company&&user&&<span className="rd-dash-user">{user}</span>}
          <SignOutButton />
        </div>
        <nav className="rd-client-nav" aria-label="Client portal">
          {sections.filter(section=>section.visible).map(({key,href,label,icon:Icon})=>
            <Link href={href} key={key} aria-current={active===key?"page":undefined}>
              <Icon size={17} strokeWidth={1.8} aria-hidden="true"/>{label}
            </Link>)}
        </nav>
      </div>
    </header>
  </>;
}
