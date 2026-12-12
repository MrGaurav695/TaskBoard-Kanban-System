API.requireAuth();

const currentUser = API.getUser();
UI.mountUserMenu(currentUser, () => API.logout());

const params = new URLSearchParams(window.location.search);
const boardId = params.get('id');
if (!boardId) window.location.href = '/dashboard.html';

// Single Client State Object
const state = {
  board: null,
  role: 'member',
  members: [],
  columns: [],
  tasks: [],
  filters: { q: '', priority: '', assignee: '' },
  activeTaskId: null,
  draggedTaskId: null,
  addingColId: null
};

const COL_COLORS = ['#94a3b8', '#6366f1', '#10b981', '#f59e0b', '#ec4899', '#0ea5e9', '#8b5cf6', '#14b8a6'];
const esc = (s) => API.escapeHtml(s);
const ico = (n, s) => UI.svg(n, s || 16);

// Wrap API calls so failures show a toast instead of silently breaking
async function call(path, options, successMsg) {
  try {
    const res = await API.request(path, options);
    if (successMsg) UI.toast(successMsg);
    return res;
  } catch (err) {
    UI.toast(err.message || 'Something went wrong', 'error');
    throw err;
  }
}

async function fetchBoardState() {
  try {
    const data = await API.request(`/api/boards/${boardId}`);
    state.board = data.board;
    state.role = data.role;
    state.members = data.members;
    state.columns = data.columns;
    state.tasks = data.tasks;
    populateFilters();
    renderBoard();
  } catch (err) {
    UI.toast(err.message || 'Could not load board', 'error');
    setTimeout(() => (window.location.href = '/dashboard.html'), 1200);
  }
}

function populateFilters() {
  const assigneeFilter = document.getElementById('assigneeFilter');
  const currentVal = assigneeFilter.value;
  assigneeFilter.innerHTML = `<option value="">All assignees</option>` +
    state.members.map(m => `<option value="${m.id}">${esc(m.name)}${m.id === currentUser.id ? ' (Me)' : ''}</option>`).join('');
  assigneeFilter.value = currentVal;
}

function isOverdue(task, lastColId) {
  if (!task.due_date || task.column_id === lastColId) return false;
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return task.due_date < today;
}

