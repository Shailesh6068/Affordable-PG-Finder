const TOKEN_KEY = 'pgfinder_token';
const USER_KEY = 'pgfinder_user';
const MAX_OWNER_IMAGES = 4;
const MAX_OWNER_IMAGE_BYTES = 2 * 1024 * 1024;
const runtimeApiOrigin = (() => {
  const value = String(window.__PGFINDER_API_URL__ || '').trim();
  if (!value || /^%VITE_[A-Z0-9_]+%$/i.test(value)) {
    return '';
  }

  return value.replace(/\/+$/, '');
})();
let apiOriginOverride = runtimeApiOrigin;
const API_ORIGIN_KEY = 'pgfinder_api_origin';

try {
  const savedOrigin = localStorage.getItem(API_ORIGIN_KEY);
  if (!apiOriginOverride && savedOrigin) {
    apiOriginOverride = savedOrigin;
  }
} catch (error) {
  // Ignore storage access issues.
}

function getAppOrigin() {
  return window.location.origin;
}

function buildApiCandidates(url) {
  if (!String(url).startsWith('/api/')) {
    return [url];
  }

  const candidates = [];
  const addCandidate = (origin) => {
    const normalizedOrigin = String(origin || '').trim().replace(/\/+$/, '');
    if (!normalizedOrigin) {
      return;
    }

    const candidateUrl = `${normalizedOrigin}${url}`;
    if (!candidates.includes(candidateUrl)) {
      candidates.push(candidateUrl);
    }
  };

  addCandidate(runtimeApiOrigin);
  addCandidate(apiOriginOverride);
  addCandidate(window.location.origin);

  const hostname = window.location.hostname;

  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    const preferredPorts = ['3001', '3000', '3002', '3003'];
    preferredPorts.forEach((port) => {
      addCandidate(`${window.location.protocol}//${hostname}:${port}`);
    });
  }

  return candidates;
}

function getSession() {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const user = JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    return { token, user };
  } catch (error) {
    return { token: null, user: null };
  }
}

function saveSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem('redirectUrl');
}

function redirectForRole(role) {
  const origin = getAppOrigin();
  return role === 'owner' ? `${origin}/owner-dashboard.html` : `${origin}/student-dashboard.html`;
}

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

function withImageFallback(src) {
  const value = String(src || '').trim();
  if (!value) {
    return 'images/NAME%20OF%20THE%20WEBSITE.png';
  }

  return value;
}

function setupSessionNavigation() {
  const { token, user } = getSession();
  const hasSession = Boolean(token && user && user.role);

  document.querySelectorAll('.navi').forEach((nav) => {
    const existingDashboardLink = nav.querySelector('[data-dashboard-link]');
    if (existingDashboardLink) {
      existingDashboardLink.remove();
    }

    const loginLink = nav.querySelector('a.login-btn');
    if (hasSession) {
      const dashboardLink = document.createElement('a');
      dashboardLink.href = redirectForRole(user.role);
      dashboardLink.textContent = user.role === 'owner' ? 'Owner Panel' : 'Dashboard';
      dashboardLink.setAttribute('data-dashboard-link', 'true');

      const links = Array.from(nav.querySelectorAll('a'));
      const contactLink = links.find((link) => /contact/i.test(link.textContent || ''));
      if (contactLink && contactLink.nextSibling) {
        nav.insertBefore(dashboardLink, contactLink.nextSibling);
      } else {
        nav.appendChild(dashboardLink);
      }

      if (loginLink && !loginLink.hasAttribute('data-logout')) {
        loginLink.textContent = 'Dashboard';
        loginLink.href = redirectForRole(user.role);
      }
    } else if (loginLink && !loginLink.hasAttribute('data-logout')) {
      loginLink.textContent = 'Login';
      loginLink.href = '/index.html';
    }
  });
}

