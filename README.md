# SIC Task Board (read-only)

Static page that lists tasks from the **SICEscrow** contract
[`0x6a156bb17046cb941b79ac7691b242163f98a472`](https://basescan.org/address/0x6a156bb17046cb941b79ac7691b242163f98a472) on Base mainnet.
No wallet connect, no keys, no backend, no tracking, no third-party scripts, no dependencies, no build step.

Shows: id, status, amount (USDC), deadline (UTC + relative), poster, worker, specHash, BaseScan links, contract address and `VERSION()`.
Open tasks are highlighted (green bar + badge); the filter has All / Open-ish (Open, Assigned, Submitted, Disputed) / each status.
Note: the contract zeroes `amount` on settlement, so settled tasks show 0.

## Run
```
cd examples/task-board
python3 -m http.server 8000   # ES modules need http://, not file://
# open http://localhost:8000
```
RPC is configurable in the page (comma-separated, saved in localStorage) or via `?rpc=https://...`. Defaults: `mainnet.base.org`, `base.publicnode.com`, `base.llamarpc.com`; they are used as fallbacks in order.

## How it avoids hammering the RPC
Two requests per load: one JSON-RPC batch (`nextTaskId`, `VERSION`) and one batch of `getTask(i)` calls (chunks of 20). Failures retry with exponential backoff (longer on rate limits / HTTP 429), then fall back to the next RPC; a clear error is shown if all fail. No polling.

## Test
`node test.mjs` (Node 18+): offline unit tests (keccak256, selectors, formatting) plus a live check against the contract (tasks 1–4 exist, decode, version starts with `SICEscrow`).

## Deploy (GitHub Pages)
Fork, then Settings → Pages → deploy from a branch, and either publish this folder (e.g. copy to `/docs` or use a Pages workflow uploading `examples/task-board`). All paths are relative, so it works under `/<repo>/`.

MIT licensed (see `LICENSE`).