// SQLite timestamps are UTC "YYYY-MM-DD HH:MM:SS"
function fmtTime(str) {
  if (!str) return '';
  const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(str);
  const d = new Date(m ? `${m[1]}T${m[2]}Z` : str);
  if (isNaN(d)) return str;
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function renderHeader() {
  document.getElementById('boardTitle').textContent = state.board.name;
  document.title = `${state.board.name} – TaskBoard`;
  document.getElementById('renameBoardBtn').style.display = state.role === 'owner' ? 'inline-grid' : 'none';

  const MAX = 4;
  const shown = state.members.slice(0, MAX);
  const extra = state.members.length - shown.length;
  document.getElementById('memberAvatars').innerHTML =
    shown.map(m => UI.avatar(m.name, 30, `data-role="${esc(m.role)}"`)).join('') +
    (extra > 0 ? `<span class="avatar avatar-more" style="width:30px;height:30px;font-size:11px">+${extra}</span>` : '');

  // Progress = tasks in the last column / all tasks
  const progress = document.getElementById('progress');
  const total = state.tasks.length;
  if (state.columns.length >= 2 && total > 0) {
    const lastId = state.columns[state.columns.length - 1].id;
    const done = state.tasks.filter(t => t.column_id === lastId).length;
    const pct = Math.round((done / total) * 100);
    progress.hidden = false;
    document.getElementById('progressFill').style.width = pct + '%';
    document.getElementById('progressText').textContent = `${done}/${total} done`;
  } else {
    progress.hidden = true;
  }
}

function renderBoard() {
  renderHeader();

  const lastColId = state.columns.length ? state.columns[state.columns.length - 1].id : null;
  const canvas = document.getElementById('boardCanvas');
  const scrollLeft = canvas.scrollLeft;

  const filteredTasks = state.tasks.filter(t => {
    const q = state.filters.q.toLowerCase();
    const matchText = !q || t.title.toLowerCase().includes(q) || (t.description && t.description.toLowerCase().includes(q));
    const matchPrio = !state.filters.priority || t.priority === state.filters.priority;
    const matchAssignee = !state.filters.assignee || String(t.assignee_id) === state.filters.assignee;
    return matchText && matchPrio && matchAssignee;
  });
  const filtering = !!(state.filters.q || state.filters.priority || state.filters.assignee);

  canvas.innerHTML = state.columns.map((col, idx) => {
    const colTasks = filteredTasks
      .filter(t => t.column_id === col.id)
      .sort((a, b) => a.position - b.position);
    const isLast = col.id === lastColId && state.columns.length > 1;
    const adding = state.addingColId === col.id;

    return `
      <div class="column" data-col-id="${col.id}" style="animation-delay:${idx * 50}ms">
        <div class="column-header">
          <div class="col-heading">
            <span class="col-dot" style="background:${COL_COLORS[idx % COL_COLORS.length]}"></span>
            <button class="col-title" title="Rename column" onclick="renameColumn(${col.id})">${esc(col.name)}</button>
            <span class="col-count">${colTasks.length}</span>
          </div>
          <div class="col-actions">
            ${idx > 0 ? `<button class="icon-btn sm" title="Move left" aria-label="Move column left" onclick="moveColumn(${col.id}, ${idx - 1})">${ico('chevron-left', 16)}</button>` : ''}
            ${idx < state.columns.length - 1 ? `<button class="icon-btn sm" title="Move right" aria-label="Move column right" onclick="moveColumn(${col.id}, ${idx + 1})">${ico('chevron-right', 16)}</button>` : ''}
            ${state.role === 'owner' ? `<button class="icon-btn sm danger" title="Delete column" aria-label="Delete column" onclick="deleteColumn(${col.id})">${ico('trash', 15)}</button>` : ''}
          </div>
        </div>

        <div class="task-list" data-col-id="${col.id}">
          ${colTasks.length ? colTasks.map(task => {
            const overdue = isOverdue(task, lastColId);
            const due = UI.dueInfo(task.due_date, task.column_id === lastColId);
            return `
              <div class="task-card ${overdue ? 'overdue' : ''} ${isLast ? 'done' : ''}" draggable="true" data-task-id="${task.id}" onclick="openTaskModal(${task.id})">
                <div class="task-top">
                  <span class="priority-pill prio-${esc(task.priority)}">${esc(task.priority)}</span>
                  ${isLast ? `<span class="task-done-ico">${ico('check-circle', 16)}</span>` : ''}
                </div>
                <div class="task-title">${esc(task.title)}</div>
                ${task.description ? `<div class="task-desc">${esc(task.description)}</div>` : ''}
                <div class="task-footer">
                  ${due ? `<span class="due ${due.cls}">${ico('calendar', 14)} ${esc(due.label)}</span>` : '<span></span>'}
                  ${task.assignee_name ? UI.avatar(task.assignee_name, 24) : ''}
                </div>
              </div>
            `;
          }).join('') : `<div class="empty-state">${filtering ? 'No matching tasks' : 'Drop tasks here'}</div>`}
        </div>

        ${adding ? `
          <form class="quick-add" onsubmit="quickAddTask(event, ${col.id})">
            <input type="text" placeholder="Task title..." maxlength="200" required />
            <div class="quick-add-actions">
              <button type="submit" class="btn btn-sm">Add task</button>
              <button type="button" class="btn btn-sm btn-ghost" onclick="toggleQuickAdd(null)">Cancel</button>
            </div>
          </form>` : `
          <button class="add-task-btn" onclick="toggleQuickAdd(${col.id})">${ico('plus', 16)} Add task</button>`}
      </div>
    `;
  }).join('') + `
    <div class="add-column-box">
      <form onsubmit="addColumn(event)">
        <input type="text" id="newColName" placeholder="+ New column title" maxlength="60" required />
        <button type="submit" class="btn btn-sm btn-light" style="width:100%;">${ico('plus', 15)} Add column</button>
      </form>
    </div>
  `;

  canvas.scrollLeft = scrollLeft;
  attachDragAndDrop();

  if (state.addingColId) {
    const input = canvas.querySelector(`.column[data-col-id="${state.addingColId}"] .quick-add input`);
    if (input) input.focus();
  }
}

function toggleQuickAdd(colId) {
  state.addingColId = colId;
  renderBoard();
}

// --- HTML5 DRAG & DROP ---
function dropIndex(list, clientY) {
  const cards = [...list.querySelectorAll('.task-card:not(.dragging)')];
  for (let i = 0; i < cards.length; i++) {
    const rect = cards[i].getBoundingClientRect();
    if (clientY < rect.top + rect.height / 2) return { index: i, before: cards[i] };
  }
  return { index: cards.length, before: null };
}

function clearDropIndicators() {
  document.querySelectorAll('.drop-indicator').forEach(el => el.remove());
  document.querySelectorAll('.task-list').forEach(l => l.classList.remove('drag-over'));
}

function attachDragAndDrop() {
  document.querySelectorAll('.task-card').forEach(card => {
    card.addEventListener('dragstart', (e) => {
      state.draggedTaskId = Number(card.dataset.taskId);
      card.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', String(state.draggedTaskId)); } catch (err) {}
    });
    card.addEventListener('dragend', () => {
      card.classList.remove('dragging');
      state.draggedTaskId = null;
      clearDropIndicators();
    });
  });

  document.querySelectorAll('.task-list').forEach(list => {
    list.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      list.classList.add('drag-over');
      const { before } = dropIndex(list, e.clientY);
      let ind = list.querySelector('.drop-indicator');
      if (!ind) {
        ind = document.createElement('div');
        ind.className = 'drop-indicator';
      }
      const empty = list.querySelector('.empty-state');
      if (empty) empty.style.display = 'none';
      if (before) list.insertBefore(ind, before);
      else list.appendChild(ind);
    });
    list.addEventListener('dragleave', (e) => {
      if (list.contains(e.relatedTarget)) return;
      list.classList.remove('drag-over');
      list.querySelectorAll('.drop-indicator').forEach(el => el.remove());
      const empty = list.querySelector('.empty-state');
      if (empty) empty.style.display = '';
    });
    list.addEventListener('drop', async (e) => {
      e.preventDefault();
      const taskId = state.draggedTaskId;
      const targetColId = Number(list.dataset.colId);
      const { index: newPos } = dropIndex(list, e.clientY);
      clearDropIndicators();
      if (!taskId) return;

      try {
        await API.request(`/api/tasks/${taskId}/move`, {
          method: 'PATCH',
          body: JSON.stringify({ columnId: targetColId, position: newPos })
        });
      } catch (err) {
        UI.toast(err.message || 'Could not move task', 'error');
      }
      await fetchBoardState();
    });
  });
}

