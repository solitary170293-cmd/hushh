/* ==========================================
   MAIN JAVASCRIPT - Fetch JSON, Filter, Sort & Lightbox
   ========================================== */

let products = [];

/* Tự động gắn tham số tối ưu CDN nếu là ảnh Cloudinary */
function optimizeCloudinaryUrl(url, width = 600) {
  if (!url || typeof url !== 'string') return 'https://placehold.co/600x800?text=No+Image';
  if (!url.includes('res.cloudinary.com') || !url.includes('/upload/')) return url;
  if (url.includes('f_auto') || url.includes('q_auto')) return url;
  return url.replace('/upload/', `/upload/f_auto,q_auto,w_${width}/`);
}

/* Định dạng tiền tệ VNĐ */
function formatCurrency(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
}

/* Tải dữ liệu sản phẩm từ data/products.json */
async function loadProducts() {
  const grid = document.getElementById('productsGrid');
  try {
    const response = await fetch('./data/products.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();

    // Hỗ trợ cả mảng JSON cũ [...] lẫn cấu trúc chuẩn Decap CMS { items: [...] }
    const rawItems = Array.isArray(data) ? data : (data.items || data.products || []);

    products = rawItems.map((item, idx) => ({
      ...item,
      id: String(item.id ?? idx + 1),
      price: Number(item.price) || 0,
      category: item.category || 'Khác'
    }));

    populateCategoryDropdown(products);
    applyFilters();
  } catch (error) {
    console.error('Lỗi tải data/products.json:', error);
    if (grid) {
      grid.innerHTML = '<div class="no-products">Không thể tải dữ liệu sản phẩm. Hãy chạy qua Local Server hoặc Netlify.</div>';
    }
  }
}

/* Tự động điền danh sách thể loại nếu thẻ #categoryFilter chưa có đủ option */
function populateCategoryDropdown(items) {
  const categorySelect = document.getElementById('categoryFilter');
  if (!categorySelect || categorySelect.options.length > 2) return;

  const categories = [...new Set(items.map(p => p.category.trim()).filter(Boolean))];
  categories.forEach(cat => {
    const exists = Array.from(categorySelect.options).some(
      opt => opt.value.toLowerCase() === cat.toLowerCase()
    );
    if (!exists) {
      const option = document.createElement('option');
      option.value = cat;
      option.textContent = cat;
      categorySelect.appendChild(option);
    }
  });
}

/* Render danh sách sản phẩm ra lưới */
function renderProducts(filteredProducts) {
  const grid = document.getElementById('productsGrid');
  if (!grid) return;

  if (filteredProducts.length === 0) {
    grid.innerHTML = '<div class="no-products">Không tìm thấy sản phẩm phù hợp</div>';
    return;
  }

  grid.innerHTML = filteredProducts.map((product) => `
    <article class="product-card" data-id="${product.id}" data-category="${product.category}" data-price="${product.price}" style="cursor: pointer;">
      <div class="product-image">
        <img src="${optimizeCloudinaryUrl(product.imageUrl, 600)}" alt="${product.name}" loading="lazy">
      </div>
      <div class="product-info">
        <h3>${product.name}</h3>
        <div class="product-price">${formatCurrency(product.price)}</div>
        <span class="product-category">${product.category}</span>
      </div>
    </article>
  `).join('');

  addProductClickHandlers();
}

/* Sắp xếp theo giá */
function sortByPrice(list, order) {
  const sorted = [...list];
  if (order === 'price-desc') return sorted.sort((a, b) => b.price - a.price);
  if (order === 'price-asc') return sorted.sort((a, b) => a.price - b.price);
  return sorted;
}

/* Kết hợp Tìm kiếm + Lọc thể loại + Sắp xếp */
function applyFilters() {
  const searchInput = document.getElementById('search');
  const sortSelect = document.getElementById('sort');
  const categorySelect = document.getElementById('categoryFilter');

  const searchText = searchInput ? searchInput.value.trim().toLowerCase() : '';
  const sortOrder = sortSelect ? sortSelect.value : 'default';
  const category = categorySelect ? categorySelect.value : 'all';

  let filtered = [...products];

  if (searchText) {
    filtered = filtered.filter(p =>
      p.name.toLowerCase().includes(searchText) ||
      p.category.toLowerCase().includes(searchText)
    );
  }

  if (category && category !== 'all') {
    filtered = filtered.filter(p => p.category.toLowerCase() === category.toLowerCase());
  }

  filtered = sortByPrice(filtered, sortOrder);
  renderProducts(filtered);
}

/* Khởi tạo bộ lắng nghe sự kiện bộ lọc */
function initFilters() {
  const searchInput = document.getElementById('search');
  const sortSelect = document.getElementById('sort');
  const categorySelect = document.getElementById('categoryFilter');

  if (searchInput) searchInput.addEventListener('input', applyFilters);
  if (sortSelect) sortSelect.addEventListener('change', applyFilters);
  if (categorySelect) categorySelect.addEventListener('change', applyFilters);
}

/* ================= LIGHTBOX MODAL ================= */
function ensureLightboxExists() {
  let modal = document.getElementById('productLightbox');
  if (modal) return modal;

  modal = document.createElement('div');
  modal.id = 'productLightbox';
  modal.style.cssText = `
    display: none; position: fixed; inset: 0; z-index: 9999;
    background: rgba(0, 0, 0, 0.82); align-items: center; justify-content: center;
    padding: 20px;
  `;
  modal.innerHTML = `
    <div id="lightboxCard" style="background: #fff; color: #111; max-width: 780px; width: 100%; border-radius: 12px; overflow: hidden; position: relative; display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); box-shadow: 0 20px 50px rgba(0,0,0,0.4);">
      <button id="lightboxClose" aria-label="Đóng" style="position: absolute; top: 10px; right: 14px; background: rgba(0,0,0,0.6); color: #fff; border: none; width: 34px; height: 34px; border-radius: 50%; font-size: 20px; cursor: pointer; z-index: 2;">&times;</button>
      <div style="background: #f5f5f5; display: flex; align-items: center; justify-content: center; max-height: 80vh;">
        <img id="lightboxImg" src="" alt="" style="width: 100%; height: 100%; max-height: 520px; object-fit: contain; display: block;">
      </div>
      <div style="padding: 28px 24px; display: flex; flex-direction: column; justify-content: center; gap: 12px;">
        <span id="lightboxCategory" style="font-size: 12px; text-transform: uppercase; letter-spacing: 1px; color: #666;"></span>
        <h2 id="lightboxTitle" style="margin: 0; font-size: 24px; line-height: 1.3;"></h2>
        <div id="lightboxPrice" style="font-size: 22px; font-weight: 700; color: #c0392b;"></div>
        <p id="lightboxDesc" style="margin: 8px 0 0; color: #444; line-height: 1.6; font-size: 15px;"></p>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const closeModal = () => { modal.style.display = 'none'; document.body.style.overflow = ''; };
  modal.querySelector('#lightboxClose').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  return modal;
}

function openLightbox(product) {
  const modal = ensureLightboxExists();
  modal.querySelector('#lightboxImg').src = optimizeCloudinaryUrl(product.imageUrl, 1200);
  modal.querySelector('#lightboxImg').alt = product.name;
  modal.querySelector('#lightboxCategory').textContent = product.category;
  modal.querySelector('#lightboxTitle').textContent = product.name;
  modal.querySelector('#lightboxPrice').textContent = formatCurrency(product.price);
  modal.querySelector('#lightboxDesc').textContent = product.description || 'Sản phẩm chính hãng, chất liệu thoáng mát, phom dáng chuẩn.';
  modal.style.display = 'flex';
  document.body.style.overflow = 'hidden';
}

function addProductClickHandlers() {
  document.querySelectorAll('.product-card').forEach(card => {
    card.addEventListener('click', () => {
      const product = products.find(p => String(p.id) === String(card.dataset.id));
      if (product) openLightbox(product);
    });
  });
}

/* Khởi chạy */
document.addEventListener('DOMContentLoaded', () => {
  initFilters();
  loadProducts();
});