/* =========================================================
   MAIN JAVASCRIPT - HUSHH Editorial Theme (Crash-Proof & Verified)
   ========================================================= */

let products = [];
let configuredCategories = [];
let activeGenderFilter = 'all';
let currentGallery = [];
let currentImageIndex = 0;
let activeLightboxProduct = null;
let selectedProductSize = '';

// Trạng thái Hero Slideshow (3 giây / 1 hình đầu mỗi sản phẩm)
let heroSlides = [];
let heroCurrentIndex = 0;
let heroTimer = null;
const HERO_INTERVAL_MS = 3000;

// Trạng thái băng chuyền hồng NEW ARRIVALS
let activeArrivalTab = 'new';
let arrivalOffset = 0;

function normalizeText(str) {
  return String(str || '').trim().toLowerCase().normalize('NFC');
}

/* Tự động tìm đúng các ô bộ lọc dù HTML ở phiên bản nào */
function getFilterElements() {
  const allSelects = Array.from(document.querySelectorAll('select'));

  const searchInput =
    document.getElementById('search') ||
    document.getElementById('searchInput') ||
    document.querySelector('input[type="search"], input[placeholder*="từ khóa" i], input[placeholder*="tìm" i]');

  const sortSelect =
    document.getElementById('sort') ||
    document.getElementById('sortSelect') ||
    allSelects.find(sel =>
      Array.from(sel.options).some(opt => /cao|thấp|asc|desc|price/i.test(opt.value + ' ' + opt.textContent))
    );

  const categorySelect =
    document.getElementById('categoryFilter') ||
    document.getElementById('category') ||
    allSelects.find(sel => sel !== sortSelect);

  return { searchInput, sortSelect, categorySelect };
}

function optimizeCloudinaryUrl(url, width = 600) {
  if (!url || typeof url !== 'string') return 'https://placehold.co/800x600?text=HUSHH';
  if (!url.includes('res.cloudinary.com') || !url.includes('/upload/')) return url;
  if (url.includes('f_auto') || url.includes('q_auto')) return url;
  return url.replace('/upload/', `/upload/f_auto,q_auto,w_${width}/`);
}

function formatCurrency(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
}

