import { unzipSync, zipSync } from 'fflate';

const MAGIC = new Uint8Array([0x44, 0x4e, 0x45, 0x4e, 0x43, 0x31]); // "DNENC1"
const MAGIC_R2 = new Uint8Array([0x44, 0x4e, 0x45, 0x4e, 0x43, 0x32]); // "DNENC2" (uniform R2 multipart parts)
export const E2EE_HEADER_LEN = 22; // 6B magic + 12B baseIv + 4B plainChunkSize
const HEADER_LEN = E2EE_HEADER_LEN;
const GCM_TAG_LEN = 16;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64u: string): Uint8Array {
  const padded = b64u.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64u.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function deriveChunkIv(baseIv: Uint8Array, chunkIndex: number): Uint8Array<ArrayBuffer> {
  const iv = new Uint8Array(12);
  iv.set(baseIv);
  const view = new DataView(iv.buffer);
  const tail = view.getUint32(8, false);
  view.setUint32(8, (tail ^ chunkIndex) >>> 0, false);
  return iv;
}

function buildAad(chunkIndex: number): Uint8Array<ArrayBuffer> {
  const encoded = new TextEncoder().encode(`DNENC1:${chunkIndex}`);
  const buf = new Uint8Array(encoded.length);
  buf.set(encoded);
  return buf;
}

export function isWebCryptoAvailable(): boolean {
  return typeof window !== 'undefined' && Boolean(window.crypto?.subtle);
}

export async function generateE2EEKey(): Promise<{
  key: CryptoKey;
  keyString: string;
}> {
  if (!isWebCryptoAvailable()) {
    throw new Error('End-to-end encryption requires HTTPS or localhost (Web Crypto API).');
  }
  const key = await window.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
  const raw = new Uint8Array(await window.crypto.subtle.exportKey('raw', key));
  return { key, keyString: bytesToBase64Url(raw) };
}

export async function importE2EEKey(keyString: string): Promise<CryptoKey> {
  if (!isWebCryptoAvailable()) {
    throw new Error('Decryption requires HTTPS or localhost (Web Crypto API).');
  }
  const raw = base64UrlToBytes(keyString.trim());
  if (raw.length !== 32) {
    throw new Error('Invalid decryption key length.');
  }
  const rawBuf = new Uint8Array(raw.length);
  rawBuf.set(raw);
  return window.crypto.subtle.importKey(
    'raw',
    rawBuf,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
}

export function createBaseIv(): Uint8Array<ArrayBuffer> {
  const iv = new Uint8Array(12);
  window.crypto.getRandomValues(iv);
  return iv;
}

export async function encryptFileChunk(
  plainBytes: Uint8Array,
  chunkIndex: number,
  key: CryptoKey,
  baseIv: Uint8Array,
  plainChunkSize: number,
  uniformPartLength = false
): Promise<Uint8Array<ArrayBuffer>> {
  const plainCopy = new Uint8Array(plainBytes.length);
  plainCopy.set(plainBytes);
  const iv = deriveChunkIv(baseIv, chunkIndex);
  const aad = buildAad(chunkIndex);

  const cipherBuf = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad, tagLength: 128 },
    key,
    plainCopy
  );
  const cipherBytes = new Uint8Array(cipherBuf);

  if (chunkIndex === 0) {
    const out = new Uint8Array(HEADER_LEN + cipherBytes.length);
    out.set(uniformPartLength ? MAGIC_R2 : MAGIC, 0);
    out.set(baseIv, 6);
    new DataView(out.buffer).setUint32(18, plainChunkSize >>> 0, false);
    out.set(cipherBytes, HEADER_LEN);
    return out;
  }

  return cipherBytes;
}

function matchesMagic(bytes: Uint8Array, magic: Uint8Array): boolean {
  for (let i = 0; i < magic.length; i++) {
    if (bytes[i] !== magic[i]) return false;
  }
  return true;
}

export async function decryptFileBuffer(
  encryptedBuf: ArrayBuffer,
  key: CryptoKey
): Promise<Uint8Array> {
  const bytes = new Uint8Array(encryptedBuf);
  if (bytes.length < HEADER_LEN + GCM_TAG_LEN) {
    throw new Error('Encrypted payload is truncated or invalid.');
  }
  const isUniformR2 = matchesMagic(bytes, MAGIC_R2);
  if (!isUniformR2 && !matchesMagic(bytes, MAGIC)) {
    throw new Error('Missing E2EE envelope header.');
  }

  const baseIv = bytes.slice(6, 18);
  const plainChunkSize = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(
    18,
    false
  );
  if (plainChunkSize === 0) {
    throw new Error('Invalid chunk size in encrypted header.');
  }

  const maxEncChunkSize = plainChunkSize + GCM_TAG_LEN;
  const plainParts: Uint8Array[] = [];
  let offset = HEADER_LEN;
  let chunkIndex = 0;
  let totalPlainLen = 0;

  while (offset < bytes.length) {
    const frameBudget =
      isUniformR2 && chunkIndex === 0 ? maxEncChunkSize - HEADER_LEN : maxEncChunkSize;
    const end = Math.min(offset + frameBudget, bytes.length);
    const encChunk = bytes.slice(offset, end);
    const iv = deriveChunkIv(baseIv, chunkIndex);
    const aad = buildAad(chunkIndex);

    const decBuf = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: aad, tagLength: 128 },
      key,
      encChunk
    );
    const decBytes = new Uint8Array(decBuf);
    plainParts.push(decBytes);
    totalPlainLen += decBytes.length;

    offset = end;
    chunkIndex += 1;
  }

  const merged = new Uint8Array(totalPlainLen);
  let cursor = 0;
  for (const part of plainParts) {
    merged.set(part, cursor);
    cursor += part.length;
  }
  return merged;
}

