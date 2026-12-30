import { describe, expect, it, vi } from 'vitest';
import { NextRequest, type NextFetchEvent } from 'next/server';

const mockAuth = vi.hoisted(() => vi.fn());
vi.mock('next-auth', () => ({ default: () => ({ auth: mockAuth }) }));
import proxy from '@/proxy';

describe('Edge routing preserves Node-issued session cookies', () => {
  it('does not replace a valid session cookie when allowing a request', async () => {
    const response = new Response(null, { headers: { 'x-middleware-next': '1', 'set-cookie': '__Secure-authjs.session-token=rotated; Path=/; Secure; HttpOnly' } });
    mockAuth.mockResolvedValueOnce(response);
    const actual = await proxy(new NextRequest('https://roofdrafts.com/go'), {} as NextFetchEvent);
    expect(actual.headers.get('x-middleware-next')).toBe('1');
    expect(actual.headers.has('set-cookie')).toBe(false);
  });

  it('retains the denied-route redirect without clearing the session cookie', async () => {
    mockAuth.mockResolvedValueOnce(new Response(null, { status: 307, headers: { location: 'https://roofdrafts.com/auth/signin', 'set-cookie': '__Secure-authjs.session-token=; Max-Age=0; Path=/' } }));
    const actual = await proxy(new NextRequest('https://roofdrafts.com/admin'), {} as NextFetchEvent);
    expect(actual.status).toBe(307);
    expect(actual.headers.get('location')).toBe('https://roofdrafts.com/auth/signin');
    expect(actual.headers.has('set-cookie')).toBe(false);
  });
});
