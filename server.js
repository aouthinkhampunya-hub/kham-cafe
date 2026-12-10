const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');

const app = express();
const PORT = 3000;

const ORDERS_FILE = path.join(__dirname, 'orders.json');
const COUNTER_FILE = path.join(__dirname, 'queue-counter.json');
const MENU_FILE = path.join(__dirname, 'menu.json');
const MESSAGES_FILE = path.join(__dirname, 'messages.json');
const STATUSES = ['ລໍຖ້າ', 'ກຳລັງເຮັດ', 'ສຳເລັດ', 'ຍົກເລີກ'];
const CATEGORIES = ['orange', 'teal', 'pink', 'purple'];

// ຖ້າມີໂຟນເດີຍ່ອຍ kham-cafe ທີ່ມີ index.html ໃຫ້ໃຊ້ອັນນັ້ນ ບໍ່ດັ່ງນັ້ນໃຊ້ໂຟນເດີນີ້
const subDir = path.join(__dirname, 'kham-cafe');
const SITE_DIR = fs.existsSync(path.join(subDir, 'index.html')) ? subDir : __dirname;

app.use(express.json({ limit: '2mb' }));

// ກັນບໍ່ໃຫ້ເປີດໄຟລ໌ຂໍ້ມູນ ແລະ server.js ຜ່ານ browser
app.use((req, res, next) => {
  if (/^\/(orders|menu|messages|queue-counter|package|package-lock)\.json$/i.test(req.path) ||
      /^\/server\.js$/i.test(req.path)) {
    return res.status(404).end();
  }
  next();
});

app.use(express.static(SITE_DIR));

function newId(prefix){
  return prefix + Date.now() + Math.random().toString(16).slice(2, 8);
}

/* =========================================================
   ອໍເດີ້
   ========================================================= */
