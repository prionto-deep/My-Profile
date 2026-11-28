/**
 * admin.js — Admin Dashboard Client
 * ─────────────────────────────────────────────────────────────
 * Uses Supabase Auth for login, and the admin-messages Netlify
 * Function for message management.
 *
 * IMPORTANT: The Supabase URL and ANON key are safe to expose
 * in client-side code — Row Level Security protects the data.
 * The SERVICE_ROLE key is ONLY used in Netlify Functions.
 */

// ── Supabase client config ──────────────────────────────────
// These will be read from a meta tag or inline config
// The anon key is safe for client-side — RLS protects data
const SUPABASE_URL = '%%SUPABASE_URL%%'; // Replaced during setup
const SUPABASE_ANON_KEY = '%%SUPABASE_ANON_KEY%%'; // Replaced during setup

let supabaseClient = null;
let currentUser = null;
let currentFilter = 'all';

// ── Initialize ──────────────────────────────────────────────
function init() {
  // Check if Supabase config is set
  if (SUPABASE_URL.includes('%%') || SUPABASE_ANON_KEY.includes('%%')) {
    document.getElementById('admin-login-error').textContent =
      'Admin dashboard not configured yet. See setup guide.';
    document.getElementById('admin-login-submit').disabled = true;
    return;
  }

  try {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } catch (err) {
    document.getElementById('admin-login-error').textContent =
      'Failed to initialize. Check Supabase configuration.';
    return;
  }

  // Check existing session
  checkSession();

  // Bind events
  bindEvents();
}

// ── Check existing session ──────────────────────────────────
async function checkSession() {
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (session?.user) {
      currentUser = session.user;
      showDashboard();
    }
  } catch (err) {
    console.error('Session check failed:', err);
  }
}

// ── Bind events ─────────────────────────────────────────────
function bindEvents() {
  // Login form
  document.getElementById('admin-login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('admin-email').value.trim();
    const password = document.getElementById('admin-password').value;
    const errorEl = document.getElementById('admin-login-error');
    const submitBtn = document.getElementById('admin-login-submit');

    if (!email || !password) {
      errorEl.textContent = 'Please enter email and password.';
      return;
    }

    submitBtn.disabled = true;
    submitBtn.querySelector('.btn-label').textContent = 'Signing in…';
    errorEl.textContent = '';

    try {
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw error;
      currentUser = data.user;
      showDashboard();
    } catch (err) {
      errorEl.textContent = err.message || 'Sign in failed. Check credentials.';
    } finally {
      submitBtn.disabled = false;
      submitBtn.querySelector('.btn-label').textContent = 'Sign In';
    }
  });

  // Logout
  document.getElementById('admin-logout')?.addEventListener('click', async () => {
    await supabaseClient.auth.signOut();
    currentUser = null;
    document.getElementById('admin-dashboard').hidden = true;
    document.getElementById('admin-login').style.display = '';
  });

  // Filter tabs
  document.getElementById('admin-filter-bar')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.admin-filter-btn');
    if (!btn) return;
    currentFilter = btn.dataset.filter;
    document.querySelectorAll('.admin-filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    loadMessages();
  });

  // Stats cards act as filters
  document.getElementById('admin-stats-bar')?.addEventListener('click', (e) => {
    const card = e.target.closest('.admin-stat-card');
    if (!card) return;
    const status = card.dataset.status;
    currentFilter = status;
    document.querySelectorAll('.admin-filter-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.filter === status);
    });
    loadMessages();
  });

  // Modal close
  document.getElementById('admin-modal-close')?.addEventListener('click', closeModal);
  document.getElementById('admin-message-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'admin-message-modal') closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
}

// ── Show dashboard ──────────────────────────────────────────
function showDashboard() {
  document.getElementById('admin-login').style.display = 'none';
  document.getElementById('admin-dashboard').hidden = false;
  document.getElementById('admin-user-email').textContent = currentUser?.email || '';
  loadMessages();
}

