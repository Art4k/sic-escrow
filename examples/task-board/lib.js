// Pure helpers: keccak256, ABI decoding, JSON-RPC batching. Works in browser and Node (ES module).
export const CONTRACT = "0x6a156bb17046cb941b79ac7691b242163f98a472";
export const DEFAULT_RPCS = ["https://mainnet.base.org", "https://base.publicnode.com", "https://base.llamarpc.com"];
export const STATUS = ["None", "Open", "Assigned", "Submitted", "Disputed", "Accepted", "Refunded", "Resolved", "Cancelled"];

// ---- keccak256 (BigInt, compact) ----
const M = (1n << 64n) - 1n;
const RC = [];
{ let r = 1; for (let i = 0; i < 24; i++) { let c = 0n; for (let j = 0; j < 7; j++) { if (r & 1) c |= 1n << BigInt((1 << j) - 1); r = (r << 1) ^ ((r & 0x80) ? 0x171 : 0); r &= 0xff; } RC.push(c); } }
const rot = (x, n) => n === 0n ? x : ((x << n) | (x >> (64n - n))) & M;
function f(s) {
  for (let round = 0; round < 24; round++) {
    const C = [], D = [];
    for (let x = 0; x < 5; x++) C[x] = s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20];
    for (let x = 0; x < 5; x++) D[x] = C[(x + 4) % 5] ^ rot(C[(x + 1) % 5], 1n);
    for (let i = 0; i < 25; i++) s[i] ^= D[i % 5];
    const B = new Array(25);
    let x = 1, y = 0, cur = s[1];
    // rho+pi
    const t = [...s]; let px = 1, py = 0; let carry = t[1];
    for (let i = 0; i < 24; i++) {
      const nx = py, ny = (2 * px + 3 * py) % 5;
      const tmp = t[nx + 5 * ny];
      B[nx + 5 * ny] = rot(carry, BigInt(((i + 1) * (i + 2) / 2) % 64));
      carry = tmp; px = nx; py = ny;
    }
    B[0] = s[0];
    for (let yy = 0; yy < 5; yy++) for (let xx = 0; xx < 5; xx++)
      s[xx + 5 * yy] = B[xx + 5 * yy] ^ (~B[(xx + 1) % 5 + 5 * yy] & M & B[(xx + 2) % 5 + 5 * yy]);
    s[0] ^= RC[round];
  }
}
export function keccak256(bytes) {
  const rate = 136, s = new Array(25).fill(0n);
  const padLen = rate - (bytes.length % rate);
  const p = new Uint8Array(bytes.length + padLen); p.set(bytes); p[bytes.length] ^= 0x01; p[p.length - 1] ^= 0x80;
  for (let o = 0; o < p.length; o += rate) {
    for (let i = 0; i < rate / 8; i++) { let v = 0n; for (let b = 7; b >= 0; b--) v = (v << 8n) | BigInt(p[o + i * 8 + b]); s[i] ^= v; }
    f(s);
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = Number((s[i >> 3] >> BigInt(8 * (i & 7))) & 0xffn);
  return out;
}
const hex = (u) => Array.from(u, (b) => b.toString(16).padStart(2, "0")).join("");
export const selector = (sig) => "0x" + hex(keccak256(new TextEncoder().encode(sig))).slice(0, 8);

// ---- ABI ----
const words = (h) => { h = h.replace(/^0x/, ""); const w = []; for (let i = 0; i < h.length; i += 64) w.push(h.slice(i, i + 64)); return w; };
export const encodeUint = (n) => BigInt(n).toString(16).padStart(64, "0");
export function decodeUint(h) { return BigInt("0x" + words(h)[0]); }
export function decodeString(h) {
  const d = h.replace(/^0x/, ""); const off = Number(BigInt("0x" + d.slice(0, 64))) * 2;
  const len = Number(BigInt("0x" + d.slice(off, off + 64))) * 2;
  const b = d.slice(off + 64, off + 64 + len).match(/../g) || [];
  return new TextDecoder().decode(Uint8Array.from(b.map((x) => parseInt(x, 16))));
}
// struct Task {address poster; address worker; uint256 amount; uint64 deadline; uint64 postedAt; uint64 submittedAt; uint16 feeBps; uint8 status; bytes32 specHash; bytes32 resultHash; bytes32 disputeReasonHash;}
export function decodeTask(h, id) {
  const w = words(h);
  if (w.length < 11) throw new Error("Unexpected getTask response length");
  const addr = (x) => "0x" + x.slice(24);
  const st = Number(BigInt("0x" + w[7]));
  return {
    id: Number(id), poster: addr(w[0]), worker: addr(w[1]), amount: BigInt("0x" + w[2]),
    deadline: Number(BigInt("0x" + w[3])), postedAt: Number(BigInt("0x" + w[4])), submittedAt: Number(BigInt("0x" + w[5])),
    feeBps: Number(BigInt("0x" + w[6])), statusCode: st, status: STATUS[st] ?? `Unknown(${st})`,
    specHash: "0x" + w[8], resultHash: "0x" + w[9],
  };
}
export const ZERO = "0x" + "0".repeat(40);
export function fmtUsdc(a) { const s = a.toString().padStart(7, "0"); const i = s.slice(0, -6), fr = s.slice(-6).replace(/0+$/, ""); return fr ? `${i}.${fr}` : i; }
export function relTime(ts, now = Date.now() / 1000) {
  const d = ts - now, a = Math.abs(d); const u = [["d", 86400], ["h", 3600], ["m", 60]];
  let s = "<1m"; for (const [n, v] of u) if (a >= v) { s = `${Math.floor(a / v)}${n}`; break; }
  return d >= 0 ? `in ${s}` : `${s} ago`;
}

// ---- RPC with fallback, retry/backoff, batching ----
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function post(url, body, signal) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });
  if (res.status === 429) { const e = new Error("rate limited (HTTP 429)"); e.rate = true; throw e; }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
