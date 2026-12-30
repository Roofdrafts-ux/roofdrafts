/** An order attached to an organization requires a current membership. */
export function customerOwnsOrder(
  order: { userId: string; organizationId: string | null },
  userId: string,
  currentOrganizationMembership: boolean,
): boolean {
  return order.organizationId ? currentOrganizationMembership : order.userId === userId;
}
