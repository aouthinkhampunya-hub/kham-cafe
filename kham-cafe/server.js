const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// ໄຟລ໌ເກັບຂໍ້ມູນ
const ORDERS_FILE = path.join(__dirname, 'orders.json');
const COUNTER_FILE = path.join(__dirname, 'queue-counter.json');

// Middleware
app.use(express.json());

// ຕັ້ງ static folders (ຮອງຮັບທັງ Root folder ແລະ Subfolder kham-cafe)
app.use(express.static(__dirname));
app.use(express.static(path.join(__dirname, 'kham-cafe')));

// Helper functions ຈັດການຂໍ້ມູນອໍເດີ້
function readOrders() {
  if (!fs.existsSync(ORDERS_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(ORDERS_FILE, 'utf8'));
  } catch (e) {
    return [];
  }
}

function writeOrders(orders) {
  fs.writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2), 'utf8');
}

function nextQueueNumber() {
  let counter = { next: 21 };
  if (fs.existsSync(COUNTER_FILE)) {
    try {
      counter = JSON.parse(fs.readFileSync(COUNTER_FILE, 'utf8'));
    } catch (e) {}
  }
  const num = counter.next;
  counter.next = num + 1;
  fs.writeFileSync(COUNTER_FILE, JSON.stringify(counter, null, 2), 'utf8');
  return num;
}

function newId() {
  return 'o' + Date.now() + Math.random().toString(16).slice(2, 8);
}

// ================= API ENDPOINTS =================

// 1. ດຶງອໍເດີ້ທັງໝົດ
app.get('/api/orders', (req, res) => {
  res.json(readOrders());
});

// 2. ສ້າງອໍເດີ້ໃໝ່
app.post('/api/orders', (req, res) => {
  const { items, total } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'ຂໍ້ມູນອໍເດີ້ບໍ່ຄົບຖ້ວນ' });
  }

  const order = {
    id: newId(),
    queue: 'A' + nextQueueNumber(),
    items,
    total: total || 0,
    status: 'ລໍຖ້າ',
    createdAt: new Date().toISOString()
  };

  const orders = readOrders();
  orders.unshift(order);
  writeOrders(orders);

  res.status(201).json(order);
});

// 3. ອັບເດດສະຖານະອໍເດີ້ (ເຊັ່ນ: ລໍຖ້າ -> ກຳລັງເຮັດ -> ສຳເລັດ)
app.patch('/api/orders/:id', (req, res) => {
  const orders = readOrders();
  const order = orders.find(o => o.id === req.params.id);

  if (!order) {
    return res.status(404).json({ error: 'ບໍ່ພົບອໍເດີ້' });
  }

  if (req.body.status) {
    order.status = req.body.status;
  }

  writeOrders(orders);
  res.json(order);
});

// 4. ລົບອໍເດີ້
app.delete('/api/orders/:id', (req, res) => {
  const orders = readOrders().filter(o => o.id !== req.params.id);
  writeOrders(orders);
  res.json({ ok: true, message: 'ລົບອໍເດີ້ຮຽບຮ້ອຍແລ້ວ' });
});

// 5. Route ສຳລັບເປີດໜ້າ index.html ເປັນໜ້າຫຼັກ
app.get('/', (req, res) => {
  const rootIndex = path.join(__dirname, 'index.html');
  const subIndex = path.join(__dirname, 'kham-cafe', 'index.html');

  if (fs.existsSync(rootIndex)) {
    res.sendFile(rootIndex);
  } else if (fs.existsSync(subIndex)) {
    res.sendFile(subIndex);
  } else {
    res.status(404).send('ບໍ່ພົບໄຟລ໌ index.html');
  }
});

// ເລີ່ມແລ່ນ Server
app.listen(PORT, () => {
  console.log(`=================================`);
  console.log(`☕ Kham Café Server ແລ່ນຢູ່ port: ${PORT}`);
  console.log(`🔗 ເຂົ້າເວັບໄຊ: http://localhost:${PORT}`);
  console.log(`🔗 ໜ້າແອັດມິນ: http://localhost:${PORT}/admin.html`);
  console.log(`=================================`);
});