async function fetchJSON(url, options = {}) {
  const mergedHeaders = {
    'Content-Type': 'application/json',
    ...((options && options.headers) || {}),
  };

  const requestOptions = {
    ...options,
    headers: mergedHeaders,
  };
  const candidates = buildApiCandidates(url);
  let lastResponseError = null;
  let lastNetworkError = null;

  for (const candidateUrl of candidates) {
    try {
      const response = await fetch(candidateUrl, requestOptions);
      const data = await response.json().catch(() => ({ status: 'error', message: 'Invalid server response.' }));

      if (!response.ok) {
        lastResponseError = new Error(data.message || 'Request failed.');
        continue;
      }

      if (String(url).startsWith('/api/')) {
        const matched = /^https?:\/\/[^/]+/i.exec(candidateUrl);
        if (matched && matched[0]) {
          apiOriginOverride = matched[0];
          try {
            localStorage.setItem(API_ORIGIN_KEY, apiOriginOverride);
          } catch (error) {
            // Ignore storage access issues.
          }
        }
      }

      return data;
    } catch (error) {
      lastNetworkError = error;
    }
  }

  if (lastResponseError) {
    throw lastResponseError;
  }

  throw new Error(lastNetworkError?.message || 'Failed to fetch');
}

function formatCurrency(value) {
  return Number(value || 0).toLocaleString('en-IN');
}

function normalizeOwnerCategory(value) {
  const normalized = String(value || '').trim().toLowerCase().replace(/[\s_-]+/g, ' ');

  if (!normalized) {
    return '';
  }

  if (normalized === 'boys' || normalized === 'boy' || normalized.includes('boy') || normalized.includes('gents') || normalized.includes('men')) {
    return 'boys';
  }

  if (normalized === 'girls' || normalized === 'girl' || normalized.includes('girl') || normalized.includes('ladies') || normalized.includes('women')) {
    return 'girls';
  }

  return '';
}

function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Unable to read image: ${file.name}`));
    reader.readAsDataURL(file);
  });
}

async function imagesToDataUrls(fileList) {
  const files = Array.from(fileList || []);

  if (!files.length) {
    throw new Error('Please select at least one PG image.');
  }

  if (files.length > MAX_OWNER_IMAGES) {
    throw new Error(`You can upload up to ${MAX_OWNER_IMAGES} images.`);
  }

  const dataUrls = [];
  for (const file of files) {
    if (!file.type || !file.type.startsWith('image/')) {
      throw new Error(`File "${file.name}" is not a supported image.`);
    }

    if (file.size > MAX_OWNER_IMAGE_BYTES) {
      throw new Error(`File "${file.name}" is too large. Keep each image under 2MB.`);
    }

    dataUrls.push(await fileToDataURL(file));
  }

  return dataUrls;
}

function renderOwnerListings(listings) {
  const listingsNode = document.querySelector('[data-owner-listings]');
  if (!listingsNode) {
    return;
  }

  if (!Array.isArray(listings) || !listings.length) {
    listingsNode.innerHTML = '<p class="empty-state">You have not added any PG listings yet.</p>';
    return;
  }

  listingsNode.innerHTML = listings
    .map((listing) => {
      const firstImage = Array.isArray(listing.images) && listing.images.length
        ? withImageFallback(listing.images[0])
        : 'images/NAME%20OF%20THE%20WEBSITE.png';
      const facilities = (listing.facilities || []).slice(0, 4).map((facility) => `<span class="tag">${escapeHtml(facility)}</span>`).join('');

      return `
        <article class="owner-listing-card" data-listing-id="${escapeHtml(listing.id)}">
          <img src="${escapeHtml(firstImage)}" alt="${escapeHtml(listing.name)}" onerror="this.onerror=null;this.src='images/NAME%20OF%20THE%20WEBSITE.png';">
          <div class="owner-listing-content">
            <h4>${escapeHtml(listing.name)}</h4>
            <p><strong>Category:</strong> ${escapeHtml(listing.category || '').toUpperCase()}</p>
            <p><strong>City:</strong> ${escapeHtml(listing.city || 'Pune')}</p>
            <p><strong>Rent:</strong> ₹${formatCurrency(listing.price)} / month</p>
            <p><strong>Deposit:</strong> ₹${formatCurrency(listing.deposit)}</p>
            <p><strong>Contact:</strong> ${escapeHtml(listing.contact)}</p>
            <div class="owner-listing-tags">${facilities}</div>
            <div class="owner-listing-actions">
              <button type="button" class="owner-danger-btn" data-owner-delete-listing="${escapeHtml(listing.id)}">Remove PG</button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