// --- BOARD & COLUMN ACTIONS ---
document.getElementById('renameBoardBtn').onclick = async () => {
  const newName = await UI.promptDialog('Rename board', state.board.name);
  if (!newName || newName === state.board.name) return;
  await call(`/api/boards/${boardId}`, {
    method: 'PUT',
    body: JSON.stringify({ name: newName, description: state.board.description })
  }, 'Board renamed');
  fetchBoardState();
};

async function addColumn(e) {
  e.preventDefault();
  const input = document.getElementById('newColName');
  await call(`/api/boards/${boardId}/columns`, {
    method: 'POST',
    body: JSON.stringify({ name: input.value })
  }, 'Column added');
  fetchBoardState();
}

async function renameColumn(colId) {
  const col = state.columns.find(c => c.id === colId);
  if (!col) return;
  const name = await UI.promptDialog('Rename column', col.name);
  if (!name || name === col.name) return;
  await call(`/api/columns/${colId}`, {
    method: 'PUT',
    body: JSON.stringify({ name })
  });
  fetchBoardState();
}

async function moveColumn(colId, newPosition) {
  await call(`/api/columns/${colId}`, {
    method: 'PUT',
    body: JSON.stringify({ position: newPosition })
  });
  fetchBoardState();
}

async function deleteColumn(colId) {
  const col = state.columns.find(c => c.id === colId);
  const ok = await UI.confirmDialog('Delete this column?',
    `"${col ? col.name : 'This column'}" and all tasks inside it will be permanently deleted.`, 'Delete column');
  if (!ok) return;
  await call(`/api/columns/${colId}`, { method: 'DELETE' }, 'Column deleted');
  fetchBoardState();
}

