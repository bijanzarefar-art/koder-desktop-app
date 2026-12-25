import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildCspHeader, isAllowedExternalUrl, isAppPage, validateExternalUrl } from '../../src/main/security/url-policy';

describe('Electron security URL & CSP policy', () => {
  it('allows valid https URLs', () => {
    const url = validateExternalUrl('https://foldrun.io/docs?ref=desktop');
    expect(url.protocol).toBe('https:');
    expect(url.hostname).toBe('foldrun.io');
    expect(isAllowedExternalUrl('https://api.foldrun.io/v1/cli/authorize')).toBe(true);
  });

  it('rejects non-https protocols and malformed URLs', () => {
    expect(() => validateExternalUrl('http://foldrun.io')).toThrow(/Disallowed/);
    expect(() => validateExternalUrl('file:///etc/passwd')).toThrow(/Disallowed/);
    expect(() => validateExternalUrl('javascript:alert(1)')).toThrow(/Disallowed/);
    expect(() => validateExternalUrl('not-a-url')).toThrow(/Invalid/);
    expect(isAllowedExternalUrl('custom-scheme://open')).toBe(false);
  });

  it('builds a strict production CSP without unsafe-eval or remote scripts', () => {
    const prodCsp = buildCspHeader(false);
    expect(prodCsp).toContain("default-src 'self'");
    expect(prodCsp).toContain("script-src 'self'");
    expect(prodCsp).toContain("object-src 'none'");
    expect(prodCsp).toContain("frame-ancestors 'none'");
    expect(prodCsp).not.toContain('unsafe-eval');
  });

  it('lets the main window navigate only to the app itself', () => {
    const dev = 'http://localhost:5173';
    expect(isAppPage('http://localhost:5173/#/x', dev)).toBe(true);
    expect(isAppPage('http://localhost:5173.evil.com/', dev)).toBe(false);
    expect(isAppPage('http://localhost:51730/', dev)).toBe(false);

    const packaged = pathToFileURL(path.resolve('/Apps/Koder Desktop.app/index.html')).href;
    expect(isAppPage(`${packaged}#top`, packaged)).toBe(true);
    expect(isAppPage(pathToFileURL(path.resolve('/tmp/other.html')).href, packaged)).toBe(false);
    expect(isAppPage('https://foldrun.io/', packaged)).toBe(false);
    expect(isAppPage('not a url', packaged)).toBe(false);
  });
});
