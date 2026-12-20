#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const WIDTH = 512;
const HEIGHT = 384;
const SS = 2; // 2x supersampling
const RW = WIDTH * SS;
const RH = HEIGHT * SS;

// Subtle light-gray studio gradient: #f6f8fa -> #e9eef5
const BG_TOP = [0xf6, 0xf8, 0xfa];
const BG_BOTTOM = [0xe9, 0xee, 0xf5];

// Metallic CAD palettes keyed by catalog.json defaultMaterial
const MATERIAL_PALETTES = {
  steel_4140: {
    base: [0.22, 0.25, 0.30],       // dark alloy / black-oxide steel
    ambient: [0.18, 0.21, 0.26],
    specColor: [0.85, 0.90, 0.97],
    specStrength: 0.65,
    shininess: 48,
    fresnel: 0.24,
  },
  stainless_304: {
    base: [0.46, 0.50, 0.56],       // bright satin stainless (high contrast vs light studio bg)
    ambient: [0.26, 0.29, 0.34],
    specColor: [0.98, 0.99, 1.0],
    specStrength: 0.72,
    shininess: 68,
    fresnel: 0.22,
  },
  aluminium_6061: {
    base: [0.52, 0.56, 0.62],       // light anodized aluminum with crisp slot contrast
    ambient: [0.28, 0.31, 0.36],
    specColor: [0.94, 0.97, 1.0],
    specStrength: 0.45,
    shininess: 36,
    fresnel: 0.18,
  },
};

function getPalette(material) {
  return MATERIAL_PALETTES[material] || MATERIAL_PALETTES.steel_4140;
}

// --- STL Parser (Binary + ASCII) ---

function isAsciiStl(buf) {
  if (buf.length < 15) return true;
  if (buf.subarray(0, 5).toString("utf8").toLowerCase() !== "solid") return false;
  // Binary STLs can also start with "solid" in the 80-byte header; check size and "facet" keyword.
  if (buf.length >= 84) {
    const triCount = buf.readUInt32LE(80);
    if (84 + triCount * 50 === buf.length) return false;
  }
  const sample = buf.subarray(0, Math.min(buf.length, 4096)).toString("utf8");
  return /\bfacet\s+normal\b/i.test(sample);
}

function parseBinaryStl(buf) {
  if (buf.length < 84) {
    throw new Error("Binary STL too short");
  }
  const triCount = buf.readUInt32LE(80);
  const expected = 84 + triCount * 50;
  if (buf.length < expected) {
    throw new Error(`Binary STL truncated: expected ${expected} bytes, got ${buf.length}`);
  }
  const positions = new Float32Array(triCount * 9);
  const faceNormals = new Float32Array(triCount * 3);
  const faceAreas = new Float32Array(triCount);

  for (let i = 0; i < triCount; i++) {
    const off = 84 + i * 50;
    const fnx = buf.readFloatLE(off);
    const fny = buf.readFloatLE(off + 4);
    const fnz = buf.readFloatLE(off + 8);

    const p0 = off + 12;
    const ax = buf.readFloatLE(p0),     ay = buf.readFloatLE(p0 + 4),  az = buf.readFloatLE(p0 + 8);
    const bx = buf.readFloatLE(p0 + 12), by = buf.readFloatLE(p0 + 16), bz = buf.readFloatLE(p0 + 20);
    const cx = buf.readFloatLE(p0 + 24), cy = buf.readFloatLE(p0 + 28), cz = buf.readFloatLE(p0 + 32);

    const pi = i * 9;
    positions[pi] = ax; positions[pi + 1] = ay; positions[pi + 2] = az;
    positions[pi + 3] = bx; positions[pi + 4] = by; positions[pi + 5] = bz;
    positions[pi + 6] = cx; positions[pi + 7] = cy; positions[pi + 8] = cz;

    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz);
    const ni = i * 3;
    if (len > 1e-12) {
      faceNormals[ni] = nx / len;
      faceNormals[ni + 1] = ny / len;
      faceNormals[ni + 2] = nz / len;
      faceAreas[i] = 0.5 * len;
    } else {
      const flen = Math.hypot(fnx, fny, fnz) || 1;
      faceNormals[ni] = fnx / flen;
      faceNormals[ni + 1] = fny / flen;
      faceNormals[ni + 2] = fnz / flen;
      faceAreas[i] = 0;
    }
  }
  return { triCount, positions, faceNormals, faceAreas };
}

