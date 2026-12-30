import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), findOrder: vi.fn(), stripeIntent: vi.fn() }));
vi.mock('@/lib/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/prisma', () => ({ prisma: { order: { findUnique: mocks.findOrder } } }));
vi.mock('@/lib/notify', () => ({ notifyForOrder: vi.fn(), alertNewOrder: vi.fn() }));
vi.mock('@/lib/org', () => ({ getCurrentMembership: vi.fn() }));
vi.mock('@/lib/stripe', () => ({ stripe: { paymentIntents: { create: mocks.stripeIntent } } }));
import { POST as order } from '@/app/api/orders/route';
import { POST as payment } from '@/app/api/stripe/payment-intent/route';

const request = (path: string, body: object = {}) => new NextRequest('http://localhost'+path,{ method:'POST',body:JSON.stringify(body),headers:{'content-type':'application/json'} });
describe('customer-only order and payment mutations', () => {
  it.each(['ESTIMATOR','VENDOR','QC_REVIEWER','ADMIN'])('rejects %s before mutation', async (role) => {
    mocks.auth.mockResolvedValue({user:{id:'fixture',role}});
    expect((await order(request('/api/orders',{address:'Synthetic fixture'}))).status).toBe(403);
    expect((await payment(request('/api/stripe/payment-intent',{orderId:'fixture'}))).status).toBe(403);
    expect(mocks.findOrder).not.toHaveBeenCalled();
    expect(mocks.stripeIntent).not.toHaveBeenCalled();
  });
  it('prevents internal test accounts from initiating live Stripe payments', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY','sk_live_fixture_only');
    try {
      mocks.auth.mockResolvedValue({user:{id:'fixture',role:'CUSTOMER'}});
      mocks.findOrder.mockResolvedValue({id:'order',userId:'fixture',user:{isTestAccount:true}});
      expect((await payment(request('/api/stripe/payment-intent',{orderId:'order'}))).status).toBe(403);
      expect(mocks.stripeIntent).not.toHaveBeenCalled();
    } finally {vi.unstubAllEnvs()}
  });
});
