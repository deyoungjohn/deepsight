/**
 * Zero-dependency Solana Actions (Blinks v2.2) legacy Memo Transaction builder.
 * Produces a spec-compliant unsigned Solana mainnet transaction that Phantom,
 * Solflare, Backpack, and Dialect (dial.to) can simulate and sign directly.
 */

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const BASE58_MAP = new Map<string, number>(
  [...BASE58_ALPHABET].map((ch, idx) => [ch, idx])
);

/** SPL Memo Program v2 on Solana mainnet */
export const SPL_MEMO_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

export function decodeBase58(input: string): Uint8Array {
  const s = input.trim();
  if (!s) throw new Error("Empty Base58 string");

  let zeros = 0;
  while (zeros < s.length && s[zeros] === "1") zeros++;

  const size = Math.ceil((s.length * 733) / 1000) + 1;
  const b256 = new Uint8Array(size);
  let length = 0;

  for (let i = zeros; i < s.length; i++) {
    const val = BASE58_MAP.get(s[i]!);
    if (val === undefined) throw new Error(`Invalid Base58 character '${s[i]}'`);
    let carry = val;
    let j = 0;
    for (let k = size - 1; (carry !== 0 || j < length) && k >= 0; k--, j++) {
      carry += 58 * b256[k]!;
      b256[k] = carry % 256;
      carry = Math.floor(carry / 256);
    }
    length = j;
  }

  let it = size - length;
  while (it < size && b256[it] === 0) it++;

  const out = new Uint8Array(zeros + (size - it));
  out.fill(0, 0, zeros);
  let pos = zeros;
  while (it < size) out[pos++] = b256[it++]!;
  return out;
}

function encodeCompactU16(value: number): Uint8Array {
  const bytes: number[] = [];
  let rem = value >>> 0;
  for (;;) {
    let elem = rem & 0x7f;
    rem >>>= 7;
    if (rem === 0) {
      bytes.push(elem);
      break;
    }
    elem |= 0x80;
    bytes.push(elem);
  }
  return Uint8Array.from(bytes);
}

/**
 * Fetches a fresh Solana mainnet recentBlockhash for Blink transaction construction.
 */
export async function fetchSolanaRecentBlockhash(
  rpcUrl = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com"
): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3500);
  try {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getLatestBlockhash",
        params: [{ commitment: "finalized" }],
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
    const payload = (await res.json()) as {
      result?: { value?: { blockhash?: string } };
    };
    const bh = payload?.result?.value?.blockhash;
    if (!bh) throw new Error("Missing blockhash in RPC response");
    return bh;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Builds a valid unsigned legacy Solana transaction invoking the SPL Memo program
 * with the provided UTF-8 snapshot string, encoded as Base64 for Solana Actions POST responses.
 */
export function buildUnsignedSolanaMemoTransaction(
  payerAddress: string,
  recentBlockhash: string,
  memoText: string
): string {
  const payerBytes = decodeBase58(payerAddress);
  if (payerBytes.length !== 32) {
    throw new Error("Invalid Solana payer public key length");
  }
  const blockhashBytes = decodeBase58(recentBlockhash);
  if (blockhashBytes.length !== 32) {
    throw new Error("Invalid Solana recentBlockhash length");
  }
  const memoProgramBytes = decodeBase58(SPL_MEMO_PROGRAM_ID);
  const memoData = Buffer.from(memoText.slice(0, 480), "utf8");

  // 1 signature slot (64 zero bytes placeholder for fee payer)
  const sigCount = encodeCompactU16(1);
  const emptySig = new Uint8Array(64);

  // Message header: 1 required signature, 0 readonly signed, 1 readonly unsigned (Memo program)
  const header = Uint8Array.from([1, 0, 1]);

  // Account keys: [payer (signer, writable), MemoProgram (readonly, unsigned)]
  const keyCount = encodeCompactU16(2);

  // 1 Compiled instruction: programIdIndex=1, accounts=[0], data=memoData
  const ixCount = encodeCompactU16(1);
  const ixProgramIdx = Uint8Array.from([1]);
  const ixAccLen = encodeCompactU16(1);
  const ixAccIndices = Uint8Array.from([0]);
  const ixDataLen = encodeCompactU16(memoData.length);

  const txBytes = Buffer.concat([
    sigCount,
    emptySig,
    header,
    keyCount,
    payerBytes,
    memoProgramBytes,
    blockhashBytes,
    ixCount,
    ixProgramIdx,
    ixAccLen,
    ixAccIndices,
    ixDataLen,
    memoData,
  ]);

  return txBytes.toString("base64");
}
