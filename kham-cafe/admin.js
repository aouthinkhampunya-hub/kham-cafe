/* =========================================================
   CONFIG
   REQUIRE_LOGIN = false  -> ເປີດໜ້າແອັດມິນໄດ້ເລີຍ ບໍ່ຕ້ອງໃສ່ລະຫັດ
   REQUIRE_LOGIN = true   -> ຕ້ອງໃສ່ລະຫັດຜ່ານກ່ອນ (ADMIN_PASSWORD)
   ========================================================= */
const REQUIRE_LOGIN = false;
const ADMIN_PASSWORD = "siewcafe2026";
const AUTH_KEY = "siew_cafe_admin_auth";
const POLL_MS = 5000;
const STATUSES = ['ລໍຖ້າ', 'ກຳລັງເຮັດ', 'ສຳເລັດ', 'ຍົກເລີກ'];
const ACTIVE_STATUSES = ['ລໍຖ້າ', 'ກຳລັງເຮັດ'];
const IMG_MAX = 640;
const HISTORY_LIMIT = 200;
const TAB_SECTIONS = {
  orders: 'ordersSection',
  history: 'historySection',
  report: 'reportSection',
  menu: 'menuSection'
};
const PERIOD_LABELS = { 'today': 'ມື້ນີ້', '7d': '7 ວັນຫຼ້າສຸດ', '30d': '30 ວັນຫຼ້າສຸດ', 'all': 'ທັງໝົດ' };
const CAT_META = [
  { key: 'orange', label: 'ກາເຟ', color: 'var(--orange)' },
  { key: 'teal', label: 'ເຄື່ອງດື່ມເຢັນ', color: 'var(--teal)' },
  { key: 'pink', label: 'ເບເກີຣີ', color: 'var(--pink)' },
  { key: 'purple', label: 'ອາຫານວ່າງ', color: 'var(--purple)' },
  { key: 'other', label: 'ອື່ນໆ', color: '#9a9484' }
];
const CAT_ICONS = { orange: '☕', teal: '🧊', pink: '🥐', purple: '🍽️' };

let currentFilter = "all";
let currentTab = "orders";
let currentPeriod = "today";
let ordersTimer = null;
let lastOrdersJson = "";
let ordersCache = [];
let menuCache = [];
// undefined = ບໍ່ປ່ຽນຮູບ | '' = ລຶບຮູບ | 'data:...' = ຮູບໃໝ່
let pendingImage = undefined;

/* =========================================================
   LOGIN
   ========================================================= */
function tryLogin(){
  const val = document.getElementById('pwInput').value;
  if(val === ADMIN_PASSWORD){
    sessionStorage.setItem(AUTH_KEY, "1");
    showAdmin();
  } else {
    document.getElementById('loginError').textContent = "ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ";
  }
}

function logout(){
  sessionStorage.removeItem(AUTH_KEY);
  stopPolling();
  document.getElementById('adminShell').classList.remove('show');
  document.getElementById('loginScreen').style.display = 'flex';
  document.getElementById('pwInput').value = '';
}

function showAdmin(){
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('adminShell').classList.add('show');
  // ບໍ່ມີ login ກໍ່ບໍ່ຕ້ອງມີປຸ່ມອອກຈາກລະບົບ
  var logoutBtn = document.querySelector('.admin-logout');
  if(logoutBtn) logoutBtn.style.display = REQUIRE_LOGIN ? '' : 'none';
  renderMenu();
  fetchOrders();
  startPolling();
}

/* =========================================================
   TABS
   ========================================================= */