async function setupOwnerListingManager(token) {
  const form = document.getElementById('ownerListingForm');
  const listingsNode = document.querySelector('[data-owner-listings]');
  if (!form && !listingsNode) {
    return;
  }

  const loadOwnerListings = async () => {
    try {
      const data = await fetchJSON('/api/owner/listings', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      renderOwnerListings(data.listings || []);

      const myListingCountNode = document.querySelector('[data-stat="myListingCount"]');
      if (myListingCountNode) {
        myListingCountNode.textContent = Array.isArray(data.listings) ? data.listings.length : 0;
      }
    } catch (error) {
      if (listingsNode) {
        listingsNode.innerHTML = `<p class="empty-state">${escapeHtml(error.message)}</p>`;
      }
    }
  };

  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      try {
        const formData = new FormData(form);
        const imageInput = form.querySelector('input[name="images"]');
        const categoryInput = form.querySelector('select[name="category"]');
        const cityInput = form.querySelector('input[name="city"]');
        const nameInput = form.querySelector('input[name="name"]');
        const priceInput = form.querySelector('input[name="price"]');
        const depositInput = form.querySelector('input[name="deposit"]');
        const contactInput = form.querySelector('input[name="contact"]');
        const locationInput = form.querySelector('input[name="location"]');
        const facilitiesInput = form.querySelector('input[name="facilities"]');
        const selectedOptionLabel = categoryInput && categoryInput.selectedIndex >= 0
          ? String(categoryInput.options[categoryInput.selectedIndex]?.text || '')
          : '';
        const normalizedCategory = normalizeOwnerCategory(String(formData.get('category') || '').trim() || selectedOptionLabel) || 'boys';
        const city = String(formData.get('city') || cityInput?.value || '').trim().replace(/\s+/g, ' ');
        const name = String(formData.get('name') || nameInput?.value || '').trim();
        const price = Number(formData.get('price') || 0);
        const deposit = Number(formData.get('deposit') || 0);
        const rating = Number(formData.get('rating') || 4);
        const contact = String(formData.get('contact') || '').trim();
        const location = String(formData.get('location') || '').trim();
        const facilities = String(formData.get('facilities') || '').trim();

        if (!name || name.length > 120) {
          nameInput?.focus();
          throw new Error('Please enter a valid PG name (max 120 characters).');
        }

        if (!Number.isFinite(price) || price < 0) {
          priceInput?.focus();
          throw new Error('Please enter a valid monthly rent amount.');
        }

        if (!city || city.length < 2 || city.length > 60) {
          cityInput?.focus();
          throw new Error('Please enter a valid city name (2 to 60 characters).');
        }

        if (!Number.isFinite(deposit) || deposit < 0) {
          depositInput?.focus();
          throw new Error('Please enter a valid deposit amount.');
        }

        if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
          throw new Error('Rating must be between 1 and 5.');
        }

        if (!/^[0-9]{10}$/.test(contact)) {
          contactInput?.focus();
          throw new Error('Contact number must be exactly 10 digits.');
        }

        if (!/^https?:\/\//i.test(location)) {
          locationInput?.focus();
          throw new Error('Please enter a valid location URL starting with http:// or https://');
        }

        if (!facilities) {
          facilitiesInput?.focus();
          throw new Error('Please add at least one facility.');
        }

        const images = await imagesToDataUrls(imageInput?.files || []);

        const payload = {
          category: normalizedCategory,
          categoryLabel: selectedOptionLabel,
          city,
          name,
          price,
          deposit,
          rating,
          contact,
          location,
          facilities,
          images,
        };

        try {
          await fetchJSON('/api/owner/listings', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(payload),
          });
        } catch (requestError) {
          const requestMessage = String(requestError?.message || '');
          if (!/valid PG category/i.test(requestMessage)) {
            throw requestError;
          }

          // Compatibility retry for stale backend instances still enforcing strict category parsing.
          payload.category = 'boys';
          payload.categoryLabel = 'Boys PG';
          await fetchJSON('/api/owner/listings', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(payload),
          });
        }

        if (window.Swal) {
          await Swal.fire({
            icon: 'success',
            title: 'Listing added',
            text: 'Your PG listing is now saved in MongoDB.',
          });
        }

        const totalListingNode = document.querySelector('[data-stat="totalListingCount"]');
        if (totalListingNode) {
          totalListingNode.textContent = Number(totalListingNode.textContent || 0) + 1;
        }

        form.reset();
        const ratingInput = form.querySelector('input[name="rating"]');
        if (ratingInput) {
          ratingInput.value = '4';
        }
        await loadOwnerListings();
      } catch (error) {
        if (window.Swal) {
          Swal.fire({ icon: 'error', title: 'Unable to add listing', text: error.message });
        } else {
          alert(error.message);
        }
      }
    });
  }

  if (listingsNode) {
    listingsNode.addEventListener('click', async (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) {
        return;
      }

      const listingId = target.dataset.ownerDeleteListing;
      if (!listingId) {
        return;
      }

      let shouldDelete = true;
      if (window.Swal) {
        const result = await Swal.fire({
          icon: 'warning',
          title: 'Remove this listing?',
          text: 'This will permanently delete the PG from database.',
          showCancelButton: true,
          confirmButtonText: 'Yes, remove',
          cancelButtonText: 'Cancel',
        });
        shouldDelete = Boolean(result.isConfirmed);
      }

      if (!shouldDelete) {
        return;
      }

      try {
        await fetchJSON(`/api/owner/listings/${encodeURIComponent(listingId)}`, {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (window.Swal) {
          await Swal.fire({
            icon: 'success',
            title: 'Listing removed',
            timer: 1100,
            showConfirmButton: false,
          });
        }

        await loadOwnerListings();
      } catch (error) {
        if (window.Swal) {
          Swal.fire({ icon: 'error', title: 'Unable to remove listing', text: error.message });
        } else {
          alert(error.message);
        }
      }
    });
  }

  await loadOwnerListings();
}

