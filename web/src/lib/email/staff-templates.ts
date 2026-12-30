import { escapeHtml } from "../chat";
import type { EmailMessage } from "./types";

type StaffAlert = {
  to: string; subject: string; category: string; title: string; summary: string;
  url: string; action: string; details?: ReadonlyArray<readonly [string,string]>;
};

/** Staff-only, inline-styled markup compatible with Outlook and mobile mail. */
export function renderStaffAlert(a: StaffAlert): EmailMessage {
  const h=escapeHtml;
  const details=(a.details??[]).map(([k,v])=>
    '<tr><th scope="row" style="padding:8px 12px;text-align:left;color:#4c463b;font-size:13px;width:32%;border-bottom:1px solid #eee3d1;">'+h(k)+
    '</th><td style="padding:8px 12px;color:#17140f;font-size:14px;overflow-wrap:anywhere;border-bottom:1px solid #eee3d1;">'+h(v)+'</td></tr>').join("");
  const html='<!DOCTYPE html><html lang="en"><body style="margin:0;background:#faf6ed;color:#17140f;font-family:Arial,Helvetica,sans-serif;">'+
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px;">'+
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fffdf9;border:1px solid #e5d9c4;border-radius:12px;">'+
    '<tr><td style="background:#0f2d3a;color:#fff;padding:19px 24px;font-size:20px;font-weight:bold;">RoofDrafts</td></tr>'+
    '<tr><td style="padding:24px;">'+
    '<p style="margin:0 0 8px;color:#984121;font-size:13px;font-weight:bold;">'+h(a.category)+'</p>'+
    '<h1 style="margin:0 0 12px;color:#17140f;font-size:24px;line-height:1.25;">'+h(a.title)+'</h1>'+
    '<p style="margin:0 0 16px;color:#4c463b;font-size:15px;line-height:1.55;">'+h(a.summary)+'</p>'+
    (details?'<table width="100%" cellspacing="0" cellpadding="0" style="background:#faf6ed;border-radius:8px;margin-bottom:20px;">'+details+'</table>':'')+
    '<a href="'+h(a.url)+'" style="display:inline-block;padding:13px 18px;background:#a74726;color:#ffffff;font-weight:bold;text-decoration:none;border-radius:7px;">'+h(a.action)+'</a>'+
    '<p style="margin:20px 0 0;color:#595043;font-size:13px;line-height:1.5;">Internal RoofDrafts alert. Sign in to see or manage details.</p>'+
    '</td></tr></table></td></tr></table></body></html>';
  return {to:a.to,subject:a.subject,html,
    text:[a.title,a.summary,...(a.details??[]).map(([k,v])=>k+": "+v),a.action+": "+a.url,"Internal RoofDrafts alert."].join("\n\n")};
}
