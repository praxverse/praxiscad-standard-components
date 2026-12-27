# Open Component Format (OCF) Specification v1.0

**Status:** Draft 1.0.0  
**Steward:** Praxverse  
**Specification License:** Apache License 2.0 ([LICENSE-SPEC](LICENSE-SPEC))

---

## 1. Purpose & Design Principles

The **Open Component Format (OCF)** is a vendor-neutral, JSON-based open standard for publishing, exchanging, and instantiating mechanical and electro-mechanical standard components (fasteners, nuts, washers, pins, bearings, structural profiles, seals, and vendor hardware) across CAD systems, PLM/ERP tools, and robotics/physics simulators.

OCF is designed around five principles:
1. **Vendor-Neutral Core:** Core schema fields (`specVersion`, `standards`, `material`, `ports`, `geometry`, `sizes`) contain **no CAD-vendor-specific names**. Any CAD engine, manufacturer, or simulator can implement OCF without lock-in.
2. **Parametric First, Multi-Format Ready:** A single family defines hundreds of standard sizes in a few kilobytes of JSON, while allowing multiple geometry representations (parametric template, STEP AP242, STL/glTF mesh).
3. **Machine-Readable Mating Ports:** Every component family declares canonical coordinate frames and explicit geometric `ports` (planes, axes, points) so assemblies can auto-mate parts reliably across tools.
4. **SI Units Always:** All dimensional values in OCF documents **MUST** be expressed in **millimetres (`mm`)**, angles in **degrees (`deg`)**, and densities in **`kg/m³`**. Imperial/inch standards (e.g., ASME B18.3 `1/4-20`) retain their standard size designation string while storing exact millimetre dimensions.
5. **Safe Extensibility:** Vendor-specific metadata (such as CAD material IDs, ERP SKUs, or FEA overrides) **MUST** live inside the `extensions` object keyed by reverse-DNS namespace (e.g., `"com.praxverse"`), never by mutating core fields.

The key words **MUST**, **MUST NOT**, **SHOULD**, and **MAY** in this document are to be interpreted as described in RFC 2119.

---

## 2. Document Types

An OCF catalog repository consists of two JSON document types:

1. **Catalog Manifest (`catalog.json`)** — `"schema": "ocf.catalog/1"`, `"specVersion": "1.0.0"`  
   Root index of component families, publisher metadata, and schema links.
   Validated by [schemas/ocf-catalog-v1.schema.json](schemas/ocf-catalog-v1.schema.json).

2. **Component Sizes Table (`sizes.json`)** — `"schema": "ocf.sizes/1"`, `"specVersion": "1.0.0"`  
   Per-family standard designation, cross-standard equivalents, generic material specification, canonical mating `ports`, multi-format `geometry` references, and nominal dimensional rows (`sizes`).
   Validated by [schemas/ocf-sizes-v1.schema.json](schemas/ocf-sizes-v1.schema.json).

---

## 3. Canonical Coordinate Frame & Mating Ports

To ensure interoperability across CAD assemblies and physics engines, OCF defines canonical right-handed coordinate conventions (Z-up) and explicit `ports`:

| Category | Origin `[0, 0, 0]` | Primary Axis | Required `ports` |
| :--- | :--- | :--- | :--- |
| **Bolts & Screws** (hex, socket, button) | Under-head bearing face | Shank along **`-Z`**, head along **`+Z`** | `bearing_face` (plane, normal `[0,0,-1]`), `shank_axis` (axis, dir `[0,0,-1]`) |
| **Countersunk Screws** | Top flush face | Shank along **`-Z`**, countersink taper down from `Z = 0` | `flush_face` (plane, normal `[0,0,1]`), `shank_axis` (axis, dir `[0,0,-1]`) |
| **Nuts & Washers** | Bottom bearing face | Thickness along **`+Z`** | `bottom_face` (plane, normal `[0,0,-1]`), `bore_axis` (axis, dir `[0,0,1]`) |
| **Dowel Pins** | Bottom end face | Length along **`+Z`** | `bottom_face` (plane, normal `[0,0,-1]`), `pin_axis` (axis, dir `[0,0,1]`) |
| **Bearings** | Bottom face, bore center | Width along **`+Z`** | `bottom_face` (plane, normal `[0,0,-1]`), `bore_axis` (axis, dir `[0,0,1]`) |
| **Structural Extrusions** | Cross-section center at `Z = 0` | Length along **`+Z`** | `start_face` (plane, normal `[0,0,-1]`), `extrusion_axis` (axis, dir `[0,0,1]`) |

---

## 4. Generic Material Representation

Instead of vendor-specific material IDs, OCF `material` objects **SHOULD** specify universal engineering standards:

```json
"material": {
  "standard": "AISI 4140",
  "grade": "ISO 898-1 12.9",
  "category": "metal",
  "densityKgM3": 7850
}
```

Applications MAY map `material.standard` to their internal material database, or read an optional vendor hint under `extensions` (e.g., `extensions["com.praxverse"].materialId`).

---

## 5. Multi-Format Geometry References

An OCF family declares one or more geometry representations under `geometry`:

```json
"geometry": {
  "parametric": { "format": "praxiscad.part/1", "uri": "template.pcad" },
  "mesh": { "format": "stl", "uri": "preview.stl" }
}
```

- `parametric` (optional): Parametric CAD template whose named parameters match the keys in `sizes[*].params` (and `lengthParam` when present).
- `brep` (optional): Neutral B-rep file (e.g., `iso-10303-242` / STEP AP242).
- `mesh` (optional): Visual/preview mesh (`stl` or `glb`).

---

## 6. Namespacing & Extensions

- **Catalog IDs:** Short lowercase slugs (`iso-4762`) MAY be accompanied by a globally unique `urn` (e.g., `urn:ocf:org.iso:4762`, `urn:ocf:org.asme:b18.3`, `urn:ocf:com.praxverse:tslot-2020`) to prevent collisions across multi-vendor catalogs.
- **Extensions:** Both `catalog.json` and `sizes.json` accept an optional `extensions` object keyed by reverse-DNS domain (e.g., `"com.praxverse"`, `"com.vendor.erp"`). Conformant readers **MUST** ignore unknown extension keys.

---

## 7. Conformance Validation

Any catalog claiming OCF v1.0 conformance **MUST**:
1. Validate against `schemas/ocf-catalog-v1.schema.json` and `schemas/ocf-sizes-v1.schema.json`.
2. Ensure every `sizes[*].params` key (and `lengthParam` if set) exists in any declared `geometry.parametric` template.
3. Use positive finite millimetre values for all dimensions and lengths.
4. Keep core fields free of vendor-specific identifiers (placing vendor hints inside `extensions`).
