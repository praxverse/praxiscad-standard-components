#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const ALLOWED_CATEGORIES = new Set([
  "fasteners",
  "nuts",
  "washers",
  "pins",
  "bearings",
  "extrusions",
  "seals",
  "hardware",
]);

const ALLOWED_SYSTEMS = new Set(["metric", "imperial", "universal"]);

const ALLOWED_MATERIALS = new Set([
  "aluminium_6061",
  "aluminium_7075",
  "steel_1018",
  "steel_4140",
  "stainless_304",
  "stainless_316",
  "brass",
  "copper",
  "titanium_ti6al4v",
]);

const ALLOWED_MATERIAL_CATEGORIES = new Set([
  "metal",
  "plastic",
  "ceramic",
  "composite",
  "elastomer",
  "other",
]);

const ALLOWED_PORT_TYPES = new Set(["plane", "axis", "point", "cylinder"]);

const ALLOWED_OPERATIONS = new Set(["new", "add", "cut", "intersect"]);
const ALLOWED_DIRECTIONS = new Set(["normal", "reverse", "symmetric"]);
const ALLOWED_FEATURE_TYPES = new Set([
  "sketch",
  "extrude",
  "revolve",
  "box",
  "cylinder",
  "sphere",
  "hole",
  "fillet",
  "chamfer",
  "linear_pattern",
  "circular_pattern",
  "mirror",
  "loft",
  "sweep",
  "shell",
  "draft",
  "plane",
  "thread",
  "boundary",
]);

const URN_RE = /^urn:ocf:[a-z0-9.-]+:[a-z0-9._-]+$/;
const SPEC_VERSION_RE = /^1\.[0-9]+\.[0-9]+$/;
const SEMVER_RE = /^[0-9]+\.[0-9]+\.[0-9]+$/;

const errors = [];
function fail(ctx, msg) {
  errors.push(`[${ctx}] ${msg}`);
}

