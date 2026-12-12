API.requireAuth();

const user = API.getUser();
UI.mountUserMenu(user, () => API.logout());

(function setGreeting() {
  const h = new Date().getHours();
  const part = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const first = (user.name || '').split(' ')[0];
  document.getElementById('greeting').textContent = `${part}, ${first}`;
})();

const modal = document.getElementById('createBoardModal');
const openCreate = () => UI.openModal(modal);
const closeCreate = () => UI.closeModal(modal);
document.getElementById('openCreateModalBtn').onclick = openCreate;
document.getElementById('closeCreateModalBtn').onclick = closeCreate;
document.getElementById('cancelCreateBtn').onclick = closeCreate;

const COVERS = [
  'linear-gradient(135deg,#6366f1,#8b5cf6)',
  'linear-gradient(135deg,#0ea5e9,#6366f1)',
  'linear-gradient(135deg,#10b981,#0ea5e9)',
  'linear-gradient(135deg,#f97316,#ec4899)',
  'linear-gradient(135deg,#ec4899,#8b5cf6)',
  'linear-gradient(135deg,#14b8a6,#22c55e)',
  'linear-gradient(135deg,#f59e0b,#ef4444)',
  'linear-gradient(135deg,#3b82f6,#06b6d4)'
];
const coverFor = (id) => COVERS[Number(id) % COVERS.length];

let boards = [];
let search = '';

function showSkeleton() {
  document.getElementById('boardsGrid').innerHTML =
    '<div class="skeleton skel-board"></div>'.repeat(3);
}

async function loadBoards() {
  try {
    boards = await API.request('/api/boards');
  } catch (err) {
    UI.toast(err.message || 'Could not load boards', 'error');
    boards = [];
  }
  renderStats();
  renderBoards();
}

function renderStats() {
  const stats = document.getElementById('stats');
  stats.hidden = boards.length === 0;
  document.getElementById('statBoards').textContent = boards.length;
  document.getElementById('statTasks').textContent = boards.reduce((s, b) => s + (Number(b.task_count) || 0), 0);
  document.getElementById('statOwned').textContent = boards.filter(b => b.role === 'owner').length;
}

function renderBoards() {
  const grid = document.getElementById('boardsGrid');

  if (!boards.length) {
    grid.innerHTML = `
      <div class="empty-big">
        <div class="empty-ico">${UI.svg('kanban', 28)}</div>
        <h3>No boards yet</h3>
        <p>Create your first board to start organising tasks with your team.</p>
        <button class="btn" onclick="openCreate()">${UI.svg('plus', 16)} Create board</button>
      </div>`;
    return;
  }

  const q = search.trim().toLowerCase();
  const list = boards.filter(b =>
    !q || b.name.toLowerCase().includes(q) || (b.description || '').toLowerCase().includes(q));

  if (!list.length) {
    grid.innerHTML = `<div class="empty-big"><h3>No matching boards</h3><p>Try a different search term.</p></div>`;
    return;
  }

  grid.innerHTML = list.map((b, i) => `
    <article class="board-card" style="animation-delay:${i * 40}ms" tabindex="0" role="link"
             aria-label="Open board ${API.escapeHtml(b.name)}"
             onclick="openBoard(${b.id})" onkeydown="if(event.key==='Enter')openBoard(${b.id})">
      <div class="board-cover" style="background:${coverFor(b.id)}"></div>
      <div class="board-body">
        <div class="board-top">
          <h3>${API.escapeHtml(b.name)}</h3>
          ${b.role === 'owner' ? `
            <button class="icon-btn sm danger board-delete" title="Delete board" aria-label="Delete board"
                    onclick="event.stopPropagation(); deleteBoard(${b.id})">
              ${UI.svg('trash', 16)}
            </button>` : ''}
        </div>
        <p>${API.escapeHtml(b.description || 'No description')}</p>
      </div>
      <div class="board-meta">
        <span class="meta-item">${UI.svg('check-square', 15)} ${b.task_count} task${b.task_count === 1 ? '' : 's'}</span>
        <span class="meta-item">${UI.svg('users', 15)} ${b.member_count} member${b.member_count === 1 ? '' : 's'}</span>
        <span class="badge ${b.role === 'owner' ? 'badge-owner' : ''}">${API.escapeHtml(b.role)}</span>
      </div>
    </article>
  `).join('');
}

function openBoard(id) {
  window.location.href = '/board.html?id=' + id;
}

document.getElementById('boardSearch').addEventListener('input', (e) => {
  search = e.target.value;
  renderBoards();
});

document.getElementById('createBoardForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('boardName').value;
  const description = document.getElementById('boardDesc').value;
  try {
    await API.request('/api/boards', {
      method: 'POST',
      body: JSON.stringify({ name, description })
    });
    e.target.reset();
    closeCreate();
    UI.toast('Board created');
    loadBoards();
  } catch (err) {
    UI.toast(err.message || 'Could not create board', 'error');
  }
});

async function deleteBoard(id) {
  const target = boards.find(b => b.id === id);
  const name = target ? target.name : 'This board';
  const ok = await UI.confirmDialog('Delete this board?',
    `"${name}" and all of its columns and tasks will be permanently deleted.`, 'Delete board');
  if (!ok) return;
  try {
    await API.request(`/api/boards/${id}`, { method: 'DELETE' });
    UI.toast('Board deleted');
    loadBoards();
  } catch (err) {
    UI.toast(err.message || 'Could not delete board', 'error');
  }
}

showSkeleton();
loadBoards();
