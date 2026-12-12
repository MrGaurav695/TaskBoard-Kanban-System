const bcrypt = require('bcryptjs');
const { getDb } = require('./db');

async function seed() {
  const db = await getDb();

  await db.exec('DELETE FROM activity_log; DELETE FROM comments; DELETE FROM tasks; DELETE FROM columns; DELETE FROM board_members; DELETE FROM boards; DELETE FROM users;');

  const hash = await bcrypt.hash('password123', 10);

  const u1 = await db.run(
    'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
    ['Alice Sharma', 'alice@example.com', hash]
  );
  const u2 = await db.run(
    'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
    ['Rohan Verma', 'rohan@example.com', hash]
  );

  const aliceId = u1.lastID;
  const rohanId = u2.lastID;

  const board = await db.run(
    'INSERT INTO boards (name, description, owner_id) VALUES (?, ?, ?)',
    ['Product Launch Q4', 'Core MVP release tracking and sprint deliverables', aliceId]
  );
  const boardId = board.lastID;

  await db.run('INSERT INTO board_members (board_id, user_id, role) VALUES (?, ?, ?)', [boardId, aliceId, 'owner']);
  await db.run('INSERT INTO board_members (board_id, user_id, role) VALUES (?, ?, ?)', [boardId, rohanId, 'member']);

  const c1 = await db.run('INSERT INTO columns (board_id, name, position) VALUES (?, ?, ?)', [boardId, 'To Do', 0]);
  const c2 = await db.run('INSERT INTO columns (board_id, name, position) VALUES (?, ?, ?)', [boardId, 'In Progress', 1]);
  const c3 = await db.run('INSERT INTO columns (board_id, name, position) VALUES (?, ?, ?)', [boardId, 'Done', 2]);

  const tasks = [
    [boardId, c1.lastID, 'Design SQLite schema', 'Create ER diagram and foreign key constraints', 'High', '2026-12-10', aliceId, aliceId, 0],
    [boardId, c1.lastID, 'Write API documentation', 'Export Postman collection with sample payloads', 'Low', '2026-12-25', rohanId, aliceId, 1],
    [boardId, c1.lastID, 'Add keyboard accessibility', 'Ensure modal closes on Escape key', 'Medium', null, null, rohanId, 2],
    [boardId, c2.lastID, 'Implement JWT authentication', 'Protect all board and task endpoints', 'High', '2026-12-15', aliceId, aliceId, 0],
    [boardId, c2.lastID, 'Build Drag & Drop handler', 'Persist card reordering inside SQLite transaction', 'High', '2026-12-18', rohanId, aliceId, 1],
    [boardId, c2.lastID, 'Filter tasks by priority', 'Client-side instant filtering + query endpoint', 'Medium', '2026-12-20', rohanId, rohanId, 2],
    [boardId, c3.lastID, 'Initialize Express server', 'Configure CORS, JSON parser, and static hosting', 'Low', '2026-12-01', aliceId, aliceId, 0],
    [boardId, c3.lastID, 'Setup Git repository', 'Add .gitignore and initial folder structure', 'Low', '2026-12-02', rohanId, aliceId, 1]
  ];

  for (const t of tasks) {
    const res = await db.run(
      `INSERT INTO tasks (board_id, column_id, title, description, priority, due_date, assignee_id, created_by, position)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      t
    );
    await db.run(
      'INSERT INTO activity_log (task_id, user_id, action) VALUES (?, ?, ?)',
      [res.lastID, t[7], 'created this task']
    );
  }

  console.log('Seed completed! Credentials:\n1) alice@example.com / password123\n2) rohan@example.com / password123');
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});