function extractProductImages(item) {
  const list = [];
  if (item && item.imageUrl && typeof item.imageUrl === 'string') {
    list.push(item.imageUrl.trim());
  }
  if (item && Array.isArray(item.gallery)) {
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
    : ['https://placehold.co/800x600?text=HUSHH'];
}

function resolveProductSizes(item) {
  if (item && Array.isArray(item.sizes) && item.sizes.length > 0) {
    const parsed = item.sizes
      .map(s => (typeof s === 'object' && s !== null ? s.size || s.name || '' : String(s)))
      .map(s => s.trim())
      .filter(Boolean);
    if (parsed.length > 0) return parsed;
  }
  if (item && typeof item.sizes === 'string' && item.sizes.trim()) {
    return item.sizes.split(',').map(s => s.trim()).filter(Boolean);
  }
  const cat = normalizeText(item ? item.category : '');
  if (cat.includes('phụ kiện') || cat.includes('túi')) {
    return ['Freesize'];
  }
  return ['S', 'M', 'L', 'XL'];
}

function resolveSizeGuide(item, sizes) {
  if (item && item.sizeGuide && String(item.sizeGuide).trim()) {
    return String(item.sizeGuide).trim();
  }
  if (sizes.length === 1 && normalizeText(sizes[0]) === 'freesize') {
    return 'Kích thước: Freesize (Thiết kế dễ phối, phù hợp nhiều vóc dáng)';
  }
  return 'Bảng size tham khảo: S (45–53kg) • M (54–62kg) • L (63–70kg) • XL (71–78kg)';
}

/* ================= 1. HERO SLIDESHOW (3 GIÂY / 1 HÌNH ĐẦU MỖI SP) ================= */
function injectHeroSliderStyles() {
  if (document.getElementById('heroSliderCustomStyles')) return;
  const style = document.createElement('style');
  style.id = 'heroSliderCustomStyles';
  style.textContent = `
    .hero-slideshow-box {
      position: relative;
      width: 100%;
      height: 360px;
      border-radius: 26px;
      overflow: hidden;
      background: rgba(255, 255, 255, 0.52);
      cursor: pointer;
    }
    .hero-slide-item {
      position: absolute;
      inset: 0;
      opacity: 0;
      visibility: hidden;
      transition: opacity 0.9s cubic-bezier(0.4, 0, 0.2, 1), visibility 0.9s;
      z-index: 1;
    }
    .hero-slide-item.active {
      opacity: 1;
      visibility: visible;
      z-index: 2;
    }
    .hero-slide-item img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      transform: scale(1.05);
      transition: transform 3.4s cubic-bezier(0.25, 0.46, 0.45, 0.94);
    }
    .hero-slide-item.active img {
      transform: scale(1);
    }
    .hero-slide-caption {
      position: absolute;
      left: 12px;
      right: 12px;
      bottom: 28px;
      padding: 10px 14px;
      border-radius: 14px;
      background: rgba(22, 22, 22, 0.65);
      backdrop-filter: blur(8px);
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      z-index: 3;
      pointer-events: none;
    }
    .hero-caption-title {
      margin: 0;
      font-size: 14px;
      font-weight: 700;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .hero-caption-price {
      font-size: 13px;
      font-weight: 800;
      background: #c56378;
      padding: 3px 10px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .hero-dots {
      position: absolute;
      bottom: 9px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      gap: 5px;
      z-index: 4;
    }
    .hero-dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      border: none;
      padding: 0;
      background: rgba(255, 255, 255, 0.55);
      cursor: pointer;
      transition: all 0.3s ease;
    }
    .hero-dot.active {
      width: 20px;
      background: #c56378;
    }
  `;
  document.head.appendChild(style);
}

function initHeroSlideshow(productList) {
  if (!Array.isArray(productList) || productList.length === 0) return;

  let sliderBox = document.getElementById('heroAutoSlideshow');

  // Dự phòng nếu trang đang dùng thẻ .hero-image cũ chưa có #heroAutoSlideshow
  if (!sliderBox) {
    const legacyHeroImg = document.querySelector('.hero-image img, .hero-img');
    if (legacyHeroImg) {
      sliderBox = document.createElement('div');
      sliderBox.id = 'heroAutoSlideshow';
      sliderBox.className = 'hero-slideshow-box';
      legacyHeroImg.replaceWith(sliderBox);
    }
  }

  if (!sliderBox) return;

  injectHeroSliderStyles();

  heroSlides = productList
    .filter(prod => prod && prod.imageUrl)
    .map(prod => ({ imageUrl: prod.imageUrl, product: prod }));

  if (heroSlides.length === 0) return;

  sliderBox.innerHTML = `
    ${heroSlides.map((slide, idx) => `
      <div class="hero-slide-item ${idx === 0 ? 'active' : ''}" data-index="${idx}">
        <img src="${optimizeCloudinaryUrl(slide.imageUrl, 1000)}" alt="${slide.product.name}">
        <div class="hero-slide-caption">
          <p class="hero-caption-title">${slide.product.name}</p>
          <span class="hero-caption-price">${formatCurrency(slide.product.price)}</span>
        </div>
      </div>
    `).join('')}
    ${heroSlides.length > 1 ? `
      <div class="hero-dots">
        ${heroSlides.map((_, idx) => `
          <button type="button" class="hero-dot ${idx === 0 ? 'active' : ''}" data-dot="${idx}" aria-label="Slide ${idx + 1}"></button>
        `).join('')}
      </div>
    ` : ''}
  `;

  heroCurrentIndex = 0;

  const goToSlide = (nextIdx) => {
    if (heroSlides.length <= 1) return;
    const total = heroSlides.length;
    heroCurrentIndex = ((nextIdx % total) + total) % total;

    sliderBox.querySelectorAll('.hero-slide-item').forEach((el, idx) => {
      el.classList.toggle('active', idx === heroCurrentIndex);
    });
    sliderBox.querySelectorAll('.hero-dot').forEach((dot, idx) => {
      dot.classList.toggle('active', idx === heroCurrentIndex);
    });
  };

  const stopAutoPlay = () => {
    if (heroTimer) {
      clearInterval(heroTimer);
      heroTimer = null;
    }
  };

  const startAutoPlay = () => {
    stopAutoPlay();
    if (heroSlides.length > 1) {
      heroTimer = setInterval(() => goToSlide(heroCurrentIndex + 1), HERO_INTERVAL_MS);
    }
  };

  sliderBox.querySelectorAll('.hero-dot').forEach(dot => {
    dot.addEventListener('click', (e) => {
      e.stopPropagation();
      goToSlide(Number(dot.dataset.dot));
      startAutoPlay();
    });
  });

  sliderBox.onclick = () => {
    const activeSlide = heroSlides[heroCurrentIndex];
    if (activeSlide && activeSlide.product) openLightbox(activeSlide.product);
  };

  sliderBox.onmouseenter = stopAutoPlay;
  sliderBox.onmouseleave = startAutoPlay;

  startAutoPlay();
}

/* ================= 2. BĂNG CHUYỀN HỒNG NEW ARRIVALS ================= */
function getArrivalPool() {
  if (!products.length) return [];
  if (activeArrivalTab === 'choice') {
    return [...products].sort((a, b) => b.price - a.price);
  }
  if (activeArrivalTab === 'best') {
    return [...products].reverse();
  }
  return [...products];
}

function getVisibleArchCount() {
  if (window.innerWidth <= 600) return 1;
  if (window.innerWidth <= 860) return 2;
  return 3;
}

function renderArrivalsCarousel() {
  const track = document.getElementById('arrivalsTrack');
  if (!track || !products.length) return;

  const pool = getArrivalPool();
  const count = Math.min(getVisibleArchCount(), pool.length);
  const visibleItems = [];

  for (let i = 0; i < count; i++) {
    const idx = ((arrivalOffset + i) % pool.length + pool.length) % pool.length;
    visibleItems.push(pool[idx]);
  }

  track.innerHTML = visibleItems.map(prod => `
    <article class="arch-card" data-id="${prod.id}">
      <div class="arch-frame">
        <span class="arch-tag">${prod.category}</span>
        <img src="${optimizeCloudinaryUrl(prod.imageUrl, 600)}" alt="${prod.name}">
      </div>
      <div class="arch-footer">
        <div style="min-width:0;">
          <p class="arch-info-title">${prod.name}</p>
          <span class="arch-info-price">${formatCurrency(prod.price)}</span>
        </div>
        <button type="button" class="arch-learn-btn">Xem chi tiết</button>
      </div>
    </article>
  `).join('');

  track.querySelectorAll('.arch-card').forEach(card => {
    card.addEventListener('click', () => {
      const prod = products.find(p => String(p.id) === String(card.dataset.id));
      if (prod) openLightbox(prod);
    });
  });
}

function initArrivalsControls() {
  document.querySelectorAll('.arrival-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.arrival-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      activeArrivalTab = tab.dataset.tab || 'new';
      arrivalOffset = 0;
      renderArrivalsCarousel();
    });
  });

  const prevBtn = document.getElementById('arrivalPrevBtn');
  const nextBtn = document.getElementById('arrivalNextBtn');

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      arrivalOffset--;
      renderArrivalsCarousel();
    });
  }
  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      arrivalOffset++;
      renderArrivalsCarousel();
    });
  }

  window.addEventListener('resize', renderArrivalsCarousel);
}