function readJson(ctx, filePath) {
  if (!fs.existsSync(filePath)) {
    fail(ctx, `Missing file: ${path.relative(ROOT, filePath)}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    fail(ctx, `Invalid JSON in ${path.relative(ROOT, filePath)}: ${err.message}`);
    return null;
  }
}

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function checkAllowedKeys(ctx, obj, allowed, required = []) {
  if (!isPlainObject(obj)) {
    fail(ctx, "Expected JSON object");
    return false;
  }
  for (const key of required) {
    if (!(key in obj)) {
      fail(ctx, `Missing required property "${key}"`);
    }
  }
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) {
      fail(ctx, `Unknown property "${key}"`);
    }
  }
  return true;
}

function isPosNum(v) {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

function isVec3(v) {
  return (
    Array.isArray(v) &&
    v.length === 3 &&
    v.every((n) => typeof n === "number" && Number.isFinite(n))
  );
}

function isNonZeroVec3(v) {
  return isVec3(v) && (v[0] !== 0 || v[1] !== 0 || v[2] !== 0);
}

function validateUriOrSchemaRef(ctx, field, val, baseDir) {
  if (typeof val !== "string" || !val.trim()) {
    fail(ctx, `${field} must be a non-empty string`);
    return;
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(val)) {
    try {
      new URL(val);
    } catch {
      fail(ctx, `${field} must be a valid URI`);
    }
  } else {
    try {
      new URL(val, "https://praxverse.com/");
    } catch {
      fail(ctx, `${field} must be a valid URI reference`);
      return;
    }
    const resolved = path.resolve(baseDir, val);
    if (!fs.existsSync(resolved)) {
      fail(ctx, `${field} target does not exist: ${val}`);
    }
  }
}

function validateUrn(ctx, urn) {
  if (typeof urn !== "string" || !URN_RE.test(urn)) {
    fail(ctx, `Invalid URN "${urn}" (must match ${URN_RE})`);
    return false;
  }
  return true;
}

function validateStandards(ctx, standards) {
  if (!Array.isArray(standards) || standards.length === 0) {
    fail(ctx, "standards must be a non-empty array");
    return false;
  }
  for (let i = 0; i < standards.length; i++) {
    if (typeof standards[i] !== "string" || !standards[i].trim()) {
      fail(ctx, `standards[${i}] must be a non-empty string`);
      return false;
    }
  }
  return true;
}

function validateMaterialObject(ctx, mat) {
  const mCtx = `${ctx}.material`;
  if (
    !checkAllowedKeys(
      mCtx,
      mat,
      new Set(["standard", "grade", "category", "densityKgM3"]),
      ["standard", "category", "densityKgM3"]
    )
  ) {
    return;
  }
  if (typeof mat.standard !== "string" || !mat.standard.trim()) {
    fail(mCtx, "standard must be a non-empty string");
  }
  if ("grade" in mat && (typeof mat.grade !== "string" || !mat.grade.trim())) {
    fail(mCtx, "grade must be a non-empty string");
  }
  if (!ALLOWED_MATERIAL_CATEGORIES.has(mat.category)) {
    fail(mCtx, `Invalid material category "${mat.category}"`);
  }
  if (!isPosNum(mat.densityKgM3)) {
    fail(mCtx, "densityKgM3 must be a positive finite number");
  }
}

function resolveAssetPath(uri, baseDir) {
  const fromBase = path.resolve(baseDir, uri);
  if (fs.existsSync(fromBase)) return fromBase;
  const fromRoot = path.resolve(ROOT, uri);
  if (fs.existsSync(fromRoot)) return fromRoot;
  return null;
}

function validateGeometryObject(ctx, geom, baseDir) {
  const gCtx = `${ctx}.geometry`;
  if (!checkAllowedKeys(gCtx, geom, new Set(["parametric", "brep", "mesh"]), [])) {
    return;
  }
  for (const rep of ["parametric", "brep", "mesh"]) {
    if (!(rep in geom)) continue;
    const rCtx = `${gCtx}.${rep}`;
    const entry = geom[rep];
    if (!checkAllowedKeys(rCtx, entry, new Set(["format", "uri"]), ["format", "uri"])) {
      continue;
    }
    if (typeof entry.format !== "string" || !entry.format.trim()) {
      fail(rCtx, "format must be a non-empty string");
    }
    if (typeof entry.uri !== "string" || !entry.uri.trim()) {
      fail(rCtx, "uri must be a non-empty string");
    } else if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(entry.uri)) {
      if (!resolveAssetPath(entry.uri, baseDir)) {
        fail(rCtx, `Referenced geometry file missing: ${entry.uri}`);
      }
    }
  }
}

function validatePorts(ctx, ports) {
  const pCtx = `${ctx}.ports`;
  if (!Array.isArray(ports) || ports.length === 0) {
    fail(ctx, "ports must be a non-empty array");
    return;
  }
  const seenNames = new Set();
  for (let i = 0; i < ports.length; i++) {
    const port = ports[i];
    const itemCtx = `${pCtx}[${i}]`;
    if (
      !checkAllowedKeys(
        itemCtx,
        port,
        new Set(["name", "type", "origin", "normal", "direction", "description"]),
        ["name", "type", "origin"]
      )
    ) {
      continue;
    }
    if (typeof port.name !== "string" || !/^[a-z0-9_]+$/.test(port.name)) {
      fail(itemCtx, `Invalid port name "${port.name}"`);
    } else if (seenNames.has(port.name)) {
      fail(itemCtx, `Duplicate port name "${port.name}"`);
    } else {
      seenNames.add(port.name);
    }

    if (!ALLOWED_PORT_TYPES.has(port.type)) {
      fail(itemCtx, `Invalid port type "${port.type}"`);
    }
    if (!isVec3(port.origin)) {
      fail(itemCtx, "origin must be a 3-element array of finite numbers");
    }
    if ("normal" in port && !isNonZeroVec3(port.normal)) {
      fail(itemCtx, "normal must be a non-zero 3-element vector");
    }
    if ("direction" in port && !isNonZeroVec3(port.direction)) {
      fail(itemCtx, "direction must be a non-zero 3-element vector");
    }
    if (port.type === "plane" && !("normal" in port)) {
      fail(itemCtx, `plane port "${port.name}" must specify normal`);
    }
    if (port.type === "axis" && !("direction" in port)) {
      fail(itemCtx, `axis port "${port.name}" must specify direction`);
    }
    if ("description" in port && typeof port.description !== "string") {
      fail(itemCtx, "description must be a string");
    }
  }
}

function validateExtensions(ctx, ext) {
  if (!isPlainObject(ext)) {
    fail(ctx, "extensions must be a JSON object");
    return null;
  }
  const praxverseExt = ext["com.praxverse"];
  if (praxverseExt !== undefined) {
    if (!isPlainObject(praxverseExt)) {
      fail(`${ctx}.extensions`, 'extensions["com.praxverse"] must be an object');
      return null;
    }
    if ("materialId" in praxverseExt && !ALLOWED_MATERIALS.has(praxverseExt.materialId)) {
      fail(
        `${ctx}.extensions`,
        `Unknown com.praxverse.materialId "${praxverseExt.materialId}"`
      );
    }
  }
  return praxverseExt?.materialId ?? null;
}

function evalExpr(expr, scope) {
  if (typeof expr === "number") {
    if (!Number.isFinite(expr)) throw new Error(`Non-finite number ${expr}`);
    return expr;
  }
  if (typeof expr !== "string") {
    throw new Error(`Expected number or expression string, got ${typeof expr}`);
  }
  const trimmed = expr.trim();
  if (!trimmed) throw new Error("Empty expression");

  // Tokenize numbers, identifiers, operators, parentheses, commas.
  const fnNames = new Set([
    "sqrt",
    "abs",
    "min",
    "max",
    "sin",
    "cos",
    "tan",
    "asin",
    "acos",
    "atan",
    "atan2",
    "round",
    "floor",
    "ceil",
  ]);
  const tokens = trimmed.match(
    /[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[+\-*/^(),]/g
  );
  if (!tokens || tokens.join("") !== trimmed.replace(/\s+/g, "")) {
    throw new Error(`Unsupported syntax in expression: ${expr}`);
  }

  const jsParts = tokens.map((tok) => {
    if (/^[A-Za-z_]/.test(tok)) {
      if (tok === "pi") return "Math.PI";
      if (fnNames.has(tok)) {
        if (tok === "sin" || tok === "cos" || tok === "tan") {
          return `((deg) => Math.${tok}((deg * Math.PI) / 180))`;
        }
        if (tok === "asin" || tok === "acos" || tok === "atan") {
          return `((x) => (Math.${tok}(x) * 180) / Math.PI)`;
        }
        if (tok === "atan2") {
          return `((y, x) => (Math.atan2(y, x) * 180) / Math.PI)`;
        }
        return `Math.${tok}`;
      }
      if (!(tok in scope)) {
        throw new Error(`Undefined parameter "${tok}" in "${expr}"`);
      }
      return `(${scope[tok]})`;
    }
    if (tok === "^") return "**";
    return tok;
  });

  const val = Function(`"use strict"; return (${jsParts.join(" ")});`)();
  if (typeof val !== "number" || !Number.isFinite(val)) {
    throw new Error(`Expression "${expr}" evaluated to ${val}`);
  }
  return val;
}

function collectExprs(value, out) {
  if (typeof value === "number" || typeof value === "string") {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectExprs(item, out);
  } else if (value && typeof value === "object") {
    for (const v of Object.values(value)) collectExprs(v, out);
  }
}

function validateCatalog(catalog) {
  const ctx = "catalog.json";
  const isOcf = catalog?.schema === "ocf.catalog/1";
  const isLegacy = catalog?.schema === "praxiscad.standard-catalog/1";

  if (!isOcf && !isLegacy) {
    fail(
      ctx,
      `Invalid schema "${catalog?.schema}" (expected "ocf.catalog/1" or "praxiscad.standard-catalog/1")`
    );
    return { isOcf: false };
  }

  if (isOcf) {
    const topAllowed = new Set([
      "$schema",
      "schema",
      "specVersion",
      "version",
      "publisher",
      "owner",
      "license",
      "specLicense",
      "repository",
      "viewerBaseUrl",
      "extensions",
      "components",
    ]);
    const topRequired = [
      "schema",
      "specVersion",
      "version",
      "publisher",
      "license",
      "components",
    ];
    if (!checkAllowedKeys(ctx, catalog, topAllowed, topRequired)) {
      return { isOcf: true };
    }

    if ("$schema" in catalog) {
      validateUriOrSchemaRef(ctx, "$schema", catalog.$schema, ROOT);
    }
    if (typeof catalog.specVersion !== "string" || !SPEC_VERSION_RE.test(catalog.specVersion)) {
      fail(ctx, `Invalid OCF specVersion "${catalog.specVersion}"`);
    }
    if (typeof catalog.publisher !== "string" || !catalog.publisher.trim()) {
      fail(ctx, "publisher must be a non-empty string");
    }
    if ("owner" in catalog && (typeof catalog.owner !== "string" || !catalog.owner.trim())) {
      fail(ctx, "owner must be a non-empty string");
    }
    if ("specLicense" in catalog && typeof catalog.specLicense !== "string") {
      fail(ctx, "specLicense must be a string");
    }
    if ("extensions" in catalog) {
      validateExtensions(ctx, catalog.extensions);
    }
  } else {
    const topAllowed = new Set([
      "schema",
      "version",
      "owner",
      "license",
      "repository",
      "viewerBaseUrl",
      "components",
    ]);
    const topRequired = ["schema", "version", "owner", "license", "components"];
    if (!checkAllowedKeys(ctx, catalog, topAllowed, topRequired)) {
      return { isOcf: false };
    }
    if (typeof catalog.owner !== "string" || !catalog.owner.trim()) {
      fail(ctx, "owner must be a non-empty string");
    }
  }

  if (typeof catalog.version !== "string" || !SEMVER_RE.test(catalog.version)) {
    fail(ctx, `Invalid semver version "${catalog.version}"`);
  }
  if (typeof catalog.license !== "string" || !catalog.license.trim()) {
    fail(ctx, "license must be a non-empty string");
  }
  for (const urlField of ["repository", "viewerBaseUrl"]) {
    if (urlField in catalog) {
      try {
        new URL(catalog[urlField]);
      } catch {
        fail(ctx, `${urlField} must be a valid URI`);
      }
    }
  }
  if (!Array.isArray(catalog.components) || catalog.components.length === 0) {
    fail(ctx, "components must be a non-empty array");
  }
  return { isOcf };
}

function validateComponent(comp, catalog, isOcfCatalog, seenIds, seenUrns) {
  const ctx = comp?.id || "unknown-component";

  if (isOcfCatalog) {
    const compAllowed = new Set([
      "id",
      "urn",
      "name",
      "standard",
      "standards",
      "category",
      "system",
      "path",
      "template",
      "sizes",
      "defaultSize",
      "defaultLength",
      "defaultMaterial",
      "material",
      "geometry",
      "description",
      "extensions",
    ]);
    const compRequired = [
      "id",
      "name",
      "standard",
      "category",
      "system",
      "path",
      "sizes",
      "defaultSize",
      "description",
    ];
    if (!checkAllowedKeys(`catalog:${ctx}`, comp, compAllowed, compRequired)) {
      return { variants: 0, sizesCount: 0 };
    }
  } else {
    const compAllowed = new Set([
      "id",
      "name",
      "standard",
      "category",
      "system",
      "path",
      "template",
      "sizes",
      "defaultSize",
      "defaultLength",
      "defaultMaterial",
      "description",
    ]);
    const compRequired = [
      "id",
      "name",
      "standard",
      "category",
      "system",
      "path",
      "template",
      "sizes",
      "defaultSize",
      "defaultMaterial",
      "description",
    ];
    if (!checkAllowedKeys(`catalog:${ctx}`, comp, compAllowed, compRequired)) {
      return { variants: 0, sizesCount: 0 };
    }
  }

  if (typeof comp.id !== "string" || !/^[a-z0-9-]+$/.test(comp.id)) {
    fail(ctx, `Invalid id "${comp.id}"`);
  } else if (seenIds.has(comp.id)) {
    fail(ctx, `Duplicate component id "${comp.id}"`);
  } else {
    seenIds.add(comp.id);
  }

  if ("urn" in comp) {
    if (validateUrn(`catalog:${ctx}`, comp.urn)) {
      if (seenUrns.has(comp.urn)) {
        fail(ctx, `Duplicate component urn "${comp.urn}"`);
      } else {
        seenUrns.add(comp.urn);
      }
    }
  }
  if ("standards" in comp) {
    validateStandards(`catalog:${ctx}`, comp.standards);
  }

  if (!ALLOWED_CATEGORIES.has(comp.category)) {
    fail(ctx, `Invalid category "${comp.category}"`);
  }
  if (!ALLOWED_SYSTEMS.has(comp.system)) {
    fail(ctx, `Invalid system "${comp.system}"`);
  }
  if ("defaultMaterial" in comp && !ALLOWED_MATERIALS.has(comp.defaultMaterial)) {
    fail(ctx, `Unknown defaultMaterial "${comp.defaultMaterial}"`);
  }
  if ("defaultLength" in comp && !isPosNum(comp.defaultLength)) {
    fail(ctx, `defaultLength must be a positive number`);
  }

  const dirPath = path.join(ROOT, comp.path);
  if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) {
    fail(ctx, `Component directory missing: ${comp.path}`);
  }

  if ("material" in comp) {
    validateMaterialObject(`catalog:${ctx}`, comp.material);
  }
  if ("geometry" in comp) {
    validateGeometryObject(`catalog:${ctx}`, comp.geometry, dirPath);
  }
  let compExtMatId = null;
  if ("extensions" in comp) {
    compExtMatId = validateExtensions(`catalog:${ctx}`, comp.extensions);
    if (compExtMatId && "defaultMaterial" in comp && compExtMatId !== comp.defaultMaterial) {
      fail(
        ctx,
        `extensions["com.praxverse"].materialId "${compExtMatId}" != defaultMaterial "${comp.defaultMaterial}"`
      );
    }
  }

  const readmePath = path.join(dirPath, "README.md");
  if (!fs.existsSync(readmePath)) {
    fail(ctx, `Missing README.md in ${comp.path}`);
  } else if (catalog.viewerBaseUrl) {
    const readme = fs.readFileSync(readmePath, "utf8");
    const expectedUrl = `${catalog.viewerBaseUrl.replace(/\/$/, "")}/${comp.id}`;
    if (!readme.includes(expectedUrl)) {
      fail(ctx, `README.md missing viewer link ${expectedUrl}`);
    }
  }

  const sizesPath = resolveAssetPath(comp.sizes, dirPath) ?? path.join(ROOT, comp.sizes);
  const sizesDoc = readJson(ctx, sizesPath);
  if (!sizesDoc) {
    return { variants: 0, sizesCount: 0 };
  }

  const sizesDir = path.dirname(sizesPath);
  const isOcfSizes = sizesDoc.schema === "ocf.sizes/1";
  const isLegacySizes = sizesDoc.schema === "praxiscad.standard-sizes/1";

  if (!isOcfSizes && !isLegacySizes) {
    fail(
      `${ctx}/sizes.json`,
      `Invalid schema "${sizesDoc.schema}" (expected "ocf.sizes/1" or "praxiscad.standard-sizes/1")`
    );
    return { variants: 0, sizesCount: 0 };
  }
  if (isOcfCatalog && !isOcfSizes) {
    fail(
      `${ctx}/sizes.json`,
      `OCF v1.0 catalog requires sizes.json schema "ocf.sizes/1" (got "${sizesDoc.schema}")`
    );
  }

  let sizesExtMatId = null;
  if (isOcfSizes) {
    const sizesAllowed = new Set([
      "$schema",
      "schema",
      "specVersion",
      "id",
      "urn",
      "standard",
      "standards",
      "name",
      "category",
      "system",
      "units",
      "material",
      "defaultMaterial",
      "bomFormat",
      "lengthParam",
      "customLengthRange",
      "ports",
      "geometry",
      "sizes",
      "extensions",
    ]);
    const sizesRequired = [
      "schema",
      "specVersion",
      "id",
      "standard",
      "name",
      "category",
      "system",
      "units",
      "material",
      "bomFormat",
      "ports",
      "sizes",
    ];
    checkAllowedKeys(`${ctx}/sizes.json`, sizesDoc, sizesAllowed, sizesRequired);

    if ("$schema" in sizesDoc) {
      validateUriOrSchemaRef(`${ctx}/sizes.json`, "$schema", sizesDoc.$schema, sizesDir);
    }
    if (
      typeof sizesDoc.specVersion !== "string" ||
      !SPEC_VERSION_RE.test(sizesDoc.specVersion)
    ) {
      fail(`${ctx}/sizes.json`, `Invalid OCF specVersion "${sizesDoc.specVersion}"`);
    }
    if ("urn" in sizesDoc) {
      validateUrn(`${ctx}/sizes.json`, sizesDoc.urn);
      if ("urn" in comp && sizesDoc.urn !== comp.urn) {
        fail(`${ctx}/sizes.json`, `urn "${sizesDoc.urn}" != catalog urn "${comp.urn}"`);
      }
    }
    if ("standards" in sizesDoc) {
      validateStandards(`${ctx}/sizes.json`, sizesDoc.standards);
      if (
        "standards" in comp &&
        JSON.stringify(sizesDoc.standards) !== JSON.stringify(comp.standards)
      ) {
        fail(`${ctx}/sizes.json`, "standards array does not match catalog entry");
      }
    }
    if ("material" in sizesDoc) {
      validateMaterialObject(`${ctx}/sizes.json`, sizesDoc.material);
      if (
        "material" in comp &&
        JSON.stringify(sizesDoc.material) !== JSON.stringify(comp.material)
      ) {
        fail(`${ctx}/sizes.json`, "material object does not match catalog entry");
      }
    }
    if ("defaultMaterial" in sizesDoc) {
      if (!ALLOWED_MATERIALS.has(sizesDoc.defaultMaterial)) {
        fail(`${ctx}/sizes.json`, `Unknown defaultMaterial "${sizesDoc.defaultMaterial}"`);
      }
      if ("defaultMaterial" in comp && sizesDoc.defaultMaterial !== comp.defaultMaterial) {
        fail(
          `${ctx}/sizes.json`,
          `defaultMaterial "${sizesDoc.defaultMaterial}" != catalog "${comp.defaultMaterial}"`
        );
      }
    }
    if ("ports" in sizesDoc) {
      validatePorts(`${ctx}/sizes.json`, sizesDoc.ports);
    }
    if ("geometry" in sizesDoc) {
      validateGeometryObject(`${ctx}/sizes.json`, sizesDoc.geometry, sizesDir);
    }
    if ("extensions" in sizesDoc) {
      sizesExtMatId = validateExtensions(`${ctx}/sizes.json`, sizesDoc.extensions);
      if (
        sizesExtMatId &&
        "defaultMaterial" in sizesDoc &&
        sizesExtMatId !== sizesDoc.defaultMaterial
      ) {
        fail(
          `${ctx}/sizes.json`,
          `extensions["com.praxverse"].materialId "${sizesExtMatId}" != defaultMaterial "${sizesDoc.defaultMaterial}"`
        );
      }
    }
  } else {
    // Legacy praxiscad.standard-sizes/1
    const sizesAllowed = new Set([
      "schema",
      "id",
      "standard",
      "name",
      "category",
      "system",
      "units",
      "defaultMaterial",
      "bomFormat",
      "lengthParam",
      "customLengthRange",
      "sizes",
    ]);
    const sizesRequired = [
      "schema",
      "id",
      "standard",
      "name",
      "category",
      "system",
      "units",
      "defaultMaterial",
      "bomFormat",
      "sizes",
    ];
    checkAllowedKeys(`${ctx}/sizes.json`, sizesDoc, sizesAllowed, sizesRequired);

    if (
      "defaultMaterial" in comp &&
      sizesDoc.defaultMaterial !== comp.defaultMaterial
    ) {
      fail(
        `${ctx}/sizes.json`,
        `defaultMaterial "${sizesDoc.defaultMaterial}" != catalog "${comp.defaultMaterial}"`
      );
    }
  }

  if (sizesDoc.id !== comp.id) {
    fail(`${ctx}/sizes.json`, `id "${sizesDoc.id}" != catalog id "${comp.id}"`);
  }
  if (sizesDoc.standard !== comp.standard) {
    fail(`${ctx}/sizes.json`, `standard "${sizesDoc.standard}" != catalog "${comp.standard}"`);
  }
  if (sizesDoc.category !== comp.category) {
    fail(`${ctx}/sizes.json`, `category "${sizesDoc.category}" != catalog "${comp.category}"`);
  }
  if (sizesDoc.system !== comp.system) {
    fail(`${ctx}/sizes.json`, `system "${sizesDoc.system}" != catalog "${comp.system}"`);
  }
  if (sizesDoc.units !== "mm") {
    fail(`${ctx}/sizes.json`, `units must be "mm"`);
  }

  if ("customLengthRange" in sizesDoc) {
    const r = sizesDoc.customLengthRange;
    checkAllowedKeys(
      `${ctx}/sizes.json#customLengthRange`,
      r,
      new Set(["min", "max"]),
      ["min", "max"]
    );
    if (!isPosNum(r.min) || !isPosNum(r.max) || r.min >= r.max) {
      fail(`${ctx}/sizes.json`, "customLengthRange must have 0 < min < max");
    }
    if (!sizesDoc.lengthParam) {
      fail(`${ctx}/sizes.json`, "customLengthRange requires lengthParam");
    }
  }

  if (!Array.isArray(sizesDoc.sizes) || sizesDoc.sizes.length === 0) {
    fail(`${ctx}/sizes.json`, "sizes must be a non-empty array");
    return { variants: 0, sizesCount: 0 };
  }

  const seenSizes = new Set();
  let anyLengths = false;
  let variantCount = 0;

  for (let i = 0; i < sizesDoc.sizes.length; i++) {
    const entry = sizesDoc.sizes[i];
    const eCtx = `${ctx}/sizes.json#sizes[${i}]`;
    checkAllowedKeys(eCtx, entry, new Set(["size", "params", "lengths"]), ["size", "params"]);
    if (typeof entry.size !== "string" || !entry.size.trim()) {
      fail(eCtx, "size must be a non-empty string");
    } else if (seenSizes.has(entry.size)) {
      fail(eCtx, `Duplicate size "${entry.size}"`);
    } else {
      seenSizes.add(entry.size);
    }

    if (typeof entry.params !== "object" || entry.params === null || Array.isArray(entry.params)) {
      fail(eCtx, "params must be an object");
    } else {
      const keys = Object.keys(entry.params);
      if (keys.length === 0) fail(eCtx, "params must have at least 1 property");
      for (const k of keys) {
        if (!isPosNum(entry.params[k])) {
          fail(eCtx, `params.${k} must be a positive finite number (got ${entry.params[k]})`);
        }
      }
    }

    if ("lengths" in entry) {
      anyLengths = true;
      if (!Array.isArray(entry.lengths) || entry.lengths.length === 0) {
        fail(eCtx, "lengths must be a non-empty array");
      } else {
        for (const l of entry.lengths) {
          if (!isPosNum(l)) {
            fail(eCtx, `length entry must be a positive finite number (got ${l})`);
          }
          if (
            sizesDoc.customLengthRange &&
            (l < sizesDoc.customLengthRange.min || l > sizesDoc.customLengthRange.max)
          ) {
            fail(
              eCtx,
              `length ${l} outside customLengthRange [${sizesDoc.customLengthRange.min}, ${sizesDoc.customLengthRange.max}]`
            );
          }
        }
        variantCount += entry.lengths.length;
      }
    } else {
      variantCount += 1;
    }
  }

  if (anyLengths && !sizesDoc.lengthParam) {
    fail(`${ctx}/sizes.json`, "lengths are defined, so lengthParam is required");
  }

  const defaultEntry = sizesDoc.sizes.find((s) => s.size === comp.defaultSize);
  if (!defaultEntry) {
    fail(ctx, `defaultSize "${comp.defaultSize}" not found in sizes.json`);
  } else if ("defaultLength" in comp) {
    if (!defaultEntry.lengths || !defaultEntry.lengths.includes(comp.defaultLength)) {
      fail(
        ctx,
        `defaultLength ${comp.defaultLength} not found in lengths of defaultSize "${comp.defaultSize}"`
      );
    }
  } else if (defaultEntry.lengths) {
    fail(ctx, `defaultSize "${comp.defaultSize}" has lengths, so catalog entry must specify defaultLength`);
  }

  // Locate parametric template (legacy `comp.template` or OCF `geometry.parametric`)
  const parametricSpec = comp.geometry?.parametric ?? sizesDoc.geometry?.parametric;
  const templateUri = comp.template ?? parametricSpec?.uri;
  const isPraxisTemplate =
    Boolean(comp.template) || parametricSpec?.format === "praxiscad.part/1";

  if (!templateUri || !isPraxisTemplate) {
    return { variants: variantCount, sizesCount: sizesDoc.sizes.length };
  }

  const templatePath = resolveAssetPath(templateUri, dirPath) ?? path.join(ROOT, templateUri);
  const templateDoc = readJson(ctx, templatePath);
  if (!templateDoc) {
    return { variants: variantCount, sizesCount: sizesDoc.sizes.length };
  }

  // Validate template.pcad (praxiscad.part/1)
  const tplAllowed = new Set([
    "schema",
    "name",
    "units",
    "parameters",
    "features",
    "rollback",
    "references",
    "material",
    "appearance",
    "bodyStyles",
  ]);
  checkAllowedKeys(
    `${ctx}/template.pcad`,
    templateDoc,
    tplAllowed,
    ["schema", "name", "units", "parameters", "features"]
  );
  if (templateDoc.schema !== "praxiscad.part/1") {
    fail(`${ctx}/template.pcad`, `schema must be "praxiscad.part/1"`);
  }
  if (templateDoc.units !== "mm") {
    fail(`${ctx}/template.pcad`, `units must be "mm"`);
  }
  if (typeof templateDoc.name !== "string" || !templateDoc.name.trim()) {
    fail(`${ctx}/template.pcad`, `name must be a non-empty string`);
  }
  if (!ALLOWED_MATERIALS.has(templateDoc.material)) {
    fail(`${ctx}/template.pcad`, `material "${templateDoc.material}" must be a valid library ID`);
  }
  const expectedMatId =
    comp.defaultMaterial ?? compExtMatId ?? sizesDoc.defaultMaterial ?? sizesExtMatId;
  if (expectedMatId && templateDoc.material !== expectedMatId) {
    fail(
      `${ctx}/template.pcad`,
      `material "${templateDoc.material}" != expected material ID "${expectedMatId}"`
    );
  }

  if (!Array.isArray(templateDoc.parameters)) {
    fail(`${ctx}/template.pcad`, "parameters must be an array");
    return { variants: variantCount, sizesCount: sizesDoc.sizes.length };
  }

  const paramMap = new Map();
  for (let i = 0; i < templateDoc.parameters.length; i++) {
    const p = templateDoc.parameters[i];
    const pCtx = `${ctx}/template.pcad#parameters[${i}]`;
    checkAllowedKeys(
      pCtx,
      p,
      new Set(["name", "value", "unit", "min", "max", "description"]),
      ["name", "value"]
    );
    if (typeof p.name !== "string" || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(p.name)) {
      fail(pCtx, `Invalid parameter name "${p.name}"`);
    } else if (paramMap.has(p.name)) {
      fail(pCtx, `Duplicate parameter "${p.name}"`);
    } else {
      paramMap.set(p.name, p);
    }
  }

  // Verify every param in sizes.json exists in template.pcad
  for (const entry of sizesDoc.sizes) {
    for (const k of Object.keys(entry.params)) {
      if (!paramMap.has(k)) {
        fail(ctx, `Size "${entry.size}" param "${k}" missing from template.pcad parameters`);
      }
    }
  }
  if (sizesDoc.lengthParam && !paramMap.has(sizesDoc.lengthParam)) {
    fail(ctx, `lengthParam "${sizesDoc.lengthParam}" missing from template.pcad parameters`);
  }

  // Verify template defaults match catalog defaultSize + defaultLength
  if (defaultEntry) {
    for (const [k, v] of Object.entries(defaultEntry.params)) {
      const p = paramMap.get(k);
      if (p && p.value !== v) {
        fail(
          ctx,
          `template.pcad parameter "${k}" default (${p.value}) != defaultSize "${comp.defaultSize}" value (${v})`
        );
      }
    }
    if ("defaultLength" in comp && sizesDoc.lengthParam) {
      const lp = paramMap.get(sizesDoc.lengthParam);
      if (lp && lp.value !== comp.defaultLength) {
        fail(
          ctx,
          `template.pcad lengthParam "${sizesDoc.lengthParam}" default (${lp.value}) != defaultLength (${comp.defaultLength})`
        );
      }
    }
  }

  // Validate features
  if (!Array.isArray(templateDoc.features) || templateDoc.features.length === 0) {
    fail(`${ctx}/template.pcad`, "features must be a non-empty array");
    return { variants: variantCount, sizesCount: sizesDoc.sizes.length };
  }

  const featureIds = new Set();
  const sketchIds = new Set();
  let hasBodyProducer = false;
  const featureExprs = [];

  for (let i = 0; i < templateDoc.features.length; i++) {
    const f = templateDoc.features[i];
    const fCtx = `${ctx}/template.pcad#features[${i}]`;
    if (typeof f !== "object" || f === null || Array.isArray(f)) {
      fail(fCtx, "feature must be an object");
      continue;
    }
    if (typeof f.id !== "string" || !f.id.trim()) {
      fail(fCtx, "feature missing id");
    } else if (featureIds.has(f.id)) {
      fail(fCtx, `duplicate feature id "${f.id}"`);
    } else {
      featureIds.add(f.id);
    }

    if (!ALLOWED_FEATURE_TYPES.has(f.type)) {
      fail(fCtx, `unsupported feature type "${f.type}"`);
      continue;
    }
    if ("operation" in f && !ALLOWED_OPERATIONS.has(f.operation)) {
      fail(fCtx, `invalid operation "${f.operation}" (must be new, add, cut, or intersect)`);
    }
    if ("direction" in f && !Array.isArray(f.direction) && !ALLOWED_DIRECTIONS.has(f.direction)) {
      fail(fCtx, `invalid direction "${f.direction}"`);
    }

    if (f.type === "sketch") {
      sketchIds.add(f.id);
      if (!f.plane || !["XY", "XZ", "YZ"].includes(f.plane.base)) {
        fail(fCtx, "sketch plane.base must be XY, XZ, or YZ");
      }
      if (f.plane && "offset" in f.plane) featureExprs.push(f.plane.offset);
      if (!Array.isArray(f.profiles) || f.profiles.length === 0) {
        fail(fCtx, "sketch must define profiles");
      } else {
        for (const prof of f.profiles) {
          if (prof.kind === "circle") {
            collectExprs(prof.center, featureExprs);
            if ("radius" in prof) collectExprs(prof.radius, featureExprs);
            if ("diameter" in prof) collectExprs(prof.diameter, featureExprs);
          } else if (prof.kind === "rect") {
            if ("center" in prof) collectExprs(prof.center, featureExprs);
            if ("corner" in prof) collectExprs(prof.corner, featureExprs);
            collectExprs(prof.width, featureExprs);
            collectExprs(prof.height, featureExprs);
            if ("cornerRadius" in prof) collectExprs(prof.cornerRadius, featureExprs);
          } else if (prof.kind === "polygon") {
            collectExprs(prof.center, featureExprs);
            collectExprs(prof.sides, featureExprs);
            collectExprs(prof.radius, featureExprs);
            if ("rotation" in prof) collectExprs(prof.rotation, featureExprs);
          } else if (prof.kind === "path") {
            collectExprs(prof.start, featureExprs);
            collectExprs(prof.segments, featureExprs);
          }
        }
      }
    } else if (f.type === "extrude") {
      hasBodyProducer = true;
      if (!sketchIds.has(f.sketch)) {
        fail(fCtx, `extrude references unknown/later sketch "${f.sketch}"`);
      }
      if ("distance" in f) featureExprs.push(f.distance);
      if ("draftAngle" in f) featureExprs.push(f.draftAngle);
    } else if (f.type === "revolve") {
      hasBodyProducer = true;
      if (!sketchIds.has(f.sketch)) {
        fail(fCtx, `revolve references unknown/later sketch "${f.sketch}"`);
      }
      if (!f.axis || !Array.isArray(f.axis.origin) || !Array.isArray(f.axis.direction)) {
        fail(fCtx, "revolve must define axis.origin and axis.direction");
      } else {
        collectExprs(f.axis.origin, featureExprs);
        collectExprs(f.axis.direction, featureExprs);
      }
      if ("angle" in f) featureExprs.push(f.angle);
    } else if (f.type === "cylinder") {
      hasBodyProducer = true;
      featureExprs.push(f.radius, f.height);
      if ("base" in f) collectExprs(f.base, featureExprs);
    } else if (f.type === "box") {
      hasBodyProducer = true;
      collectExprs(f.size, featureExprs);
      if ("center" in f) collectExprs(f.center, featureExprs);
      if ("corner" in f) collectExprs(f.corner, featureExprs);
    }
  }

  if (!hasBodyProducer) {
    fail(`${ctx}/template.pcad`, "template has no solid-producing feature");
  }

  // Evaluate all parameters & feature expressions across EVERY variant
  for (const entry of sizesDoc.sizes) {
    const lengths = entry.lengths || [null];
    for (const len of lengths) {
      const scope = Object.create(null);
      for (const p of templateDoc.parameters) {
        let raw = p.value;
        if (p.name in entry.params) {
          raw = entry.params[p.name];
        } else if (sizesDoc.lengthParam && p.name === sizesDoc.lengthParam && len !== null) {
          raw = len;
        }
        try {
          scope[p.name] = evalExpr(raw, scope);
        } catch (err) {
          fail(
            ctx,
            `Variant ${entry.size}${len !== null ? `x${len}` : ""}: param "${p.name}" error: ${err.message}`
          );
          break;
        }
      }
      for (const ex of featureExprs) {
        try {
          evalExpr(ex, scope);
        } catch (err) {
          fail(
            ctx,
            `Variant ${entry.size}${len !== null ? `x${len}` : ""}: feature expression error: ${err.message}`
          );
          break;
        }
      }
    }
  }

  return { variants: variantCount, sizesCount: sizesDoc.sizes.length };
}

