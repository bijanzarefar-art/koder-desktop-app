import fs from 'node:fs';
import path from 'node:path';

export interface SafeCryptoAdapter {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

export const SECRET_KEYS = {
  FOLDRUN_TOKEN: 'foldrun_token',
} as const;

export type SecretKeyName = (typeof SECRET_KEYS)[keyof typeof SECRET_KEYS] | `mcp:${string}`;

export class SecretStore {
  private cache: Record<string, string> = {};

  constructor(
    private readonly filePath: string,
    private readonly cryptoAdapter: SafeCryptoAdapter,
  ) {
    this.load();
  }

  private load(): void {
    if (!fs.existsSync(this.filePath)) {
      this.cache = {};
      return;
    }
    let text: string;
    try {
      text = fs.readFileSync(this.filePath, 'utf8');
    } catch {
      // A failed read says nothing about the file: keep it where it is.
      this.cache = {};
      return;
    }
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      raw = null;
    }
    if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
      this.cache = raw as Record<string, string>;
      return;
    }
    this.cache = {};
    try {
      // Set the unreadable file aside: the next setSecret would overwrite it.
      fs.renameSync(this.filePath, `${this.filePath}.corrupt`);
    } catch {
      // it stays where it is
    }
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    // Written beside and renamed over, so a crash midway leaves the old file whole.
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.cache, null, 2), { mode: 0o600 });
    try {
      fs.chmodSync(tmp, 0o600);
    } catch {
      // chmod best-effort on Windows
    }
    fs.renameSync(tmp, this.filePath);
  }

  setSecret(key: SecretKeyName, value: string): void {
    if (!value) {
      this.deleteSecret(key);
      return;
    }
    if (!this.cryptoAdapter.isEncryptionAvailable()) {
      throw new Error('OS Keychain / safeStorage encryption is unavailable on this host');
    }
    const encrypted = this.cryptoAdapter.encryptString(value);
    this.cache[key] = encrypted.toString('base64');
    this.persist();
  }

  getSecret(key: SecretKeyName): string | null {
    const encoded = this.cache[key];
    if (!encoded) return null;
    if (!this.cryptoAdapter.isEncryptionAvailable()) {
      return null;
    }
    try {
      return this.cryptoAdapter.decryptString(Buffer.from(encoded, 'base64'));
    } catch {
      return null;
    }
  }

  deleteSecret(key: SecretKeyName): void {
    if (key in this.cache) {
      delete this.cache[key];
      this.persist();
    }
  }

  listAllSecretValues(): string[] {
    const values: string[] = [];
    for (const key of Object.keys(this.cache)) {
      const val = this.getSecret(key as SecretKeyName);
      if (val && val.length >= 6) {
        values.push(val);
      }
    }
    return values;
  }
}

export function redactSecrets(input: string, secrets: string[]): string {
  let output = input;
  for (const secret of secrets) {
    if (secret && secret.length >= 6) {
      output = output.split(secret).join('[REDACTED]');
    }
  }
  return output;
}
