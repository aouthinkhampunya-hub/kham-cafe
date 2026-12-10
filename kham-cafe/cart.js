// ==== ກະຕ່າສິນຄ້າ - ໃຊ້ localStorage ເກັບຂໍ້ມູນ (ຄົງຢູ່ທຸກໜ້າ) ====
const CART_KEY = 'siew_cafe_cart';
const QUEUE_KEY = 'siew_cafe_queue';

function getCart(){
  const raw = localStorage.getItem(CART_KEY);
  return raw ? JSON.parse(raw) : [];
}

function saveCart(cart){
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  updateCartBadge();
}

function addToCart(name, price){
  const cart = getCart();
  const existing = cart.find(item => item.name === name);
  if(existing){
    existing.qty += 1;
  } else {
    cart.push({ name: name, price: price, qty: 1 });
  }
  saveCart(cart);
  const btn = event && event.target;
  if(btn){
    const old = btn.textContent;
    btn.textContent = '✓ ເພີ່ມແລ້ວ';
    setTimeout(() => { btn.textContent = old; }, 900);
  }
}

function removeFromCart(name){
  let cart = getCart();
  cart = cart.filter(item => item.name !== name);
  saveCart(cart);
  if(typeof renderCart === 'function') renderCart();
}

function changeQty(name, delta){
  const cart = getCart();
  const item = cart.find(i => i.name === name);
  if(!item) return;
  item.qty += delta;
  if(item.qty <= 0){ removeFromCart(name); return; }
  saveCart(cart);
  if(typeof renderCart === 'function') renderCart();
}

function clearCart(){
  localStorage.removeItem(CART_KEY);
  updateCartBadge();
}

function cartTotal(){
  return getCart().reduce((sum, item) => sum + item.price * item.qty, 0);
}

function cartCount(){
  return getCart().reduce((sum, item) => sum + item.qty, 0);
}

function nextQueueNumber(){
  let n = parseInt(localStorage.getItem(QUEUE_KEY) || '20', 10);
  n += 1;
  localStorage.setItem(QUEUE_KEY, String(n));
  return n;
}

function formatKip(n){
  return n.toLocaleString('en-US') + ' ກີບ';
}

function updateCartBadge(){
  document.querySelectorAll('.cart-badge').forEach(function(el){
    const count = cartCount();
    el.textContent = count;
    el.style.display = count > 0 ? 'flex' : 'none';
  });
}

document.addEventListener('DOMContentLoaded', updateCartBadge);