import "server-only";
import { prisma } from "./prisma";
import { getEmailer, notifyOrderEvent } from "./email";
import { renderStaffAlert } from "./email/staff-templates";
import { getBool, getEmails } from "./settings";
import { TURNAROUND_LABEL } from "./pricing";
import { escapeHtml } from "./chat";
import { rateLimit } from "./rate-limit";
import type { OrderEmailEvent } from "./email/types";
import { isReservedTestEmail } from "@/lib/test-account";
import { ORDER_STAFF_ALERT, staffAlertOutcome, type StaffAlertStatus } from "./staff-alert-status";

async function recordStaffAlert(orderIds: string[], status: StaffAlertStatus) {
  if (!orderIds.length) return;
  try {
    await prisma.auditLog.createMany({
      data: orderIds.map(targetId=>({action:ORDER_STAFF_ALERT,targetType:"order",targetId,meta:{status}})),
    });
  } catch { console.warn("[notify] could not record staff alert status"); }
}


const APP_URL = process.env.AUTH_URL ?? "http://localhost:3000";

/**
 * Load an order + its owner and send the lifecycle email for `event`.
 * Best-effort: logs and swallows errors so it never breaks the request.
 */
export async function notifyForOrder(orderId: string, event: OrderEmailEvent): Promise<void> {
  try {
    // Owner can disable customer lifecycle emails from admin Settings.
    if (!(await getBool("order_emails_enabled"))) return;

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { user: { select: { email: true, name: true, isTestAccount: true } } },
    });
    if (!order?.user?.email || order.user.isTestAccount || isReservedTestEmail(order.user.email)) return;

    const res = await notifyOrderEvent(event, {
      toEmail: order.user.email,
      toName: order.user.name,
      displayId: order.displayId,
      address: order.address,
      orderUrl: `${APP_URL}/dashboard`,
      priceUsd: order.priceUsd,
      etaLabel: order.turnaround ? TURNAROUND_LABEL[order.turnaround] ?? null : null,
    });
    if (!res.ok) console.warn(`[notify] ${event} for ${order.displayId} failed: ${res.error}`);
  } catch (e) {
    console.warn(`[notify] ${event} for ${orderId} threw: ${(e as Error).message}`);
  }
}

/**
 * Staff alert for every new order (separate from the customer lifecycle
 * email above). Recipients: order_alert_emails → lead_alert_emails.
 * Best-effort: never throws, never blocks the order response.
 */
export async function alertNewOrder(orderId: string): Promise<void> {
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { user: { select: { email: true, name: true, isTestAccount: true } } },
    });
    if (!order || order.user?.isTestAccount || (order.user?.email && isReservedTestEmail(order.user.email))) return;

    let recipients = await getEmails("order_alert_emails");
    if (recipients.length === 0) recipients = await getEmails("lead_alert_emails");
    if (recipients.length === 0) return recordStaffAlert([orderId],"no_recipient");

    // Same per-instance ceiling pattern as chat alerts: an order-creation
    // flood must not become a staff-inbox flood / email bill.
    const cap = rateLimit("order:alerts:global", 30, 3_600_000);
    if (!cap.ok) {
      console.warn("[notify] new-order alert cap reached — suppressing staff email");
      return recordStaffAlert([orderId],"throttled");
    }

    const who = order.user?.name || order.user?.email || "A customer";
    const price = order.priceUsd != null ? `$${(order.priceUsd / 100).toFixed(2)}` : "—";
    const eta = TURNAROUND_LABEL[order.turnaround] ?? order.turnaround;
    const ordersUrl = `${APP_URL}/admin/orders`;

    const emailer = getEmailer();
    const outcomes = await Promise.allSettled(
      recipients.map((to) =>
        emailer.send(renderStaffAlert({
          to, subject:"New RoofDrafts order "+order.displayId, category:"Order activity",
          title:"New order "+order.displayId, summary:who+" submitted a roof order.",
          details:[["Property",order.address],["Report",order.reportType+" · "+eta],["Quoted price",price]],
          url:ordersUrl,action:"View new orders",
        }))
      )
    );
    await recordStaffAlert([orderId],staffAlertOutcome(outcomes));
  } catch (e) {
    await recordStaffAlert([orderId],"not_confirmed");
    console.warn(`[notify] new-order alert for ${orderId} threw: ${(e as Error).message}`);
  }
}

/** One staff alert and one customer receipt per committed batch, never on replay. */
export async function alertBulkOrders(displayIds: string[], customer: string, email: string | null, orderIds: string[]): Promise<void> {
  try {
    if (email && isReservedTestEmail(email)) return;
    const first = orderIds.length ? await prisma.order.findUnique({
      where: { id: orderIds[0] }, select: { user: { select: { isTestAccount: true } } },
    }) : null;
    if (!first || first.user.isTestAccount) return;
    let staff = await getEmails("order_alert_emails");
    if (!staff.length) staff = await getEmails("lead_alert_emails");
    const wantsReceipt = !!email && await getBool("order_emails_enabled");
    const sender = getEmailer();
    const label = displayIds.length + (displayIds.length===1 ? " roof order" : " roof orders");
    const ids = displayIds.join(", ");
    const ceiling = rateLimit("order:alerts:global", 30, 3_600_000);
    const notes: ReturnType<typeof sender.send>[] = [];
    if (ceiling.ok) for(const to of staff) notes.push(sender.send(renderStaffAlert({
      to,subject:"New Roofdrafts batch: "+label,category:"Order activity",title:"New batch: "+label,
      summary:customer+" submitted "+label+".",details:[["Order numbers",ids]],url:APP_URL+"/admin/orders",action:"View batch orders",
    })));
    const teamCount=notes.length;
    if(wantsReceipt && email) notes.push(sender.send({
      to:email,subject:"Roofdrafts received your " + label,
      text:"Orders received: " + ids + "\nNo payment was taken at submission.\nView: " + APP_URL + "/dashboard",
      html:"<p>Orders received: " + escapeHtml(ids) + "</p><p>No payment was taken at submission.</p><p><a href=\"" + escapeHtml(APP_URL+"/dashboard") + "\">Your reports</a></p>"
    }));
    const outcomes=await Promise.allSettled(notes);
    await recordStaffAlert(orderIds,!staff.length ? "no_recipient" : !ceiling.ok ? "throttled" : staffAlertOutcome(outcomes.slice(0,teamCount)));
    if(outcomes.some(x=>x.status==="rejected" || !x.value.ok)) console.warn("[bulk notify] one or more batch notifications failed");
  }catch{
    await recordStaffAlert(orderIds,"not_confirmed");
    console.warn("[bulk notify] unable to send batch notifications");
  }
}
