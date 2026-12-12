# TaskBoard – Kanban Task Management System (MVP)

A full-stack Kanban task management web application inspired by Trello and Jira. Built with **HTML5, CSS3, Vanilla JavaScript (ES6+), Node.js, Express.js, and SQLite**, TaskBoard enables teams to organize work into boards and columns, manage tasks with priorities and due dates, collaborate via comments, and reorder cards smoothly using HTML5 Drag and Drop.

---

## 1. Key Features

* **Authentication & Security:** User registration and login with `bcryptjs` password hashing and JSON Web Token (`JWT`) session management.
* **Role-Based Access Control (RBAC):**
  * **Board Owner:** Create/rename/delete boards, add/remove members by email, add/rename/reorder/delete columns, and manage all tasks.
  * **Board Member:** View board, create/edit/move/delete tasks, add columns, and post/delete their own comments.
  * **Non-Member:** Blocked from accessing any board endpoints (`403 Forbidden`).
* **Interactive Kanban Board:**
  * Auto-creates default columns (**To Do**, **In Progress**, **Done**) upon board creation.
  * HTML5 Drag & Drop across and within columns with persistent database ordering, plus an accessible "Move to Column" dropdown inside the task modal.
  * Colour-coded priority badges (`Low`, `Medium`, `High`), overdue date highlighting in red, assignee initials avatars, and column task counters.
* **Search, Filtering & Collaboration:** Real-time filtering by keyword, priority, and assignee ("My Tasks"), task comments, and an automatic per-task activity log.

---

## 2. Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | HTML5, CSS3, Vanilla JS (ES6+) | Responsive UI, DOM state rendering, Fetch API, HTML5 Drag & Drop |
| **Backend** | Node.js, Express.js | RESTful JSON API, JWT authentication & role authorization middleware |
| **Database** | SQLite (`sqlite` + `sqlite3`) | Relational storage with `PRAGMA foreign_keys = ON` and ACID transactions |
| **Security** | `bcryptjs`, `jsonwebtoken` | Password hashing, bearer token verification, XSS HTML escaping |

---

## 3. Folder Structure

```text
taskboard/
├── server/
│   ├── app.js                                 # Express server & REST API routes
│   ├── db.js                                  # SQLite connection & schema loader
│   ├── schema.sql                             # Relational table definitions & constraints
│   └── seed.js                                # Sample data seeder (2 users, 1 board, 8 tasks)
├── public/
│   ├── css/
│   │   └── style.css                          # Responsive Trello-inspired styling
│   ├── js/
│   │   ├── api.js                             # Fetch wrapper, auth helpers & XSS escaping
│   │   ├── auth.js                            # Login & registration form handlers
│   │   ├── dashboard.js                       # Board listing, creation & deletion
│   │   └── board.js                           # Kanban state management, Drag & Drop & modals
│   ├── login.html                             # User login screen
│   ├── register.html                          # User registration screen
│   ├── dashboard.html                         # User boards overview
│   └── board.html                             # Interactive Kanban workspace
├── API_DOCS.md                                # Complete REST API documentation
├── ER_DIAGRAM.md                              # Entity-Relationship diagram & schema notes
├── TaskBoard_API.postman_collection.json      # Importable Postman v2.1 collection
├── .env.example                               # Environment variable template
├── package.json                               # Project dependencies & scripts
└── README.md                                  # Project overview & setup guide
```

---

## 4. Setup & Installation Instructions

### Prerequisites
* **Node.js** (v18 or higher) and **npm** installed on your machine.

### Step-by-Step Setup
1. **Clone the repository:**
   ```bash
   git clone <your-github-repository-url>
   cd taskboard
   ```
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   *(Default `.env` uses `PORT=3000` and creates `server/taskboard.sqlite` automatically.)*
4. **Seed the database with sample users, board, and tasks:**
   ```bash
   npm run seed
   ```
5. **Start the application server:**
   ```bash
   npm start
   ```
6. **Open in browser:**
   Navigate to `http://localhost:3000/login.html`.

---

## 5. Sample Login Credentials

After running `npm run seed`, use these pre-configured accounts to test **Owner** vs. **Member** permissions:

| Role | Name | Email | Password |
| :--- | :--- | :--- | :--- |
| **Board Owner** | Alice Sharma | `alice@example.com` | `password123` |
| **Board Member** | Rohan Verma | `rohan@example.com` | `password123` |

---

## 6. Task-Ordering Approach (Section 7.1 Design Decision)

### Chosen Approach: `(a)` Contiguous Integer Positions (`0..n`) inside an SQLite Transaction

When a task card is dragged and dropped to a new index within the same column or moved across columns via `PATCH /api/tasks/:id/move`, the backend updates positions using **contiguous zero-based integers (`0, 1, 2, ..., n`)** wrapped inside an explicit SQLite transaction (`BEGIN TRANSACTION` ... `COMMIT`).

#### How It Works
1. **Compact Source Column:** Query all tasks in the source column excluding the moved task (`ORDER BY position ASC`) and re-assign sequential indices `0..k-1`.
2. **Splice into Target Column:** Query all tasks in the target column excluding the moved task (`ORDER BY position ASC`), clamp the requested drop index `targetPos` within `[0, targetTasks.length]`, and splice the moved task into the array at `safeIndex`.
3. **Re-index Target Column:** Update the moved task's `column_id` and iterate through the target array to write sequential `position` values `0..n`.
4. **Atomic Commit:** All queries execute inside `BEGIN TRANSACTION`. If any query fails, `ROLLBACK` restores the exact prior state.

#### Why This Approach Was Chosen
* **Guaranteed Consistency:** Eliminates floating-point precision exhaustion (which affects midpoint/gap-based numbering after repeated drops in the same slot) and prevents duplicate or negative position values.
* **Fast Local Execution:** Because individual Kanban columns typically contain fewer than 100 tasks, updating sequential integer rows inside a single SQLite transaction executes in `< 2 ms` locally.

---

## 7. API Summary & Deliverables

* **Full API Documentation:** See [`API_DOCS.md`](./API_DOCS.md) for request/response payloads and status codes.
* **Postman Collection:** Import [`TaskBoard_API.postman_collection.json`](./TaskBoard_API.postman_collection.json) into Postman (includes an automated test script on Login that stores the JWT in `{{token}}`).
* **Database Schema & ER Diagram:** See [`ER_DIAGRAM.md`](./ER_DIAGRAM.md) and [`server/schema.sql`](./server/schema.sql).

---

## 8. Application Screenshots

* **Login Screen:** <img width="1016" height="637" alt="Login Screen" src="https://github.com/user-attachments/assets/67c1fa9b-9811-4d6c-9f75-24efe1f2ce4f" />

* **Dashboard View:** <img width="1015" height="644" alt="Dashboard View" src="https://github.com/user-attachments/assets/e0a01f5a-65d8-425f-a668-20449d481577" />

* **Kanban Board & Drag-and-Drop:** <img width="1019" height="643" alt="Kanban Board   Drag-and-Drop" src="https://github.com/user-attachments/assets/435c0269-6cb1-4357-ab48-fefb2023c192" />

* **Task Detail Modal & Comments:** <img width="1014" height="641" alt="Task Detail Modal   Comments" src="https://github.com/user-attachments/assets/bbaa7db8-0a20-4cf8-9fb6-3f358b078c3b" />

## 👨‍💻 Author

**Gaurav Rajesh Shirsath**  

[GitHub](https://github.com/MrGaurav695)

---