function parseAsciiStl(buf) {
  const text = buf.toString("utf8");
  const posList = [];
  const normList = [];
  const areaList = [];
  const lines = text.split(/\r?\n/);

  let curNormal = [0, 0, 1];
  let verts = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("facet normal")) {
      const parts = line.split(/\s+/);
      curNormal = [parseFloat(parts[2]) || 0, parseFloat(parts[3]) || 0, parseFloat(parts[4]) || 0];
      verts = [];
    } else if (line.startsWith("vertex")) {
      const parts = line.split(/\s+/);
      verts.push(parseFloat(parts[1]) || 0, parseFloat(parts[2]) || 0, parseFloat(parts[3]) || 0);
      if (verts.length === 9) {
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = verts;
        posList.push(ax, ay, az, bx, by, bz, cx, cy, cz);
        const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
        const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
        const nx = e1y * e2z - e1z * e2y;
        const ny = e1z * e2x - e1x * e2z;
        const nz = e1x * e2y - e1y * e2x;
        const len = Math.hypot(nx, ny, nz);
        if (len > 1e-12) {
          normList.push(nx / len, ny / len, nz / len);
          areaList.push(0.5 * len);
        } else {
          const flen = Math.hypot(curNormal[0], curNormal[1], curNormal[2]) || 1;
          normList.push(curNormal[0] / flen, curNormal[1] / flen, curNormal[2] / flen);
          areaList.push(0);
        }
        verts = [];
      }
    }
  }

  return {
    triCount: areaList.length,
    positions: new Float32Array(posList),
    faceNormals: new Float32Array(normList),
    faceAreas: new Float32Array(areaList),
  };
}

function parseStl(filePath) {
  const buf = fs.readFileSync(filePath);
  return isAsciiStl(buf) ? parseAsciiStl(buf) : parseBinaryStl(buf);
}

// --- Smooth Crease-Aware Vertex Normals ---

function computeVertexNormals(mesh, creaseDeg = 34) {
  const { triCount, positions, faceNormals, faceAreas } = mesh;
  const cosCrease = Math.cos((creaseDeg * Math.PI) / 180);
  const vertexNormals = new Float32Array(triCount * 9);

  // Quantize to ~1e-3 mm so welded B-rep vertices match reliably
  const buckets = new Map();
  for (let t = 0; t < triCount; t++) {
    for (let c = 0; c < 3; c++) {
      const idx = t * 9 + c * 3;
      const qx = Math.round(positions[idx] * 1000);
      const qy = Math.round(positions[idx + 1] * 1000);
      const qz = Math.round(positions[idx + 2] * 1000);
      const key = `${qx},${qy},${qz}`;
      let arr = buckets.get(key);
      if (!arr) {
        arr = [];
        buckets.set(key, arr);
      }
      arr.push(t * 3 + c);
    }
  }

  for (const corners of buckets.values()) {
    const k = corners.length;
    if (k === 1) {
      const corner = corners[0];
      const t = (corner / 3) | 0;
      const ni = t * 3;
      const vi = corner * 3;
      vertexNormals[vi] = faceNormals[ni];
      vertexNormals[vi + 1] = faceNormals[ni + 1];
      vertexNormals[vi + 2] = faceNormals[ni + 2];
      continue;
    }

    for (let a = 0; a < k; a++) {
      const ca = corners[a];
      const ta = (ca / 3) | 0;
      const na = ta * 3;
      const nax = faceNormals[na], nay = faceNormals[na + 1], naz = faceNormals[na + 2];

      let sx = 0, sy = 0, sz = 0;
      for (let b = 0; b < k; b++) {
        const tb = (corners[b] / 3) | 0;
        const nb = tb * 3;
        const nbx = faceNormals[nb], nby = faceNormals[nb + 1], nbz = faceNormals[nb + 2];
        const dot = nax * nbx + nay * nby + naz * nbz;
        if (dot >= cosCrease) {
          const w = faceAreas[tb] > 0 ? faceAreas[tb] : 1e-6;
          sx += nbx * w;
          sy += nby * w;
          sz += nbz * w;
        }
      }

      const len = Math.hypot(sx, sy, sz);
      const vi = ca * 3;
      if (len > 1e-12) {
        vertexNormals[vi] = sx / len;
        vertexNormals[vi + 1] = sy / len;
        vertexNormals[vi + 2] = sz / len;
      } else {
        vertexNormals[vi] = nax;
        vertexNormals[vi + 1] = nay;
        vertexNormals[vi + 2] = naz;
      }
    }
  }

  return vertexNormals;
}