function switchTab(tab){
  currentTab = tab;
  Object.keys(TAB_SECTIONS).forEach(function(key){
    document.getElementById(TAB_SECTIONS[key]).style.display = key === tab ? 'block' : 'none';
  });
  document.querySelectorAll('.tab-btn').forEach(function(b){
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  if(tab === 'orders') renderLive();
  if(tab === 'history') renderHistory();
  if(tab === 'report') renderReport();
}

/* =========================================================
   ORDERS — ດຶງຈາກ server (/api/orders)
   ========================================================= */
function startPolling(){
  if(!ordersTimer) ordersTimer = setInterval(fetchOrders, POLL_MS);
}
function stopPolling(){
  if(ordersTimer){ clearInterval(ordersTimer); ordersTimer = null; }
  lastOrdersJson = "";
}

function setOrdersError(msg){
  document.getElementById('ordersError').textContent = msg;
}

async function fetchOrders(){
  try {
    const res = await fetch('/api/orders');
    if(!res.ok) throw new Error('bad response');
    const orders = await res.json();
    setOrdersError('');

    const json = JSON.stringify(orders);
    const changed = json !== lastOrdersJson;
    lastOrdersJson = json;
    ordersCache = orders;

    updateBadge();
    if(changed){
      if(currentTab === 'orders') renderLive();
      if(currentTab === 'history') renderHistory();
      if(currentTab === 'report') renderReport();
    }
  } catch(e){
    setOrdersError('ເຊື່ອມຕໍ່ server ບໍ່ໄດ້ — ກວດເບິ່ງວ່າ server ແລ່ນຢູ່ ແລະເປີດໜ້ານີ້ຜ່ານ http://localhost:3000/admin.html');
  }
}

function updateBadge(){
  const pending = ordersCache.filter(function(o){ return o.status === 'ລໍຖ້າ'; }).length;
  const badge = document.getElementById('orderBadge');
  badge.textContent = pending;
  badge.style.display = pending > 0 ? 'inline-flex' : 'none';
}

function isActiveOrder(o){
  return ACTIVE_STATUSES.indexOf(o.status) !== -1;
}

function statusClass(s){
  if(s === 'ລໍຖ້າ') return 'st-pending';
  if(s === 'ກຳລັງເຮັດ') return 'st-making';
  return 'st-done';
}

function pillClass(s){
  if(s === 'ລໍຖ້າ') return 'pill-pending';
  if(s === 'ກຳລັງເຮັດ') return 'pill-making';
  if(s === 'ສຳເລັດ') return 'pill-done';
  return 'pill-cancel';
}

function formatOrderTime(iso){
  const d = new Date(iso);
  if(isNaN(d.getTime())) return '';
  return d.toLocaleString('lo-LA', { hour:'2-digit', minute:'2-digit', day:'2-digit', month:'2-digit' });
}

function formatDateTime(iso){
  if(!iso) return '—';
  const d = new Date(iso);
  if(isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day:'2-digit', month:'2-digit', year:'numeric',
    hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:false
  });
}

function kip(n){
  return (Number(n) || 0).toLocaleString('en-US') + ' ກີບ';
}

/* =========================================================
   ໃບບິນແບບປັອບອັບ
   ========================================================= */
function ensureBillStyle(){
  if(document.getElementById('billStyle')) return;
  const st = document.createElement('style');
  st.id = 'billStyle';
  st.textContent = `
    @keyframes bmFade{from{opacity:0}to{opacity:1}}
    @keyframes bmPop{from{opacity:0;transform:translateY(18px) scale(.96)}to{opacity:1;transform:none}}
    #billModal{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;
      padding:20px;background:rgba(10,7,4,.74);backdrop-filter:blur(5px);animation:bmFade .2s ease}
    .bm-panel{display:flex;flex-direction:column;align-items:center;gap:16px;max-height:100%;
      animation:bmPop .28s cubic-bezier(.2,.9,.3,1.15)}
    .bm-paper{width:310px;max-width:100%;max-height:calc(100vh - 130px);overflow:auto;background:#fffdf8;color:#1a1a1a;
      border-radius:16px;padding:22px 20px;font-size:13px;line-height:1.5;
      box-shadow:0 24px 60px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.06)}
    .bm-shop{text-align:center;font-size:22px;font-weight:700}
    .bm-sub{text-align:center;font-size:12px;color:#6b6252}
    .bm-dash{border:0;border-top:1.5px dashed #bdb29c;margin:12px 0}
    .bm-queue{text-align:center;border:2px solid #1a1a1a;border-radius:14px;padding:8px 0 4px;margin:4px 0}
    .bm-queue small{display:block;font-size:12px;letter-spacing:.5px;color:#555}
    .bm-queue b{display:block;font-size:54px;line-height:1.15;font-weight:700}
    .bm-meta{display:flex;justify-content:space-between;font-size:12px;color:#555}
    .bm-paper table{width:100%;border-collapse:collapse}
    .bm-paper th{text-align:left;font-size:12px;color:#6b6252;font-weight:600;padding:2px 0}
    .bm-paper td{padding:3px 0;vertical-align:top}
    .bm-paper .r{text-align:right;white-space:nowrap}
    .bm-paper .c{text-align:center;white-space:nowrap;padding:0 6px}
    .bm-total{display:flex;justify-content:space-between;font-size:18px;font-weight:700}
    .bm-thanks{text-align:center;font-size:12px;color:#6b6252;margin-top:12px}
    .bm-actions{display:flex;gap:10px}
    .bm-btn{font-family:inherit;font-size:15px;padding:11px 26px;border-radius:999px;cursor:pointer;
      border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.1);color:#f5ecd9}
    .bm-btn.primary{background:#f5ecd9;color:#241d16;border-color:#f5ecd9;font-weight:700}
    .bm-btn:hover{filter:brightness(1.12)}
    @page{size:80mm auto;margin:0}
    @media print{
      body.printing-bill > *:not(#billModal){display:none!important}
      body.printing-bill #billModal{position:static;display:block;padding:0;background:none;
        backdrop-filter:none;animation:none}
      body.printing-bill .bm-panel{display:block;animation:none}
      body.printing-bill .bm-actions{display:none!important}
      body.printing-bill .bm-paper{width:80mm;max-width:none;max-height:none;overflow:visible;
        box-shadow:none;border-radius:0;padding:4mm;background:#fff}
    }`;
  document.head.appendChild(st);
}

function printBill(id){
  const o = ordersCache.find(function(x){ return x.id === id; });
  if(!o) return;
  ensureBillStyle();
  closeBill();

  const items = Array.isArray(o.items) ? o.items : [];
  const rows = items.map(function(i){
    const qty = Number(i.qty) || 0;
    const line = (Number(i.price) || 0) * qty;
    return '<tr><td>' + escapeHtml(i.name) + '</td><td class="c">× ' + qty +
           '</td><td class="r">' + line.toLocaleString('en-US') + '</td></tr>';
  }).join('');

  const wrap = document.createElement('div');
  wrap.id = 'billModal';
  wrap.innerHTML =
    '<div class="bm-panel">' +
      '<div class="bm-paper">' +
        '<div class="bm-shop">ຊິວ Café</div>' +
        '<div class="bm-sub">ຂອບໃຈທີ່ມາອຸດໜູນ</div>' +
        '<hr class="bm-dash">' +
        '<div class="bm-queue"><small>ເລກຄິວ</small><b>' + escapeHtml(o.queue) + '</b></div>' +
        '<div class="bm-meta"><span>' + formatDateTime(o.createdAt) + '</span></div>' +
        '<hr class="bm-dash">' +
        '<table><thead><tr><th>ລາຍການ</th><th class="c">ຈຳນວນ</th><th class="r">ລາຄາ</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table>' +
        '<hr class="bm-dash">' +
        '<div class="bm-total"><span>ລວມ</span><span>' + kip(o.total) + '</span></div>' +
        '<hr class="bm-dash">' +
        '<div class="bm-thanks">*** ຂອບໃຈ ແລະ ຍິນດີຕ້ອນຮັບໃໝ່ ***</div>' +
      '</div>' +
      '<div class="bm-actions">' +
        '<button class="bm-btn primary" onclick="printBillNow()">🖨️ ພິມບິນ</button>' +
        '<button class="bm-btn" onclick="closeBill()">ປິດ</button>' +
      '</div>' +
    '</div>';
  wrap.addEventListener('click', function(e){ if(e.target === wrap) closeBill(); });
  document.body.appendChild(wrap);
}

function printBillNow(){
  document.body.classList.add('printing-bill');
  window.print();
  document.body.classList.remove('printing-bill');
}

function closeBill(){
  const m = document.getElementById('billModal');
  if(m) m.remove();
}

document.addEventListener('keydown', function(e){
  if(e.key === 'Escape') closeBill();
});

/* =========================================================
   ບັດອໍເດີ້
   ========================================================= */
function orderCardHtml(o){
  const items = Array.isArray(o.items) ? o.items : [];
  const rows = items.map(function(i){
    const qty = Number(i.qty) || 0;
    const line = (Number(i.price) || 0) * qty;
    return '<div class="order-item-row"><span>' + escapeHtml(i.name) + ' × ' + qty +
           '</span><span>' + kip(line) + '</span></div>';
  }).join('');

  const options = STATUSES.map(function(s){
    return '<option value="' + s + '"' + (o.status === s ? ' selected' : '') + '>' + s + '</option>';
  }).join('');

  return '' +
    '<div class="order-card ' + statusClass(o.status) + '">' +
      '<div class="order-top">' +
        '<span class="order-queue">' + escapeHtml(o.queue) + '</span>' +
        '<span class="order-time">' + formatOrderTime(o.createdAt) + '</span>' +
      '</div>' +
      '<div class="order-items">' + rows + '</div>' +
      '<div class="order-total"><span>ລວມ</span><span>' + kip(o.total) + '</span></div>' +
      '<div class="order-status-row" style="flex-wrap:wrap">' +
        '<select class="status-select" onchange="updateStatus(\'' + o.id + '\', this.value)">' + options + '</select>' +
        '<button class="order-del-btn" onclick="printBill(\'' + o.id + '\')">🖨️ ພິມບິນ</button>' +
        '<button class="order-del-btn" onclick="deleteOrder(\'' + o.id + '\')">ລຶບ</button>' +
      '</div>' +
    '</div>';
}

// ແທັບ "ອໍເດີ້ລູກຄ້າ" ສະແດງສະເພາະອໍເດີ້ທີ່ຍັງດຳເນີນຢູ່
function renderLive(){
  const active = ordersCache.filter(isActiveOrder);
  const pending = active.filter(function(o){ return o.status === 'ລໍຖ້າ'; }).length;
  document.getElementById('ordersInfo').textContent =
    'ກຳລັງດຳເນີນ: ' + active.length + '  •  ລໍຖ້າ: ' + pending;

  const list = document.getElementById('ordersList');
  if(active.length === 0){
    list.innerHTML = '<div class="empty-state">ບໍ່ມີອໍເດີ້ຄ້າງ — ເມື່ອລູກຄ້າສັ່ງ ຈະຂຶ້ນຢູ່ບ່ອນນີ້ອັດຕະໂນມັດ</div>';
    return;
  }
  list.innerHTML = active.map(orderCardHtml).join('');
}

async function updateStatus(id, status){
  try {
    const res = await fetch('/api/orders/' + id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: status })
    });
    if(!res.ok) throw new Error('bad response');
    fetchOrders();
  } catch(e){
    alert('ປ່ຽນສະຖານະບໍ່ສຳເລັດ — ກວດເບິ່ງວ່າ server ແລ່ນຢູ່');
    fetchOrders();
  }
}

