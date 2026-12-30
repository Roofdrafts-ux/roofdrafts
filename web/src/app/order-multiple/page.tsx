import Link from "next/link";
import { auth } from "@/lib/auth";
import { getCurrentMembership } from "@/lib/org";
import { BulkOrderForm } from "@/components/BulkOrderForm";
import { RoofMark } from "@/components/primitives";
import "../dashboard/dashboard.css";
import "./bulk.css";

export const metadata = {title:"Order multiple roof reports — Roofdrafts"};
export const dynamic = "force-dynamic";

export default async function BulkOrderPage() {
  const session=await auth();
  const membership=session?.user.role==="CUSTOMER"?await getCurrentMembership(session.user.id):null;
  return <div className="rd-dash">
    <header className="rd-dash-header rd-bulk-header"><div className="rd-dash-header-inner">
      <Link href="/" className="rd-dash-brand"><RoofMark size={24}/><span className="rd-dash-brand-roof">roof</span><span className="rd-dash-brand-drafts">drafts</span></Link>
      <Link href={session?.user?"/dashboard":"/"} className="rd-dash-user">{session?.user?"Your reports":"Home"}</Link>
    </div></header>
    <main className="rd-dash-main rd-bulk">
      <h1 className="rd-dash-h1">Order multiple roof reports</h1>
      <p className="rd-dash-sub">Add up to 100 US residential properties. Review your batch before placing it; each roof gets its own order number. We confirm editable sketch format and delivery separately before you rely on a native file.</p>
      <BulkOrderForm signedIn={!!session?.user} canPlace={session?.user.role==="CUSTOMER"} organizationId={membership?.organizationId??null}
        organizationName={membership?.orgName??null} customerId={session?.user.id??null}/>
    </main>
  </div>;
}
