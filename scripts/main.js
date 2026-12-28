/* ==========================================
   MAIN JAVASCRIPT - Fetch JSON, Dynamic Category Filter, Sort, Gallery & Hover Zoom
   ========================================== */

let products = [];
let configuredCategories = [];
let activeGenderFilter = 'all';
let currentGallery = [];
let currentImageIndex = 0;

/* Chuẩn hóa chuỗi tiếng Việt để so sánh chính xác (bỏ khoảng trắng thừa, không phân biệt hoa/thường) */
function normalizeText(str) {
  return String(str || '').trim().toLowerCase().normalize('NFC');
}

/* Tự động dò tìm đúng các phần tử điều khiển trên trang dù index.html đặt id khác nhau */
function getFilterElements() {
  const allSelects = Array.from(document.querySelectorAll('select'));

  const searchInput =
    document.getElementById('search') ||
    document.getElementById('searchInput') ||
    document.querySelector('input[type="search"], input[placeholder*="từ khóa" i], input[placeholder*="tìm" i]');

  const sortSelect =
    document.getElementById('sort') ||
    document.getElementById('sortSelect') ||
    document.getElementById('priceSort') ||
    allSelects.find(sel =>
      Array.from(sel.options).some(opt => /cao|thấp|asc|desc|price/i.test(opt.value + ' ' + opt.textContent))
    );

  const categorySelect =
    document.getElementById('categoryFilter') ||
    document.getElementById('category') ||
    document.getElementById('categorySelect') ||
    allSelects.find(sel => sel !== sortSelect);

  return { searchInput, sortSelect, categorySelect };
}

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

/* Gom ảnh chính (imageUrl) và danh sách ảnh phụ (gallery) */
function extractProductImages(item) {
  const list = [];
  if (item.imageUrl && typeof item.imageUrl === 'string') {
    list.push(item.imageUrl.trim());
  }
  if (Array.isArray(item.gallery)) {
    item.gallery.forEach(entry => {
      if (typeof entry === 'string' && entry.trim()) {
        list.push(entry.trim());
      } else if (entry && typeof entry === 'object' && typeof entry.image === 'string' && entry.image.trim()) {
        list.push(entry.image.trim());
      }
    });
  }
  const uniqueImages = [...new Set(list.filter(Boolean))];
  return uniqueImages.length > 0
    ? uniqueImages
    : ['https://placehold.co/600x800?text=No+Image'];
}

