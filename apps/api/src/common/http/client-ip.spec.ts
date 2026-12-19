import type { Request } from 'express';
import { proxySecretMatches, resolveClientIp } from './client-ip';

const SECRET = 'proxy-secret-placeholder-0123456789abcdef';
const req = (headers: Record<string, string>, ip = '172.70.1.1') => ({ headers, ip }) as unknown as Request;

describe('resolveClientIp (FOR-113)', () => {
  it('uses CF-Connecting-IP when the proxy secret matches', () => {
    expect(resolveClientIp(req({ 'x-tandem-proxy-secret': SECRET, 'cf-connecting-ip': '203.0.113.7' }), SECRET)).toBe('203.0.113.7');
    expect(resolveClientIp(req({ 'x-tandem-proxy-secret': SECRET, 'cf-connecting-ip': '2001:db8::1' }), SECRET)).toBe('2001:db8::1');
  });

  it('prefers X-Tandem-Client-IP when the proxy sends it', () => {
    const headers = { 'x-tandem-proxy-secret': SECRET, 'x-tandem-client-ip': '198.51.100.2', 'cf-connecting-ip': '172.71.0.9' };
    expect(resolveClientIp(req(headers), SECRET)).toBe('198.51.100.2');
  });

  it('ignores the forwarded IP without the right secret (no spoofing from direct callers)', () => {
    expect(resolveClientIp(req({ 'cf-connecting-ip': '203.0.113.7' }), SECRET)).toBe('172.70.1.1');
    expect(resolveClientIp(req({ 'x-tandem-proxy-secret': 'wrong', 'cf-connecting-ip': '203.0.113.7' }), SECRET)).toBe('172.70.1.1');
    expect(resolveClientIp(req({ 'x-tandem-proxy-secret': SECRET.slice(0, -1), 'cf-connecting-ip': '203.0.113.7' }), SECRET)).toBe('172.70.1.1');
  });

  it('ignores everything when no secret is configured (dev, tests)', () => {
    expect(resolveClientIp(req({ 'x-tandem-proxy-secret': '', 'cf-connecting-ip': '203.0.113.7' }), undefined)).toBe('172.70.1.1');
    expect(proxySecretMatches('', '')).toBe(false);
  });

  it('falls back to req.ip when the forwarded value is not an IP', () => {
    expect(resolveClientIp(req({ 'x-tandem-proxy-secret': SECRET, 'cf-connecting-ip': '203.0.113.7, 10.0.0.1' }), SECRET)).toBe('172.70.1.1');
    expect(resolveClientIp(req({ 'x-tandem-proxy-secret': SECRET, 'cf-connecting-ip': 'evil' }), SECRET)).toBe('172.70.1.1');
  });
});
