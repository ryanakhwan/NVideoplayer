document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('login-form');
  const loginUsername = document.getElementById('login-username');
  const loginPassword = document.getElementById('login-password');
  const loginCode = document.getElementById('login-code');
  const loginError = document.getElementById('login-error');
  const btnLogin = document.getElementById('btn-login');

  function showError(message) {
    if (message) {
      loginError.textContent = message;
      loginError.style.display = 'block';
    } else {
      loginError.textContent = '';
      loginError.style.display = 'none';
    }
  }

  fetch('/api/admin/session')
    .then((res) => res.json())
    .then((data) => {
      if (!data.configured) {
        showError('Kredensial login belum lengkap di file .env.');
        btnLogin.disabled = true;
      } else if (data.authenticated) {
        window.location.replace('/');
      }
    })
    .catch(() => {});

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('');
    btnLogin.disabled = true;
    btnLogin.querySelector('span').textContent = 'Memeriksa kredensial...';

    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername.value.trim(),
          password: loginPassword.value,
          loginCode: loginCode.value.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Login gagal.');
      }
      window.location.replace('/');
    } catch (err) {
      showError(err.message || 'Gagal menghubungi server.');
      btnLogin.disabled = false;
      btnLogin.querySelector('span').textContent = 'Masuk & Putar Video';
    }
  });
});
