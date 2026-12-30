import type { Role, OrderStatus } from "@/generated/prisma/enums";

type Actor = { id: string; role: Role };
type ScopedOrder = { assignedEstimatorId: string | null; assignedReviewerId: string | null; status: OrderStatus };

export const canDraft = (role: Role) => role === "ESTIMATOR" || role === "VENDOR" || role === "ADMIN";
export const canReview = (actor: Actor, order: ScopedOrder) =>
  actor.role === "QC_REVIEWER" && order.assignedReviewerId === actor.id &&
  order.assignedEstimatorId !== actor.id && order.status === "QA_REVIEW";
export const canEdit = (actor: Actor, order: ScopedOrder) =>
  canDraft(actor.role) && (actor.role === "ADMIN" || order.assignedEstimatorId === actor.id);
export const canReadWork = (actor: Actor, order: ScopedOrder) =>
  actor.role === "ADMIN" || canReview(actor, order) ||
  (canEdit(actor, order) && !["DELIVERED", "CANCELLED"].includes(order.status));
export const commercialDeliveryEnabled = () => false;