// --- Vector & Camera Helpers ---

function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function computeBounds(positions) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  return {
    minX, minY, minZ, maxX, maxY, maxZ,
    cx: 0.5 * (minX + maxX),
    cy: 0.5 * (minY + maxY),
    cz: 0.5 * (minZ + maxZ),
    dx: maxX - minX,
    dy: maxY - minY,
    dz: maxZ - minZ,
  };
}

// Rotate very slender Z-axis parts (like 500mm T-slot extrusions) so their length
// lies diagonally across the 4:3 frame while keeping their top T-slot face visible.
function maybeOrientMesh(mesh, bounds) {
  const xySpan = Math.max(bounds.dx, bounds.dy, 1e-6);
  const aspectZ = bounds.dz / xySpan;
  if (aspectZ <= 6.0) {
    return { positions: mesh.positions, bounds, rotated: false };
  }
  // Map (x, y, z) -> (z, x, y) so extrusion axis runs along +X, cross-section in YZ
  const p = mesh.positions;
  const out = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 3) {
    out[i] = p[i + 2];
    out[i + 1] = p[i];
    out[i + 2] = p[i + 1];
  }
  return { positions: out, bounds: computeBounds(out), rotated: true };
}

function buildCamera(positions, bounds, isSlender) {
  // Standard Z-up isometric viewpoint; for slender extrusions viewed along +X,
  // use a three-quarter perspective so the front T-slot end-face is clearly visible.
  const dir = isSlender
    ? norm3([0.88, -0.44, 0.26])
    : norm3([0.72, -0.68, 0.58]);
  const worldUp = [0, 0, 1];
  const forward = [-dir[0], -dir[1], -dir[2]];
  const camRight = norm3(cross(forward, worldUp));
  const camUp = norm3(cross(camRight, forward));

  // Project vertices to camera space centered at bounding box center to compute tight framing
  const cx = bounds.cx, cy = bounds.cy, cz = bounds.cz;

  if (!isSlender) {
    // Orthographic CAD isometric with tight auto-fit
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (let i = 0; i < positions.length; i += 3) {
      const px = positions[i] - cx;
      const py = positions[i + 1] - cy;
      const pz = positions[i + 2] - cz;
      const u = px * camRight[0] + py * camRight[1] + pz * camRight[2];
      const v = px * camUp[0] + py * camUp[1] + pz * camUp[2];
      if (u < minU) minU = u; if (u > maxU) maxU = u;
      if (v < minV) minV = v; if (v > maxV) maxV = v;
    }
    const spanU = Math.max(maxU - minU, 1e-4);
    const spanV = Math.max(maxV - minV, 1e-4);
    const margin = 0.78;
    const scale = Math.min((RW * margin) / spanU, (RH * margin) / spanV);
    const midU = 0.5 * (minU + maxU);
    const midV = 0.5 * (minV + maxV);

    return {
      perspective: false,
      cx, cy, cz,
      camRight, camUp, forward, dir,
      scale, midU, midV,
    };
  }

  // Perspective for long extrusions so the front T-slot face reads clearly
  const diag = Math.hypot(bounds.dx, bounds.dy, bounds.dz);
  const fovRad = (34 * Math.PI) / 180;
  const f = 1 / Math.tan(fovRad * 0.5);
  const dist = diag * 0.92;

  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const px = positions[i] - cx;
    const py = positions[i + 1] - cy;
    const pz = positions[i + 2] - cz;
    const vx = px * camRight[0] + py * camRight[1] + pz * camRight[2];
    const vy = px * camUp[0] + py * camUp[1] + pz * camUp[2];
    const vz = dist + (px * forward[0] + py * forward[1] + pz * forward[2]);
    const pu = (vx * f) / vz;
    const pv = (vy * f) / vz;
    if (pu < minU) minU = pu; if (pu > maxU) maxU = pu;
    if (pv < minV) minV = pv; if (pv > maxV) maxV = pv;
  }
  const spanU = Math.max(maxU - minU, 1e-4);
  const spanV = Math.max(maxV - minV, 1e-4);
  const margin = 0.82;
  const scale = Math.min((RW * margin) / spanU, (RH * margin) / spanV);
  const midU = 0.5 * (minU + maxU);
  const midV = 0.5 * (minV + maxV);

  return {
    perspective: true,
    cx, cy, cz,
    camRight, camUp, forward, dir,
    dist, f, scale, midU, midV,
  };
}

