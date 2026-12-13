// Run: node test.mjs   (offline unit tests + live check against Base mainnet)
import assert from "node:assert/strict";
import { keccak256, selector, loadBoard, DEFAULT_RPCS, fmtUsdc, relTime, decodeTask } from "./lib.js";
const hx = (u) => Buffer.from(u).toString("hex");
assert.equal(hx(keccak256(new Uint8Array())), "c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470");
assert.equal(hx(keccak256(new TextEncoder().encode("abc"))), "4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45");
assert.equal(selector("transfer(address,uint256)"), "0xa9059cbb");
assert.equal(keccak256(new Uint8Array(300)).length, 32); // multi-block
assert.equal(fmtUsdc(15000000n), "15"); assert.equal(fmtUsdc(1500000n), "1.5"); assert.equal(fmtUsdc(5n), "0.000005");
assert.equal(relTime(1000, 1000 + 7200), "2h ago"); assert.equal(relTime(1000 + 90, 1000), "in 1m");
assert.throws(() => decodeTask("0x00", 1));
console.log("unit tests ok");
const b = await loadBoard(DEFAULT_RPCS, { onStatus: console.error });
console.log(b.version, "nextTaskId", b.nextTaskId);
assert.ok(b.version.startsWith("SICEscrow"));
assert.ok(b.nextTaskId >= 5, "tasks 1-4 should exist");
for (const id of [1, 2, 3, 4]) {
  const t = b.tasks[id - 1]; assert.equal(t.id, id); assert.ok(t.statusCode >= 1 && t.amount >= 0n && t.poster !== "0x" + "0".repeat(40));
  console.log(id, t.status, fmtUsdc(t.amount), "USDC", t.poster, t.specHash.slice(0, 12));
}
console.log("live checks ok");