async function deleteOrder(id){
  if(!confirm('ລຶບອໍເດີ້ນີ້ບໍ? (ລຶບແລ້ວຈະກູ້ຄືນບໍ່ໄດ້ ແລະຈະບໍ່ນັບໃນລາຍງານ)')) return;
  try {
    await fetch('/api/orders/' + id, { method: 'DELETE' });
  } catch(e){
    alert('ລຶບບໍ່ສຳເລັດ — ກວດເບິ່ງວ່າ server ແລ່ນຢູ່');
  }
  fetchOrders();
}

/* =========================================================
   ບັນທຶກການສັ່ງ (ປະຫວັດ + ກອງຕາມວັນທີ)
   ========================================================= */
function getHistoryRows(){
  const from = document.getElementById('histFrom').value;
  const to = document.getElementById('histTo').value;
  const st = document.getElementById('histStatus').value;
  const fromD = from ? new Date(from + 'T00:00:00') : null;
  const toD = to ? new Date(to + 'T23:59:59.999') : null;

  return ordersCache.filter(function(o){
    const d = new Date(o.createdAt);
    if(fromD && d < fromD) return false;
    if(toD && d > toD) return false;
    if(st === 'done' && o.status !== 'ສຳເລັດ') return false;
    if(st === 'cancel' && o.status !== 'ຍົກເລີກ') return false;
    if(st === 'active' && !isActiveOrder(o)) return false;
    return true;
  });
}

