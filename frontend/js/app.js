// ETwood frontend — catalog browsing, detail pages, auth, watchlist, reviews.
const API = '/api';

const state = {
  token: localStorage.getItem('etwood_token') || null,
  user: JSON.parse(localStorage.getItem('etwood_user') || 'null'),
  watchlist: new Set(),              // movie ids the user has saved
  filter: { type: '', genre: '', search: '' },
};

/* ---------------- API ---------------- */
async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(`${API}${path}`, { ...options, headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body.data;
}

const $ = (id) => document.getElementById(id);
const titleOf = (m) => m.title_am || m.title;
const isLoggedIn = () => !!state.token;

/* ---------------- Cards ---------------- */
function card(m) {
  const el = document.createElement('div');
  el.className = 'movie-card';
  el.innerHTML = `
    <img src="${m.poster}" alt="${m.title}" loading="lazy">
    <h5>${titleOf(m)}</h5>
    <button data-id="${m.id}">${m.quality || 'HD'}</button>`;
  el.addEventListener('click', () => openDetail(m.id));
  return el;
}

function imdbRow(m) {
  const el = document.createElement('div');
  el.className = 'fle';
  el.innerHTML = `
    <img src="${m.poster}" alt="${m.title}" loading="lazy">
    <div>
      <h5>${titleOf(m)}</h5>
      <h5 class="unique">IMDB: ${m.imdb_rating ?? 'N/A'}</h5>
    </div>`;
  el.addEventListener('click', () => openDetail(m.id));
  return el;
}

function fill(id, movies, renderer = card) {
  const c = $(id);
  if (c) c.replaceChildren(...movies.map(renderer));
}

/* ---------------- Browse vs results views ---------------- */
function filterActive() {
  const f = state.filter;
  return !!(f.type || f.genre || f.search);
}

async function render() {
  if (filterActive()) {
    $('browse-view').style.display = 'none';
    $('results-view').style.display = '';
    await loadResults();
  } else {
    $('results-view').style.display = 'none';
    $('browse-view').style.display = '';
    await loadBrowse();
  }
}

async function loadResults() {
  const { type, genre, search } = state.filter;
  const qs = new URLSearchParams();
  if (type) qs.set('type', type);
  if (genre) qs.set('genre', genre);
  if (search) qs.set('search', search);
  const parts = [search && `“${search}”`, genre, type === 'tv' ? 'TV Shows' : type === 'movie' ? 'Movies' : '']
    .filter(Boolean).join(' · ');
  $('results-title').textContent = parts ? `Results: ${parts}` : 'Results';
  try {
    const movies = await api(`/movies?${qs.toString()}`);
    fill('results-grid', movies);
    $('results-empty').style.display = movies.length ? 'none' : '';
  } catch (err) {
    console.error(err);
  }
}

async function loadBrowse() {
  try {
    const [featured, trending, tv, all] = await Promise.all([
      api('/movies?featured=1'),
      api('/movies?trending=1&type=movie'),
      api('/movies?type=tv'),
      api('/movies'),
    ]);
    fill('featured-grid', featured.slice(0, 5));
    fill('trending-grid', trending);
    fill('tvshows-grid', tv);
    fill('imdb-list', all.filter((m) => m.imdb_rating != null).slice(0, 10), imdbRow);
  } catch (err) {
    console.error(err);
  }
  await loadPersonalRows();
}

async function loadPersonalRows() {
  const mySection = $('mylist-section');
  const contSection = $('continue-section');
  if (!isLoggedIn()) {
    mySection.style.display = 'none';
    contSection.style.display = 'none';
    return;
  }
  try {
    const [list, history] = await Promise.all([api('/watchlist'), api('/history')]);
    state.watchlist = new Set(list.map((m) => m.id));
    if (list.length) { fill('mylist-grid', list); mySection.style.display = ''; }
    else mySection.style.display = 'none';
    if (history.length) { fill('continue-grid', history); contSection.style.display = ''; }
    else contSection.style.display = 'none';
  } catch (err) {
    console.error(err);
  }
}

/* ---------------- Detail modal ---------------- */
function embedUrl(trailer) {
  if (!trailer) return null;
  let id = trailer;
  const m = trailer.match(/(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{11})/);
  if (m) id = m[1];
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? `https://www.youtube.com/embed/${id}` : null;
}

async function openDetail(id) {
  const box = $('detail-content');
  box.innerHTML = '<p class="loading">Loading…</p>';
  openModal('detail-modal');
  try {
    const m = await api(`/movies/${id}`);
    const reviews = await api(`/movies/${id}/reviews`);
    const saved = state.watchlist.has(m.id);
    const embed = embedUrl(m.trailer_url);
    box.innerHTML = `
      <div class="detail-head">
        <img class="detail-poster" src="${m.poster}" alt="${m.title}">
        <div class="detail-meta">
          <h2>${titleOf(m)}</h2>
          <p class="detail-sub">${m.title} ${m.year ? '· ' + m.year : ''} · ${m.type === 'tv' ? 'TV Show' : 'Movie'} · ${m.quality || 'HD'}</p>
          <p class="detail-ratings">
            ${m.imdb_rating != null ? `<span class="unique">IMDB ${m.imdb_rating}</span>` : ''}
            ${m.user_rating != null ? `<span class="chip">Users ${m.user_rating}/10 (${m.review_count})</span>` : ''}
          </p>
          <p class="detail-genres">${(m.genres || []).map((g) => `<span class="chip" data-genre="${g}">${g}</span>`).join(' ')}</p>
          <p class="detail-synopsis">${m.synopsis || 'Synopsis coming soon.'}</p>
          ${m.cast_list ? `<p class="detail-cast"><strong>Cast:</strong> ${m.cast_list}</p>` : ''}
          <div class="detail-actions">
            <button id="play-btn" class="primary"><i class="fa-solid fa-play"></i> Play</button>
            <button id="list-btn">${saved ? '✓ In My List' : '+ My List'}</button>
          </div>
        </div>
      </div>
      ${embed ? `<div class="trailer"><iframe src="${embed}" title="Trailer" frameborder="0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen></iframe></div>` : ''}
      <div class="reviews">
        <h3>Reviews (${reviews.length})</h3>
        <div id="review-form-slot"></div>
        <div id="reviews-list"></div>
      </div>`;

    // Genre chips -> filter
    box.querySelectorAll('[data-genre]').forEach((c) =>
      c.addEventListener('click', () => { closeModal('detail-modal'); applyGenre(c.dataset.genre); }));

    $('play-btn').addEventListener('click', () => playMovie(m));
    $('list-btn').addEventListener('click', () => toggleWatchlist(m.id, $('list-btn')));

    renderReviews(reviews);
    renderReviewForm(m.id);
  } catch (err) {
    box.innerHTML = `<p class="auth-error">${err.message}</p>`;
  }
}

function renderReviews(reviews) {
  const list = $('reviews-list');
  if (!reviews.length) { list.innerHTML = '<p class="muted">No reviews yet.</p>'; return; }
  list.innerHTML = reviews.map((r) => `
    <div class="review">
      <strong>${r.author}</strong> <span class="unique">${r.rating}/10</span>
      <p>${r.comment ? escapeHtml(r.comment) : ''}</p>
    </div>`).join('');
}

function renderReviewForm(movieId) {
  const slot = $('review-form-slot');
  if (!isLoggedIn()) {
    slot.innerHTML = '<p class="muted">Sign in to leave a review.</p>';
    return;
  }
  slot.innerHTML = `
    <form id="review-form" class="review-form">
      <select id="review-rating" required>
        ${Array.from({ length: 10 }, (_, i) => `<option value="${10 - i}">${10 - i}</option>`).join('')}
      </select>
      <input id="review-comment" type="text" placeholder="Your thoughts (optional)">
      <button type="submit">Post</button>
      <span id="review-error" class="auth-error"></span>
    </form>`;
  $('review-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api(`/movies/${movieId}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          rating: Number($('review-rating').value),
          comment: $('review-comment').value.trim() || null,
        }),
      });
      openDetail(movieId); // refresh
    } catch (err) {
      $('review-error').textContent = err.message;
    }
  });
}

