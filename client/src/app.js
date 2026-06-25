'use strict';
const $ = (id) => document.getElementById(id);
const api = (u, b) => fetch(u, b ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) } : undefined).then((r) => r.json());
const fmt = (n, d = 2) => (n == null || !isFinite(n)) ? '—' : (+n).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
const big = (n) => Math.abs(n) >= 1e6 ? fmt(n / 1e6, 2) + 'M' : Math.abs(n) >= 1e3 ? fmt(n / 1e3, 1) + 'K' : fmt(n, 0);
const ago = (ts) => { const s = Math.max(0, (Date.now() - ts) / 1000); return s < 60 ? Math.floor(s) + 's ago' : Math.floor(s / 60) + 'm ago'; };
function toast(m, err) { const t = $('toast'); t.textContent = m; t.className = 'toast on' + (err ? ' err' : ''); clearTimeout(toast._t); toast._t = setTimeout(() => t.className = 'toast', 2400); }

let M = null, A = null, tab = 'mint', reveal = false;
let wallet = localStorage.getItem('veil_w') || '';

function setConnected() { const b = $('connect'); b.textContent = wallet ? wallet.slice(0, 4) + '…' + wallet.slice(-4) : 'Connect'; }
$('connect').onclick = () => { if (wallet) $('waddr').value = wallet; $('wmodal').classList.add('on'); };
$('wmodal').onclick = (e) => { if (e.target.id === 'wmodal') $('wmodal').classList.remove('on'); };
$('wsave').onclick = async () => { const v = $('waddr').value.trim(); if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v)) return toast('invalid address', true); wallet = v; localStorage.setItem('veil_w', v); setConnected(); $('wmodal').classList.remove('on'); toast('file opened'); await loadAccount(); };
function needWallet() { if (!wallet) { $('wmodal').classList.add('on'); return true; } return false; }
$('cta-demo').onclick = () => $('demo').scrollIntoView({ behavior: 'smooth' });

// ---------- metrics ----------
async function loadMetrics() { M = await api('/api/metrics'); renderMetrics(); }
function renderMetrics() {
  if (!M) return;
  const pegEl = $('s-peg'); pegEl.textContent = '$' + fmt(M.vusdPrice, 4); pegEl.className = 'v peg ' + M.pegStatus;
  $('s-cr').textContent = fmt(M.cr * 100, 1) + '%';
  $('s-col').textContent = '$' + big(M.collateralUsd);
  $('s-sup').textContent = big(M.vusdSupply) + ' vUSD';
  $('s-shd').textContent = big(M.shielded.totalValue) + ' vUSD';
  if (M.mint) { $('cabar').style.display = 'flex'; $('ca-mint').textContent = M.mint; }
  $('feed').innerHTML = (M.feed.length ? M.feed : []).map((t) => {
    const right = t.type === 'private' ? '<span class="redact">█████</span>'
      : t.publicAmount != null ? fmt(t.publicAmount, 0) + ' vUSD' : '<span class="redact">████</span>';
    const ty = t.type === 'private' ? 'private' : t.type;
    return `<div class="r"><span class="ty ${t.type}">${ty}</span><span class="sg">${t.sig}</span><span class="am">${right}</span></div>`;
  }).join('') || '<div class="r"><span class="sg">no entries yet</span></div>';
}

// ---------- account ----------
async function loadAccount() { if (!wallet) { A = null; renderAccount(); return; } A = await api('/api/account', { wallet }); if (A.error) { toast(A.error, true); A = null; } renderAccount(); }
function renderAccount() {
  $('b-usdc').textContent = A ? fmt(A.usdc, 0) : '—';
  $('b-veil').textContent = A ? fmt(A.veil, 1) : '—';
  $('b-vusd').textContent = A ? fmt(A.vusd, 2) : '—';
  renderPriv();
  renderPanel();
}
function renderPriv() {
  const red = $('b-priv-red'), val = $('b-priv-val');
  if (reveal && A) { red.style.display = 'none'; val.style.display = ''; val.textContent = fmt(A.priv, 2); $('b-priv-eye').textContent = 'hide'; }
  else { red.style.display = ''; val.style.display = 'none'; $('b-priv-eye').textContent = 'reveal'; }
}
$('b-priv-eye').onclick = () => { reveal = !reveal; renderPriv(); };