/* Tải dữ liệu sản phẩm và danh mục thể loại từ data/products.json */
async function loadProducts() {
  const grid = document.getElementById('productsGrid') || document.querySelector('.products-grid, #productGrid');
  try {
    const response = await fetch('./data/products.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();

    // Đọc danh sách thể loại do Admin cấu hình
    if (Array.isArray(data.categories)) {
      configuredCategories = data.categories
        .map(c => (typeof c === 'string' ? c : c?.name))
        .filter(Boolean)
        .map(c => c.trim());
    }

    const rawItems = Array.isArray(data) ? data : (data.items || data.products || []);

    products = rawItems.map((item, idx) => {
      const images = extractProductImages(item);
      return {
        ...item,
        id: String(item.id ?? idx + 1),
        price: Number(item.price) || 0,
        category: (item.category || 'Khác').trim(),
        gender: (item.gender || 'unisex').trim().toLowerCase(),
        imageUrl: images[0],
        images
      };
    });

    rebuildCategoryDropdown();
    applyFilters();
  } catch (error) {
    console.error('Lỗi tải data/products.json:', error);
    if (grid) {
      grid.innerHTML = '<div class="no-products">Không thể tải dữ liệu sản phẩm. Hãy chạy qua Local Server hoặc Netlify.</div>';
    }
  }
}

/* Đồng bộ lại toàn bộ option của thẻ <select> Thể loại để khớp 100% với Admin & dữ liệu JSON */
function rebuildCategoryDropdown() {
  const { categorySelect } = getFilterElements();
  if (!categorySelect) return;

  // Gộp thể loại từ cấu hình Admin + thể loại thực tế đang có trong sản phẩm (tránh bỏ sót)
  const categoryMap = new Map();
  [...configuredCategories, ...products.map(p => p.category)].forEach(cat => {
    const clean = String(cat || '').trim();
    const key = normalizeText(clean);
    if (clean && !categoryMap.has(key)) {
      // Viết hoa chữ cái đầu cho đẹp mắt
      const label = clean.charAt(0).toUpperCase() + clean.slice(1);
      categoryMap.set(key, label);
    }
  });

  const previousValue = normalizeText(categorySelect.value);

  // Xóa các option cứng bị sai value trong HTML cũ và tạo lại chuẩn xác
  categorySelect.innerHTML = '<option value="all">Tất cả</option>';
  categoryMap.forEach((label, key) => {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = label;
    categorySelect.appendChild(option);
  });

  // Giữ lại lựa chọn trước đó nếu vẫn tồn tại
  if (previousValue && previousValue !== 'all' && categoryMap.has(previousValue)) {
    categorySelect.value = previousValue;
  } else {
    categorySelect.value = 'all';
  }
}

/* Render danh sách sản phẩm ra lưới */
function renderProducts(filteredProducts) {
  const grid = document.getElementById('productsGrid') || document.querySelector('.products-grid, #productGrid');
  if (!grid) return;

  if (filteredProducts.length === 0) {
    grid.innerHTML = '<div class="no-products">Không tìm thấy sản phẩm phù hợp</div>';
    return;
  }

  grid.innerHTML = filteredProducts.map((product) => {
    const photoCountBadge = product.images && product.images.length > 1
      ? `<span style="position:absolute; bottom:8px; right:8px; background:rgba(0,0,0,0.65); color:#fff; font-size:11px; padding:2px 8px; border-radius:12px;">+${product.images.length} ảnh</span>`
      : '';

    return `
      <article class="product-card" data-id="${product.id}" data-category="${product.category}" data-price="${product.price}" style="cursor: pointer;">
        <div class="product-image" style="position: relative;">
          <img src="${optimizeCloudinaryUrl(product.imageUrl, 600)}" alt="${product.name}" loading="lazy">
          ${photoCountBadge}
        </div>
        <div class="product-info">
          <h3>${product.name}</h3>
          <div class="product-price">${formatCurrency(product.price)}</div>
          <span class="product-category">${product.category}</span>
        </div>
      </article>
    `;
  }).join('');

  addProductClickHandlers();
}

/* Nhận diện kiểu sắp xếp giá (hỗ trợ mọi kiểu value trong HTML cũ) */
function sortByPrice(list, rawOrder, selectedText = '') {
  const sorted = [...list];
  const signal = `${rawOrder} ${selectedText}`.toLowerCase();

  if (signal.includes('desc') || signal.includes('high') || /cao.*thấp/.test(signal)) {
    return sorted.sort((a, b) => b.price - a.price);
  }
  if (signal.includes('asc') || signal.includes('low') || /thấp.*cao/.test(signal)) {
    return sorted.sort((a, b) => a.price - b.price);
  }
  return sorted;
}

/* Kết hợp Tìm kiếm + Lọc thể loại + Lọc giới tính (menu trên) + Sắp xếp */
function applyFilters() {
  const { searchInput, sortSelect, categorySelect } = getFilterElements();

  const searchText = searchInput ? normalizeText(searchInput.value) : '';
  const sortOrder = sortSelect ? sortSelect.value : 'default';
  const sortText = sortSelect && sortSelect.selectedIndex >= 0
    ? sortSelect.options[sortSelect.selectedIndex].textContent
    : '';

  const selectedCategoryVal = categorySelect ? normalizeText(categorySelect.value) : 'all';
  const selectedCategoryText = categorySelect && categorySelect.selectedIndex >= 0
    ? normalizeText(categorySelect.options[categorySelect.selectedIndex].textContent)
    : 'all';

  let filtered = [...products];

  // 1. Lọc theo từ khóa tìm kiếm
  if (searchText) {
    filtered = filtered.filter(p =>
      normalizeText(p.name).includes(searchText) ||
      normalizeText(p.category).includes(searchText)
    );
  }

  // 2. Lọc theo thể loại
  const isAllCategory =
    !selectedCategoryVal ||
    selectedCategoryVal === 'all' ||
    selectedCategoryVal === 'tat-ca' ||
    selectedCategoryText === 'tất cả';

  if (!isAllCategory) {
    filtered = filtered.filter(p => {
      const prodCat = normalizeText(p.category);
      return prodCat === selectedCategoryVal || prodCat === selectedCategoryText;
    });
  }

  // 3. Lọc theo giới tính (khi bấm Nam / Nữ trên thanh menu header)
  if (activeGenderFilter !== 'all') {
    filtered = filtered.filter(p => p.gender === activeGenderFilter || p.gender === 'unisex');
  }

  // 4. Sắp xếp giá
  filtered = sortByPrice(filtered, sortOrder, sortText);
  renderProducts(filtered);
}

/* Khởi tạo sự kiện cho các ô lọc và thanh điều hướng trên cùng */
function initFilters() {
  const { searchInput, sortSelect, categorySelect } = getFilterElements();

  if (searchInput) searchInput.addEventListener('input', applyFilters);
  if (sortSelect) sortSelect.addEventListener('change', applyFilters);
  if (categorySelect) {
    categorySelect.addEventListener('change', () => {
      activeGenderFilter = 'all'; // Reset bộ lọc menu trên khi người dùng chủ động đổi dropdown
      applyFilters();
    });
  }

  // Hỗ trợ thêm click vào menu Header: Collections / Nam / Nữ / Phụ kiện (nếu có)
  document.querySelectorAll('header a, nav a').forEach(link => {
    const label = normalizeText(link.textContent);
    if (['collections', 'tất cả', 'nam', 'nữ', 'phụ kiện'].includes(label)) {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        if (label === 'nam') {
          activeGenderFilter = 'men';
          if (categorySelect) categorySelect.value = 'all';
        } else if (label === 'nữ') {
          activeGenderFilter = 'women';
          if (categorySelect) categorySelect.value = 'all';
        } else if (label === 'phụ kiện') {
          activeGenderFilter = 'all';
          if (categorySelect) categorySelect.value = 'phụ kiện';
        } else {
          activeGenderFilter = 'all';
          if (categorySelect) categorySelect.value = 'all';
        }
        applyFilters();
      });
    }
  });
}

