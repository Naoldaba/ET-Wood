// ETwood admin dashboard — CRUD over the catalog (admin JWT required).
const API = '/api';
const token = localStorage.getItem('etwood_token');
const user = JSON.parse(localStorage.getItem('etwood_user') || 'null');
const $ = (id) => document.getElementById(id);

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API}${path}`, { ...options, headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body.data;
}

// Gate: only admins proceed.
if (!token || user?.role !== 'admin') {
  $('gate').style.display = '';
  $('panel').style.display = 'none';
} else {
  $('gate').style.display = 'none';
  $('panel').style.display = '';
  loadRows();
}

/* ---------------- Table ---------------- */
async function loadRows() {
  const movies = await api('/movies');
  $('count').textContent = movies.length;
  const tbody = $('rows');
  tbody.replaceChildren(...movies.map((m) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${m.id}</td>
      <td><img class="thumb" src="${m.poster}" alt=""></td>
      <td>${m.title}<br><small>${m.title_am || ''}</small></td>
      <td>${m.type}</td>
      <td>${(m.genres || []).join(', ')}</td>
      <td>${m.imdb_rating ?? '—'}</td>
      <td class="actions">
        <button class="edit">Edit</button>
        <button class="del">Delete</button>
      </td>`;
    tr.querySelector('.edit').addEventListener('click', () => editMovie(m));
    tr.querySelector('.del').addEventListener('click', () => deleteMovie(m));
    return tr;
  }));
}

/* ---------------- Form ---------------- */
function fillForm(m) {
  $('movie-id').value = m?.id || '';
  $('f-title').value = m?.title || '';
  $('f-title_am').value = m?.title_am || '';
  $('f-type').value = m?.type || 'movie';
  $('f-year').value = m?.year || '';
  $('f-imdb').value = m?.imdb_rating ?? '';
  $('f-quality').value = m?.quality || '';
  $('f-genres').value = (m?.genres || []).join(', ');
  $('f-cast').value = m?.cast_list || '';
  $('f-trailer').value = m?.trailer_url || '';
  $('f-synopsis').value = m?.synopsis || '';
  $('f-poster').value = m?.poster || '';
  $('f-featured').checked = !!m?.is_featured;
  $('f-trending').checked = !!m?.is_trending;
  $('form-title').textContent = m ? `Edit #${m.id}` : 'Add a title';
}

function editMovie(m) {
  fillForm(m);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function deleteMovie(m) {
  if (!confirm(`Delete "${m.title}"? This cannot be undone.`)) return;
  try {
    await api(`/movies/${m.id}`, { method: 'DELETE' });
    loadRows();
  } catch (err) {
    alert(err.message);
  }
}

$('reset-btn').addEventListener('click', () => { fillForm(null); $('form-msg').textContent = ''; });

// Poster upload -> fills the poster path field.
$('f-poster-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const fd = new FormData();
  fd.append('poster', file);
  $('form-msg').textContent = 'Uploading…';
  try {
    const data = await api('/uploads', { method: 'POST', body: fd });
    $('f-poster').value = data.path;
    $('form-msg').textContent = 'Uploaded ✓';
  } catch (err) {
    $('form-msg').textContent = err.message;
  }
});

$('movie-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('movie-id').value;
  const payload = {
    title: $('f-title').value.trim(),
    title_am: $('f-title_am').value.trim() || null,
    type: $('f-type').value,
    year: $('f-year').value ? Number($('f-year').value) : null,
    imdb_rating: $('f-imdb').value ? Number($('f-imdb').value) : null,
    quality: $('f-quality').value.trim() || 'HD',
    genres: $('f-genres').value.split(',').map((s) => s.trim()).filter(Boolean),
    cast_list: $('f-cast').value.trim() || null,
    trailer_url: $('f-trailer').value.trim() || null,
    synopsis: $('f-synopsis').value.trim() || null,
    poster: $('f-poster').value.trim(),
    is_featured: $('f-featured').checked,
    is_trending: $('f-trending').checked,
  };
  try {
    if (id) await api(`/movies/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    else await api('/movies', { method: 'POST', body: JSON.stringify(payload) });
    $('form-msg').textContent = 'Saved ✓';
    fillForm(null);
    loadRows();
  } catch (err) {
    $('form-msg').textContent = err.message;
  }
});
