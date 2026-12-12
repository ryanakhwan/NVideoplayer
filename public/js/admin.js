document.addEventListener('DOMContentLoaded', () => {
  const loginSection = document.getElementById('login-section');
  const loginForm = document.getElementById('login-form');
  const loginUsername = document.getElementById('login-username');
  const loginPassword = document.getElementById('login-password');
  const loginCode = document.getElementById('login-code');
  const loginError = document.getElementById('login-error');
  const btnLogin = document.getElementById('btn-login');

  const adminPanel = document.getElementById('admin-panel');
  const adminUserLabel = document.getElementById('admin-user-label');
  const btnLogout = document.getElementById('btn-logout');

  const uploadSection = document.getElementById('upload-section');
  const uploadForm = document.getElementById('upload-form');
  const videoInput = document.getElementById('video-input');
  const dropzone = document.getElementById('dropzone');
  const dropzoneText = dropzone.querySelector('.dropzone-text');
  const fileNameDisplay = document.getElementById('file-name');
  const btnSubmit = document.getElementById('btn-submit');

  const resultSection = document.getElementById('result-section');
  const accessLink = document.getElementById('access-link');
  const btnCopy = document.getElementById('btn-copy');
  const qrImage = document.getElementById('qr-image');
  const btnRevoke = document.getElementById('btn-revoke');

  const statusBadge = document.getElementById('status-badge');
  const statusDetails = document.getElementById('status-details');

  let pollingInterval = null;

  // --- DRAG & DROP HANDLERS ---
  ['dragenter', 'dragover'].forEach(eventName => {
    dropzone.addEventListener(eventName, (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    }, false);
  });

  ['dragleave', 'drop'].forEach(eventName => {
    dropzone.addEventListener(eventName, (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
    }, false);
  });

  dropzone.addEventListener('drop', (e) => {
    const dt = e.dataTransfer;
    const files = dt.files;
    if (files.length > 0) {
      videoInput.files = files;
      handleFileSelected();
    }
  });

  videoInput.addEventListener('change', handleFileSelected);

  function handleFileSelected() {
    if (videoInput.files.length > 0) {
      const file = videoInput.files[0];
      dropzoneText.textContent = 'Ganti file video terpilih';
      fileNameDisplay.textContent = `File terpilih: ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`;
      fileNameDisplay.style.display = 'block';
    } else {
      dropzoneText.textContent = 'Pilih atau Seret File Video ke Sini';
      fileNameDisplay.style.display = 'none';
    }
  }

  // --- UPLOAD FORM SUBMIT ---
  uploadForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (videoInput.files.length === 0) return;

    const formData = new FormData();
    formData.append('video', videoInput.files[0]);

    btnSubmit.disabled = true;
    btnSubmit.querySelector('span').textContent = 'Mengunggah video...';

    try {
      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData
      });

      const data = await response.json();
      if (response.status === 401 || response.status === 503) {
        showLoginView(data.error || 'Sesi berakhir. Silakan login kembali.');
        return;
      }
      if (!response.ok) {
        throw new Error(data.error || 'Gagal mengunggah video.');
      }

      showResult(data);
      startPolling();
    } catch (err) {
      alert(`Error: ${err.message}`);
      btnSubmit.disabled = false;
      btnSubmit.querySelector('span').textContent = 'Unggah & Tayangkan Video';
    }
  });

  // --- COPY TO CLIPBOARD ---
  btnCopy.addEventListener('click', () => {
    navigator.clipboard.writeText(accessLink.textContent)
      .then(() => {
        const origColor = btnCopy.style.color;
        btnCopy.style.color = '#10b981';
        setTimeout(() => {
          btnCopy.style.color = origColor;
        }, 1500);
      })
      .catch(err => {
        console.error('Gagal menyalin link:', err);
      });
  });

  // --- DELETE VIDEO ---
  btnRevoke.addEventListener('click', async () => {
    if (!confirm('Apakah Anda yakin ingin menghapus video di server?')) {
      return;
    }

    try {
      const response = await fetch('/api/revoke', { method: 'POST' });
      const data = await response.json();
      if (response.status === 401 || response.status === 503) {
        showLoginView(data.error || 'Sesi berakhir. Silakan login kembali.');
        return;
      }
      if (data.success) {
        stopPolling();
        showUploadForm();
      }
    } catch (err) {
      console.error('Gagal menghapus video:', err);
      alert('Terjadi kesalahan koneksi.');
    }
  });

  // --- UI CONTROLLERS ---
  function showUploadForm() {
    uploadForm.reset();
    dropzoneText.textContent = 'Pilih atau Seret File Video ke Sini';
    fileNameDisplay.style.display = 'none';
    btnSubmit.disabled = false;
    btnSubmit.querySelector('span').textContent = 'Unggah & Tayangkan Video';

    uploadSection.style.display = 'block';
    resultSection.style.display = 'none';
  }

  function showResult(data) {
    accessLink.textContent = data.watchUrl || `${window.location.origin}/`;
    if (data.qrCodeDataUrl) {
      qrImage.src = data.qrCodeDataUrl;
    }

    uploadSection.style.display = 'none';
    resultSection.style.display = 'block';

    updateStatusBadge(data);
  }

  function updateStatusBadge(details) {
    statusBadge.className = 'status-badge active';
    statusBadge.textContent = 'Aktif & Publik';

    const uploadedDate = details?.uploadedAt ? new Date(details.uploadedAt).toLocaleString('id-ID') : '-';
    statusDetails.innerHTML = `
      <div>Video aktif dan dapat diakses dari perangkat manapun.</div>
      <div style="margin-top: 6px; font-size: 0.8rem;">
        Nama Video: <span>${details?.originalName || 'Video'}</span><br>
        Waktu Unggah: <span>${uploadedDate}</span>
      </div>
    `;
  }

  // --- POLLING STATUS ---
  async function checkServerStatus() {
    try {
      const response = await fetch('/api/status');
      const data = await response.json();

      if (!data.hasActiveVideo) {
        stopPolling();
        showUploadForm();
      } else {
        if (uploadSection.style.display !== 'none') {
          showResult(data);
        } else {
          updateStatusBadge(data);
        }
      }
    } catch (err) {
      console.error('Koneksi terputus dengan server:', err);
    }
  }

  function startPolling() {
    stopPolling();
    checkServerStatus();
    pollingInterval = setInterval(checkServerStatus, 3000);
  }

  function stopPolling() {
    if (pollingInterval) {
      clearInterval(pollingInterval);
      pollingInterval = null;
    }
  }

  // --- AUTH CONTROLLERS ---
  function showLoginError(message) {
    if (message) {
      loginError.textContent = message;
      loginError.style.display = 'block';
    } else {
      loginError.textContent = '';
      loginError.style.display = 'none';
    }
  }

  function showLoginView(message = '') {
    stopPolling();
    adminPanel.style.display = 'none';
    loginSection.style.display = 'block';
    loginPassword.value = '';
    loginCode.value = '';
    showLoginError(message);
  }

  function showAdminView(username) {
    showLoginError('');
    loginSection.style.display = 'none';
    adminPanel.style.display = 'block';
    adminUserLabel.textContent = username || 'admin';
    startPolling();
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showLoginError('');
    btnLogin.disabled = true;
    btnLogin.querySelector('span').textContent = 'Memeriksa kredensial...';

    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername.value.trim(),
          password: loginPassword.value,
          loginCode: loginCode.value.trim()
        })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Login gagal.');
      }
      showAdminView(data.username);
    } catch (err) {
      showLoginError(err.message || 'Gagal menghubungi server.');
    } finally {
      btnLogin.disabled = false;
      btnLogin.querySelector('span').textContent = 'Masuk ke Admin Panel';
    }
  });

  btnLogout.addEventListener('click', async () => {
    try {
      await fetch('/api/admin/logout', { method: 'POST' });
    } catch (err) {
      console.error('Gagal logout:', err);
    } finally {
      showLoginView('');
    }
  });

  async function initAdminSession() {
    try {
      const response = await fetch('/api/admin/session');
      const data = await response.json();
      if (!data.configured) {
        showLoginView('Kredensial admin belum lengkap di file .env. Isi ADMIN_USERNAME, ADMIN_PASSWORD, ADMIN_LOGIN_CODE, dan SESSION_SECRET terlebih dahulu.');
        return;
      }
      if (data.authenticated) {
        showAdminView(data.username);
      } else {
        showLoginView('');
      }
    } catch (err) {
      showLoginView('Gagal memeriksa sesi admin.');
    }
  }

  initAdminSession();
});
