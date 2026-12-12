const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const os = require('os');
const QRCode = require('qrcode');

// Muat variabel dari file .env jika ada (fitur bawaan Node.js v20.12+)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

app.set('trust proxy', true);

// Setup directories
const uploadsFolderName = process.env.UPLOADS_DIR || 'uploads';
const uploadsDir = path.isAbsolute(uploadsFolderName)
  ? uploadsFolderName
  : path.join(__dirname, uploadsFolderName);
const publicDir = path.join(__dirname, 'public');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });

// Multer storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'video-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  fileFilter: (req, file, cb) => {
    const filetypes = /mp4|mov|avi|mkv|webm/;
    const mimetype = filetypes.test(file.mimetype);
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    if (mimetype && extname) {
      return cb(null, true);
    }
    cb(new Error('Format file tidak didukung! Hanya file video (mp4, mov, avi, webm, mkv) yang diperbolehkan.'));
  }
});

app.use(express.json());
app.use(express.static(publicDir));

// Path to JSON file to persist the active video state
const activeVideoFileName = process.env.ACTIVE_VIDEO_FILE || 'active-video.json';
const videoFilePath = path.isAbsolute(activeVideoFileName)
  ? activeVideoFileName
  : path.join(__dirname, activeVideoFileName);

// Helper to load active video metadata from disk
function loadActiveVideo() {
  if (fs.existsSync(videoFilePath)) {
    try {
      const data = fs.readFileSync(videoFilePath, 'utf8');
      return JSON.parse(data);
    } catch (err) {
      console.error('Gagal membaca active-video.json:', err);
    }
  }
  return {
    videoPath: null,
    originalName: null,
    uploadedAt: null,
  };
}

// Helper to save active video metadata to disk
function saveActiveVideo(videoData) {
  try {
    fs.writeFileSync(videoFilePath, JSON.stringify(videoData, null, 2), 'utf8');
  } catch (err) {
    console.error('Gagal menulis active-video.json:', err);
  }
}

let activeVideo = loadActiveVideo();

