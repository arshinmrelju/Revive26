/* ═══════════════════════════════════════════════════════════════════
   Revive 26 — compact face-index file format
   ------------------------------------------------------------------
   The media desk writes one binary index into Google Drive. The public
   gallery downloads that file only when someone uses the selfie finder,
   so participants never read thousands of Firestore documents.

   Layout (little-endian):
     magic       4 bytes  "RVF1"
     version     uint16
     model len   uint16
     model       UTF-8
     scale       float32  (descriptor = int16 * scale)
     entries     uint32
     per entry:
       id len    uint16
       id        UTF-8
       faces     uint16
       per face: 128 × int16
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const MAGIC = 'RVF1';
  const VERSION = 1;
  const DESCRIPTOR_LENGTH = 128;
  const FILE_NAME = 'revive26-face-index.bin';
  const VERSION_FILE_NAME = 'revive26-gallery-version.txt';
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  function descriptorOf(face) {
    if (!face) return null;
    if (Array.isArray(face) || ArrayBuffer.isView(face)) return face;
    if (Array.isArray(face.d) || ArrayBuffer.isView(face.d)) return face.d;
    if (Array.isArray(face.descriptor)) return face.descriptor;
    return null;
  }

  function validDescriptor(face) {
    const d = descriptorOf(face);
    return d && d.length === DESCRIPTOR_LENGTH ? d : null;
  }

  function build(entries, model) {
    const list = entries instanceof Map ? Array.from(entries.entries()) : Array.from(entries || []);
    list.sort((a, b) => String(a[0]).localeCompare(String(b[0])));

    const modelText = String(model || 'revive-face-tiny-1');
    const modelBytes = encoder.encode(modelText);

    let maxAbs = 0;
    let totalFaces = 0;
    const prepared = list.map(entry => {
      const id = String(entry[0] || '');
      const faces = Array.isArray(entry[1]) ? entry[1] : [];
      const descriptors = [];
      faces.forEach(face => {
        const d = validDescriptor(face);
        if (!d) return;
        for (let i = 0; i < DESCRIPTOR_LENGTH; i++) {
          const value = Number(d[i]);
          if (Number.isFinite(value)) {
            const abs = Math.abs(value);
            if (abs > maxAbs) maxAbs = abs;
          }
        }
        descriptors.push(d);
      });
      totalFaces += descriptors.length;
      return { id, idBytes: encoder.encode(id), descriptors };
    });

    const scale = maxAbs > 0 ? maxAbs / 32767 : 1 / 32767;
    let size = 4 + 2 + 2 + modelBytes.length + 4 + 4;
    prepared.forEach(item => {
      size += 2 + item.idBytes.length + 2 + item.descriptors.length * DESCRIPTOR_LENGTH * 2;
    });

    const buffer = new ArrayBuffer(size);
    const view = new DataView(buffer);
    let offset = 0;

    for (let i = 0; i < 4; i++) view.setUint8(offset++, MAGIC.charCodeAt(i));
    view.setUint16(offset, VERSION, true); offset += 2;
    view.setUint16(offset, modelBytes.length, true); offset += 2;
    new Uint8Array(buffer, offset, modelBytes.length).set(modelBytes); offset += modelBytes.length;
    view.setFloat32(offset, scale, true); offset += 4;
    view.setUint32(offset, prepared.length, true); offset += 4;

    prepared.forEach(item => {
      view.setUint16(offset, item.idBytes.length, true); offset += 2;
      new Uint8Array(buffer, offset, item.idBytes.length).set(item.idBytes); offset += item.idBytes.length;
      view.setUint16(offset, item.descriptors.length, true); offset += 2;
      item.descriptors.forEach(descriptor => {
        for (let i = 0; i < DESCRIPTOR_LENGTH; i++) {
          const value = Number(descriptor[i]);
          const quantized = Math.max(-32768, Math.min(32767, Math.round((Number.isFinite(value) ? value : 0) / scale)));
          view.setInt16(offset, quantized, true); offset += 2;
        }
      });
    });

    return buffer;
  }

  function parse(buffer) {
    if (!buffer || !buffer.byteLength) throw new Error('The photo index is empty.');
    const view = new DataView(buffer);
    let offset = 0;

    function need(bytes) {
      if (offset + bytes > buffer.byteLength) throw new Error('The photo index is incomplete.');
    }

    need(4);
    let magic = '';
    for (let i = 0; i < 4; i++) magic += String.fromCharCode(view.getUint8(offset++));
    if (magic !== MAGIC) throw new Error('The photo index format is not recognised.');

    need(2);
    const version = view.getUint16(offset, true); offset += 2;
    if (version !== VERSION) throw new Error('The photo index version is not supported.');

    need(2);
    const modelLength = view.getUint16(offset, true); offset += 2;
    need(modelLength);
    const model = decoder.decode(new Uint8Array(buffer, offset, modelLength)); offset += modelLength;

    need(4);
    const scale = view.getFloat32(offset, true); offset += 4;
    if (!Number.isFinite(scale) || scale <= 0) throw new Error('The photo index scale is invalid.');

    need(4);
    const count = view.getUint32(offset, true); offset += 4;
    const entries = new Map();

    for (let e = 0; e < count; e++) {
      need(2);
      const idLength = view.getUint16(offset, true); offset += 2;
      need(idLength);
      const id = decoder.decode(new Uint8Array(buffer, offset, idLength)); offset += idLength;

      need(2);
      const faceCount = view.getUint16(offset, true); offset += 2;
      const faces = [];
      for (let f = 0; f < faceCount; f++) {
        need(DESCRIPTOR_LENGTH * 2);
        const descriptor = new Float32Array(DESCRIPTOR_LENGTH);
        for (let i = 0; i < DESCRIPTOR_LENGTH; i++) {
          descriptor[i] = view.getInt16(offset, true) * scale;
          offset += 2;
        }
        faces.push(descriptor);
      }
      if (id) entries.set(id, faces);
    }

    return { model, scale, entries };
  }

  window.ReviveFaceIndex = {
    FILE_NAME,
    VERSION_FILE_NAME,
    VERSION,
    build,
    parse,
  };
})();
