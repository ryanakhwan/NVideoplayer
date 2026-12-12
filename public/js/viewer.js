document.addEventListener('DOMContentLoaded', () => {
  const video = document.getElementById('main-video');
  const playerContainer = document.getElementById('player-container');
  const playBtn = document.getElementById('play-btn');
  const playPath = document.getElementById('play-path');
  const centerPlayBtn = document.getElementById('center-play-btn');
  const centerPlayIcon = document.getElementById('center-play-icon');
  const muteBtn = document.getElementById('mute-btn');
  const muteIcon = document.getElementById('mute-icon');
  const fullscreenBtn = document.getElementById('fullscreen-btn');
  const sizeBtn = document.getElementById('size-btn');
  const sizeIcon = document.getElementById('size-icon');
  const videoCard = document.getElementById('video-card');
  const progressBar = document.getElementById('progress-bar');
  const progressContainer = document.getElementById('progress-container');
  const currentTimeDisplay = document.getElementById('current-time');
  const durationTimeDisplay = document.getElementById('duration-time');
  const loadingSpinner = document.getElementById('loading-spinner');
  const videoTitle = document.getElementById('video-title');
  const controlsOverlay = document.getElementById('controls-overlay');
  const btnViewerLogout = document.getElementById('btn-viewer-logout');

  let controlsTimeout = null;

  if (btnViewerLogout) {
    btnViewerLogout.addEventListener('click', async () => {
      try {
        await fetch('/api/admin/logout', { method: 'POST' });
      } catch (err) {
        console.error('Gagal logout:', err);
      } finally {
        window.location.replace('/login');
      }
    });
  }

  // --- GET ORIGINAL VIDEO NAME ---
  fetch('/api/status')
    .then(res => {
      if (res.status === 401 || res.status === 503) {
        window.location.replace('/login');
        return null;
      }
      return res.json();
    })
    .then(data => {
      if (!data) return;
      if (data.hasActiveVideo && data.originalName) {
        videoTitle.textContent = data.originalName;
      } else if (!data.hasActiveVideo) {
        videoTitle.textContent = 'Belum ada video yang diunggah';
        loadingSpinner.style.display = 'none';
      }
    })
    .catch(() => {
      videoTitle.textContent = 'NVideoplayer.mp4';
    });

  // --- PLAY / PAUSE LOGIC ---
  function togglePlay() {
    if (video.paused) {
      video.play().catch(err => console.log("Auto-play blocked or error playing:", err));
    } else {
      video.pause();
    }
    showControls();
  }

  // Event Listeners for Play / Pause
  [playBtn, centerPlayBtn].forEach(el => el.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePlay();
  }));

  // Clicking on video itself toggles play
  video.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePlay();
  });

  video.addEventListener('play', () => {
    playPath.setAttribute('d', 'M6 19h4V5H6v14zm8-14v14h4V5h-4z'); // Pause symbol
    centerPlayIcon.innerHTML = '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"></path>';
    centerPlayBtn.classList.add('playing');
    setTimeout(() => {
      if (!video.paused) {
        centerPlayBtn.style.opacity = '0';
        centerPlayBtn.style.pointerEvents = 'none';
      }
    }, 500);
  });

  video.addEventListener('pause', () => {
    playPath.setAttribute('d', 'M8 5v14l11-7z'); // Play symbol
    centerPlayIcon.innerHTML = '<path d="M8 5v14l11-7z"></path>';
    centerPlayBtn.classList.remove('playing');
    centerPlayBtn.style.opacity = '1';
    centerPlayBtn.style.pointerEvents = 'auto';
  });

  // --- LOADING / SPINNER STATES ---
  video.addEventListener('waiting', () => {
    loadingSpinner.style.display = 'block';
  });

  video.addEventListener('playing', () => {
    loadingSpinner.style.display = 'none';
  });

  video.addEventListener('canplay', () => {
    loadingSpinner.style.display = 'none';
  });

  // --- TIME DISPLAY & PROGRESS BAR ---
  function formatTime(seconds) {
    if (isNaN(seconds)) return '00:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  video.addEventListener('loadedmetadata', () => {
    durationTimeDisplay.textContent = formatTime(video.duration);
  });

  if (video.readyState >= 1) {
    durationTimeDisplay.textContent = formatTime(video.duration);
  }

  video.addEventListener('timeupdate', () => {
    const percent = (video.currentTime / video.duration) * 100;
    progressBar.style.width = `${percent}%`;
    currentTimeDisplay.textContent = formatTime(video.currentTime);
  });

  progressContainer.addEventListener('click', (e) => {
    e.stopPropagation();
    const rect = progressContainer.getBoundingClientRect();
    const pos = (e.clientX - rect.left) / rect.width;
    video.currentTime = pos * video.duration;
  });

  let isDraggingProgress = false;
  progressContainer.addEventListener('mousedown', () => isDraggingProgress = true);
  window.addEventListener('mouseup', () => isDraggingProgress = false);
  
  progressContainer.addEventListener('mousemove', (e) => {
    if (!isDraggingProgress) return;
    const rect = progressContainer.getBoundingClientRect();
    const pos = (e.clientX - rect.left) / rect.width;
    video.currentTime = Math.max(0, Math.min(pos * video.duration, video.duration));
  });

  progressContainer.addEventListener('touchmove', (e) => {
    e.stopPropagation();
    const touch = e.touches[0];
    const rect = progressContainer.getBoundingClientRect();
    const pos = (touch.clientX - rect.left) / rect.width;
    video.currentTime = Math.max(0, Math.min(pos * video.duration, video.duration));
  });

  // --- MUTE / VOLUME ---
  muteBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    video.muted = !video.muted;
    
    if (video.muted) {
      muteIcon.innerHTML = `
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
        <line x1="23" y1="9" x2="17" y2="15"></line>
        <line x1="17" y1="9" x2="23" y2="15"></line>
      `;
    } else {
      muteIcon.innerHTML = `
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
        <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path>
      `;
    }
  });

  // --- FULLSCREEN CONTROLS ---
  fullscreenBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!document.fullscreenElement) {
      playerContainer.requestFullscreen().catch(err => {
        if (video.webkitEnterFullscreen) {
          video.webkitEnterFullscreen();
        } else {
          console.error('Fullscreen error:', err);
        }
      });
    } else {
      document.exitFullscreen();
    }
  });
  // --- MAXIMIZE / MINIMIZE (THEATER MODE) ---
  sizeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    videoCard.classList.toggle('maximized');
    
    if (videoCard.classList.contains('maximized')) {
      // Show Minimize Icon
      sizeIcon.innerHTML = `<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/>`;
    } else {
      // Show Maximize Icon
      sizeIcon.innerHTML = `<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>`;
    }
  });
  // --- OVERLAY AUTO-HIDE HANDLER ---
  function showControls() {
    playerContainer.classList.add('active-touch');
    if (!video.paused) {
      centerPlayBtn.style.opacity = '0';
      centerPlayBtn.style.pointerEvents = 'none';
    } else {
      centerPlayBtn.style.opacity = '1';
      centerPlayBtn.style.pointerEvents = 'auto';
    }
    
    clearTimeout(controlsTimeout);
    if (!video.paused) {
      controlsTimeout = setTimeout(() => {
        playerContainer.classList.remove('active-touch');
      }, 3000);
    }
  }

  playerContainer.addEventListener('mousemove', showControls);
  playerContainer.addEventListener('touchstart', (e) => {
    if (!playerContainer.classList.contains('active-touch')) {
      e.preventDefault();
      showControls();
    } else {
      showControls();
    }
  });

  showControls();
});