async function playMovie(m) {
  if (isLoggedIn()) {
    try { await api('/history', { method: 'POST', body: JSON.stringify({ movie_id: m.id, progress: 0.05 }) }); }
    catch (err) { console.error(err); }
  }
  const embed = embedUrl(m.trailer_url);
  if (embed) window.open(embed.replace('/embed/', '/watch?v='), '_blank');
  else alert('Playback source not available yet for this title.');
}

async function toggleWatchlist(id, btn) {
  if (!isLoggedIn()) { openAuth('login'); return; }
  try {
    if (state.watchlist.has(id)) {
      await api(`/watchlist/${id}`, { method: 'DELETE' });
      state.watchlist.delete(id);
      btn.textContent = '+ My List';
    } else {
      await api('/watchlist', { method: 'POST', body: JSON.stringify({ movie_id: id }) });
      state.watchlist.add(id);
      btn.textContent = '✓ In My List';
    }
  } catch (err) {
    alert(err.message);
  }
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------------- Filters ---------------- */
function applyGenre(genre) {
  state.filter.genre = genre;
  $('genre-filter').value = genre;
  render();
}

function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

$('search').addEventListener('input', debounce((e) => {
  state.filter.search = e.target.value.trim();
  render();
}, 250));

$('genre-filter').addEventListener('change', (e) => {
  state.filter.genre = e.target.value;
  render();
});

document.querySelectorAll('#type-tabs .tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('#type-tabs .tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    state.filter.type = tab.dataset.type;
    render();
  });
});

