erDiagram
    USERS ||--o{ BOARDS : "owns (owner_id)"
    USERS ||--o{ BOARD_MEMBERS : "joins"
    BOARDS ||--o{ BOARD_MEMBERS : "has members"
    BOARDS ||--o{ COLUMNS : "contains"
    COLUMNS ||--o{ TASKS : "holds"
    BOARDS ||--o{ TASKS : "belongs to"
    USERS ||--o{ TASKS : "assigned to (assignee_id)"
    USERS ||--o{ TASKS : "created by (created_by)"
    TASKS ||--o{ COMMENTS : "has"
    USERS ||--o{ COMMENTS : "writes"
    TASKS ||--o{ ACTIVITY_LOG : "records"
    USERS ||--o{ ACTIVITY_LOG : "performs"

    USERS {
        int id PK
        text name
        text email UK
        text password_hash
        datetime created_at
    }

    BOARDS {
        int id PK
        text name
        text description
        int owner_id FK
        datetime created_at
    }

    BOARD_MEMBERS {
        int id PK
        int board_id FK
        int user_id FK
        text role "owner | member"
    }

    COLUMNS {
        int id PK
        int board_id FK
        text name
        int position
    }

    TASKS {
        int id PK
        int board_id FK
        int column_id FK
        text title
        text description
        text priority "Low | Medium | High"
        text due_date
        int assignee_id FK
        int created_by FK
        int position
        datetime created_at
        datetime updated_at
    }

    COMMENTS {
        int id PK
        int task_id FK
        int user_id FK
        text content
        datetime created_at
    }

    ACTIVITY_LOG {
        int id PK
        int task_id FK
        int user_id FK
        text action
        datetime created_at
    }