function renderHistory(){
  const rows = getHistoryRows();
  const doneTotal = rows
    .filter(function(o){ return o.status === 'ສຳເລັດ'; })
    .reduce(function(sum, o){ return sum + (Number(o.total) || 0); }, 0);

  let info = 'ພົບ ' + rows.length + ' ອໍເດີ້  •  ຍອດລວມ (ສຳເລັດ): ' + kip(doneTotal);
  if(rows.length > HISTORY_LIMIT) info += '  •  ສະແດງ ' + HISTORY_LIMIT + ' ລາຍການຫຼ້າສຸດ';
  document.getElementById('histInfo').textContent = info;

  const body = document.getElementById('histBody');
  if(rows.length === 0){
    body.innerHTML = '<tr><td colspan="8" class="hist-empty">ບໍ່ມີອໍເດີ້ໃນຊ່ວງທີ່ເລືອກ</td></tr>';
    return;
  }

  body.innerHTML = rows.slice(0, HISTORY_LIMIT).map(function(o){
    const items = Array.isArray(o.items) ? o.items : [];
    const qty = items.reduce(function(s, i){ return s + (Number(i.qty) || 0); }, 0);
    const summary = items.map(function(i){
      return escapeHtml(i.name) + ' × ' + (Number(i.qty) || 0);
    }).join(', ');
    return '' +
      '<tr>' +
        '<td class="h-queue">' + escapeHtml(o.queue) + '</td>' +
        '<td class="h-items">' + summary + '</td>' +
        '<td>' + qty + '</td>' +
        '<td class="h-money">' + kip(o.total) + '</td>' +
        '<td><span class="pill ' + pillClass(o.status) + '">' + escapeHtml(o.status) + '</span></td>' +
        '<td class="h-time">' + formatDateTime(o.createdAt) + '</td>' +
        '<td class="h-time">' + formatDateTime(o.completedAt) + '</td>' +
        '<td><button class="order-del-btn" onclick="printBill(\'' + escapeAttr(o.id) + '\')">🖨️</button> ' +
        '<button class="order-del-btn" onclick="deleteOrder(\'' + escapeAttr(o.id) + '\')">ລຶບ</button></td>' +
      '</tr>';
  }).join('');
}