/* ================= LIGHTBOX GALLERY & HOVER ZOOM ================= */
function injectLightboxStyles() {
  if (document.getElementById('lightboxCustomStyles')) return;
  const style = document.createElement('style');
  style.id = 'lightboxCustomStyles';
  style.textContent = `
    #productLightbox {
      display: none; position: fixed; inset: 0; z-index: 9999;
      background: rgba(0, 0, 0, 0.85); align-items: center; justify-content: center;
      padding: 16px;
    }
    #lightboxCard {
      background: #fff; color: #111; max-width: 920px; width: 100%; max-height: 92vh;
      border-radius: 12px; overflow-y: auto; position: relative;
      display: grid; grid-template-columns: minmax(300px, 1.25fr) minmax(260px, 1fr);
      box-shadow: 0 24px 60px rgba(0,0,0,0.45);
    }
    @media (max-width: 720px) {
      #lightboxCard { grid-template-columns: 1fr; }
    }
    .lb-media-col {
      background: #f6f6f6; display: flex; flex-direction: column;
      justify-content: space-between; padding: 16px; gap: 12px;
    }
    .lb-zoom-stage {
      position: relative; width: 100%; height: 430px; overflow: hidden;
      border-radius: 8px; background: #fff; display: flex;
      align-items: center; justify-content: center; cursor: zoom-in;
      border: 1px solid #eaeaea;
    }
    @media (max-width: 720px) {
      .lb-zoom-stage { height: 320px; }
    }
    #lightboxImg {
      width: 100%; height: 100%; object-fit: contain; display: block;
      transition: transform 0.18s ease-out; transform-origin: center center;
      user-select: none; -webkit-user-drag: none;
    }
    .lb-zoom-hint {
      position: absolute; bottom: 10px; left: 10px;
      background: rgba(0,0,0,0.55); color: #fff; font-size: 11px;
      padding: 4px 9px; border-radius: 20px; pointer-events: none;
      transition: opacity 0.2s;
    }
    .lb-zoom-stage.is-zooming .lb-zoom-hint { opacity: 0; }
    .lb-counter {
      position: absolute; top: 10px; left: 10px;
      background: rgba(0,0,0,0.6); color: #fff; font-size: 12px;
      padding: 3px 10px; border-radius: 20px; pointer-events: none;
    }
    .lb-nav-btn {
      position: absolute; top: 50%; transform: translateY(-50%);
      background: rgba(255,255,255,0.9); color: #111; border: 1px solid #ddd;
      width: 36px; height: 36px; border-radius: 50%; font-size: 18px;
      cursor: pointer; display: flex; align-items: center; justify-content: center;
      box-shadow: 0 2px 8px rgba(0,0,0,0.18); z-index: 3;
    }
    .lb-nav-btn:hover { background: #111; color: #fff; }
    #lbPrevBtn { left: 10px; }
    #lbNextBtn { right: 10px; }
    .lb-thumbs {
      display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px;
      scrollbar-width: thin;
    }
    .lb-thumb-btn {
      width: 64px; height: 64px; flex: 0 0 64px; border-radius: 6px;
      overflow: hidden; border: 2px solid transparent; padding: 0;
      cursor: pointer; background: #fff; opacity: 0.65; transition: all 0.15s;
    }
    .lb-thumb-btn:hover { opacity: 0.95; }
    .lb-thumb-btn.active {
      border-color: #c0392b; opacity: 1; box-shadow: 0 0 0 2px rgba(192,57,43,0.2);
    }
    .lb-thumb-btn img {
      width: 100%; height: 100%; object-fit: cover; display: block;
    }
  `;
  document.head.appendChild(style);
}

