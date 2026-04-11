(() => {
  const listingRoot = document.getElementById('pgListing');
  if (!listingRoot) {
    return;
  }

  const category = (document.body.dataset.pgCategory || '').toLowerCase();
  const searchBar = document.getElementById('searchBar');
  const cityFilter = document.getElementById('cityFilter');
  const priceFilter = document.getElementById('priceFilter');
  const reviewFilter = document.getElementById('reviewFilter');
  let allListings = [];
  const currentImageIndex = {};

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, (character) => {
      const replacements = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      };

      return replacements[character] || character;
    });
  }

  function isLoggedIn() {
    const session = window.PGFinder?.getSession?.();
    return Boolean(session?.token);
  }

  function checkLogin(event) {
    if (isLoggedIn()) {
      return true;
    }

    event.preventDefault();
    if (window.Swal) {
      Swal.fire({
        icon: 'warning',
        title: 'Login required',
        text: 'Please login first to access contact and location.',
        confirmButtonText: 'Go to Login',
      }).then((result) => {
        if (result.isConfirmed) {
          localStorage.setItem('redirectUrl', window.location.pathname);
          window.location.href = '/index.html';
        }
      });
    } else {
      alert('Please login first.');
      window.location.href = '/index.html';
    }

    return false;
  }

  function ratingLabel(rating) {
    const number = Number(rating || 0);
    return `⭐ ${number.toFixed(1).replace(/\.0$/, '')}`;
  }

  function normalizeCity(value) {
    return String(value || '').trim().toLowerCase();
  }

  function cityLabel(value) {
    const city = String(value || '').trim();
    return city || 'Pune';
  }

  function populateCityFilter(listings) {
    if (!cityFilter) {
      return;
    }

    const previousValue = normalizeCity(cityFilter.value);
    const cityMap = new Map();

    listings.forEach((listing) => {
      const label = cityLabel(listing.city);
      const key = normalizeCity(label);
      if (key && !cityMap.has(key)) {
        cityMap.set(key, label);
      }
    });

    const optionsHtml = [...cityMap.entries()]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([key, label]) => `<option value="${escapeHtml(key)}">${escapeHtml(label)}</option>`)
      .join('');

    cityFilter.innerHTML = `<option value="">Filter by City</option>${optionsHtml}`;
    if (previousValue && cityMap.has(previousValue)) {
      cityFilter.value = previousValue;
    }
  }

  function renderListings(listings) {
    listingRoot.innerHTML = '';

    if (!listings.length) {
      listingRoot.innerHTML = '<p class="empty-state">No PG found for selected filters.</p>';
      return;
    }

    listings.forEach((pg, index) => {
      currentImageIndex[index] = 0;
      const images = Array.isArray(pg.images) && pg.images.length ? pg.images : ['images/NAME OF THE WEBSITE.png'];
      const amenitiesHTML = (pg.facilities || []).map((facility) => `<span>${escapeHtml(facility)}</span>`).join('');
      const indicatorsHTML = images
        .map((_, imageIndex) => `<button type="button" class="slider-indicator ${imageIndex === 0 ? 'active' : ''}" data-index="${index}" data-image-index="${imageIndex}" aria-label="Image ${imageIndex + 1}"></button>`)
        .join('');

      listingRoot.insertAdjacentHTML(
        'beforeend',
        `
          <div class="pg-card" data-card-index="${index}">
            <div class="slider-container">
              <button type="button" class="slider-btn prev-btn" data-action="prev" data-index="${index}">❮</button>
              ${images
                .map(
                  (image, imageIndex) => `
                    <img
                      src="${escapeHtml(image)}"
                      alt="${escapeHtml(pg.name)}"
                      onerror="this.onerror=null;this.src='images/NAME%20OF%20THE%20WEBSITE.png';"
                      class="${imageIndex === 0 ? 'active' : ''}"
                      style="display: ${imageIndex === 0 ? 'block' : 'none'}"
                    >`
                )
                .join('')}
              <button type="button" class="slider-btn next-btn" data-action="next" data-index="${index}">❯</button>
              <div class="slider-indicators">${indicatorsHTML}</div>
            </div>
            <div class="pg-card-content">
              <h3>${escapeHtml(pg.name)}</h3>
              <p><strong>Owner:</strong> ${escapeHtml(pg.owner)}</p>
              <p><strong>City:</strong> ${escapeHtml(cityLabel(pg.city))}</p>
              <p><strong>Rent:</strong> ₹${Number(pg.price || 0).toLocaleString('en-IN')}/month</p>
              <p><strong>Deposit:</strong> ₹${Number(pg.deposit || 0).toLocaleString('en-IN')}</p>
              <p><strong>Rating:</strong> ${ratingLabel(pg.rating)}</p>
              <div class="amenities">${amenitiesHTML}</div>
              <div class="button-container">
                <a href="${escapeHtml(pg.location)}" target="_blank" rel="noopener noreferrer" class="view-location">🌍 View Location</a>
                <a href="tel:${escapeHtml(pg.contact)}" class="contact-owner">📞 Contact</a>
              </div>
            </div>
          </div>
        `
      );
    });
  }

  function moveSlider(index, direction) {
    const card = listingRoot.querySelector(`.pg-card[data-card-index="${index}"]`);
    if (!card) {
      return;
    }

    const images = card.querySelectorAll('.slider-container img');
    const indicators = card.querySelectorAll('.slider-indicator');
    if (!images.length) {
      return;
    }

    const currentIndex = currentImageIndex[index] || 0;
    const targetIndex = direction === 'prev'
      ? (currentIndex - 1 + images.length) % images.length
      : (currentIndex + 1) % images.length;

    images[currentIndex].classList.remove('active');
    images[currentIndex].style.display = 'none';
    indicators[currentIndex]?.classList.remove('active');

    images[targetIndex].classList.add('active');
    images[targetIndex].style.display = 'block';
    indicators[targetIndex]?.classList.add('active');

    currentImageIndex[index] = targetIndex;
  }

  function goToImage(index, imageIndex) {
    const card = listingRoot.querySelector(`.pg-card[data-card-index="${index}"]`);
    if (!card) {
      return;
    }

    const images = card.querySelectorAll('.slider-container img');
    const indicators = card.querySelectorAll('.slider-indicator');
    const currentIndex = currentImageIndex[index] || 0;
    const targetIndex = Number(imageIndex);
    if (targetIndex === currentIndex || !images[targetIndex]) {
      return;
    }

    images[currentIndex].classList.remove('active');
    images[currentIndex].style.display = 'none';
    indicators[currentIndex]?.classList.remove('active');

    images[targetIndex].classList.add('active');
    images[targetIndex].style.display = 'block';
    indicators[targetIndex]?.classList.add('active');

    currentImageIndex[index] = targetIndex;
  }

  function applyFilters() {
    const searchQuery = String(searchBar?.value || '').trim().toLowerCase();
    const selectedCity = normalizeCity(cityFilter?.value || '');
    const maxPrice = Number(priceFilter?.value || 0);
    const minRating = Number(reviewFilter?.value || 0);

    const filtered = allListings.filter((item) => {
      const nameMatches = item.name.toLowerCase().includes(searchQuery);
      const cityMatches = !selectedCity || normalizeCity(item.city) === selectedCity;
      const priceMatches = !maxPrice || Number(item.price) <= maxPrice;
      const ratingMatches = !minRating || Number(item.rating) >= minRating;
      return nameMatches && cityMatches && priceMatches && ratingMatches;
    });

    renderListings(filtered);
  }

  async function loadListings() {
    try {
      const api = window.PGFinder?.fetchJSON;
      if (typeof api !== 'function') {
        throw new Error('App client is not loaded.');
      }

      const data = await api(`/api/pg-listings?category=${encodeURIComponent(category)}`, {
        method: 'GET',
      });

      if (data.status !== 'success') {
        throw new Error(data.message || 'Unable to load PG listings.');
      }

      allListings = Array.isArray(data.listings)
        ? data.listings.map((listing) => ({
            ...listing,
            city: cityLabel(listing.city),
          }))
        : [];
      populateCityFilter(allListings);
      applyFilters();
    } catch (error) {
      listingRoot.innerHTML = `<p class="empty-state">${escapeHtml(error.message)}</p>`;
    }
  }

  listingRoot.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    if (target.matches('.slider-btn')) {
      const index = Number(target.dataset.index);
      moveSlider(index, target.dataset.action === 'prev' ? 'prev' : 'next');
      return;
    }

    if (target.matches('.slider-indicator')) {
      const index = Number(target.dataset.index);
      const imageIndex = Number(target.dataset.imageIndex);
      goToImage(index, imageIndex);
      return;
    }

    if (target.closest('.view-location, .contact-owner')) {
      checkLogin(event);
    }
  });

  searchBar?.addEventListener('input', applyFilters);
  cityFilter?.addEventListener('change', applyFilters);
  priceFilter?.addEventListener('change', applyFilters);
  reviewFilter?.addEventListener('change', applyFilters);
  window.filterPGs = applyFilters;

  loadListings();
})();