function clearHistoryFilter(){
  document.getElementById('histFrom').value = '';
  document.getElementById('histTo').value = '';
  document.getElementById('histStatus').value = 'all';
  renderHistory();
}

/* =========================================================
   ລາຍງານຍອດຂາຍ (ນັບສະເພາະອໍເດີ້ທີ່ "ສຳເລັດ")
   ========================================================= */
function periodStart(p){
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if(p === 'today') return start;
  if(p === '7d'){ start.setDate(start.getDate() - 6); return start; }
  if(p === '30d'){ start.setDate(start.getDate() - 29); return start; }
  return null;
}

function doneOrdersIn(p){
  const s = periodStart(p);
  return ordersCache.filter(function(o){
    if(o.status !== 'ສຳເລັດ') return false;
    if(!s) return true;
    return new Date(o.createdAt) >= s;
  });
}

function sumTotal(orders){
  return orders.reduce(function(sum, o){ return sum + (Number(o.total) || 0); }, 0);
}

function setPeriod(p){
  currentPeriod = p;
  document.querySelectorAll('.period-card').forEach(function(c){
    c.classList.toggle('active', c.dataset.period === p);
  });
  renderReport();
}

async function renderReport(){
  // ໂຫຼດເມນູລ່າສຸດ (ໃຊ້ຫາໝວດໝູ່ ແລະເມນູທີ່ບໍ່ໄດ້ຂາຍ)
  try {
    const res = await fetch('/api/menu');
    if(res.ok) menuCache = await res.json();
  } catch(e){}

  // ຍອດຂາຍຂອງແຕ່ລະຊ່ວງເວລາ (ໃນບັດ)
  Object.keys(PERIOD_LABELS).forEach(function(p){
    document.getElementById('pc-' + p).textContent = kip(sumTotal(doneOrdersIn(p)));
  });

  const label = PERIOD_LABELS[currentPeriod];
  document.getElementById('periodLabelA').textContent = '— ' + label;
  document.getElementById('periodLabelB').textContent = label;
  document.getElementById('periodLabelC').textContent = label;

  const orders = doneOrdersIn(currentPeriod);

  const catByName = {};
  menuCache.forEach(function(m){ catByName[m.name] = m.category; });

  const byCat = { orange: 0, teal: 0, pink: 0, purple: 0, other: 0 };
  const byItem = new Map();
  let totalQty = 0;

  orders.forEach(function(o){
    (Array.isArray(o.items) ? o.items : []).forEach(function(i){
      const qty = Number(i.qty) || 0;
      const rev = (Number(i.price) || 0) * qty;
      totalQty += qty;

      let cat = i.category || catByName[i.name] || 'other';
      if(!Object.prototype.hasOwnProperty.call(byCat, cat)) cat = 'other';
      byCat[cat] += rev;

      const cur = byItem.get(i.name) || { qty: 0, rev: 0 };
      cur.qty += qty;
      cur.rev += rev;
      byItem.set(i.name, cur);
    });
  });

  const total = sumTotal(orders);

  /* ---- ສະຫຼຸບ ---- */
  document.getElementById('reportSummary').innerHTML =
    '<div class="rs-item"><div class="rs-num big">' + kip(total) + '</div><div class="rs-lbl">ຍອດຂາຍລວມ</div></div>' +
    '<div class="rs-item"><div class="rs-num">' + orders.length + '</div><div class="rs-lbl">ຈຳນວນອໍເດີ້</div></div>' +
    '<div class="rs-item"><div class="rs-num">' + totalQty + '</div><div class="rs-lbl">ລາຍການທີ່ຂາຍໄດ້</div></div>';

  /* ---- ວົງມົນແບ່ງຕາມໝວດ ---- */
  const donut = document.getElementById('donut');
  const sum = CAT_META.reduce(function(s, c){ return s + byCat[c.key]; }, 0);
  const legend = document.getElementById('donutLegend');

  if(sum <= 0){
    donut.style.background = 'var(--line)';
    document.getElementById('donutCenter').innerHTML =
      '<div class="dc-num">0</div><div class="dc-lbl">ຍັງບໍ່ມີຂໍ້ມູນ</div>';
    legend.innerHTML = '<div class="report-empty">ຍັງບໍ່ມີການຂາຍໃນຊ່ວງນີ້</div>';
  } else {
    let acc = 0;
    const stops = [];
    CAT_META.forEach(function(c){
      const pct = byCat[c.key] / sum * 100;
      if(pct <= 0) return;
      stops.push(c.color + ' ' + acc.toFixed(2) + '% ' + (acc + pct).toFixed(2) + '%');
      acc += pct;
    });
    donut.style.background = 'conic-gradient(' + stops.join(', ') + ')';
    document.getElementById('donutCenter').innerHTML =
      '<div class="dc-num">' + orders.length + '</div><div class="dc-lbl">ອໍເດີ້</div>';
    legend.innerHTML = CAT_META.filter(function(c){ return byCat[c.key] > 0; }).map(function(c){
      const pct = Math.round(byCat[c.key] / sum * 100);
      return '<div class="lg-row">' +
        '<span class="lg-dot" style="background:' + c.color + '"></span>' +
        '<span class="lg-name">' + c.label + '</span>' +
        '<span class="lg-pct">' + pct + '%</span>' +
        '<span class="lg-amt">' + kip(byCat[c.key]) + '</span>' +
      '</div>';
    }).join('');
  }

  /* ---- ເມນູຂາຍດີ ---- */
  const ranked = Array.from(byItem.entries()).sort(function(a, b){
    return b[1].qty - a[1].qty || b[1].rev - a[1].rev;
  }).slice(0, 10);

  const topList = document.getElementById('topList');
  if(ranked.length === 0){
    topList.innerHTML = '<div class="report-empty">ຍັງບໍ່ມີຂໍ້ມູນ</div>';
  } else {
    const maxQty = ranked[0][1].qty || 1;
    topList.innerHTML = ranked.map(function(entry, idx){
      const name = entry[0];
      const v = entry[1];
      const width = Math.max(4, Math.round(v.qty / maxQty * 100));
      return '<div class="rank-row">' +
        '<span class="rank-no">' + (idx + 1) + '</span>' +
        '<div class="rank-main">' +
          '<div class="rank-name">' + escapeHtml(name) + '</div>' +
          '<div class="rank-bar"><span style="width:' + width + '%"></span></div>' +
        '</div>' +
        '<div class="rank-qty">' + v.qty + ' ລາຍການ</div>' +
        '<div class="rank-rev">' + kip(v.rev) + '</div>' +
      '</div>';
    }).join('');
  }

  /* ---- ເມນູທີ່ບໍ່ໄດ້ຂາຍ ---- */
  const unsold = menuCache.filter(function(m){ return !byItem.has(m.name); });
  const unsoldList = document.getElementById('unsoldList');
  if(menuCache.length === 0){
    unsoldList.innerHTML = '<div class="report-empty">ຍັງບໍ່ມີເມນູ</div>';
  } else if(unsold.length === 0){
    unsoldList.innerHTML = '<div class="report-empty">ທຸກເມນູມີຂາຍໃນຊ່ວງນີ້ ✅</div>';
  } else {
    unsoldList.innerHTML = unsold.map(function(m, idx){
      return '<div class="unsold-row"><span>' + (idx + 1) + '. ' + escapeHtml(m.name) +
             '</span><span>0 ລາຍການ</span></div>';
    }).join('');
  }
}

