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

function checkAllowedKeys(ctx, obj, allowed, required = []) {
  if (typeof obj !== "object" || obj === null || Array.isArray(obj)) {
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
  const tokens = trimmed.match(/[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[+\-*/^(),]/g);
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
  if (!checkAllowedKeys(ctx, catalog, topAllowed, topRequired)) return;

  if (catalog.schema !== "praxiscad.standard-catalog/1") {
    fail(ctx, `Invalid schema "${catalog.schema}"`);
  }
  if (typeof catalog.version !== "string" || !/^[0-9]+\.[0-9]+\.[0-9]+$/.test(catalog.version)) {
    fail(ctx, `Invalid semver version "${catalog.version}"`);
  }
  if (typeof catalog.owner !== "string" || !catalog.owner.trim()) {
    fail(ctx, "owner must be a non-empty string");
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
}

function validateComponent(comp, catalog, seenIds) {
  const ctx = comp?.id || "unknown-component";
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

  if (typeof comp.id !== "string" || !/^[a-z0-9-]+$/.test(comp.id)) {
    fail(ctx, `Invalid id "${comp.id}"`);
  } else if (seenIds.has(comp.id)) {
    fail(ctx, `Duplicate component id "${comp.id}"`);
  } else {
    seenIds.add(comp.id);
  }

  if (!ALLOWED_CATEGORIES.has(comp.category)) {
    fail(ctx, `Invalid category "${comp.category}"`);
  }
  if (!ALLOWED_SYSTEMS.has(comp.system)) {
    fail(ctx, `Invalid system "${comp.system}"`);
  }
  if (!ALLOWED_MATERIALS.has(comp.defaultMaterial)) {
    fail(ctx, `Unknown defaultMaterial "${comp.defaultMaterial}"`);
  }
  if ("defaultLength" in comp && !isPosNum(comp.defaultLength)) {
    fail(ctx, `defaultLength must be a positive number`);
  }

  const dirPath = path.join(ROOT, comp.path);
  if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) {
    fail(ctx, `Component directory missing: ${comp.path}`);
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

  const templatePath = fs.existsSync(path.join(ROOT, comp.template))
    ? path.join(ROOT, comp.template)
    : path.join(dirPath, comp.template);
  const sizesPath = fs.existsSync(path.join(ROOT, comp.sizes))
    ? path.join(ROOT, comp.sizes)
    : path.join(dirPath, comp.sizes);

  const sizesDoc = readJson(ctx, sizesPath);
  const templateDoc = readJson(ctx, templatePath);
  if (!sizesDoc || !templateDoc) {
    return { variants: 0, sizesCount: 0 };
  }

  // Validate sizes.json against schemas/sizes.schema.json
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

  if (sizesDoc.schema !== "praxiscad.standard-sizes/1") {
    fail(`${ctx}/sizes.json`, `Invalid schema "${sizesDoc.schema}"`);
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
  if (sizesDoc.defaultMaterial !== comp.defaultMaterial) {
    fail(`${ctx}/sizes.json`, `defaultMaterial "${sizesDoc.defaultMaterial}" != catalog "${comp.defaultMaterial}"`);
  }

  if ("customLengthRange" in sizesDoc) {
    const r = sizesDoc.customLengthRange;
    checkAllowedKeys(`${ctx}/sizes.json#customLengthRange`, r, new Set(["min", "max"]), ["min", "max"]);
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
            fail(eCtx, `length ${l} outside customLengthRange [${sizesDoc.customLengthRange.min}, ${sizesDoc.customLengthRange.max}]`);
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
      fail(ctx, `defaultLength ${comp.defaultLength} not found in lengths of defaultSize "${comp.defaultSize}"`);
    }
  } else if (defaultEntry.lengths) {
    fail(ctx, `defaultSize "${comp.defaultSize}" has lengths, so catalog entry must specify defaultLength`);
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
  if (templateDoc.material !== comp.defaultMaterial) {
    fail(`${ctx}/template.pcad`, `material "${templateDoc.material}" != defaultMaterial "${comp.defaultMaterial}"`);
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
        fail(ctx, `template.pcad parameter "${k}" default (${p.value}) != defaultSize "${comp.defaultSize}" value (${v})`);
      }
    }
    if ("defaultLength" in comp && sizesDoc.lengthParam) {
      const lp = paramMap.get(sizesDoc.lengthParam);
      if (lp && lp.value !== comp.defaultLength) {
        fail(ctx, `template.pcad lengthParam "${sizesDoc.lengthParam}" default (${lp.value}) != defaultLength (${comp.defaultLength})`);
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
    printReport([]);
    process.exit(1);
  }

  validateCatalog(catalog);

  const seenIds = new Set();
  const rows = [];
  for (const comp of catalog.components || []) {
    const stats = validateComponent(comp, catalog, seenIds);
    rows.push({
      id: comp.id,
      standard: comp.standard,
      category: comp.category,
      sizes: stats.sizesCount,
      variants: stats.variants,
    });
  }

  printReport(rows);
  if (errors.length > 0) {
    process.exit(1);
  }
}

function printReport(rows) {
  const totalVariants = rows.reduce((s, r) => s + r.variants, 0);
  const totalSizes = rows.reduce((s, r) => s + r.sizes, 0);

  console.log("PraxisCAD Standard Components Validation");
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
    console.log("\nPASS: All catalog, schema, parameter, expression, and template checks succeeded.");
  }
}

main();