// --- Software Rasterizer + 3-Point CAD Metallic Shading ---

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function linearToSrgbByte(c) {
  const v = clamp01(c);
  const s = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(s * 255)));
}

function renderMesh(mesh, material) {
  const rawBounds = computeBounds(mesh.positions);
  const { positions, bounds, rotated } = maybeOrientMesh(mesh, rawBounds);

  // If rotated for framing, also rotate faceNormals consistently before computing vertex normals
  let faceNormals = mesh.faceNormals;
  if (rotated) {
    const fn = new Float32Array(faceNormals.length);
    for (let i = 0; i < fn.length; i += 3) {
      fn[i] = faceNormals[i + 2];
      fn[i + 1] = faceNormals[i];
      fn[i + 2] = faceNormals[i + 1];
    }
    faceNormals = fn;
  }

  const orientedMesh = {
    triCount: mesh.triCount,
    positions,
    faceNormals,
    faceAreas: mesh.faceAreas,
  };
  const vertexNormals = computeVertexNormals(orientedMesh, 34);
  const cam = buildCamera(positions, bounds, rotated);
  const palette = getPalette(material);

  // Framebuffer (RGB) initialized with studio vertical gradient + subtle center lift
  const colorBuf = new Uint8Array(RW * RH * 3);
  const zBuf = new Float32Array(RW * RH);
  zBuf.fill(Infinity);

  for (let y = 0; y < RH; y++) {
    const ty = y / (RH - 1);
    const r0 = BG_TOP[0] + (BG_BOTTOM[0] - BG_TOP[0]) * ty;
    const g0 = BG_TOP[1] + (BG_BOTTOM[1] - BG_TOP[1]) * ty;
    const b0 = BG_TOP[2] + (BG_BOTTOM[2] - BG_TOP[2]) * ty;
    const dy = (y / RH - 0.48);
    for (let x = 0; x < RW; x++) {
      const dx = (x / RW - 0.5);
      const radial = Math.max(0, 1 - (dx * dx * 2.2 + dy * dy * 2.4));
      const lift = radial * 5;
      const idx = (y * RW + x) * 3;
      colorBuf[idx] = Math.min(255, Math.round(r0 + lift));
      colorBuf[idx + 1] = Math.min(255, Math.round(g0 + lift));
      colorBuf[idx + 2] = Math.min(255, Math.round(b0 + lift));
    }
  }

  // 3-point CAD studio lighting in camera space (right=+X, up=+Y, towardsViewer=+Z)
  const keyDir = norm3([0.55, 0.72, 0.65]);
  const fillDir = norm3([-0.75, 0.25, 0.45]);
  const rimDir = norm3([-0.25, -0.55, -0.60]);
  const viewDir = [0, 0, 1];
  const keyHalf = norm3([keyDir[0] + viewDir[0], keyDir[1] + viewDir[1], keyDir[2] + viewDir[2]]);
  const fillHalf = norm3([fillDir[0] + viewDir[0], fillDir[1] + viewDir[1], fillDir[2] + viewDir[2]]);

  const { cx, cy, cz, camRight, camUp, forward, scale, midU, midV } = cam;
  const halfW = RW * 0.5;
  const halfH = RH * 0.5;

  // Project all vertices to screen space + camera-space normals
  const triCount = orientedMesh.triCount;
  const sx = new Float32Array(triCount * 3);
  const sy = new Float32Array(triCount * 3);
  const sz = new Float32Array(triCount * 3);
  const invW = new Float32Array(triCount * 3);
  const cnx = new Float32Array(triCount * 3);
  const cny = new Float32Array(triCount * 3);
  const cnz = new Float32Array(triCount * 3);

  for (let i = 0; i < triCount * 3; i++) {
    const pi = i * 3;
    const px = positions[pi] - cx;
    const py = positions[pi + 1] - cy;
    const pz = positions[pi + 2] - cz;

    const vx = px * camRight[0] + py * camRight[1] + pz * camRight[2];
    const vy = px * camUp[0] + py * camUp[1] + pz * camUp[2];
    const vz = px * forward[0] + py * forward[1] + pz * forward[2];

    if (cam.perspective) {
      const zCam = cam.dist + vz;
      const wInv = 1 / zCam;
      const pu = vx * cam.f * wInv;
      const pv = vy * cam.f * wInv;
      sx[i] = halfW + (pu - midU) * scale;
      sy[i] = halfH - (pv - midV) * scale;
      sz[i] = zCam;
      invW[i] = wInv;
    } else {
      sx[i] = halfW + (vx - midU) * scale;
      sy[i] = halfH - (vy - midV) * scale;
      sz[i] = vz;
      invW[i] = 1;
    }

    const nx = vertexNormals[pi], ny = vertexNormals[pi + 1], nz = vertexNormals[pi + 2];
    cnx[i] = nx * camRight[0] + ny * camRight[1] + nz * camRight[2];
    cny[i] = nx * camUp[0] + ny * camUp[1] + nz * camUp[2];
    // Camera-space +Z points toward viewer (opposite of forward)
    cnz[i] = -(nx * forward[0] + ny * forward[1] + nz * forward[2]);
  }

  // Rasterize triangles
  const baseR = palette.base[0], baseG = palette.base[1], baseB = palette.base[2];
  const ambR = palette.ambient[0], ambG = palette.ambient[1], ambB = palette.ambient[2];
  const spR = palette.specColor[0], spG = palette.specColor[1], spB = palette.specColor[2];
  const spStr = palette.specStrength;
  const shininess = palette.shininess;
  const fresnelAmt = palette.fresnel;

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3, i1 = i0 + 1, i2 = i0 + 2;
    const x0 = sx[i0], y0 = sy[i0];
    const x1 = sx[i1], y1 = sy[i1];
    const x2 = sx[i2], y2 = sy[i2];

    // 2D signed screen area (Y is down, so front-facing CCW in cam space has negative 2D cross? Let's check!)
    // Using double-sided or backface culling? Notice signed area:
    const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
    if (Math.abs(area) < 1e-4) continue;

    // Bounding box clipped to viewport
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
    const maxX = Math.min(RW - 1, Math.ceil(Math.max(x0, x1, x2)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
    const maxY = Math.min(RH - 1, Math.ceil(Math.max(y0, y1, y2)));
    if (minX > maxX || minY > maxY) continue;

    const invArea = 1 / area;
    const z0 = sz[i0], z1 = sz[i1], z2 = sz[i2];
    const w0 = invW[i0], w1 = invW[i1], w2 = invW[i2];

    const nx0 = cnx[i0], ny0 = cny[i0], nz0 = cnz[i0];
    const nx1 = cnx[i1], ny1 = cny[i1], nz1 = cnz[i1];
    const nx2 = cnx[i2], ny2 = cny[i2], nz2 = cnz[i2];

    for (let py = minY; py <= maxY; py++) {
      const cyP = py + 0.5;
      for (let px = minX; px <= maxX; px++) {
        const cxP = px + 0.5;
        const b0 = ((x1 - cxP) * (y2 - cyP) - (y1 - cyP) * (x2 - cxP)) * invArea;
        if (b0 < -1e-4) continue;
        const b1 = ((x2 - cxP) * (y0 - cyP) - (y2 - cyP) * (x0 - cxP)) * invArea;
        if (b1 < -1e-4) continue;
        const b2 = 1 - b0 - b1;
        if (b2 < -1e-4) continue;

        let depth;
        let ix, iy, iz;
        if (cam.perspective) {
          const pw = b0 * w0 + b1 * w1 + b2 * w2;
          depth = 1 / pw;
          const k0 = (b0 * w0) * depth;
          const k1 = (b1 * w1) * depth;
          const k2 = (b2 * w2) * depth;
          ix = k0 * nx0 + k1 * nx1 + k2 * nx2;
          iy = k0 * ny0 + k1 * ny1 + k2 * ny2;
          iz = k0 * nz0 + k1 * nz1 + k2 * nz2;
        } else {
          depth = b0 * z0 + b1 * z1 + b2 * z2;
          ix = b0 * nx0 + b1 * nx1 + b2 * nx2;
          iy = b0 * ny0 + b1 * ny1 + b2 * ny2;
          iz = b0 * nz0 + b1 * nz1 + b2 * nz2;
        }

        const pIdx = py * RW + px;
        if (depth >= zBuf[pIdx]) continue;
        zBuf[pIdx] = depth;

        // Normalize interpolated normal; flip if back-face hit (for open shells if any)
        const nLen = Math.hypot(ix, iy, iz) || 1;
        let nx = ix / nLen, ny = iy / nLen, nz = iz / nLen;
        if (nz < 0) {
          nx = -nx; ny = -ny; nz = -nz;
        }

        // Hemisphere studio ambient (sky cool, ground slightly darker warm-neutral)
        const hemi = 0.5 + 0.5 * ny;
        const ambFactor = 0.55 + 0.45 * hemi;

        // Key light (warm-white studio softbox)
        const ndlKey = Math.max(0, nx * keyDir[0] + ny * keyDir[1] + nz * keyDir[2]);
        const ndhKey = Math.max(0, nx * keyHalf[0] + ny * keyHalf[1] + nz * keyHalf[2]);
        const specKey = Math.pow(ndhKey, shininess) * spStr;

        // Fill light (cool soft fill from left)
        const ndlFill = Math.max(0, nx * fillDir[0] + ny * fillDir[1] + nz * fillDir[2]);
        const ndhFill = Math.max(0, nx * fillHalf[0] + ny * fillHalf[1] + nz * fillHalf[2]);
        const specFill = Math.pow(ndhFill, shininess * 0.6) * spStr * 0.25;

        // Rim light (grazing edge separation)
        const fresnel = Math.pow(1 - Math.max(0, nz), 3.0) * fresnelAmt;
        const rimBounce = Math.max(0, -(nx * rimDir[0] + ny * rimDir[1] + nz * rimDir[2])) * 0.25;

        const diffKey = ndlKey * 0.72;
        const diffFill = ndlFill * 0.30;
        const studioEnv = fresnel * (0.40 + 0.50 * hemi) + rimBounce * fresnel;

        // Soft filmic tone-curve prevents light metals from clipping to pure white
        const rawR = baseR * (ambR * ambFactor + diffKey * 1.02 + diffFill * 0.92) + spR * (specKey + specFill) + studioEnv * 0.65;
        const rawG = baseG * (ambG * ambFactor + diffKey * 1.00 + diffFill * 0.98) + spG * (specKey + specFill) + studioEnv * 0.70;
        const rawB = baseB * (ambB * ambFactor + diffKey * 0.97 + diffFill * 1.08) + spB * (specKey + specFill) + studioEnv * 0.78;

        const rLin = rawR / (1 + rawR * 0.35);
        const gLin = rawG / (1 + rawG * 0.35);
        const bLin = rawB / (1 + rawB * 0.35);

        const cIdx = pIdx * 3;
        colorBuf[cIdx] = linearToSrgbByte(rLin);
        colorBuf[cIdx + 1] = linearToSrgbByte(gLin);
        colorBuf[cIdx + 2] = linearToSrgbByte(bLin);
      }
    }
  }

  // 2x2 box downsample to 512x384
  const out = new Uint8Array(WIDTH * HEIGHT * 3);
  for (let y = 0; y < HEIGHT; y++) {
    const sy0 = y * 2;
    const sy1 = sy0 + 1;
    for (let x = 0; x < WIDTH; x++) {
      const sx0 = x * 2;
      const sx1 = sx0 + 1;
      const i00 = (sy0 * RW + sx0) * 3;
      const i10 = (sy0 * RW + sx1) * 3;
      const i01 = (sy1 * RW + sx0) * 3;
      const i11 = (sy1 * RW + sx1) * 3;
      const oi = (y * WIDTH + x) * 3;
      out[oi] = (colorBuf[i00] + colorBuf[i10] + colorBuf[i01] + colorBuf[i11] + 2) >> 2;
      out[oi + 1] = (colorBuf[i00 + 1] + colorBuf[i10 + 1] + colorBuf[i01 + 1] + colorBuf[i11 + 1] + 2) >> 2;
      out[oi + 2] = (colorBuf[i00 + 2] + colorBuf[i10 + 2] + colorBuf[i01 + 2] + colorBuf[i11 + 2] + 2) >> 2;
    }
  }
  return out;
}

// --- Pure-JS PNG Encoder ---

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.allocUnsafe(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.allocUnsafe(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, crcInput, crcBuf]);
}

