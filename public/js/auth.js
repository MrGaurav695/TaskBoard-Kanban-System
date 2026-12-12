
if (API.getToken()) {
  window.location.href = '/dashboard.html';
}

const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const errorMsg = document.getElementById('errorMsg');

if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorMsg.textContent = '';
    try {
      const email = document.getElementById('email').value;
      const password = document.getElementById('password').value;
      const data = await API.request('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      API.setSession(data.token, data.user);
      window.location.href = '/dashboard.html';
    } catch (err) {
      errorMsg.textContent = err.message;
    }
  });
}

if (registerForm) {
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorMsg.textContent = '';
    try {
      const name = document.getElementById('name').value;
      const email = document.getElementById('email').value;
      const password = document.getElementById('password').value;
      const data = await API.request('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password })
      });
      API.setSession(data.token, data.user);
      window.location.href = '/dashboard.html';
    } catch (err) {
      errorMsg.textContent = err.message;
    }
  });
}