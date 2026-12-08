/* ═══════════════════════════════════════════════════════════════════
   Revive 26 — on-device face search helpers
   ------------------------------------------------------------------
   Loads the face model only when somebody actually uses the photo
   finder, detects faces, and keeps a small local descriptor cache in
   IndexedDB. Selfies never leave the browser; only numeric face
   descriptors are ever stored (see gallery.html / media.html).
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const VERSION = '1.7.15';
  const CDN_BASES = [
    'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@' + VERSION,
    'https://unpkg.com/@vladmandic/face-api@' + VERSION,
  ];
  const MODEL_VERSION = 'revive-face-tiny-1';
  const DB_NAME = 'revive26-face';
  const STORE = 'descriptors';
  const DESCRIPTOR_LENGTH = 128;

  let scriptPromise = null;
  let modelPromise = null;
  let dbPromise = null;
  const progressListeners = new Set();
  let progressRatio = 0;

  function notifyProgress(ratio, label) {
    if (!progressListeners.size) return;
    const value = Math.max(progressRatio, Number(ratio) || 0);
    progressRatio = value;
    const info = { ratio: value, label: label };
    progressListeners.forEach(listener => {
      try { listener(info); } catch (error) { /* ignore a bad listener */ }
    });
  }

  // ── Model loading ────────────────────────────────────────────────
  function injectScript(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        if (window.faceapi) resolve(window.faceapi);
        else reject(new Error('The face engine did not start.'));
      };
      script.onerror = () => {
        try { script.remove(); } catch (error) { /* ignore */ }
        reject(new Error('Could not load the face engine.'));
      };
      document.head.appendChild(script);
    });
  }

  function loadScript() {
    if (window.faceapi) return Promise.resolve(window.faceapi);
    if (scriptPromise) return scriptPromise;
    scriptPromise = (async () => {
      let lastError = null;
      for (let i = 0; i < CDN_BASES.length; i++) {
        try {
          return await injectScript(CDN_BASES[i] + '/dist/face-api.js');
        } catch (error) {
          lastError = error;
        }
      }
      throw lastError || new Error('Could not download the face engine. Check your connection and try again.');
    })().catch(error => {
      scriptPromise = null;
      throw error;
    });
    return scriptPromise;
  }

  async function loadNets(api, base, report) {
    report(0.16, 'Downloading the face detector…');
    await api.nets.tinyFaceDetector.loadFromUri(base + '/model');

    report(0.4, 'Downloading face landmarks…');
    await api.nets.faceLandmark68Net.loadFromUri(base + '/model');

    report(0.62, 'Downloading the matching model · about 6 MB…');
    await api.nets.faceRecognitionNet.loadFromUri(base + '/model');
  }

  function load(onProgress) {
    if (typeof onProgress === 'function') {
      progressListeners.add(onProgress);
      if (modelPromise) {
        modelPromise.then(
          () => progressListeners.delete(onProgress),
          () => progressListeners.delete(onProgress)
        );
      }
    }
    if (modelPromise) return modelPromise;
    modelPromise = (async () => {
      notifyProgress(0.02, 'Preparing face search…');
      const api = await loadScript();

      notifyProgress(0.08, 'Starting the face engine…');
      if (api.tf && typeof api.tf.ready === 'function') await api.tf.ready();

      let lastError = null;
      for (let i = 0; i < CDN_BASES.length; i++) {
        try {
          await loadNets(api, CDN_BASES[i], notifyProgress);
          notifyProgress(1, 'Ready');
          return api;
        } catch (error) {
          lastError = error;
        }
      }
      throw lastError || new Error('Could not download the face models. Check your connection and try again.');
    })();
    modelPromise.then(
      () => {
        progressListeners.clear();
        progressRatio = 0;
      },
      () => {
        modelPromise = null;
        progressListeners.clear();
        progressRatio = 0;
      }
    );
    return modelPromise;
  }

  // ── Image + face helpers ─────────────────────────────────────────
  function loadImage(url, timeout) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        img.onload = img.onerror = null;
        img.src = '';
        reject(new Error('The photo took too long to load.'));
      }, timeout || 25000);

      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(img);
      };
      img.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(new Error('That photo could not be opened.'));
      };
      img.src = url;
    });
  }

  function detectorOptions(options) {
    const api = window.faceapi;
    if (!api) throw new Error('Face search is not ready.');
    const settings = Object.assign({ inputSize: 512, scoreThreshold: 0.35 }, options || {});
    return new api.TinyFaceDetectorOptions(settings);
  }

  async function detect(source, options) {
    const api = window.faceapi;
    if (!api) throw new Error('Face search is not ready.');
    const detections = await api
      .detectAllFaces(source, detectorOptions(options))
      .withFaceLandmarks()
      .withFaceDescriptors();

    return detections
      .map(detection => ({
        descriptor: Array.from(detection.descriptor),
        score: Number(detection.detection.score) || 0,
        box: {
          x: detection.detection.box.x,
          y: detection.detection.box.y,
          width: detection.detection.box.width,
          height: detection.detection.box.height,
        },
      }))
      .filter(face => face.descriptor.length === DESCRIPTOR_LENGTH);
  }

  async function fromUrl(url, options) {
    const img = await loadImage(url);
    try {
      return await detect(img, options);
    } finally {
      img.onload = img.onerror = null;
      img.src = '';
    }
  }

  function largestFace(faces) {
    if (!faces || !faces.length) return null;
    return faces.slice().sort((a, b) => {
      const areaA = (a.box && a.box.width ? a.box.width * a.box.height : 0);
      const areaB = (b.box && b.box.width ? b.box.width * b.box.height : 0);
      return areaB - areaA;
    })[0];
  }

  // ── Matching ─────────────────────────────────────────────────────
  function distance(a, b) {
    if (!a || !b || a.length !== b.length) return Infinity;
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      const diff = a[i] - b[i];
      sum += diff * diff;
    }
    return Math.sqrt(sum);
  }

  function bestDistance(query, faces) {
    if (!query || !Array.isArray(faces)) return Infinity;
    let best = Infinity;
    for (let i = 0; i < faces.length; i++) {
      const face = faces[i];
      const descriptor = face && (face.d || face.descriptor);
      const value = distance(query, descriptor);
      if (value < best) best = value;
    }
    return best;
  }

  // ── Local descriptor cache (IndexedDB) ───────────────────────────
  function openDb() {
    if (!('indexedDB' in window)) return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(resolve => {
      let request;
      try {
        request = indexedDB.open(DB_NAME, 1);
      } catch (error) {
        resolve(null);
        return;
      }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'key' });
          store.createIndex('model', 'model', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    });
    return dbPromise;
  }

  function cacheKey(fileId) {
    return MODEL_VERSION + ':' + fileId;
  }

  async function cacheAll() {
    const db = await openDb();
    if (!db) return [];
    return new Promise(resolve => {
      try {
        const tx = db.transaction(STORE, 'readonly');
        const index = tx.objectStore(STORE).index('model');
        const request = index.getAll(MODEL_VERSION);
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => resolve([]);
      } catch (error) {
        resolve([]);
      }
    });
  }

  async function cachePutMany(records) {
    if (!records || !records.length) return;
    const db = await openDb();
    if (!db) return;
    await new Promise(resolve => {
      try {
        const tx = db.transaction(STORE, 'readwrite');
        const store = tx.objectStore(STORE);
        records.forEach(record => {
          try { store.put(record); } catch (error) { /* ignore one bad record */ }
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch (error) {
        resolve();
      }
    });
  }

  async function cacheClear() {
    const db = await openDb();
    if (!db) return;
    await new Promise(resolve => {
      try {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch (error) {
        resolve();
      }
    });
  }

  window.ReviveFace = {
    MODEL_VERSION: MODEL_VERSION,
    DESCRIPTOR_LENGTH: DESCRIPTOR_LENGTH,
    load: load,
    detect: detect,
    fromUrl: fromUrl,
    loadImage: loadImage,
    largestFace: largestFace,
    distance: distance,
    bestDistance: bestDistance,
    cacheKey: cacheKey,
    cacheAll: cacheAll,
    cachePutMany: cachePutMany,
    cacheClear: cacheClear,
  };
})();