/* =========================================================
   MENU — ເກັບໃນ server (/api/menu) ລູກຄ້າເຫັນທັນທີ
   ໂຄງສ້າງ: { id, category, name, price, desc, image }
   ========================================================= */
function setMenuError(msg){
  document.getElementById('menuError').textContent = msg;
}

function setFilter(cat){
  currentFilter = cat;
  document.querySelectorAll('.cat-chip').forEach(function(c){
    c.classList.toggle('active', c.dataset.cat === cat);
  });
  drawMenu();
}

// ຍ່ອຮູບໃຫ້ໃຫຍ່ສຸດ 640px ແລ້ວແປງເປັນ JPEG ເພື່ອໃຫ້ໄຟລ໌ນ້ອຍ
function readImageFile(file){
  return new Promise(function(resolve, reject){
    const reader = new FileReader();
    reader.onload = function(){
      const img = new Image();
      img.onload = function(){
        const scale = Math.min(1, IMG_MAX / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function showPreview(src){
  const prev = document.getElementById('imgPreview');
  const rm = document.getElementById('imgRemoveBtn');
  if(src){
    prev.src = src;
    prev.classList.add('show');
    rm.classList.add('show');
  } else {
    prev.removeAttribute('src');
    prev.classList.remove('show');
    rm.classList.remove('show');
  }
}

function removeImage(){
  pendingImage = '';
  document.getElementById('itemImage').value = '';
  showPreview('');
}

async function onImageChosen(){
  const file = document.getElementById('itemImage').files[0];
  if(!file) return;
  try {
    pendingImage = await readImageFile(file);
    showPreview(pendingImage);
  } catch(e){
    alert('ອ່ານຮູບບໍ່ໄດ້ — ລອງເລືອກຮູບອື່ນ');
  }
}

async function submitItem(e){
  e.preventDefault();
  const id = document.getElementById('editId').value;
  const payload = {
    category: document.getElementById('itemCategory').value,
    name: document.getElementById('itemName').value.trim(),
    price: parseInt(document.getElementById('itemPrice').value, 10) || 0,
    desc: document.getElementById('itemDesc').value.trim()
  };
  if(!payload.name) return false;
  if(pendingImage !== undefined) payload.image = pendingImage;

  try {
    const res = await fetch(id ? '/api/menu/' + id : '/api/menu', {
      method: id ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if(!res.ok) throw new Error('bad response');
    setMenuError('');
    resetForm();
    renderMenu();
  } catch(err){
    setMenuError('ບັນທຶກບໍ່ສຳເລັດ — ກວດເບິ່ງວ່າ server ແລ່ນຢູ່ ແລະເປີດໜ້ານີ້ຜ່ານ http://localhost:3000/admin.html');
  }
  return false;
}

function editItem(id){
  const item = menuCache.find(function(i){ return i.id === id; });
  if(!item) return;
  document.getElementById('editId').value = item.id;
  document.getElementById('itemCategory').value = item.category;
  document.getElementById('itemPrice').value = item.price;
  document.getElementById('itemName').value = item.name;
  document.getElementById('itemDesc').value = item.desc || '';
  document.getElementById('itemImage').value = '';
  pendingImage = undefined;
  showPreview(item.image || '');
  document.getElementById('formTitle').textContent = 'ແກ້ໄຂລາຍການ';
  document.getElementById('submitBtn').textContent = 'ບັນທຶກການແກ້ໄຂ';
  document.getElementById('cancelEditBtn').style.display = 'inline-flex';
  document.getElementById('itemForm').scrollIntoView({ behavior:'smooth', block:'center' });
}

function cancelEdit(){ resetForm(); }

function resetForm(){
  document.getElementById('itemForm').reset();
  document.getElementById('editId').value = '';
  pendingImage = undefined;
  showPreview('');
  document.getElementById('formTitle').textContent = 'ເພີ່ມລາຍການໃໝ່';
  document.getElementById('submitBtn').textContent = 'ເພີ່ມລາຍການ';
  document.getElementById('cancelEditBtn').style.display = 'none';
}

async function deleteItem(id){
  if(!confirm('ລຶບລາຍການນີ້ບໍ?')) return;
  try {
    const res = await fetch('/api/menu/' + id, { method: 'DELETE' });
    if(!res.ok) throw new Error('bad response');
    setMenuError('');
  } catch(e){
    setMenuError('ລຶບບໍ່ສຳເລັດ — ກວດເບິ່ງວ່າ server ແລ່ນຢູ່');
  }
  renderMenu();
}

async function renderMenu(){
  try {
    const res = await fetch('/api/menu');
    if(!res.ok) throw new Error('bad response');
    menuCache = await res.json();
    setMenuError('');
  } catch(e){
    setMenuError('ໂຫຼດເມນູບໍ່ໄດ້ — ກວດເບິ່ງວ່າ server ແລ່ນຢູ່ ແລະເປີດໜ້ານີ້ຜ່ານ http://localhost:3000/admin.html');
    menuCache = [];
  }
  drawMenu();
}

function drawMenu(){
  const items = menuCache;
  const list = document.getElementById('menuList');
  const filtered = currentFilter === 'all' ? items : items.filter(function(i){ return i.category === currentFilter; });

  if(filtered.length === 0){
    list.innerHTML = '<div class="empty-state">ຍັງບໍ່ມີລາຍການໃນໝວດນີ້ — ເພີ່ມລາຍການໃໝ່ຂ້າງເທິງ</div>';
  } else {
    list.innerHTML = filtered.map(function(item){
      const thumb = item.image ? '<img class="thumb" src="' + escapeAttr(item.image) + '" alt="">' : '';
      return '' +
        '<div class="admin-card border-' + escapeAttr(item.category) + '">' +
          '<div class="admin-card-body">' +
            thumb +
            '<div class="admin-card-main">' +
              '<div class="mc-top">' +
                '<span class="name">' + escapeHtml(item.name) + '</span>' +
                '<span class="price">' + kip(item.price) + '</span>' +
              '</div>' +
              '<div class="desc">' + escapeHtml(item.desc || '') + '</div>' +
              '<div class="row-actions">' +
                '<button class="edit-btn" onclick="editItem(\'' + escapeAttr(item.id) + '\')">ແກ້ໄຂ</button>' +
                '<button class="del-btn" onclick="deleteItem(\'' + escapeAttr(item.id) + '\')">ລຶບ</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
    }).join('');
  }

  document.getElementById('statTotal').textContent = items.length;
  document.getElementById('statCatA').textContent = items.filter(function(i){ return i.category === 'orange'; }).length;
  document.getElementById('statCatB').textContent = items.filter(function(i){ return i.category === 'teal'; }).length;
  document.getElementById('statCatC').textContent = items.filter(function(i){ return i.category === 'pink'; }).length;
  document.getElementById('statCatD').textContent = items.filter(function(i){ return i.category === 'purple'; }).length;
}

function escapeHtml(str){
  const div = document.createElement('div');
  div.textContent = (str === undefined || str === null) ? '' : String(str);
  return div.innerHTML;
}
function escapeAttr(str){
  return String(str === undefined || str === null ? '' : str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/* =========================================================
   START (ຢູ່ລຸ່ມສຸດ ເພື່ອໃຫ້ຕົວແປທັງໝົດຖືກປະກາດກ່ອນ)
   ========================================================= */
document.getElementById('pwInput').addEventListener('keydown', function(e){
  if(e.key === 'Enter') tryLogin();
});
document.getElementById('itemImage').addEventListener('change', onImageChosen);
document.getElementById('histFrom').addEventListener('change', renderHistory);
document.getElementById('histTo').addEventListener('change', renderHistory);
document.getElementById('histStatus').addEventListener('change', renderHistory);

if(!REQUIRE_LOGIN || sessionStorage.getItem(AUTH_KEY) === "1"){
  showAdmin();
}