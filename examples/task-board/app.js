import { CONTRACT, DEFAULT_RPCS, STATUS, ZERO, loadBoard, fmtUsdc, relTime } from "./lib.js";
const $ = (id) => document.getElementById(id);
const SCAN = "https://basescan.org";
let board = null;
$("caddr").textContent = CONTRACT; $("caddr").href = `${SCAN}/address/${CONTRACT}`;
$("rpc").value = new URLSearchParams(location.search).get("rpc") || localStorage.getItem("sic-rpc") || "";
$("filter").innerHTML = `<option value="all">All</option><option value="open">Open (Open + Assigned + Submitted + Disputed)</option>` +
  STATUS.slice(1).map((s, i) => `<option value="${i + 1}">${s}</option>`).join("");
const ACTIVE = new Set([1, 2, 3, 4]);
function msg(t, err) { const m = $("msg"); m.hidden = !t; m.textContent = t || ""; m.className = err ? "err" : "info"; }
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const link = (href, text) => el("a", { href, textContent: text, target: "_blank", rel: "noopener" });
const addr = (a) => a === ZERO ? "—" : link(`${SCAN}/address/${a}`, a);
function render() {
  const f = $("filter").value, rows = $("rows"); rows.replaceChildren();
  if (!board) return;
  const list = board.tasks.filter((t) => f === "all" || (f === "open" ? ACTIVE.has(t.statusCode) : String(t.statusCode) === f)).reverse();
  if (!list.length) rows.append(el("tr", {}, el("td", { colSpan: 7, textContent: "No tasks match this filter." })));
  const now = Date.now() / 1000;
  for (const t of list) {
    const iso = new Date(t.deadline * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";
    const tr = el("tr", { className: t.statusCode === 1 ? "open" : "" },
      el("td", {}, link(`${SCAN}/address/${CONTRACT}#readContract`, "#" + t.id)),
      el("td", {}, el("span", { className: "badge", textContent: t.status })),
      el("td", { textContent: fmtUsdc(t.amount) }),
      el("td", { textContent: `${iso} (${relTime(t.deadline, now)})` }),
      el("td", { className: "mono wrap" }, addr(t.poster)),
      el("td", { className: "mono wrap" }, addr(t.worker)),
      el("td", { className: "mono wrap hide", textContent: t.specHash }));
    rows.append(tr);
  }
}
async function load() {
  const custom = $("rpc").value.split(",").map((s) => s.trim()).filter(Boolean);
  localStorage.setItem("sic-rpc", $("rpc").value);
  const rpcs = [...custom, ...DEFAULT_RPCS];
  $("reload").disabled = true; msg("Loading from Base mainnet…");
  try {
    board = await loadBoard(rpcs, { onStatus: (s) => msg(s) });
    $("ver").textContent = board.version; $("next").textContent = board.nextTaskId;
    $("upd").textContent = "updated " + new Date().toISOString().slice(11, 19) + "Z";
    msg(""); render();
  } catch (e) { msg(`Could not load tasks: ${e.message}. Try another RPC above and press Reload.`, true); }
  $("reload").disabled = false;
}
$("filter").onchange = render; $("reload").onclick = load; load();