// Keep activeVideo in sync if files in uploads/ were manually deleted or replaced
function syncActiveVideo() {
  if (activeVideo.videoPath) {
    const currentPath = path.join(uploadsDir, activeVideo.videoPath);
    if (fs.existsSync(currentPath)) {
      return activeVideo;
    }
  }

  try {
    const files = fs.readdirSync(uploadsDir)
      .filter((name) => /\.(mp4|mov|avi|mkv|webm)$/i.test(name))
      .map((name) => {
        const fullPath = path.join(uploadsDir, name);
        const stat = fs.statSync(fullPath);
        return { name, mtimeMs: stat.mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    if (files.length > 0) {
      activeVideo = {
        videoPath: files[0].name,
        originalName: activeVideo.originalName || files[0].name,
        uploadedAt: new Date(files[0].mtimeMs).toISOString(),
      };
    } else {
      activeVideo = {
        videoPath: null,
        originalName: null,
        uploadedAt: null,
      };
    }
    saveActiveVideo(activeVideo);
  } catch (err) {
    console.error('Gagal menyinkronkan folder uploads:', err);
  }

  return activeVideo;
}

syncActiveVideo();

// Get local IP address
function getLocalIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

const LOCAL_IP = getLocalIp();

function getBaseUrl(req) {
  const host = req.get('host');
  if (host) {
    return `${req.protocol}://${host}`;
  }
  return `http://${LOCAL_IP}:${PORT}`;
}

function getVideoMimeType(filename) {
  const ext = path.extname(filename || '').toLowerCase();
  const mimeTypes = {
    '.mp4': 'video/mp4',
    '.mov': 'video/quicktime',
    '.webm': 'video/webm',
    '.mkv': 'video/x-matroska',
    '.avi': 'video/x-msvideo',
  };
  return mimeTypes[ext] || 'video/mp4';
}

// API: Get current active video status
app.get('/api/status', async (req, res) => {
  syncActiveVideo();
  const watchUrl = `${getBaseUrl(req)}/`;
  let qrCodeDataUrl = null;

  if (activeVideo.videoPath) {
    try {
      qrCodeDataUrl = await QRCode.toDataURL(watchUrl);
    } catch (err) {
      console.error('Gagal membuat QR Code:', err);
    }
  }

  res.json({
    hasActiveVideo: !!activeVideo.videoPath,
    originalName: activeVideo.originalName,
    uploadedAt: activeVideo.uploadedAt,
    watchUrl,
    qrCodeDataUrl,
    localIp: LOCAL_IP,
    port: PORT,
  });
});

// API: Upload video
app.post('/api/upload', upload.single('video'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Harap pilih file video.' });
    }

    // Clean up previous video if it exists
    if (activeVideo.videoPath) {
      const prevPath = path.join(uploadsDir, activeVideo.videoPath);
      if (fs.existsSync(prevPath)) {
        try {
          fs.unlinkSync(prevPath);
        } catch (err) {
          console.error('Gagal menghapus video lama:', err);
        }
      }
    }

    activeVideo = {
      videoPath: req.file.filename,
      originalName: req.file.originalname,
      uploadedAt: new Date().toISOString(),
    };
    saveActiveVideo(activeVideo);

    const watchUrl = `${getBaseUrl(req)}/`;
    const qrCodeDataUrl = await QRCode.toDataURL(watchUrl);

    res.json({
      success: true,
      watchUrl,
      qrCodeDataUrl,
      originalName: req.file.originalname,
      uploadedAt: activeVideo.uploadedAt,
    });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Terjadi kesalahan saat memproses video.' });
  }
});

// API: Delete active video
app.post('/api/revoke', (req, res) => {
  if (activeVideo.videoPath) {
    const fileToDelete = path.join(uploadsDir, activeVideo.videoPath);
    if (fs.existsSync(fileToDelete)) {
      try {
        fs.unlinkSync(fileToDelete);
      } catch (err) {
        console.error('Gagal menghapus video:', err);
      }
    }
  }

  activeVideo = {
    videoPath: null,
    originalName: null,
    uploadedAt: null,
  };
  saveActiveVideo(activeVideo);

  res.json({ success: true, message: 'Video berhasil dihapus.' });
});

// Route: Public Viewer Pages
app.get(['/', '/watch'], (req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

// Route: Public Video Streaming with Range support for iOS/Safari Compatibility
app.get('/api/video-stream', (req, res) => {
  syncActiveVideo();
  if (!activeVideo.videoPath) {
    return res.status(404).send('Video tidak ditemukan.');
  }

  const streamFilePath = path.join(uploadsDir, activeVideo.videoPath);
  if (!fs.existsSync(streamFilePath)) {
    return res.status(404).send('File video tidak ditemukan di server.');
  }

  const stat = fs.statSync(streamFilePath);
  const fileSize = stat.size;
  const contentType = getVideoMimeType(activeVideo.videoPath);
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? Math.min(parseInt(parts[1], 10), fileSize - 1) : fileSize - 1;

    if (isNaN(start) || isNaN(end) || start >= fileSize || start > end) {
      res.status(416).send('Requested range not satisfiable\n' + start + ' >= ' + fileSize);
      return;
    }

    const chunksize = (end - start) + 1;
    const file = fs.createReadStream(streamFilePath, { start, end });
    const head = {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunksize,
      'Content-Type': contentType,
    };

    res.writeHead(206, head);
    file.pipe(res);
  } else {
    const head = {
      'Content-Length': fileSize,
      'Content-Type': contentType,
    };
    res.writeHead(200, head);
    fs.createReadStream(streamFilePath).pipe(res);
  }
});

// Admin page
app.get('/NVideoplayer', (req, res) => {
  res.sendFile(path.join(publicDir, 'admin.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`\n======================================================`);
  console.log(`🚀 SERVER NVIDEOPLAYER BERHASIL DIJALANKAN`);
  console.log(`------------------------------------------------------`);
  console.log(`🖥️  Akses PC (Admin)  : http://localhost:${PORT}/NVideoplayer`);
  console.log(`🌐 Akses Web (Lokal) : http://${LOCAL_IP}:${PORT}/`);
  console.log(`======================================================\n`);
});
