// Shared frontend shell
'use strict';

function showBanner(message) {
  const banner = document.getElementById('error-banner');
  if (!banner) return;
  banner.textContent = message;
  banner.style.display = 'block';
}

function hideBanner() {
  const banner = document.getElementById('error-banner');
  if (banner) banner.style.display = 'none';
}

async function apiFetch(path, options = {}) {
  try {
    const res = await fetch(path, {
      credentials: 'same-origin',
      ...options
    });

    if (res.status === 503) {
      showBanner('A service is temporarily unavailable (503).');
      return null;
    }

    return res;
  } catch (e) {
    showBanner('A service is unreachable.');
    return null;
  }
}

async function loadProducts() {
  const res = await apiFetch('/api/catalog/products');
  if (!res) return;

  const body = await res.json();
  const list = document.getElementById('product-list');

  if (!list) return;

  if (!res.ok || !body.data) {
    showBanner('Unable to load products.');
    return;
  }

  hideBanner();
  list.innerHTML = '';

  body.data.forEach((product) => {
    const card = document.createElement('div');
    card.className = 'card';

    const name = document.createElement('h3');
    name.textContent = product.name;

    const price = document.createElement('p');
    price.textContent = '$' + Number(product.price).toFixed(2);

    const button = document.createElement('button');
    button.textContent = 'Add to Cart';
    button.disabled = Number(product.stock) < 1;

    button.addEventListener('click', () => {
      addToCart(product.id, button);
    });

    card.appendChild(name);
    card.appendChild(price);
    card.appendChild(button);

    list.appendChild(card);
  });
}

async function addToCart(productId, button) {
  button.disabled = true;

  try {
    const res = await apiFetch('/api/cart', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        product_id: productId,
        qty: 1
      })
    });

    if (!res) return;

    const body = await res.json();

    if (res.status === 401) {
      alert('Please log in first.');
      window.location.href = '/auth/';
      return;
    }

    if (!res.ok) {
      throw new Error(body.error || 'Could not add product.');
    }

    alert('Product added to cart successfully!');
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

document.addEventListener('DOMContentLoaded', loadProducts);