/* ================= 3. KHUNG ẢNH EDITORIAL COLLAGE ================= */
function renderEditorialCollage() {
  const container = document.getElementById('editorialCollage');
  if (!container || !products.length) return;

  const picks = [
    products[0],
    products[1 % products.length],
    products[2 % products.length]
  ];

  container.innerHTML = `
    <div class="collage-card tall" data-id="${picks[0].id}" title="${picks[0].name}">
      <img src="${optimizeCloudinaryUrl(picks[0].imageUrl, 700)}" alt="${picks[0].name}">
    </div>
    <div class="collage-card small" data-id="${picks[1].id}" title="${picks[1].name}">
      <img src="${optimizeCloudinaryUrl((picks[1].images && picks[1].images[1]) || picks[1].imageUrl, 500)}" alt="${picks[1].name}">
    </div>
    <div class="collage-card small" data-id="${picks[2].id}" title="${picks[2].name}">
      <img src="${optimizeCloudinaryUrl(picks[2].imageUrl, 500)}" alt="${picks[2].name}">
    </div>
  `;

  container.querySelectorAll('.collage-card').forEach(card => {
    card.addEventListener('click', () => {
      const prod = products.find(p => String(p.id) === String(card.dataset.id));
      if (prod) openLightbox(prod);
    });
  });
}