function readOrders(){
  if(!fs.existsSync(ORDERS_FILE)) return [];
  try { return JSON.parse(fs.readFileSync(ORDERS_FILE, 'utf8')); }
  catch(e){ return []; }
}
function writeOrders(orders){
  fs.writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2));
}
function todayStr(){
  const d = new Date();
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

function nextQueueNumber(){
  const today = todayStr();
  let counter = { date: today, next: 1 };   // ມື້ໃໝ່ເລີ່ມຈາກ 1
  if(fs.existsSync(COUNTER_FILE)){
    try {
      const saved = JSON.parse(fs.readFileSync(COUNTER_FILE, 'utf8'));
      if(saved.date === today) counter = saved;
      else if(!saved.date) counter = { date: today, next: saved.next || 1 }; // ໄຟລ໌ເກົ່າ ບໍ່ມີວັນທີ
    } catch(e){}
  }
  const num = counter.next;
  counter.next = num + 1;
  fs.writeFileSync(COUNTER_FILE, JSON.stringify(counter));
  return num;
}

app.get('/api/orders', (req, res) => {
  res.json(readOrders());
});

app.post('/api/orders', (req, res) => {
  // ຫາໝວດໝູ່ຂອງແຕ່ລະເມນູ ເກັບໄວ້ໃນອໍເດີ້ (ໃຊ້ໃນລາຍງານ)
  const catByName = Object.create(null);
  readMenu().forEach(m => { catByName[m.name] = m.category; });

  const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
  const items = rawItems
    .map(i => {
      const name = String(i.name || '').trim().slice(0, 100);
      return {
        name,
        price: Number(i.price),
        qty: parseInt(i.qty, 10),
        category: catByName[name] || ''
      };
    })
    .filter(i => i.name && i.price >= 0 && i.qty >= 1 && i.qty <= 99);

  if(items.length === 0){
    return res.status(400).json({ error: 'ຂໍ້ມູນອໍເດີ້ບໍ່ຄົບ' });
  }

  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const order = {
    id: newId('o'),
    queue: 'A' + nextQueueNumber(),
    items,
    total,
    status: 'ລໍຖ້າ',
    createdAt: new Date().toISOString()

  };
  const orders = readOrders();
  orders.unshift(order);
  writeOrders(orders);
  res.status(201).json(order);
});
app.get('/api/orders/:id', (req, res) => {
  const order = readOrders().find(o => o.id === req.params.id);
  if(!order) return res.status(404).json({ error: 'ບໍ່ພົບອໍເດີ້' });
  res.json(order);
});
const OPEN_STATUSES = ['ລໍຖ້າ', 'ກຳລັງເຮັດ'];

function cleanItems(rawItems){
  const catByName = Object.create(null);
  readMenu().forEach(m => { catByName[m.name] = m.category; });
  return (Array.isArray(rawItems) ? rawItems : [])
    .map(i => {
      const name = String(i.name || '').trim().slice(0, 100);
      return { name, price: Number(i.price), qty: parseInt(i.qty, 10), category: catByName[name] || '' };
    })
    .filter(i => i.name && i.price >= 0 && i.qty >= 1 && i.qty <= 99);
}

// ສັ່ງເພີ່ມຕໍ່ບິນເກົ່າ (ບໍ່ອອກຄິວໃໝ່)
app.post('/api/orders/:id/add', (req, res) => {
  const orders = readOrders();
  const order = orders.find(o => o.id === req.params.id);
  if(!order) return res.status(404).json({ error: 'ບໍ່ພົບອໍເດີ້' });
  if(!OPEN_STATUSES.includes(order.status)){
    return res.status(409).json({ error: 'ບິນນີ້ປິດແລ້ວ ກະລຸນາສັ່ງອໍເດີ້ໃໝ່', closed: true });
  }
  const add = cleanItems(req.body.items);
  if(add.length === 0) return res.status(400).json({ error: 'ຂໍ້ມູນບໍ່ຄົບ' });

  add.forEach(n => {
    const same = order.items.find(i => i.name === n.name && i.price === n.price);
    if(same) same.qty = Math.min(99, same.qty + n.qty);
    else order.items.push(n);
  });
  order.total = order.items.reduce((s, i) => s + i.price * i.qty, 0);
  order.updatedAt = new Date().toISOString();
  writeOrders(orders);
  res.json(order);
});

// ລູກຄ້າຍົກເລີກເມນູທີລະອັນ (ໄດ້ສະເພາະຕອນ "ລໍຖ້າ")
app.post('/api/orders/:id/remove-item', (req, res) => {
  const orders = readOrders();
  const order = orders.find(o => o.id === req.params.id);
  if(!order) return res.status(404).json({ error: 'ບໍ່ພົບອໍເດີ້' });
  if(order.status !== 'ລໍຖ້າ'){
    return res.status(409).json({ error: 'ຮ້ານເລີ່ມເຮັດແລ້ວ ຍົກເລີກເອງບໍ່ໄດ້ ກະລຸນາແຈ້ງພະນັກງານ' });
  }
  const name = String(req.body.name || '');
  const idx = order.items.findIndex(i => i.name === name);
  if(idx === -1) return res.status(404).json({ error: 'ບໍ່ພົບເມນູນີ້ໃນບິນ' });

  if(order.items.length === 1){
    order.status = 'ຍົກເລີກ';            // ເມນູດຽວ → ຍົກເລີກທັງບິນ (ເກັບລາຍການໄວ້ເບິ່ງ)
  } else {
    order.items.splice(idx, 1);
    order.total = order.items.reduce((s, i) => s + i.price * i.qty, 0);
  }
  order.updatedAt = new Date().toISOString();
  writeOrders(orders);
  res.json(order);
});
app.patch('/api/orders/:id', (req, res) => {
  const status = req.body.status;
  if(!STATUSES.includes(status)){
    return res.status(400).json({ error: 'ສະຖານະບໍ່ຖືກຕ້ອງ' });
  }
  const orders = readOrders();
  const order = orders.find(o => o.id === req.params.id);
  if(!order) return res.status(404).json({ error: 'ບໍ່ພົບອໍເດີ້' });
  order.status = status;
  if(status === 'ສຳເລັດ') order.completedAt = new Date().toISOString();
  else delete order.completedAt;
  writeOrders(orders);
  res.json(order);
});

app.delete('/api/orders/:id', (req, res) => {
  const orders = readOrders().filter(o => o.id !== req.params.id);
  writeOrders(orders);
  res.json({ ok: true });
});

/* =========================================================
   ເມນູ (ເກັບໃນ menu.json)
   ໝາຍເຫດ: ຍັງບໍ່ມີ login ຝັ່ງ server ໃຜຢູ່ Wi-Fi ດຽວກັນກໍ່ແກ້ເມນູໄດ້
   ========================================================= */
function seedMenu(){
  return [
    { id: newId('m'), category: 'orange', name: 'ລາເຕ້ຮ້ອນ', price: 18000, desc: 'ກາເຟຮ້ອນ ຫອມນົມ', image: '' },
    { id: newId('m'), category: 'orange', name: 'ອາເມລິກາໂນເຢັນ', price: 16000, desc: '', image: '' },
    { id: newId('m'), category: 'orange', name: 'ຄາປູຊິໂນ', price: 20000, desc: 'ຟອງນົມນຸ່ມໆ', image: '' },
    { id: newId('m'), category: 'teal', name: 'ຊາເຢັນ', price: 14000, desc: '', image: '' },
    { id: newId('m'), category: 'teal', name: 'ມັດຈະລາເຕ້ເຢັນ', price: 22000, desc: '', image: '' },
    { id: newId('m'), category: 'pink', name: 'ໂຄຣຊອງ', price: 12000, desc: 'ອົບໃໝ່ທຸກເຊົ້າ', image: '' },
    { id: newId('m'), category: 'pink', name: 'ເຄັກຊ໊ອກໂກແລັດ', price: 25000, desc: '', image: '' },
    { id: newId('m'), category: 'purple', name: 'ແຊນວິດແຮມຊີດ', price: 22000, desc: '', image: '' }
  ];
}
function readMenu(){
  if(!fs.existsSync(MENU_FILE)){
    const seed = seedMenu();
    writeMenu(seed);
    return seed;
  }
  try { return JSON.parse(fs.readFileSync(MENU_FILE, 'utf8')); }
  catch(e){ return []; }
}
function writeMenu(items){
  fs.writeFileSync(MENU_FILE, JSON.stringify(items, null, 2));
}
function cleanImage(v){
  if(typeof v !== 'string') return '';
  if(v === '') return '';
  if(!/^data:image\/(jpeg|png|webp);base64,/.test(v)) return '';
  if(v.length > 700000) return '';
  return v;
}

app.get('/api/menu', (req, res) => {
  res.json(readMenu());
});

app.post('/api/menu', (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 100);
  const price = Math.round(Number(req.body.price));
  if(!name || !(price >= 0)){
    return res.status(400).json({ error: 'ຂໍ້ມູນບໍ່ຄົບ' });
  }
  const item = {
    id: newId('m'),
    category: CATEGORIES.includes(req.body.category) ? req.body.category : 'orange',
    name,
    price,
    desc: String(req.body.desc || '').trim().slice(0, 300),
    image: cleanImage(req.body.image)
  };
  const items = readMenu();
  items.push(item);
  writeMenu(items);
  res.status(201).json(item);
});