// ── Load messages ───────────────────────────────────────────
async function loadMessages() {
  const listEl = document.getElementById('admin-messages-list');
  if (!listEl) return;

  listEl.classList.add('is-switching');
  listEl.innerHTML = '<div class="admin-loading">Loading messages…</div>';

  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) {
      listEl.innerHTML = '<div class="admin-empty">Session expired. Please refresh and sign in again.</div>';
      return;
    }

    const params = new URLSearchParams({ page: '1', limit: '50' });
    if (currentFilter && currentFilter !== 'all') {
      params.set('status', currentFilter);
    }

    const res = await fetch(`/.netlify/functions/admin-messages?${params}`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });

    const data = await res.json();

    if (!res.ok) throw new Error(data.error || 'Failed to load messages');

    // Update stats
    if (data.stats) {
      document.getElementById('stat-total').textContent = data.stats.total;
      document.getElementById('stat-new').textContent = data.stats.new;
      document.getElementById('stat-read').textContent = data.stats.read;
      document.getElementById('stat-replied').textContent = data.stats.replied;
      document.getElementById('stat-archived').textContent = data.stats.archived;
    }

    // Render messages
    if (!data.messages || data.messages.length === 0) {
      listEl.innerHTML = '<div class="admin-empty">No messages found.</div>';
      return;
    }

    listEl.innerHTML = data.messages.map(msg => `
      <div class="admin-message-row" data-id="${msg.id}" data-status="${msg.status}">
        <div class="admin-message-row-left">
          <span class="admin-msg-status-dot admin-msg-status--${msg.status}" title="${msg.status}"></span>
          <div class="admin-msg-info">
            <span class="admin-msg-name">${escapeHTML(msg.name)}</span>
            <span class="admin-msg-email">${escapeHTML(msg.email)}</span>
          </div>
        </div>
        <div class="admin-message-row-center">
          <span class="admin-msg-subject">${escapeHTML(msg.subject || 'No Subject')}</span>
          <span class="admin-msg-preview">${escapeHTML(msg.message?.slice(0, 80) || '')}${msg.message?.length > 80 ? '…' : ''}</span>
        </div>
        <div class="admin-message-row-right">
          <span class="admin-msg-date">${formatDate(msg.created_at)}</span>
          <span class="admin-msg-badge admin-msg-badge--${msg.status}">${msg.status}</span>
        </div>
      </div>
    `).join('');

    // Bind click to open detail
    listEl.querySelectorAll('.admin-message-row').forEach(row => {
      row.addEventListener('click', () => openMessage(data.messages.find(m => m.id === row.dataset.id)));
    });

  } catch (err) {
    listEl.innerHTML = `<div class="admin-empty">${err.message}</div>`;
  } finally {
    requestAnimationFrame(() => listEl.classList.remove('is-switching'));
  }
}

// ── Open message detail ─────────────────────────────────────
async function openMessage(msg) {
  if (!msg) return;

  const modal = document.getElementById('admin-message-modal');
  const detail = document.getElementById('admin-message-detail');
  if (!modal || !detail) return;

  detail.innerHTML = `
    <div class="admin-detail-header">
      <h3 class="admin-detail-subject">${escapeHTML(msg.subject || 'No Subject')}</h3>
      <span class="admin-msg-badge admin-msg-badge--${msg.status}">${msg.status}</span>
    </div>
    <div class="admin-detail-meta">
      <div><strong>From:</strong> ${escapeHTML(msg.name)} &lt;${escapeHTML(msg.email)}&gt;</div>
      <div><strong>Date:</strong> ${new Date(msg.created_at).toLocaleString()}</div>
      <div><strong>Email sent:</strong> ${msg.email_sent ? '✓ Yes' : '✗ No'}</div>
    </div>
    <div class="admin-detail-body">${escapeHTML(msg.message)}</div>
    <div class="admin-detail-actions">
      <select class="admin-status-select" id="admin-status-select">
        <option value="new" ${msg.status === 'new' ? 'selected' : ''}>New</option>
        <option value="read" ${msg.status === 'read' ? 'selected' : ''}>Read</option>
        <option value="replied" ${msg.status === 'replied' ? 'selected' : ''}>Replied</option>
        <option value="archived" ${msg.status === 'archived' ? 'selected' : ''}>Archived</option>
      </select>
      <button class="btn btn--primary admin-update-btn" id="admin-update-status">Update Status</button>
      <a href="mailto:${encodeURIComponent(msg.email)}?subject=Re: ${encodeURIComponent(msg.subject || 'Your message')}" class="btn btn--ghost">Reply via Email</a>
      <button class="btn admin-delete-btn" id="admin-delete-msg">Delete</button>
    </div>
  `;

  modal.hidden = false;
  requestAnimationFrame(() => modal.classList.add('admin-modal--open'));

  // Auto-mark as read
  if (msg.status === 'new') {
    await updateMessageStatus(msg.id, 'read');
    msg.status = 'read';
  }

  // Update status button
  document.getElementById('admin-update-status')?.addEventListener('click', async () => {
    const newStatus = document.getElementById('admin-status-select').value;
    await updateMessageStatus(msg.id, newStatus);
    closeModal();
    loadMessages();
  });

  // Delete button
  document.getElementById('admin-delete-msg')?.addEventListener('click', async () => {
    if (!confirm('Delete this message permanently?')) return;
    await deleteMessage(msg.id);
    closeModal();
    loadMessages();
  });
}

// ── Update message status ───────────────────────────────────
async function updateMessageStatus(id, status) {
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) return;

    await fetch('/.netlify/functions/admin-messages', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ id, status }),
    });
  } catch (err) {
    console.error('Update failed:', err);
  }
}

// ── Delete message ──────────────────────────────────────────
async function deleteMessage(id) {
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) return;

    await fetch(`/.netlify/functions/admin-messages?id=${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
  } catch (err) {
    console.error('Delete failed:', err);
  }
}

// ── Close modal ─────────────────────────────────────────────
function closeModal() {
  const modal = document.getElementById('admin-message-modal');
  if (!modal) return;
  modal.classList.remove('admin-modal--open');
  setTimeout(() => { modal.hidden = true; }, 280);
}

// ── Helpers ─────────────────────────────────────────────────
function escapeHTML(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  const now = new Date();
  const diff = now - d;
  if (diff < 60000) return 'Just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  if (diff < 604800000) return `${Math.floor(diff / 86400000)}d ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// ── Boot ────────────────────────────────────────────────────
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