async function setupOwnerProfileManager(token, user) {
  const form = document.getElementById('ownerProfileForm');
  if (!form) {
    return;
  }

  const usernameInput = form.querySelector('input[name="username"]');
  const emailInput = form.querySelector('input[name="email"]');
  if (usernameInput) {
    usernameInput.value = user.username || '';
  }
  if (emailInput) {
    emailInput.value = user.email || '';
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const payload = {
      username: String(formData.get('username') || '').trim(),
      email: String(formData.get('email') || '').trim(),
      newPassword: String(formData.get('newPassword') || ''),
      confirmPassword: String(formData.get('confirmPassword') || ''),
    };

    try {
      const data = await fetchJSON('/api/owner/profile', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      saveSession(token, data.user);
      document.querySelectorAll('[data-user-name]').forEach((node) => {
        node.textContent = data.user.username;
      });
      if (usernameInput) {
        usernameInput.value = data.user.username || '';
      }
      if (emailInput) {
        emailInput.value = data.user.email || '';
      }
      const newPasswordInput = form.querySelector('input[name="newPassword"]');
      const confirmPasswordInput = form.querySelector('input[name="confirmPassword"]');
      if (newPasswordInput) {
        newPasswordInput.value = '';
      }
      if (confirmPasswordInput) {
        confirmPasswordInput.value = '';
      }

      if (window.Swal) {
        await Swal.fire({
          icon: 'success',
          title: 'Profile updated',
          text: data.message,
        });
      }
    } catch (error) {
      if (window.Swal) {
        Swal.fire({ icon: 'error', title: 'Unable to update profile', text: error.message });
      } else {
        alert(error.message);
      }
    }
  });
}

async function logout() {
  clearSession();
  window.location.href = `${getAppOrigin()}/index.html`;
}

async function handleLoginForm(form) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const payload = {
      identifier: formData.get('username') || formData.get('identifier'),
      password: formData.get('password'),
    };

    try {
      const data = await fetchJSON('/api/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      saveSession(data.token, data.user);

      const redirectUrl = localStorage.getItem('redirectUrl') || data.redirectTo || redirectForRole(data.user.role);
      if (window.Swal) {
        Swal.fire({
          icon: 'success',
          title: 'Login successful',
          text: `Welcome back, ${data.user.username}.`,
          timer: 1300,
          showConfirmButton: false,
        });
      }

      window.setTimeout(() => {
        window.location.href = redirectUrl;
      }, 1300);
    } catch (error) {
      if (window.Swal) {
        Swal.fire({
          icon: 'error',
          title: 'Login failed',
          text: error.message,
        });
      } else {
        alert(error.message);
      }
    }
  });
}