async function quickAddTask(e, colId) {
  e.preventDefault();
  const input = e.target.querySelector('input');
  const title = input.value.trim();
  if (!title) return;
  await call(`/api/columns/${colId}/tasks`, {
    method: 'POST',
    body: JSON.stringify({ title })
  });
  state.addingColId = colId; // keep the box open for rapid entry
  fetchBoardState();
}

// --- SEARCH & FILTER ---
document.getElementById('searchInput').addEventListener('input', (e) => {
  state.filters.q = e.target.value;
  renderBoard();
});
document.getElementById('priorityFilter').addEventListener('change', (e) => {
  state.filters.priority = e.target.value;
  renderBoard();
});
document.getElementById('assigneeFilter').addEventListener('change', (e) => {
  state.filters.assignee = e.target.value;
  renderBoard();
});
// Press "/" to jump to search
document.addEventListener('keydown', (e) => {
  const tag = (document.activeElement && document.activeElement.tagName) || '';
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(tag)) {
    e.preventDefault();
    document.getElementById('searchInput').focus();
  }
});

// --- TASK MODAL ---
const taskModal = document.getElementById('taskModal');
document.getElementById('closeTaskModalBtn').onclick = () => UI.closeModal(taskModal);

async function openTaskModal(taskId) {
  state.activeTaskId = taskId;
  let data;
  try {
    data = await API.request(`/api/tasks/${taskId}`);
  } catch (err) {
    UI.toast(err.message || 'Could not load task', 'error');
    return;
  }
  const t = data.task;

  document.getElementById('editTaskTitle').value = t.title;
  document.getElementById('editTaskDesc').value = t.description || '';
  document.getElementById('editTaskPriority').value = t.priority;
  document.getElementById('editTaskDue').value = t.due_date || '';

  document.getElementById('editTaskAssignee').innerHTML = `<option value="">Unassigned</option>` +
    state.members.map(m => `<option value="${m.id}" ${m.id === t.assignee_id ? 'selected' : ''}>${esc(m.name)}</option>`).join('');

  document.getElementById('editTaskColumn').innerHTML = state.columns
    .map(c => `<option value="${c.id}" ${c.id === t.column_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('');

  renderComments(data.comments);
  renderActivity(data.activity);
  UI.openModal(taskModal);
  document.getElementById('editTaskTitle').blur();
}

// Refresh only comments + activity so unsaved edits in the form are kept
async function refreshTaskExtras() {
  try {
    const data = await API.request(`/api/tasks/${state.activeTaskId}`);
    renderComments(data.comments);
    renderActivity(data.activity);
  } catch (err) {
    UI.toast(err.message || 'Could not refresh', 'error');
  }
}

function renderComments(comments) {
  document.getElementById('commentCount').textContent = comments.length;
  const list = document.getElementById('commentsList');
  if (!comments.length) {
    list.innerHTML = `<div class="empty-state">No comments yet. Start the conversation.</div>`;
    return;
  }
  list.innerHTML = comments.map(c => `
    <div class="comment-item">
      ${UI.avatar(c.author_name, 30)}
      <div class="comment-main">
        <div class="comment-meta">
          <span><strong>${esc(c.author_name)}</strong> · ${esc(fmtTime(c.created_at))}</span>
          ${c.user_id === currentUser.id ? `<button class="icon-btn sm danger" title="Delete comment" aria-label="Delete comment" onclick="deleteComment(${c.id})">${ico('trash', 14)}</button>` : ''}
        </div>
        <div class="comment-text">${esc(c.content)}</div>
      </div>
    </div>
  `).join('');
}

function renderActivity(activity) {
  const list = document.getElementById('activityList');
  if (!activity.length) {
    list.innerHTML = `<div class="empty-state">No activity yet</div>`;
    return;
  }
  list.innerHTML = `<ul class="activity-list">` + activity.map(a => `
    <li class="activity-item">
      <span class="activity-dot"></span>
      <div><strong>${esc(a.user_name)}</strong> ${esc(a.action)} <span class="activity-time">${esc(fmtTime(a.created_at))}</span></div>
    </li>
  `).join('') + `</ul>`;
}

document.getElementById('taskEditForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    title: document.getElementById('editTaskTitle').value,
    description: document.getElementById('editTaskDesc').value,
    priority: document.getElementById('editTaskPriority').value,
    due_date: document.getElementById('editTaskDue').value || null,
    assignee_id: document.getElementById('editTaskAssignee').value || null
  };
  const newColId = Number(document.getElementById('editTaskColumn').value);
  const currentTask = state.tasks.find(t => t.id === state.activeTaskId);

  await call(`/api/tasks/${state.activeTaskId}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });

  if (currentTask && currentTask.column_id !== newColId) {
    await call(`/api/tasks/${state.activeTaskId}/move`, {
      method: 'PATCH',
      body: JSON.stringify({ columnId: newColId, position: 999 })
    });
  }

  UI.closeModal(taskModal);
  UI.toast('Task saved');
  fetchBoardState();
});

