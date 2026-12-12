# TaskBoard REST API Documentation

**Base URL:** `http://localhost:3000/api`  
**Authentication:** Bearer Token (JWT) in the `Authorization` header (`Authorization: Bearer <token>`) for all protected endpoints.

---

## 1. Authentication

### Register User
* **Endpoint:** `POST /api/auth/register`
* **Access:** Public
* **Request Body:**
  ```json
  {
    "name": "Jane Doe",
    "email": "jane@example.com",
    "password": "password123"
  }