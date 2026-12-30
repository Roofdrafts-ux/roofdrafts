import type { OrderStatus } from "@/generated/prisma/enums";
import { CLIENT_PROGRESS, CLIENT_STEPS, clientDateTime } from "@/lib/client-reports";

export function ReportProgress({status,updatedAt}:{status:OrderStatus;updatedAt:Date}) {
  const current=CLIENT_STEPS.findIndex(step=>step.status===status);
  return <>
    <p>{CLIENT_PROGRESS[status]}</p>
    {current!==-1&&<ol aria-label="Report progress">
      {CLIENT_STEPS.map((step,i)=><li key={step.status} aria-current={i===current?"step":undefined} data-past={i<current?"true":undefined}>{step.label}</li>)}
    </ol>}
    <p className="rd-order-progress-time">Last updated <time dateTime={updatedAt.toISOString()}>{clientDateTime(updatedAt)}</time>.</p>
  </>;
}