function ensureLightboxExists() {
  injectLightboxStyles();
  let modal = document.getElementById('productLightbox');
  if (modal) return modal;

  modal = document.createElement('div');
  modal.id = 'productLightbox';
  modal.innerHTML = `
    <div id="lightboxCard">
      <button id="lightboxClose" aria-label="Đóng" style="position: absolute; top: 12px; right: 14px; background: rgba(0,0,0,0.65); color: #fff; border: none; width: 34px; height: 34px; border-radius: 50%; font-size: 20px; cursor: pointer; z-index: 5;">&times;</button>

      <div class="lb-media-col">
        <div class="lb-zoom-stage" id="lbZoomStage">
          <span class="lb-counter" id="lbCounter">1 / 1</span>
          <button type="button" class="lb-nav-btn" id="lbPrevBtn" aria-label="Ảnh trước">&#10094;</button>
          <img id="lightboxImg" src="" alt="">
          <button type="button" class="lb-nav-btn" id="lbNextBtn" aria-label="Ảnh kế">&#10095;</button>
          <span class="lb-zoom-hint">🔍 Rê chuột lên ảnh để phóng to</span>
        </div>
        <div class="lb-thumbs" id="lbThumbs"></div>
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

  const zoomStage = modal.querySelector('#lbZoomStage');
  const mainImg = modal.querySelector('#lightboxImg');
  const ZOOM_SCALE = 2.2;

  const resetZoom = () => {
    zoomStage.classList.remove('is-zooming');
    mainImg.style.transform = 'scale(1)';
    mainImg.style.transformOrigin = 'center center';
  };

  zoomStage.addEventListener('mousemove', (e) => {
    if (e.target.closest('.lb-nav-btn')) {
      resetZoom();
      return;
    }
    const rect = zoomStage.getBoundingClientRect();
    const xPercent = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const yPercent = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

    zoomStage.classList.add('is-zooming');
    mainImg.style.transformOrigin = `${xPercent}% ${yPercent}%`;
    mainImg.style.transform = `scale(${ZOOM_SCALE})`;
  });

  zoomStage.addEventListener('mouseleave', resetZoom);

  modal.querySelector('#lbPrevBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    resetZoom();
    setActiveGalleryImage(currentImageIndex - 1);
  });

  modal.querySelector('#lbNextBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    resetZoom();
    setActiveGalleryImage(currentImageIndex + 1);
  });

  const closeModal = () => {
    resetZoom();
    modal.style.display = 'none';
    document.body.style.overflow = '';
  };

  modal.querySelector('#lightboxClose').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', (e) => {
    if (modal.style.display !== 'flex') return;
    if (e.key === 'Escape') closeModal();
    if (e.key === 'ArrowLeft') setActiveGalleryImage(currentImageIndex - 1);
    if (e.key === 'ArrowRight') setActiveGalleryImage(currentImageIndex + 1);
  });

  return modal;
}

function setActiveGalleryImage(index) {
  if (!currentGallery.length) return;
  const total = currentGallery.length;
  currentImageIndex = ((index % total) + total) % total;

  const modal = document.getElementById('productLightbox');
  if (!modal) return;

  const mainImg = modal.querySelector('#lightboxImg');
  mainImg.src = optimizeCloudinaryUrl(currentGallery[currentImageIndex], 1600);

  const counter = modal.querySelector('#lbCounter');
  const prevBtn = modal.querySelector('#lbPrevBtn');
  const nextBtn = modal.querySelector('#lbNextBtn');

  counter.textContent = `${currentImageIndex + 1} / ${total}`;
  counter.style.display = total > 1 ? 'block' : 'none';
  prevBtn.style.display = total > 1 ? 'flex' : 'none';
  nextBtn.style.display = total > 1 ? 'flex' : 'none';

  modal.querySelectorAll('.lb-thumb-btn').forEach((btn, idx) => {
    btn.classList.toggle('active', idx === currentImageIndex);
  });
}

function openLightbox(product) {
  const modal = ensureLightboxExists();
  currentGallery = product.images && product.images.length
    ? product.images
    : extractProductImages(product);

  modal.querySelector('#lightboxImg').alt = product.name;
  modal.querySelector('#lightboxCategory').textContent = product.category;
  modal.querySelector('#lightboxTitle').textContent = product.name;
  modal.querySelector('#lightboxPrice').textContent = formatCurrency(product.price);
  modal.querySelector('#lightboxDesc').textContent = product.description || 'Sản phẩm chính hãng, chất liệu thoáng mát, phom dáng chuẩn.';

  const thumbsContainer = modal.querySelector('#lbThumbs');
  if (currentGallery.length > 1) {
    thumbsContainer.style.display = 'flex';
    thumbsContainer.innerHTML = currentGallery.map((imgUrl, idx) => `
      <button type="button" class="lb-thumb-btn ${idx === 0 ? 'active' : ''}" data-index="${idx}" aria-label="Xem ảnh ${idx + 1}">
        <img src="${optimizeCloudinaryUrl(imgUrl, 160)}" alt="Ảnh ${idx + 1}">
      </button>
    `).join('');

    thumbsContainer.querySelectorAll('.lb-thumb-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        setActiveGalleryImage(Number(btn.dataset.index));
      });
    });
  } else {
    thumbsContainer.style.display = 'none';
    thumbsContainer.innerHTML = '';
  }

  setActiveGalleryImage(0);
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