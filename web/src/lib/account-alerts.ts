import { getEmailer } from "@/lib/email";
import { getEmails } from "@/lib/settings";
import { renderStaffAlert } from "@/lib/email/staff-templates";

/** Alert staff for a committed signup without exposing customer details to alert inboxes. */
export async function alertNewAccount(kind: "company" | "individual" | "google", lead?: {
  name?: string | null;
  email: string;
  companyName?: string | null;
  monthlyVolume?: string | null;
}): Promise<void> {
  try {
    const [accounts, leads] = await Promise.all([
      getEmails("account_alert_emails").catch(() => []),
      kind === "company" ? getEmails("lead_alert_emails").catch(() => []) : Promise.resolve([]),
    ]);
    const distinct = (list: string[]) => [...new Set(list.map(e=>e.trim().toLowerCase()).filter(Boolean))];
    const accountRecipients = distinct(accounts);
    const companyRecipients = distinct(leads).filter(e=>!accountRecipients.includes(e));
    if (accountRecipients.length + companyRecipients.length === 0) return;
    const companyLead = kind === "company" && lead;
    const accountLabel = kind === "google" ? "Google sign-in" : kind;

    const rows = [
      ["Name", lead?.name ?? "—"],
      ["Email", lead?.email ?? "—"],
      ["Company", lead?.companyName ?? "—"],
      ["Monthly volume", lead?.monthlyVolume ?? "—"],
    ];
    const subject = "New company lead: " + (lead?.companyName || lead?.name || lead?.email || "RoofDrafts");
    const emailer = getEmailer();
    const adminUrl = new URL("/admin/users", process.env.AUTH_URL ?? "https://roofdrafts.com").toString();
    const summary = kind === "google"
      ? "A new RoofDrafts account was created using Google sign-in."
      : "A new " + kind + " account was created on RoofDrafts.";
    const outcomes = await Promise.allSettled([
      ...accountRecipients.map(to=>emailer.send(renderStaffAlert({to,subject:"New RoofDrafts " + accountLabel + " account",
        category:"Account activity",title:kind==="google"?"New Google signup":"New "+kind+" account",summary,
        url:adminUrl,action:"View accounts" }))),
      ...(companyLead ? companyRecipients.map(to=>emailer.send(renderStaffAlert({to,subject,category:"Company signup",
        title:"New company signup",summary:"A company asked to set up a RoofDrafts account.",
        details:rows.map(([label,value])=>[label??"",value??""]),url:new URL("/admin/leads",adminUrl).toString(),action:"View company leads" }))) : []),
    ]);
    if(outcomes.some(x=>x.status==="rejected"||!x.value.ok)) console.warn("[signup] staff account alert not accepted");
  } catch {
    console.warn("[signup] staff account alert unavailable");
  }
}


/** Auth.js reports isNewUser only after successful OAuth account creation. */
export async function alertNewGoogleAccount(event:{account?:{provider?:string}|null;isNewUser?:boolean}) {
  if (event.isNewUser === true && event.account?.provider === "google") await alertNewAccount("google");
}