async function loadGenres() {
  try {
    const genres = await api('/genres');
    const sel = $('genre-filter');
    for (const g of genres) {
      if (g.count === 0) continue;
      const opt = document.createElement('option');
      opt.value = g.name;
      opt.textContent = `${g.name} (${g.count})`;
      sel.appendChild(opt);
    }
  } catch (err) {
    console.error(err);
  }
}

/* ---------------- Modals ---------------- */
function openModal(id) { $(id).classList.remove('hidden'); }
function closeModal(id) { $(id).classList.add('hidden'); }

document.querySelectorAll('.modal-close').forEach((x) =>
  x.addEventListener('click', () => closeModal(x.dataset.close)));
document.querySelectorAll('.modal').forEach((m) =>
  m.addEventListener('click', (e) => { if (e.target === m) closeModal(m.id); }));

/* ---------------- Auth ---------------- */
let authMode = 'login';

function openAuth(mode) { setAuthMode(mode); openModal('auth-modal'); }

function setAuthMode(mode) {
  authMode = mode;
  const reg = mode === 'register';
  $('auth-title').textContent = reg ? 'Create Account' : 'Sign In';
  $('auth-submit').textContent = reg ? 'Sign Up' : 'Sign In';
  $('auth-name').style.display = reg ? '' : 'none';
  $('auth-name').required = reg;
  $('auth-switch-text').textContent = reg ? 'Already have an account?' : 'New to ETwood?';
  $('auth-switch-link').textContent = reg ? 'Sign in' : 'Create an account';
  $('auth-error').textContent = '';
}

function refreshAuthUI() {
  const btn = $('auth-btn');
  if (state.user) {
    btn.textContent = `Hi, ${state.user.name.split(' ')[0]} · Sign Out`;
    $('admin-link').style.display = state.user.role === 'admin' ? '' : 'none';
  } else {
    btn.textContent = 'Sign In';
    $('admin-link').style.display = 'none';
  }
}

$('auth-btn').addEventListener('click', () => {
  if (state.user) {
    state.token = null; state.user = null; state.watchlist = new Set();
    localStorage.removeItem('etwood_token');
    localStorage.removeItem('etwood_user');
    refreshAuthUI();
    render();
  } else {
    openAuth('login');
  }
});

$('auth-switch-link').addEventListener('click', (e) => {
  e.preventDefault();
  setAuthMode(authMode === 'login' ? 'register' : 'login');
});

$('auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('auth-name').value.trim();
  const email = $('auth-email').value.trim();
  const password = $('auth-password').value;
  $('auth-error').textContent = '';
  try {
    const path = authMode === 'register' ? '/auth/register' : '/auth/login';
    const payload = authMode === 'register' ? { name, email, password } : { email, password };
    const data = await api(path, { method: 'POST', body: JSON.stringify(payload) });
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem('etwood_token', data.token);
    localStorage.setItem('etwood_user', JSON.stringify(data.user));
    refreshAuthUI();
    closeModal('auth-modal');
    e.target.reset();
    render();
  } catch (err) {
    $('auth-error').textContent = err.message;
  }
});

/* ---------------- Init ---------------- */
refreshAuthUI();
loadGenres();
render();
