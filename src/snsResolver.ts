import crypto from "node:crypto";
import { TtlCache } from "./cache.js";

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const SOL_TLD_AUTHORITY = "58PwtjSDuFHuUkYjH9BYnnQKHfwo9reZhC2zMJv9JPkx";
const SPL_NAME_PROGRAM_ID = "namesLPneVptA9Z5rqUDD9tMTWEJwofgaYwp8cawRkX";
const DEFAULT_SOLANA_RPC = "https://api.mainnet-beta.solana.com";

// Ed25519 prime p = 2^255 - 19 and twisted Edwards constant d = -121665/121666 mod p
const ED25519_P = (1n << 255n) - 19n;
const ED25519_D =
  37095705934669439343138083508754565189542113879843219016388785533085940283555n;

const snsCache = new TtlCache<string | null>(15 * 60_000);

export function isSnsDomain(input: string): boolean {
  const s = input.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{0,62}\.(sol|sns)$/.test(s);
}

function base58Decode(str: string): Buffer {
  const bytes = [0];
  for (const ch of str) {
    const val = BASE58_ALPHABET.indexOf(ch);
    if (val < 0) throw new Error(`Invalid base58 character: ${ch}`);
    let carry = val;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j]! * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  for (const ch of str) {
    if (ch === "1") bytes.push(0);
    else break;
  }
  return Buffer.from(bytes.reverse());
}

function base58Encode(buf: Uint8Array): string {
  const digits = [0];
  for (const byte of buf) {
    let carry = byte;
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j]! << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let out = "";
  for (const byte of buf) {
    if (byte === 0) out += "1";
    else break;
  }
  for (let i = digits.length - 1; i >= 0; i--) {
    out += BASE58_ALPHABET[digits[i]!];
  }
  return out;
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let res = 1n;
  let b = ((base % mod) + mod) % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) res = (res * b) % mod;
    b = (b * b) % mod;
    e >>= 1n;
  }
  return res;
}

function isOnEd25519Curve(bytes32: Buffer): boolean {
  let y = 0n;
  for (let i = 0; i < 32; i++) {
    const b = i === 31 ? bytes32[i]! & 0x7f : bytes32[i]!;
    y |= BigInt(b) << BigInt(8 * i);
  }
  if (y >= ED25519_P) return false;
  const y2 = (y * y) % ED25519_P;
  const u = (y2 - 1n + ED25519_P) % ED25519_P;
  const v = (ED25519_D * y2 + 1n) % ED25519_P;
  const vInv = modPow(v, ED25519_P - 2n, ED25519_P);
  const x2 = (u * vInv) % ED25519_P;
  if (x2 === 0n) return (bytes32[31]! & 0x80) === 0;
  return modPow(x2, (ED25519_P - 1n) >> 1n, ED25519_P) === 1n;
}

function findProgramAddress(seeds: Buffer[], programId: Buffer): Buffer {
  const marker = Buffer.from("ProgramDerivedAddress");
  for (let nonce = 255; nonce >= 0; nonce--) {
    const hash = crypto
      .createHash("sha256")
      .update(Buffer.concat([...seeds, Buffer.from([nonce]), programId, marker]))
      .digest();
    if (!isOnEd25519Curve(hash)) return hash;
  }
  throw new Error("Unable to derive SNS Name Account PDA");
}

export function deriveSnsDomainKey(domain: string): string {
  const label = domain.trim().toLowerCase().replace(/\.(sol|sns)$/i, "");
  const hashed = crypto.createHash("sha256").update(`SPL Name Service${label}`).digest();
  const nameClass = Buffer.alloc(32);
  const solTld = base58Decode(SOL_TLD_AUTHORITY);
  const programId = base58Decode(SPL_NAME_PROGRAM_ID);
  return base58Encode(findProgramAddress([hashed, nameClass, solTld], programId));
}

/**
 * Resolves a Solana Name Service (.sol / .sns) domain directly onchain via Solana JSON-RPC.
 * Zero external runtime dependencies.
 */
export async function resolveSnsDomain(
  rawDomain: string,
  rpcUrl = process.env.SOLANA_RPC_URL || DEFAULT_SOLANA_RPC
): Promise<string | null> {
  const clean = rawDomain.trim().toLowerCase();
  if (!isSnsDomain(clean)) return null;

  return snsCache.getOrSet(clean, async () => {
    const domainKey = deriveSnsDomainKey(clean);
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getAccountInfo",
        params: [domainKey, { encoding: "base64" }],
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      throw new Error(`Solana RPC HTTP ${res.status} while resolving ${clean}`);
    }
    const json = (await res.json()) as {
      result?: { value?: { data?: [string, string] } | null };
    };
    const b64 = json?.result?.value?.data?.[0];
    if (!b64) return null;
    const data = Buffer.from(b64, "base64");
    if (data.length < 64) return null;
    // Bytes 32..64 of SPL Name Registry header store the 32-byte owner pubkey
    return base58Encode(data.subarray(32, 64));
  });
}