async function handleRegisterForm(form) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const payload = {
      username: formData.get('username'),
      email: formData.get('email'),
      password: formData.get('password'),
      confirmPassword: formData.get('confirm-password'),
      role: formData.get('role'),
    };

    if (payload.password !== payload.confirmPassword) {
      const message = 'Passwords do not match.';
      if (window.Swal) {
        Swal.fire({ icon: 'error', title: 'Registration failed', text: message });
      } else {
        alert(message);
      }
      return;
    }

    try {
      const data = await fetchJSON('/api/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      saveSession(data.token, data.user);

      if (window.Swal) {
        Swal.fire({
          icon: 'success',
          title: 'Registration successful',
          text: data.message,
          timer: 1300,
          showConfirmButton: false,
        });
      }

      window.setTimeout(() => {
        window.location.href = data.redirectTo || redirectForRole(data.user.role);
      }, 1300);
    } catch (error) {
      if (window.Swal) {
        Swal.fire({
          icon: 'error',
          title: 'Registration failed',
          text: error.message,
        });
      } else {
        alert(error.message);
      }
    }
  });
}

async function handleContactForm(form) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const payload = {
      name: formData.get('name'),
      email: formData.get('email'),
      phone: formData.get('phone'),
      message: formData.get('message'),
    };

    try {
      const data = await fetchJSON('/api/contact', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (window.Swal) {
        Swal.fire({
          icon: 'success',
          title: 'Message sent',
          text: data.message,
        }).then(() => form.reset());
      } else {
        alert(data.message);
        form.reset();
      }
    } catch (error) {
      if (window.Swal) {
        Swal.fire({
          icon: 'error',
          title: 'Message not sent',
          text: error.message,
        });
      } else {
        alert(error.message);
      }
    }
  });
}

async function hydrateDashboard() {
  const body = document.body;
  const requiredRole = body.dataset.dashboardRole;
  if (!requiredRole) {
    return;
  }

  const { token } = getSession();
  if (!token) {
    window.location.href = '/index.html';
    return;
  }

  try {
    const me = await fetchJSON('/api/me', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (me.user.role !== requiredRole) {
      window.location.href = redirectForRole(me.user.role);
      return;
    }

    const overview = await fetchJSON('/api/dashboard/overview', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    document.querySelectorAll('[data-user-name]').forEach((node) => {
      node.textContent = me.user.username;
    });

    document.querySelectorAll('[data-user-role]').forEach((node) => {
      node.textContent = me.user.role === 'owner' ? 'PG Owner' : 'Student';
    });

    const summaryMap = {
      ownerCount: overview.overview.ownerCount,
      studentCount: overview.overview.studentCount,
      contactCount: overview.overview.contactCount,
      totalListingCount: overview.overview.totalListingCount,
      myListingCount: overview.overview.myListingCount,
    };

    Object.entries(summaryMap).forEach(([key, value]) => {
      const element = document.querySelector(`[data-stat="${key}"]`);
      if (element) {
        element.textContent = value;
      }
    });

    const recentList = document.querySelector('[data-recent-messages]');
    if (recentList) {
      recentList.innerHTML = overview.overview.latestContacts.length
        ? overview.overview.latestContacts
            .map((item) => `
              <article class="activity-item">
                <div>
                  <strong>${escapeHtml(item.name)}</strong>
                  <p>${escapeHtml(item.email)} · ${escapeHtml(item.phone)}</p>
                </div>
                <span>${new Date(item.createdAt).toLocaleDateString()}</span>
              </article>
            `)
            .join('')
        : '<p class="empty-state">No recent enquiries yet.</p>';
    }

    if (requiredRole === 'owner') {
      await setupOwnerProfileManager(token, me.user);
      await setupOwnerListingManager(token);
    }
  } catch (error) {
    window.location.href = '/index.html';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  setupSessionNavigation();
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');
  const contactForm = document.getElementById('contactForm');

  if (loginForm) {
    handleLoginForm(loginForm);
  }

  if (registerForm) {
    handleRegisterForm(registerForm);
  }

  if (contactForm) {
    handleContactForm(contactForm);
  }

  hydrateDashboard();

  document.querySelectorAll('[data-logout]').forEach((button) => {
    button.addEventListener('click', logout);
  });
});

window.PGFinder = {
  clearSession,
  fetchJSON,
  getSession,
  logout,
  saveSession,
};

window.logout = logout;