document.getElementById('deleteTaskBtn').onclick = async () => {
  const ok = await UI.confirmDialog('Delete this task?', 'This action cannot be undone.', 'Delete task');
  if (!ok) return;
  await call(`/api/tasks/${state.activeTaskId}`, { method: 'DELETE' }, 'Task deleted');
  UI.closeModal(taskModal);
  fetchBoardState();
};

document.getElementById('commentForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('commentInput');
  await call(`/api/tasks/${state.activeTaskId}/comments`, {
    method: 'POST',
    body: JSON.stringify({ content: input.value })
  });
  input.value = '';
  refreshTaskExtras();
});

async function deleteComment(commentId) {
  await call(`/api/comments/${commentId}`, { method: 'DELETE' });
  refreshTaskExtras();
}

// --- MEMBERS MODAL ---
const membersModal = document.getElementById('membersModal');
document.getElementById('openMembersBtn').onclick = () => {
  renderMembersModal();
  UI.openModal(membersModal);
};
document.getElementById('closeMembersModalBtn').onclick = () => UI.closeModal(membersModal);

function renderMembersModal() {
  const addForm = document.getElementById('addMemberForm');
  addForm.style.display = state.role === 'owner' ? 'flex' : 'none';

  document.getElementById('membersList').innerHTML = state.members.map(m => `
    <div class="member-row">
      ${UI.avatar(m.name, 36)}
      <div class="member-info">
        <strong>${esc(m.name)}${m.id === currentUser.id ? ' (you)' : ''}</strong>
        <span>${esc(m.email)}</span>
      </div>
      <span class="badge ${m.role === 'owner' ? 'badge-owner' : ''}">${esc(m.role)}</span>
      ${state.role === 'owner' && m.role !== 'owner'
        ? `<button class="icon-btn sm danger" title="Remove member" aria-label="Remove member" onclick="removeMember(${m.id})">${ico('x', 16)}</button>`
        : ''}
    </div>
  `).join('');
}

document.getElementById('addMemberForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('memberEmailInput');
  try {
    await API.request(`/api/boards/${boardId}/members`, {
      method: 'POST',
      body: JSON.stringify({ email: input.value })
    });
    input.value = '';
    UI.toast('Member invited');
    await fetchBoardState();
    renderMembersModal();
  } catch (err) {
    UI.toast(err.message || 'Could not invite member', 'error');
  }
});

async function removeMember(userId) {
  const m = state.members.find(x => x.id === userId);
  const ok = await UI.confirmDialog('Remove member?',
    `${m ? m.name : 'This member'} will lose access to this board.`, 'Remove');
  if (!ok) return;
  await call(`/api/boards/${boardId}/members/${userId}`, { method: 'DELETE' }, 'Member removed');
  await fetchBoardState();
  renderMembersModal();
}

fetchBoardState();