/* ================= 4. TẢI SẢN PHẨM & BỘ LỌC ================= */
async function loadProducts() {
  const grid = document.getElementById('productsGrid') || document.querySelector('.products-grid');
  try {
    const response = await fetch('./data/products.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const rawText = await response.text();
    if (rawText.includes('<<<<<<<') || rawText.includes('>>>>>>>')) {
      throw new Error('File data/products.json đang bị kẹt ký tự xung đột Git (<<<<<<< HEAD). Hãy xóa các dòng ký hiệu đó.');
    }

    const data = JSON.parse(rawText);

    if (Array.isArray(data.categories)) {
      configuredCategories = data.categories
        .map(c => (typeof c === 'string' ? c : (c && c.name)))
        .filter(Boolean)
        .map(c => String(c).trim());
    }

    const rawItems = Array.isArray(data) ? data : (data.items || data.products || []);

    products = rawItems.map((item, idx) => {
      const images = extractProductImages(item);
      const sizes = resolveProductSizes(item);
      return {
        ...item,
        id: String(item.id ?? idx + 1),
        name: String(item.name || `Sản phẩm ${idx + 1}`),
        price: Number(item.price) || 0,
        category: String(item.category || 'Khác').trim(),
        gender: String(item.gender || 'unisex').trim().toLowerCase(),
        imageUrl: images[0],
        images,
        sizes,
        sizeGuideText: resolveSizeGuide(item, sizes)
      };
    });

    rebuildCategoryDropdown();
    applyFilters();
    initHeroSlideshow(products);
    renderArrivalsCarousel();
    renderEditorialCollage();
  } catch (error) {
    console.error('Lỗi tải data/products.json:', error);
    if (grid) {
      grid.innerHTML = `<div class="no-products" style="color:#ab4e63;">Không thể tải danh sách sản phẩm: ${error.message}</div>`;
    }
  }
}

function rebuildCategoryDropdown() {
  const { categorySelect } = getFilterElements();
  if (!categorySelect) return;

  const categoryMap = new Map();
  [...configuredCategories, ...products.map(p => p.category)].forEach(cat => {
    const clean = String(cat || '').trim();
    const key = normalizeText(clean);
    if (clean && !categoryMap.has(key)) {
      const label = clean.charAt(0).toUpperCase() + clean.slice(1);
      categoryMap.set(key, label);
    }
  });

  const previousValue = normalizeText(categorySelect.value);
  categorySelect.innerHTML = '<option value="all">Tất cả</option>';

  categoryMap.forEach((label, key) => {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = label;
    categorySelect.appendChild(option);
  });

  if (previousValue && previousValue !== 'all' && categoryMap.has(previousValue)) {
    categorySelect.value = previousValue;
  } else {
    categorySelect.value = 'all';
  }
}

function renderProducts(filteredProducts) {
  const grid = document.getElementById('productsGrid') || document.querySelector('.products-grid');
  const countLabel = document.getElementById('productCountLabel');

  if (countLabel) {
    countLabel.textContent = `${filteredProducts.length} sản phẩm`;
  }
  if (!grid) return;

  if (filteredProducts.length === 0) {
    grid.innerHTML = '<div class="no-products">Không tìm thấy sản phẩm phù hợp với bộ lọc hiện tại.</div>';
    return;
  }

  grid.innerHTML = filteredProducts.map((product) => {
    const photoCountBadge = product.images && product.images.length > 1
      ? `<span style="position:absolute; bottom:10px; right:10px; background:rgba(22,22,22,0.72); color:#fff; font-size:11px; font-weight:600; padding:3px 9px; border-radius:999px;">+${product.images.length} ảnh</span>`
      : '';

    return `
      <article class="product-card" data-id="${product.id}" style="cursor: pointer;">
        <div class="product-image">
          <img src="${optimizeCloudinaryUrl(product.imageUrl, 600)}" alt="${product.name}" loading="lazy">
          ${photoCountBadge}
        </div>
        <div class="product-info">
          <h3>${product.name}</h3>
          <div class="product-meta-bottom">
            <span class="product-price">${formatCurrency(product.price)}</span>
            <span class="product-category">${product.category}</span>
          </div>
        </div>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('.product-card').forEach(card => {
    card.addEventListener('click', () => {
      const product = products.find(p => String(p.id) === String(card.dataset.id));
      if (product) openLightbox(product);
    });
  });
}

function sortByPrice(list, rawOrder, selectedText = '') {
  const sorted = [...list];
  const signal = `${rawOrder} ${selectedText}`.toLowerCase();
  if (signal.includes('desc') || /cao.*thấp/.test(signal)) {
    return sorted.sort((a, b) => b.price - a.price);
  }
  if (signal.includes('asc') || /thấp.*cao/.test(signal)) {
    return sorted.sort((a, b) => a.price - b.price);
  }
  return sorted;
}

function applyFilters() {
  const { searchInput, sortSelect, categorySelect } = getFilterElements();

  const searchText = searchInput ? normalizeText(searchInput.value) : '';
  const sortOrder = sortSelect ? sortSelect.value : 'default';
  const sortText = sortSelect && sortSelect.selectedIndex >= 0
    ? sortSelect.options[sortSelect.selectedIndex].textContent
    : '';
  const selectedCategoryVal = categorySelect ? normalizeText(categorySelect.value) : 'all';

  let filtered = [...products];

  if (searchText) {
    filtered = filtered.filter(p =>
      normalizeText(p.name).includes(searchText) ||
      normalizeText(p.category).includes(searchText)
    );
  }

  if (selectedCategoryVal && selectedCategoryVal !== 'all') {
    filtered = filtered.filter(p => normalizeText(p.category) === selectedCategoryVal);
  }

  if (activeGenderFilter !== 'all') {
    filtered = filtered.filter(p => p.gender === activeGenderFilter || p.gender === 'unisex');
  }

  filtered = sortByPrice(filtered, sortOrder, sortText);
  renderProducts(filtered);
}

function initFilters() {
  const { searchInput, sortSelect, categorySelect } = getFilterElements();

  if (searchInput) searchInput.addEventListener('input', applyFilters);
  if (sortSelect) sortSelect.addEventListener('change', applyFilters);
  if (categorySelect) {
    categorySelect.addEventListener('change', () => {
      activeGenderFilter = 'all';
      applyFilters();
    });
  }

  const quickSearchBtn = document.getElementById('quickSearchBtn');
  if (quickSearchBtn && searchInput) {
    quickSearchBtn.addEventListener('click', () => {
      searchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => searchInput.focus(), 450);
    });
  }

  document.querySelectorAll('header a, nav a').forEach(link => {
    const label = normalizeText(link.textContent);
    if (['collections', 'nam', 'nữ', 'phụ kiện'].includes(label)) {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        document.querySelectorAll('.nav-links a').forEach(a => a.classList.remove('active-nav'));
        link.classList.add('active-nav');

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
        document.getElementById('collectionsSection')?.scrollIntoView({ behavior: 'smooth' });
      });
    }
  });
}

/* ================= 5. LIGHTBOX GALLERY, HOVER ZOOM, CHỌN SIZE & ĐẶT MUA ================= */
function injectLightboxStyles() {
  if (document.getElementById('lightboxCustomStyles')) return;
  const style = document.createElement('style');
  style.id = 'lightboxCustomStyles';
  style.textContent = `
    #productLightbox {
      display: none; position: fixed; inset: 0; z-index: 9999;
      background: rgba(18, 18, 18, 0.84); align-items: center; justify-content: center;
      padding: 16px; backdrop-filter: blur(5px);
    }
    #lightboxCard {
      background: #f7f6f2; color: #161616; max-width: 940px; width: 100%; max-height: 92vh;
      border-radius: 18px; overflow-y: auto; position: relative;
      display: grid; grid-template-columns: minmax(300px, 1.2fr) minmax(280px, 1fr);
      box-shadow: 0 28px 65px rgba(0,0,0,0.45);
    }
    @media (max-width: 720px) {
      #lightboxCard { grid-template-columns: 1fr; }
    }
    .lb-media-col {
      background: #eceae4; display: flex; flex-direction: column;
      justify-content: space-between; padding: 16px; gap: 12px;
    }
    .lb-zoom-stage {
      position: relative; width: 100%; height: 430px; overflow: hidden;
      border-radius: 12px; background: #fff; display: flex;
      align-items: center; justify-content: center; cursor: zoom-in;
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
      background: rgba(22,22,22,0.62); color: #fff; font-size: 11px;
      padding: 4px 10px; border-radius: 20px; pointer-events: none;
      transition: opacity 0.2s;
    }
    .lb-zoom-stage.is-zooming .lb-zoom-hint { opacity: 0; }
    .lb-counter {
      position: absolute; top: 10px; left: 10px;
      background: rgba(22,22,22,0.65); color: #fff; font-size: 12px;
      padding: 3px 10px; border-radius: 20px; pointer-events: none;
    }
    .lb-nav-btn {
      position: absolute; top: 50%; transform: translateY(-50%);
      background: rgba(255,255,255,0.92); color: #161616; border: 1px solid #ddd;
      width: 36px; height: 36px; border-radius: 50%; font-size: 18px;
      cursor: pointer; display: flex; align-items: center; justify-content: center;
      box-shadow: 0 2px 8px rgba(0,0,0,0.18); z-index: 3;
    }
    .lb-nav-btn:hover { background: #c56378; color: #fff; border-color: #c56378; }
    #lbPrevBtn { left: 10px; }
    #lbNextBtn { right: 10px; }
    .lb-thumbs {
      display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px;
    }
    .lb-thumb-btn {
      width: 64px; height: 64px; flex: 0 0 64px; border-radius: 8px;
      overflow: hidden; border: 2px solid transparent; padding: 0;
      cursor: pointer; background: #fff; opacity: 0.65; transition: all 0.15s;
    }
    .lb-thumb-btn.active {
      border-color: #c56378; opacity: 1;
    }
    .lb-thumb-btn img {
      width: 100%; height: 100%; object-fit: cover; display: block;
    }
    .lb-size-block {
      margin-top: 8px; padding-top: 14px; border-top: 1px solid rgba(22,22,22,0.1);
    }
    .lb-size-header {
      display: flex; justify-content: space-between; align-items: center;
      font-size: 13.5px; font-weight: 700; margin-bottom: 8px;
    }
    .lb-size-options { display: flex; flex-wrap: wrap; gap: 8px; }
    .lb-size-btn {
      min-width: 48px; padding: 8px 14px; border: 1.5px solid #ccc;
      background: #fff; color: #161616; border-radius: 999px;
      font-size: 13.5px; font-weight: 700; cursor: pointer; transition: all 0.15s;
    }
    .lb-size-btn:hover { border-color: #c56378; }
    .lb-size-btn.active {
      background: #161616; color: #fff; border-color: #161616;
    }
    .lb-size-guide {
      margin-top: 10px; padding: 9px 12px; background: #eceae4;
      border-left: 3px solid #c56378; border-radius: 6px;
      font-size: 12.5px; color: #555; line-height: 1.5;
    }
    .lb-size-warning {
      display: none; color: #ab4e63; font-size: 13px; font-weight: 600; margin-top: 6px;
    }
    .lb-buy-btn {
      margin-top: 14px; width: 100%; padding: 14px 20px;
      background: #c56378; color: #fff; border: none; border-radius: 999px;
      font-size: 15px; font-weight: 800; cursor: pointer; transition: background 0.2s;
    }
    .lb-buy-btn:hover { background: #ab4e63; }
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
      <button id="lightboxClose" aria-label="Đóng" style="position: absolute; top: 12px; right: 14px; background: rgba(22,22,22,0.7); color: #fff; border: none; width: 34px; height: 34px; border-radius: 50%; font-size: 20px; cursor: pointer; z-index: 5;">&times;</button>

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

      <div style="padding: 28px 24px; display: flex; flex-direction: column; justify-content: center; gap: 10px;">
        <span id="lightboxCategory" style="font-size: 12px; text-transform: uppercase; letter-spacing: 1px; color: #6e6c68; font-weight: 700;"></span>
        <h2 id="lightboxTitle" style="margin: 0; font-size: 24px; line-height: 1.25;"></h2>
        <div id="lightboxPrice" style="font-size: 22px; font-weight: 800; color: #ab4e63;"></div>
        <p id="lightboxDesc" style="margin: 4px 0 0; color: #444; line-height: 1.6; font-size: 14.5px;"></p>

        <div class="lb-size-block">
          <div class="lb-size-header">
            <span>Chọn kích cỡ (Size):</span>
            <span id="lbSelectedSizeLabel" style="color: #ab4e63;"></span>
          </div>
          <div class="lb-size-options" id="lbSizeOptions"></div>
          <div class="lb-size-warning" id="lbSizeWarning">Vui lòng chọn size trước khi đặt mua!</div>
          <div class="lb-size-guide" id="lbSizeGuide"></div>
        </div>

        <button type="button" class="lb-buy-btn" id="lbBuyNowBtn">Đặt mua ngay &rarr;</button>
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

  modal.querySelector('#lbBuyNowBtn').addEventListener('click', () => {
    if (!activeLightboxProduct) return;
    if (!selectedProductSize) {
      modal.querySelector('#lbSizeWarning').style.display = 'block';
      return;
    }

    const checkoutPayload = {
      id: activeLightboxProduct.id,
      name: activeLightboxProduct.name,
      price: activeLightboxProduct.price,
      category: activeLightboxProduct.category,
      size: selectedProductSize,
      imageUrl: optimizeCloudinaryUrl(activeLightboxProduct.imageUrl, 400)
    };

    try {
      sessionStorage.setItem('checkoutItem', JSON.stringify(checkoutPayload));
    } catch (e) {}

    const params = new URLSearchParams({
      id: activeLightboxProduct.id,
      size: selectedProductSize
    });
    window.location.href = `checkout.html?${params.toString()}`;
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

  modal.querySelector('#lightboxImg').src = optimizeCloudinaryUrl(currentGallery[currentImageIndex], 1600);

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
  activeLightboxProduct = product;
  currentGallery = product.images && product.images.length
    ? product.images
    : extractProductImages(product);

  modal.querySelector('#lightboxImg').alt = product.name;
  modal.querySelector('#lightboxCategory').textContent = product.category;
  modal.querySelector('#lightboxTitle').textContent = product.name;
  modal.querySelector('#lightboxPrice').textContent = formatCurrency(product.price);
  modal.querySelector('#lightboxDesc').textContent = product.description || 'Thiết kế HUSHH chính hãng, chất liệu tuyển chọn và phom dáng hiện đại.';

  const sizes = product.sizes && product.sizes.length ? product.sizes : resolveProductSizes(product);
  const sizeOptionsEl = modal.querySelector('#lbSizeOptions');
  const sizeLabelEl = modal.querySelector('#lbSelectedSizeLabel');
  const sizeWarningEl = modal.querySelector('#lbSizeWarning');
  const sizeGuideEl = modal.querySelector('#lbSizeGuide');

  sizeWarningEl.style.display = 'none';
  sizeGuideEl.textContent = product.sizeGuideText || resolveSizeGuide(product, sizes);

  selectedProductSize = sizes.length === 1 ? sizes[0] : '';
  sizeLabelEl.textContent = selectedProductSize ? `Đã chọn: ${selectedProductSize}` : '';

  sizeOptionsEl.innerHTML = sizes.map(size => `
    <button type="button" class="lb-size-btn ${size === selectedProductSize ? 'active' : ''}" data-size="${size}">${size}</button>
  `).join('');

  sizeOptionsEl.querySelectorAll('.lb-size-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedProductSize = btn.dataset.size;
      sizeLabelEl.textContent = `Đã chọn: ${selectedProductSize}`;
      sizeWarningEl.style.display = 'none';
      sizeOptionsEl.querySelectorAll('.lb-size-btn').forEach(b => {
        b.classList.toggle('active', b === btn);
      });
    });
  });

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

/* Khởi chạy an toàn kể cả khi script được nạp muộn */
function bootstrapApp() {
  initFilters();
  initArrivalsControls();
  loadProducts();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrapApp);
} else {
  bootstrapApp();
}