export async function streamDecryptResponse(
  response: Response,
  key: CryptoKey,
  onPlainChunk: (plainBytes: Uint8Array, totalEncryptedLoaded: number) => Promise<void> | void
): Promise<void> {
  if (!response.body) {
    const buf = await response.arrayBuffer();
    const plain = await decryptFileBuffer(buf, key);
    await onPlainChunk(plain, buf.byteLength);
    return;
  }

  const reader = response.body.getReader();
  let pending: Uint8Array<ArrayBuffer> = new Uint8Array(0);
  let totalLoaded = 0;
  let headerParsed = false;
  let isUniformR2 = false;
  let baseIv: Uint8Array<ArrayBuffer> = new Uint8Array(12);
  let maxEncChunkSize = 0;
  let chunkIndex = 0;

  const appendBytes = (
    a: Uint8Array<ArrayBuffer>,
    b: Uint8Array
  ): Uint8Array<ArrayBuffer> => {
    const out = new Uint8Array(a.length + b.length);
    if (a.length > 0) out.set(a, 0);
    out.set(b, a.length);
    return out;
  };

  while (true) {
    const { value, done } = await reader.read();
    if (value && value.length > 0) {
      totalLoaded += value.length;
      pending = appendBytes(pending, value);
    }

    if (!headerParsed && pending.length >= HEADER_LEN) {
      isUniformR2 = matchesMagic(pending, MAGIC_R2);
      if (!isUniformR2 && !matchesMagic(pending, MAGIC)) {
        throw new Error('Missing E2EE envelope header.');
      }
      baseIv = pending.slice(6, 18);
      const plainChunkSize = new DataView(
        pending.buffer,
        pending.byteOffset,
        pending.byteLength
      ).getUint32(18, false);
      if (plainChunkSize === 0) {
        throw new Error('Invalid chunk size in encrypted header.');
      }
      maxEncChunkSize = plainChunkSize + GCM_TAG_LEN;
      pending = pending.slice(HEADER_LEN);
      headerParsed = true;
    }

    if (headerParsed) {
      while (true) {
        const expectedLen =
          isUniformR2 && chunkIndex === 0 ? maxEncChunkSize - HEADER_LEN : maxEncChunkSize;
        if (pending.length < expectedLen && !done) {
          break;
        }
        if (pending.length === 0) {
          break;
        }
        const takeLen = Math.min(expectedLen, pending.length);
        const encChunk = pending.slice(0, takeLen);
        pending = pending.slice(takeLen);

        const iv = deriveChunkIv(baseIv, chunkIndex);
        const aad = buildAad(chunkIndex);
        const decBuf = await window.crypto.subtle.decrypt(
          { name: 'AES-GCM', iv, additionalData: aad, tagLength: 128 },
          key,
          encChunk
        );
        await onPlainChunk(new Uint8Array(decBuf), totalLoaded);
        chunkIndex += 1;
        if (pending.length === 0) break;
      }
    }

    if (done) {
      if (!headerParsed) {
        throw new Error('Encrypted payload is truncated or invalid.');
      }
      break;
    }
  }
}

export async function decryptBundleZipBuffer(
  encryptedZipBuf: ArrayBuffer,
  key: CryptoKey
): Promise<Uint8Array<ArrayBuffer>> {
  const entries = unzipSync(new Uint8Array(encryptedZipBuf));
  const decryptedFiles: Record<string, Uint8Array> = {};

  for (const [name, content] of Object.entries(entries)) {
    const exactCopy = new Uint8Array(content.length);
    exactCopy.set(content);
    decryptedFiles[name] = await decryptFileBuffer(exactCopy.buffer, key);
  }

  const zipped = zipSync(decryptedFiles, { level: 0 });
  const result = new Uint8Array(zipped.length);
  result.set(zipped);
  return result;
}

export function extractKeyFromHash(hash: string): string {
  if (!hash) return '';
  const cleaned = hash.startsWith('#') ? hash.slice(1) : hash;
  const params = new URLSearchParams(cleaned);
  return params.get('key') || '';
}
