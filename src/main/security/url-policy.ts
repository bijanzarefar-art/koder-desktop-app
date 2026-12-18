const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['https:']);

export function validateExternalUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid external URL');
  }
  if (!ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
    throw new Error(`Disallowed external URL protocol: ${parsed.protocol}`);
  }
  if (!parsed.hostname) {
    throw new Error('External URL must include a hostname');
  }
  return parsed;
}

export function isAllowedExternalUrl(rawUrl: string): boolean {
  try {
    validateExternalUrl(rawUrl);
    return true;
  } catch {
    return false;
  }
}

export function buildCspHeader(isDev: boolean): string {
  const scriptSrc = isDev ? "'self' 'unsafe-inline'" : "'self'";
  const connectSrc = isDev ? "'self' ws://localhost:* http://localhost:*" : "'self'";
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    `connect-src ${connectSrc}`,
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'none'",
  ].join('; ');
}