function encodePng(width, height, rgb) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  // Filter type 1 (Sub) for compact PNG compression
  const stride = width * 3;
  const raw = Buffer.allocUnsafe(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    const rowOut = y * (1 + stride);
    const rowIn = y * stride;
    raw[rowOut] = 1; // Sub filter
    for (let x = 0; x < stride; x++) {
      const left = x >= 3 ? rgb[rowIn + x - 3] : 0;
      raw[rowOut + 1 + x] = (rgb[rowIn + x] - left) & 0xff;
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// --- Main ---

function main() {
  const catalogPath = path.join(ROOT, "catalog.json");
  const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));

  let totalBytes = 0;
  for (const comp of catalog.components) {
    const dir = path.join(ROOT, comp.path);
    const stlPath = path.join(dir, "preview.stl");
    const pngPath = path.join(dir, "preview.png");

    if (!fs.existsSync(stlPath)) {
      throw new Error(`Missing ${path.relative(ROOT, stlPath)}`);
    }

    const mesh = parseStl(stlPath);
    const rgb = renderMesh(mesh, comp.defaultMaterial);
    const png = encodePng(WIDTH, HEIGHT, rgb);
    fs.writeFileSync(pngPath, png);
    totalBytes += png.length;

    console.log(
      `Rendered ${comp.path}/preview.png (${WIDTH}x${HEIGHT}, ${mesh.triCount} tris, ${comp.defaultMaterial}, ${png.length} bytes)`
    );
  }

  console.log(`Done: ${catalog.components.length} previews rendered (${totalBytes} bytes total).`);
}

main();