app.put('/api/menu/:id', (req, res) => {
  const items = readMenu();
  const item = items.find(i => i.id === req.params.id);
  if(!item) return res.status(404).json({ error: 'ບໍ່ພົບລາຍການ' });

  const name = String(req.body.name || '').trim().slice(0, 100);
  const price = Math.round(Number(req.body.price));
  if(!name || !(price >= 0)){
    return res.status(400).json({ error: 'ຂໍ້ມູນບໍ່ຄົບ' });
  }
  item.name = name;
  item.price = price;
  item.category = CATEGORIES.includes(req.body.category) ? req.body.category : item.category;
  item.desc = String(req.body.desc || '').trim().slice(0, 300);
  if(req.body.image !== undefined) item.image = cleanImage(req.body.image);
  writeMenu(items);
  res.json(item);
});

app.delete('/api/menu/:id', (req, res) => {
  const items = readMenu().filter(i => i.id !== req.params.id);
  writeMenu(items);
  res.json({ ok: true });
});

/* =========================================================
   ຂໍ້ຄວາມຈາກຟອມ "ຕິດຕໍ່" (ເກັບໃນ messages.json)
   ========================================================= */
function readMessages(){
  if(!fs.existsSync(MESSAGES_FILE)) return [];
  try { return JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf8')); }
  catch(e){ return []; }
}
function writeMessages(messages){
  fs.writeFileSync(MESSAGES_FILE, JSON.stringify(messages, null, 2));
}

// ດຶງຂໍ້ຄວາມທັງໝົດ (ໃໝ່ສຸດຢູ່ເທິງ)
app.get('/api/messages', (req, res) => {
  res.json(readMessages());
});

// ຮັບຂໍ້ຄວາມໃໝ່ຈາກຟອມ
app.post('/api/messages', (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 100);
  const contact = String(req.body.contact || '').trim().slice(0, 100);
  const message = String(req.body.message || '').trim().slice(0, 2000);
  if(!name || !contact || !message){
    return res.status(400).json({ error: 'ກະລຸນາໃສ່ຂໍ້ມູນໃຫ້ຄົບທຸກຊ່ອງ' });
  }
  const msg = {
    id: newId('g'),
    name,
    contact,
    message,
    read: false,
    createdAt: new Date().toISOString()
  };
  const messages = readMessages();
  messages.unshift(msg);
  writeMessages(messages);
  res.status(201).json(msg);
});

// ໝາຍວ່າອ່ານແລ້ວ ຫຼື ຍັງບໍ່ອ່ານ: ສົ່ງ { "read": true } ຫຼື { "read": false }
app.patch('/api/messages/:id', (req, res) => {
  const messages = readMessages();
  const msg = messages.find(m => m.id === req.params.id);
  if(!msg) return res.status(404).json({ error: 'ບໍ່ພົບຂໍ້ຄວາມ' });
  msg.read = req.body.read === undefined ? true : Boolean(req.body.read);
  writeMessages(messages);
  res.json(msg);
});

// ລົບຂໍ້ຄວາມ
app.delete('/api/messages/:id', (req, res) => {
  const messages = readMessages().filter(m => m.id !== req.params.id);
  writeMessages(messages);
  res.json({ ok: true });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log('ຊິວ Café server ແລ່ນແລ້ວ');
  console.log('ໃນຄອມນີ້:   http://localhost:' + PORT + '/index.html');
  console.log('ໜ້າແອັດມິນ: http://localhost:' + PORT + '/admin.html');
  const nets = os.networkInterfaces();
  Object.keys(nets).forEach(name => {
    nets[name].forEach(net => {
      if((net.family === 'IPv4' || net.family === 4) && !net.internal){
        console.log('ມືຖື (' + name + '): http://' + net.address + ':' + PORT + '/index.html');
      }
    });
  });
});