function main() {
  const catalogPath = path.join(ROOT, "catalog.json");
  const catalog = readJson("catalog.json", catalogPath);
  if (!catalog) {
    printReport([], "unknown");
    process.exit(1);
  }

  const { isOcf } = validateCatalog(catalog);

  const seenIds = new Set();
  const seenUrns = new Set();
  const rows = [];
  for (const comp of catalog.components || []) {
    const stats = validateComponent(comp, catalog, isOcf, seenIds, seenUrns);
    rows.push({
      id: comp.id,
      standard: comp.standard,
      category: comp.category,
      sizes: stats.sizesCount,
      variants: stats.variants,
    });
  }

  printReport(rows, catalog.schema);
  if (errors.length > 0) {
    process.exit(1);
  }
}

function printReport(rows, schema) {
  const totalVariants = rows.reduce((s, r) => s + r.variants, 0);
  const totalSizes = rows.reduce((s, r) => s + r.sizes, 0);

  console.log(`PraxisCAD Standard Components Validation (${schema})`);
  console.log("=========================================");
  for (const r of rows) {
    console.log(
      `  ${r.id.padEnd(16)} ${r.standard.padEnd(14)} ${r.category.padEnd(12)} ${String(r.sizes).padStart(3)} sizes  ${String(r.variants).padStart(4)} variants`
    );
  }
  console.log("-----------------------------------------");
  console.log(`Families: ${rows.length} | Sizes: ${totalSizes} | Variants: ${totalVariants}`);

  if (errors.length > 0) {
    console.error(`\nFAILED with ${errors.length} error(s):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
  } else {
    console.log(
      "\nPASS: All catalog, OCF v1.0 schema, port, geometry, parameter, expression, and template checks succeeded."
    );
  }
}

main();