// ---------- demo tabs ----------
document.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => { tab = b.dataset.tab; document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b)); renderPanel(); });
function renderPanel() {
  const p = $('panel'); const cr = M ? M.cr : 0.9, vp = M ? M.veilPrice : 0.85;
  if (tab === 'mint') {
    p.innerHTML = `<div class="note">Mint $1-pegged <b>vUSD</b> by posting <b>${fmt(cr * 100, 0)}% USDC collateral</b> and burning the <b>${fmt((1 - cr) * 100, 0)}% algorithmic share</b> in VEIL.</div>
      <div class="field"><input id="in" type="number" placeholder="0.00" min="0"><span class="u">vUSD</span></div>
      <div class="kv"><span>USDC collateral</span><b id="o1">—</b></div><div class="kv"><span>VEIL burned</span><b id="o2">—</b></div>
      <button class="btn wide" id="act" style="margin-top:14px">Mint vUSD</button>`;
    $('in').oninput = () => { const m = +$('in').value || 0; $('o1').textContent = fmt(m * cr, 2) + ' USDC'; $('o2').textContent = fmt((m * (1 - cr)) / vp, 2) + ' VEIL'; };
    $('act').onclick = () => doAct('/api/mint', { amount: +$('in').value }, (r) => `minted ${fmt(r.minted, 0)} vUSD`);
  } else if (tab === 'shield') {
    p.innerHTML = `<div class="note">Move public vUSD into the <b>shielded pool</b>. It becomes a note <b>encrypted only to you</b> — your balance reads <span class="redact">████</span> on-chain.</div>
      <div class="field"><input id="in" type="number" placeholder="0.00" min="0"><span class="u">vUSD</span><span class="mx" id="mx">MAX</span></div>
      <div class="kv"><span>Public vUSD available</span><b>${A ? fmt(A.vusd, 2) : '—'}</b></div>
      <button class="btn wide" id="act" style="margin-top:14px">Shield vUSD</button>`;
    $('mx').onclick = () => { if (A) $('in').value = A.vusd; };
    $('act').onclick = () => doAct('/api/shield', { amount: +$('in').value }, (r) => `shielded ${fmt(r.shielded, 2)} vUSD`);
  } else if (tab === 'send') {
    p.innerHTML = `<div class="note">Send shielded vUSD. The <b>amount and both parties are hidden</b> — the ledger records only a nullifier + a new commitment.</div>
      <div class="field"><input id="to" placeholder="recipient Solana address…" spellcheck="false"></div>
      <div class="field"><input id="in" type="number" placeholder="0.00" min="0"><span class="u">vUSD</span><span class="mx" id="mx">MAX</span></div>
      <div class="kv"><span>Your private balance</span><b>${A ? (reveal ? fmt(A.priv, 2) : '████') : '—'}</b></div>
      <button class="btn wide" id="act" style="margin-top:14px">Send privately</button>`;
    $('mx').onclick = () => { if (A) $('in').value = A.priv; };
    $('act').onclick = () => doAct('/api/send', { to: ($('to').value || '').trim(), amount: +$('in').value }, (r) => `sent ${fmt(r.sent, 2)} vUSD — privately`);
  } else {
    p.innerHTML = `<div class="note">Burn vUSD to recover your <b>${fmt(cr * 100, 0)}% USDC</b> plus the <b>${fmt((1 - cr) * 100, 0)}% VEIL</b> share. (Unshield private vUSD first to redeem it.)</div>
      <div class="field"><input id="in" type="number" placeholder="0.00" min="0"><span class="u">vUSD</span><span class="mx" id="mx">MAX</span></div>
      <div class="kv"><span>Public vUSD</span><b>${A ? fmt(A.vusd, 2) : '—'}</b></div>
      <div style="display:flex;gap:10px;margin-top:14px"><button class="btn ghost" id="act2" style="flex:1">Unshield</button><button class="btn" id="act" style="flex:1">Redeem</button></div>`;
    $('mx').onclick = () => { if (A) $('in').value = A.vusd; };
    $('act').onclick = () => doAct('/api/redeem', { amount: +$('in').value }, (r) => `redeemed ${fmt(r.redeemed, 0)} vUSD`);
    $('act2').onclick = () => doAct('/api/unshield', { amount: +$('in').value }, (r) => `unshielded ${fmt(r.unshielded, 2)} vUSD`);
  }
}
async function doAct(url, payload, msg) {
  if (needWallet()) return;
  if (!payload.amount) return toast('enter an amount', true);
  const r = await api(url, Object.assign({ wallet }, payload));
  if (r.error) return toast(r.error, true);
  A = r; renderAccount(); loadMetrics(); toast(msg(r));
}
$('ca-copy').onclick = () => { navigator.clipboard.writeText(M.mint); toast('copied'); };

(async function () { await api('/api/config'); setConnected(); await loadMetrics(); await loadAccount(); renderPanel(); setInterval(loadMetrics, 5000); })();
