const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
require('dotenv').config();
const { getDb } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_kanban_key_change_in_prod';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// --- AUTH MIDDLEWARE ---
function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }
  const token = authHeader.split(' ')[1];
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
}

async function verifyBoardAccess(db, boardId, userId, requireOwner = false) {
  const membership = await db.get(
    'SELECT role FROM board_members WHERE board_id = ? AND user_id = ?',
    [boardId, userId]
  );
  if (!membership) return { allowed: false, status: 403, error: 'Forbidden: Not a board member' };
  if (requireOwner && membership.role !== 'owner') {
    return { allowed: false, status: 403, error: 'Forbidden: Owner privileges required' };
  }
  return { allowed: true, role: membership.role };
}

// --- 1. AUTH ROUTES ---
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password || password.length < 6) {
      return res.status(400).json({ error: 'Name, valid email, and password (min 6 chars) required' });
    }
    const db = await getDb();
    const existing = await db.get('SELECT id FROM users WHERE email = ?', [email.toLowerCase().trim()]);
    if (existing) return res.status(400).json({ error: 'Email already registered' });

    const password_hash = await bcrypt.hash(password, 10);
    const result = await db.run(
      'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
      [name.trim(), email.toLowerCase().trim(), password_hash]
    );
    const user = { id: result.lastID, name: name.trim(), email: email.toLowerCase().trim() };
    const token = jwt.sign(user, JWT_SECRET, { expiresIn: '7d' });
    res.status(201).json({ token, user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const db = await getDb();
    const user = await db.get('SELECT * FROM users WHERE email = ?', [email.toLowerCase().trim()]);
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const payload = { id: user.id, name: user.name, email: user.email };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: payload });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- 2. BOARD ROUTES ---
app.get('/api/boards', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const boards = await db.all(
      `SELECT b.*, bm.role,
        (SELECT COUNT(*) FROM tasks t WHERE t.board_id = b.id) AS task_count,
        (SELECT COUNT(*) FROM board_members m WHERE m.board_id = b.id) AS member_count
       FROM boards b
       JOIN board_members bm ON b.id = bm.board_id
       WHERE bm.user_id = ?
       ORDER BY b.created_at DESC`,
      [req.user.id]
    );
    res.json(boards);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/boards', authenticate, async (req, res) => {
  const { name, description = '' } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Board name is required' });

  const db = await getDb();
  try {
    await db.exec('BEGIN TRANSACTION');
    const bRes = await db.run(
      'INSERT INTO boards (name, description, owner_id) VALUES (?, ?, ?)',
      [name.trim(), description.trim(), req.user.id]
    );
    const boardId = bRes.lastID;

    await db.run(
      'INSERT INTO board_members (board_id, user_id, role) VALUES (?, ?, ?)',
      [boardId, req.user.id, 'owner']
    );

    const defaults = ['To Do', 'In Progress', 'Done'];
    for (let i = 0; i < defaults.length; i++) {
      await db.run(
        'INSERT INTO columns (board_id, name, position) VALUES (?, ?, ?)',
        [boardId, defaults[i], i]
      );
    }
    await db.exec('COMMIT');

    const board = await db.get('SELECT * FROM boards WHERE id = ?', [boardId]);
    res.status(201).json(board);
  } catch (err) {
    await db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/boards/:id', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const boardId = Number(req.params.id);
    const access = await verifyBoardAccess(db, boardId, req.user.id);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const board = await db.get('SELECT * FROM boards WHERE id = ?', [boardId]);
    if (!board) return res.status(404).json({ error: 'Board not found' });

    const members = await db.all(
      `SELECT u.id, u.name, u.email, bm.role
       FROM board_members bm JOIN users u ON bm.user_id = u.id
       WHERE bm.board_id = ?`,
      [boardId]
    );

    const columns = await db.all(
      'SELECT * FROM columns WHERE board_id = ? ORDER BY position ASC',
      [boardId]
    );

    const tasks = await db.all(
      `SELECT t.*, u.name AS assignee_name
       FROM tasks t LEFT JOIN users u ON t.assignee_id = u.id
       WHERE t.board_id = ?
       ORDER BY t.position ASC`,
      [boardId]
    );

    res.json({ board, role: access.role, members, columns, tasks });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/boards/:id', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const boardId = Number(req.params.id);
    const access = await verifyBoardAccess(db, boardId, req.user.id, true);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const { name, description } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: 'Board name required' });

    await db.run(
      'UPDATE boards SET name = ?, description = ? WHERE id = ?',
      [name.trim(), (description || '').trim(), boardId]
    );
    const updated = await db.get('SELECT * FROM boards WHERE id = ?', [boardId]);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/boards/:id', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const boardId = Number(req.params.id);
    const access = await verifyBoardAccess(db, boardId, req.user.id, true);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    await db.run('DELETE FROM boards WHERE id = ?', [boardId]);
    res.json({ message: 'Board deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- 3. MEMBER ROUTES ---
app.post('/api/boards/:id/members', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const boardId = Number(req.params.id);
    const access = await verifyBoardAccess(db, boardId, req.user.id, true);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email required' });

    const user = await db.get('SELECT id, name, email FROM users WHERE email = ?', [email.toLowerCase().trim()]);
    if (!user) return res.status(404).json({ error: 'User with this email not found' });

    const exists = await db.get(
      'SELECT id FROM board_members WHERE board_id = ? AND user_id = ?',
      [boardId, user.id]
    );
    if (exists) return res.status(400).json({ error: 'User is already a member' });

    await db.run(
      'INSERT INTO board_members (board_id, user_id, role) VALUES (?, ?, ?)',
      [boardId, user.id, 'member']
    );
    res.status(201).json({ ...user, role: 'member' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/boards/:id/members/:userId', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const boardId = Number(req.params.id);
    const targetUserId = Number(req.params.userId);
    const access = await verifyBoardAccess(db, boardId, req.user.id, true);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    if (targetUserId === req.user.id) {
      return res.status(400).json({ error: 'Owner cannot remove themselves' });
    }

    await db.run('DELETE FROM board_members WHERE board_id = ? AND user_id = ?', [boardId, targetUserId]);
    await db.run('UPDATE tasks SET assignee_id = NULL WHERE board_id = ? AND assignee_id = ?', [boardId, targetUserId]);
    res.json({ message: 'Member removed' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- 4. COLUMN ROUTES ---
app.post('/api/boards/:id/columns', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const boardId = Number(req.params.id);
    const access = await verifyBoardAccess(db, boardId, req.user.id);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const { name } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: 'Column name required' });

    const row = await db.get('SELECT COALESCE(MAX(position), -1) + 1 AS nextPos FROM columns WHERE board_id = ?', [boardId]);
    const result = await db.run(
      'INSERT INTO columns (board_id, name, position) VALUES (?, ?, ?)',
      [boardId, name.trim(), row.nextPos]
    );
    const col = await db.get('SELECT * FROM columns WHERE id = ?', [result.lastID]);
    res.status(201).json(col);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/columns/:id', authenticate, async (req, res) => {
  const db = await getDb();
  try {
    const colId = Number(req.params.id);
    const col = await db.get('SELECT * FROM columns WHERE id = ?', [colId]);
    if (!col) return res.status(404).json({ error: 'Column not found' });

    const access = await verifyBoardAccess(db, col.board_id, req.user.id);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const { name, position } = req.body;
    await db.exec('BEGIN TRANSACTION');

    if (name !== undefined && name.trim()) {
      await db.run('UPDATE columns SET name = ? WHERE id = ?', [name.trim(), colId]);
    }

    if (position !== undefined && Number.isInteger(position)) {
      const cols = await db.all(
        'SELECT id FROM columns WHERE board_id = ? AND id != ? ORDER BY position ASC',
        [col.board_id, colId]
      );
      const clampedPos = Math.max(0, Math.min(position, cols.length));
      cols.splice(clampedPos, 0, { id: colId });
      for (let i = 0; i < cols.length; i++) {
        await db.run('UPDATE columns SET position = ? WHERE id = ?', [i, cols[i].id]);
      }
    }

    await db.exec('COMMIT');
    const updated = await db.get('SELECT * FROM columns WHERE id = ?', [colId]);
    res.json(updated);
  } catch (err) {
    await db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/columns/:id', authenticate, async (req, res) => {
  const db = await getDb();
  try {
    const colId = Number(req.params.id);
    const col = await db.get('SELECT * FROM columns WHERE id = ?', [colId]);
    if (!col) return res.status(404).json({ error: 'Column not found' });

    const access = await verifyBoardAccess(db, col.board_id, req.user.id, true);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    await db.exec('BEGIN TRANSACTION');
    await db.run('DELETE FROM columns WHERE id = ?', [colId]);
    const remaining = await db.all('SELECT id FROM columns WHERE board_id = ? ORDER BY position ASC', [col.board_id]);
    for (let i = 0; i < remaining.length; i++) {
      await db.run('UPDATE columns SET position = ? WHERE id = ?', [i, remaining[i].id]);
    }
    await db.exec('COMMIT');

    res.json({ message: 'Column and its tasks deleted' });
  } catch (err) {
    await db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

// --- 5. TASK ROUTES ---
app.post('/api/columns/:id/tasks', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const colId = Number(req.params.id);
    const col = await db.get('SELECT * FROM columns WHERE id = ?', [colId]);
    if (!col) return res.status(404).json({ error: 'Column not found' });

    const access = await verifyBoardAccess(db, col.board_id, req.user.id);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const { title, description = '', priority = 'Medium', due_date = null, assignee_id = null } = req.body;
    if (!title || !title.trim()) return res.status(400).json({ error: 'Task title required' });

    const row = await db.get('SELECT COALESCE(MAX(position), -1) + 1 AS nextPos FROM tasks WHERE column_id = ?', [colId]);
    const result = await db.run(
      `INSERT INTO tasks (board_id, column_id, title, description, priority, due_date, assignee_id, created_by, position)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [col.board_id, colId, title.trim(), description, priority, due_date || null, assignee_id || null, req.user.id, row.nextPos]
    );

    await db.run('INSERT INTO activity_log (task_id, user_id, action) VALUES (?, ?, ?)', [
      result.lastID,
      req.user.id,
      `created task in "${col.name}"`
    ]);

    const task = await db.get(
      `SELECT t.*, u.name AS assignee_name FROM tasks t LEFT JOIN users u ON t.assignee_id = u.id WHERE t.id = ?`,
      [result.lastID]
    );
    res.status(201).json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/boards/:id/tasks', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const boardId = Number(req.params.id);
    const access = await verifyBoardAccess(db, boardId, req.user.id);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const { q, priority, assignee } = req.query;
    let sql = `SELECT t.*, u.name AS assignee_name FROM tasks t LEFT JOIN users u ON t.assignee_id = u.id WHERE t.board_id = ?`;
    const params = [boardId];

    if (q) {
      sql += ` AND (t.title LIKE ? OR t.description LIKE ?)`;
      params.push(`%${q}%`, `%${q}%`);
    }
    if (priority) {
      sql += ` AND t.priority = ?`;
      params.push(priority);
    }
    if (assignee) {
      sql += ` AND t.assignee_id = ?`;
      params.push(Number(assignee));
    }

    sql += ` ORDER BY t.position ASC`;
    const tasks = await db.all(sql, params);
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/tasks/:id', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const taskId = Number(req.params.id);
    const task = await db.get(
      `SELECT t.*, u.name AS assignee_name FROM tasks t LEFT JOIN users u ON t.assignee_id = u.id WHERE t.id = ?`,
      [taskId]
    );
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const access = await verifyBoardAccess(db, task.board_id, req.user.id);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const comments = await db.all(
      `SELECT c.*, u.name AS author_name
       FROM comments c JOIN users u ON c.user_id = u.id
       WHERE c.task_id = ? ORDER BY c.created_at ASC`,
      [taskId]
    );

    const activity = await db.all(
      `SELECT a.*, u.name AS user_name
       FROM activity_log a JOIN users u ON a.user_id = u.id
       WHERE a.task_id = ? ORDER BY a.created_at DESC`,
      [taskId]
    );

    res.json({ task, comments, activity });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/tasks/:id', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const taskId = Number(req.params.id);
    const existing = await db.get('SELECT * FROM tasks WHERE id = ?', [taskId]);
    if (!existing) return res.status(404).json({ error: 'Task not found' });

    const access = await verifyBoardAccess(db, existing.board_id, req.user.id);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const { title, description, priority, due_date, assignee_id } = req.body;
    if (!title || !title.trim()) return res.status(400).json({ error: 'Title cannot be empty' });

    const parsedAssignee = assignee_id ? Number(assignee_id) : null;
    if (parsedAssignee) {
      const isMember = await db.get(
        'SELECT id FROM board_members WHERE board_id = ? AND user_id = ?',
        [existing.board_id, parsedAssignee]
      );
      if (!isMember) return res.status(400).json({ error: 'Assignee must be a board member' });
    }

    await db.run(
      `UPDATE tasks
       SET title = ?, description = ?, priority = ?, due_date = ?, assignee_id = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [title.trim(), description || '', priority || 'Medium', due_date || null, parsedAssignee, taskId]
    );

    if (existing.assignee_id !== parsedAssignee) {
      await db.run('INSERT INTO activity_log (task_id, user_id, action) VALUES (?, ?, ?)', [
        taskId,
        req.user.id,
        parsedAssignee ? 'updated task assignee' : 'unassigned task'
      ]);
    } else {
      await db.run('INSERT INTO activity_log (task_id, user_id, action) VALUES (?, ?, ?)', [
        taskId,
        req.user.id,
        'updated task details'
      ]);
    }

    const updated = await db.get(
      `SELECT t.*, u.name AS assignee_name FROM tasks t LEFT JOIN users u ON t.assignee_id = u.id WHERE t.id = ?`,
      [taskId]
    );
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Transactional Move / Reorder (Approach A: Integer positions 0..n)
app.patch('/api/tasks/:id/move', authenticate, async (req, res) => {
  const db = await getDb();
  try {
    const taskId = Number(req.params.id);
    const { columnId, position } = req.body;
    const targetColId = Number(columnId);
    const targetPos = Number(position);

    const task = await db.get('SELECT * FROM tasks WHERE id = ?', [taskId]);
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const access = await verifyBoardAccess(db, task.board_id, req.user.id);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const targetCol = await db.get('SELECT * FROM columns WHERE id = ? AND board_id = ?', [targetColId, task.board_id]);
    if (!targetCol) return res.status(400).json({ error: 'Invalid target column' });

    const sourceCol = await db.get('SELECT * FROM columns WHERE id = ?', [task.column_id]);

    await db.exec('BEGIN TRANSACTION');

    // 1. Remove task from source column ordering and re-number
    const sourceTasks = await db.all(
      'SELECT id FROM tasks WHERE column_id = ? AND id != ? ORDER BY position ASC',
      [task.column_id, taskId]
    );
    for (let i = 0; i < sourceTasks.length; i++) {
      await db.run('UPDATE tasks SET position = ? WHERE id = ?', [i, sourceTasks[i].id]);
    }

    // 2. Insert task into target column at targetPos and re-number 0..n
    const targetTasks = await db.all(
      'SELECT id FROM tasks WHERE column_id = ? AND id != ? ORDER BY position ASC',
      [targetColId, taskId]
    );
    const safeIndex = Math.max(0, Math.min(targetPos, targetTasks.length));
    targetTasks.splice(safeIndex, 0, { id: taskId });

    await db.run(
      'UPDATE tasks SET column_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [targetColId, taskId]
    );

    for (let i = 0; i < targetTasks.length; i++) {
      await db.run('UPDATE tasks SET position = ? WHERE id = ?', [i, targetTasks[i].id]);
    }

    if (sourceCol.id !== targetCol.id) {
      await db.run('INSERT INTO activity_log (task_id, user_id, action) VALUES (?, ?, ?)', [
        taskId,
        req.user.id,
        `moved from "${sourceCol.name}" to "${targetCol.name}"`
      ]);
    }

    await db.exec('COMMIT');
    res.json({ message: 'Task moved', columnId: targetColId, position: safeIndex });
  } catch (err) {
    await db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/tasks/:id', authenticate, async (req, res) => {
  const db = await getDb();
  try {
    const taskId = Number(req.params.id);
    const task = await db.get('SELECT * FROM tasks WHERE id = ?', [taskId]);
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const access = await verifyBoardAccess(db, task.board_id, req.user.id);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    await db.exec('BEGIN TRANSACTION');
    await db.run('DELETE FROM tasks WHERE id = ?', [taskId]);
    const remaining = await db.all('SELECT id FROM tasks WHERE column_id = ? ORDER BY position ASC', [task.column_id]);
    for (let i = 0; i < remaining.length; i++) {
      await db.run('UPDATE tasks SET position = ? WHERE id = ?', [i, remaining[i].id]);
    }
    await db.exec('COMMIT');

    res.json({ message: 'Task deleted' });
  } catch (err) {
    await db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

// --- 6. COMMENT ROUTES ---
app.post('/api/tasks/:id/comments', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const taskId = Number(req.params.id);
    const task = await db.get('SELECT * FROM tasks WHERE id = ?', [taskId]);
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const access = await verifyBoardAccess(db, task.board_id, req.user.id);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const { content } = req.body;
    if (!content || !content.trim()) return res.status(400).json({ error: 'Comment content required' });

    const result = await db.run(
      'INSERT INTO comments (task_id, user_id, content) VALUES (?, ?, ?)',
      [taskId, req.user.id, content.trim()]
    );
    const comment = await db.get(
      `SELECT c.*, u.name AS author_name FROM comments c JOIN users u ON c.user_id = u.id WHERE c.id = ?`,
      [result.lastID]
    );
    res.status(201).json(comment);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/comments/:id', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const commentId = Number(req.params.id);
    const comment = await db.get('SELECT * FROM comments WHERE id = ?', [commentId]);
    if (!comment) return res.status(404).json({ error: 'Comment not found' });

    if (comment.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden: You can only delete your own comments' });
    }

    await db.run('DELETE FROM comments WHERE id = ?', [commentId]);
    res.json({ message: 'Comment deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Default redirect to login
app.get('/', (req, res) => {
  res.redirect('/login.html');
});

app.listen(PORT, () => {
  console.log(`TaskBoard server running at http://localhost:${PORT}`);
});