// calls: [{to,data}] -> array of result hex (throws on any error). Sent as JSON-RPC batch(es) of <= chunk.
export async function batchCall(rpcs, calls, { chunk = 20, retries = 2, onStatus = () => {} } = {}) {
  const out = [];
  for (let i = 0; i < calls.length; i += chunk) {
    const part = calls.slice(i, i + chunk);
    const body = part.map((c, k) => ({ jsonrpc: "2.0", id: k, method: "eth_call", params: [{ to: c.to, data: c.data }, "latest"] }));
    let lastErr, done = false;
    for (const url of rpcs) {
      for (let a = 0; a <= retries && !done; a++) {
        try {
          const r = await post(url, body.length === 1 ? body[0] : body);
          const arr = (Array.isArray(r) ? r : [r]).sort((x, y) => x.id - y.id);
          if (arr.length !== part.length) throw new Error("incomplete batch response");
          const bad = arr.find((x) => x.error || typeof x.result !== "string");
          if (bad) { const e = new Error(bad.error?.message || "bad response"); e.rate = /rate|limit|too many/i.test(e.message); throw e; }
          out.push(...arr.map((x) => x.result)); done = true;
        } catch (e) {
          lastErr = e; onStatus(`${new URL(url).host}: ${e.message}${a < retries ? " – retrying" : " – trying next RPC"}`);
          if (a < retries) await sleep(500 * 2 ** a * (e.rate ? 2 : 1));
        }
      }
      if (done) break;
    }
    if (!done) throw new Error(`All RPC endpoints failed (last error: ${lastErr?.message})`);
  }
  return out;
}

export async function loadBoard(rpcs, { contract = CONTRACT, onStatus } = {}) {
  const [nextHex, verHex] = await batchCall(rpcs, [
    { to: contract, data: selector("nextTaskId()") }, { to: contract, data: selector("VERSION()") }], { onStatus });
  const next = Number(decodeUint(nextHex));
  const sel = selector("getTask(uint256)");
  const ids = Array.from({ length: Math.max(0, next - 1) }, (_, i) => i + 1);
  const res = await batchCall(rpcs, ids.map((id) => ({ to: contract, data: sel + encodeUint(id) })), { onStatus });
  return { version: decodeString(verHex), nextTaskId: next, tasks: res.map((h, i) => decodeTask(h, ids[i])) };
}
