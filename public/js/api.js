const API = {
  getToken() {
    return localStorage.getItem('tb_token');
  },
  getUser() {
    const raw = localStorage.getItem('tb_user');
    return raw ? JSON.parse(raw) : null;
  },
  setSession(token, user) {
    localStorage.setItem('tb_token', token);
    localStorage.setItem('tb_user', JSON.stringify(user));
  },
  logout() {
    localStorage.removeItem('tb_token');
    localStorage.removeItem('tb_user');
    window.location.href = '/login.html';
  },
  requireAuth() {
    if (!this.getToken()) {
      window.location.href = '/login.html';
      return false;
    }
    return true;
  },
  escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  },
  getInitials(name) {
    if (!name) return '?';
    return name.trim().split(/\s+/).map(p => p[0].toUpperCase()).slice(0, 2).join('');
  },
  async request(url, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    const token = this.getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(url, { ...options, headers });
    if (res.status === 401 && !url.includes('/api/auth/')) {
      this.logout();
      throw new Error('Session expired');
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }
};