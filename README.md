# PraxisCAD Standard Components — Open Component Format (OCF) v1.0

Official public library of parametric mechanical standard components for **PraxisCAD** by **Praxverse**, published as a reference implementation of the **Open Component Format (OCF) v1.0** open standard.

## Open Component Format (OCF) v1.0

**Open Component Format (OCF)** is a vendor-neutral, JSON-based open standard for publishing, exchanging, and instantiating mechanical and electro-mechanical standard components across CAD systems, PLM/ERP tools, and robotics/physics simulators.

- **Specification:** [SPEC.md](SPEC.md)
- **Catalog JSON Schema:** [schemas/ocf-catalog-v1.schema.json](schemas/ocf-catalog-v1.schema.json) (`ocf.catalog/1`, `specVersion: 1.0.0`)
- **Sizes JSON Schema:** [schemas/ocf-sizes-v1.schema.json](schemas/ocf-sizes-v1.schema.json) (`ocf.sizes/1`, `specVersion: 1.0.0`)

Key OCF v1.0 capabilities included across all 14 component families:
- **Globally Unique URNs & Cross-Standard Equivalency:** Every family carries a canonical `urn` (e.g., `urn:ocf:org.iso:4762`) and `standards` equivalents (e.g., `["ISO 4762", "DIN 912", "JIS B 1176"]`).
- **Canonical Coordinate Frames & Mating `ports`:** Explicit right-handed Z-up planes and axes (`bearing_face`, `flush_face`, `bottom_face`, `start_face`, `shank_axis`, `bore_axis`, `pin_axis`, `extrusion_axis`) for reliable auto-mating across tools.
- **Vendor-Neutral Engineering Materials:** Universal `material` definitions (`standard`, `grade`, `category`, `densityKgM3`) in SI units, with optional vendor hints isolated under `extensions` (e.g., `extensions["com.praxverse"].materialId`).
- **Multi-Format `geometry` References:** Parametric templates (`praxiscad.part/1`) paired with neutral preview meshes (`stl`) and extensible to STEP AP242 / glTF.

> **Dual Licensing:**
> - **OCF Specification & Schemas (`SPEC.md`, `schemas/ocf-*.schema.json`):** Licensed under the **Apache License 2.0** ([LICENSE-SPEC](LICENSE-SPEC)). Any CAD system, vendor, or simulator may implement OCF v1.0 freely.
> - **Standard Component Library (`catalog.json`, `*/sizes.json`, `*/template.pcad`, previews):** Owned by **Praxverse** and governed by the **PraxisCAD Standard Components License** ([LICENSE](LICENSE), [NOTICE](NOTICE)). Free to download, clone, and use with PraxisCAD for personal and commercial engineering designs.

---

## Visual Catalog Gallery

| Preview | Standard | Component | Sizes | Links |
| :---: | :--- | :--- | :---: | :--- |
| <a href="https://view.praxverse.com/components/iso-4762"><img src="./fasteners/iso-4762/preview.png" width="140" alt="ISO 4762 Preview"></a> | **ISO 4762** | Metric Socket Head Cap Screw | 11 sizes (133 variants) | [Folder](./fasteners/iso-4762/) · [3D STL](./fasteners/iso-4762/preview.stl) · [Praxverse 3D](https://view.praxverse.com/components/iso-4762) |
| <a href="https://view.praxverse.com/components/iso-10642"><img src="./fasteners/iso-10642/preview.png" width="140" alt="ISO 10642 Preview"></a> | **ISO 10642** | Metric Countersunk Socket Head Screw | 8 sizes (82 variants) | [Folder](./fasteners/iso-10642/) · [3D STL](./fasteners/iso-10642/preview.stl) · [Praxverse 3D](https://view.praxverse.com/components/iso-10642) |
| <a href="https://view.praxverse.com/components/iso-7380"><img src="./fasteners/iso-7380/preview.png" width="140" alt="ISO 7380 Preview"></a> | **ISO 7380** | Metric Button Head Socket Screw | 7 sizes (60 variants) | [Folder](./fasteners/iso-7380/) · [3D STL](./fasteners/iso-7380/preview.stl) · [Praxverse 3D](https://view.praxverse.com/components/iso-7380) |
| <a href="https://view.praxverse.com/components/iso-4017"><img src="./fasteners/iso-4017/preview.png" width="140" alt="ISO 4017 Preview"></a> | **ISO 4017** | Metric Hex Head Bolt | 9 sizes (99 variants) | [Folder](./fasteners/iso-4017/) · [3D STL](./fasteners/iso-4017/preview.stl) · [Praxverse 3D](https://view.praxverse.com/components/iso-4017) |
| <a href="https://view.praxverse.com/components/asme-b18-3"><img src="./fasteners/asme-b18-3/preview.png" width="140" alt="ASME B18.3 Preview"></a> | **ASME B18.3** | Inch Socket Head Cap Screw | 9 sizes (72 variants) | [Folder](./fasteners/asme-b18-3/) · [3D STL](./fasteners/asme-b18-3/preview.stl) · [Praxverse 3D](https://view.praxverse.com/components/asme-b18-3) |
| <a href="https://view.praxverse.com/components/asme-b18-2-1"><img src="./fasteners/asme-b18-2-1/preview.png" width="140" alt="ASME B18.2.1 Preview"></a> | **ASME B18.2.1** | Inch Hex Head Cap Screw | 5 sizes (39 variants) | [Folder](./fasteners/asme-b18-2-1/) · [3D STL](./fasteners/asme-b18-2-1/preview.stl) · [Praxverse 3D](https://view.praxverse.com/components/asme-b18-2-1) |
| <a href="https://view.praxverse.com/components/iso-4032"><img src="./nuts/iso-4032/preview.png" width="140" alt="ISO 4032 Preview"></a> | **ISO 4032** | Metric Hex Nut | 11 sizes (11 variants) | [Folder](./nuts/iso-4032/) · [3D STL](./nuts/iso-4032/preview.stl) · [Praxverse 3D](https://view.praxverse.com/components/iso-4032) |
| <a href="https://view.praxverse.com/components/iso-10511"><img src="./nuts/iso-10511/preview.png" width="140" alt="ISO 10511 Preview"></a> | **ISO 10511** | Metric Nyloc Prevailing Torque Hex Nut | 8 sizes (8 variants) | [Folder](./nuts/iso-10511/) · [3D STL](./nuts/iso-10511/preview.stl) · [Praxverse 3D](https://view.praxverse.com/components/iso-10511) |
| <a href="https://view.praxverse.com/components/iso-7089"><img src="./washers/iso-7089/preview.png" width="140" alt="ISO 7089 Preview"></a> | **ISO 7089** | Metric Plain Flat Washer | 11 sizes (11 variants) | [Folder](./washers/iso-7089/) · [3D STL](./washers/iso-7089/preview.stl) · [Praxverse 3D](https://view.praxverse.com/components/iso-7089) |
| <a href="https://view.praxverse.com/components/din-127"><img src="./washers/din-127/preview.png" width="140" alt="DIN 127 Preview"></a> | **DIN 127** | Metric Spring Lock Washer | 8 sizes (8 variants) | [Folder](./washers/din-127/) · [3D STL](./washers/din-127/preview.stl) · [Praxverse 3D](https://view.praxverse.com/components/din-127) |
| <a href="https://view.praxverse.com/components/iso-8734"><img src="./pins/iso-8734/preview.png" width="140" alt="ISO 8734 Preview"></a> | **ISO 8734** | Metric Parallel Dowel Pin | 9 sizes (80 variants) | [Folder](./pins/iso-8734/) · [3D STL](./pins/iso-8734/preview.stl) · [Praxverse 3D](https://view.praxverse.com/components/iso-8734) |
| <a href="https://view.praxverse.com/components/iso-15-6000"><img src="./bearings/iso-15-6000/preview.png" width="140" alt="ISO 15 Preview"></a> | **ISO 15** | Deep-Groove Ball Bearing | 16 sizes (16 variants) | [Folder](./bearings/iso-15-6000/) · [3D STL](./bearings/iso-15-6000/preview.stl) · [Praxverse 3D](https://view.praxverse.com/components/iso-15-6000) |
| <a href="https://view.praxverse.com/components/tslot-2020"><img src="./extrusions/tslot-2020/preview.png" width="140" alt="2020 T-Slot Preview"></a> | **2020 T-Slot** | 20x20 mm T-Slot Aluminum Extrusion | 1 size (12 variants) | [Folder](./extrusions/tslot-2020/) · [3D STL](./extrusions/tslot-2020/preview.stl) · [Praxverse 3D](https://view.praxverse.com/components/tslot-2020) |
| <a href="https://view.praxverse.com/components/tslot-4040"><img src="./extrusions/tslot-4040/preview.png" width="140" alt="4040 T-Slot Preview"></a> | **4040 T-Slot** | 40x40 mm T-Slot Aluminum Extrusion | 1 size (12 variants) | [Folder](./extrusions/tslot-4040/) · [3D STL](./extrusions/tslot-4040/preview.stl) · [Praxverse 3D](https://view.praxverse.com/components/tslot-4040) |

---

## Repository Structure

```text
praxiscad-standard-components/
├── SPEC.md                              # Open Component Format (OCF) v1.0 Specification
├── LICENSE-SPEC                         # Apache License 2.0 (for SPEC.md & OCF JSON Schemas)
├── LICENSE                              # PraxisCAD Standard Components License (Praxverse)
├── NOTICE                               # Ownership, trademark & standards attribution
├── CONTRIBUTING.md                      # How to clone, edit in PraxisCAD, validate & PR
├── catalog.json                         # OCF v1.0 master index (ocf.catalog/1)
├── schemas/
│   ├── ocf-catalog-v1.schema.json       # OCF v1.0 JSON Schema for catalog.json (Apache-2.0)
│   ├── ocf-sizes-v1.schema.json         # OCF v1.0 JSON Schema for sizes.json (Apache-2.0)
│   ├── catalog.schema.json              # Legacy catalog schema (backward compatibility)
│   └── sizes.schema.json                # Legacy sizes schema (backward compatibility)
├── tools/
│   ├── render-previews.mjs              # Zero-dependency isometric PNG renderer from preview.stl
│   └── validate.mjs                     # Zero-dependency OCF v1.0 & template validator
├── fasteners/
│   ├── iso-4762/                        # Metric Socket Head Cap Screw (M2–M20)
│   ├── iso-10642/                       # Metric Countersunk Socket Head Screw (M3–M16)
│   ├── iso-7380/                        # Metric Button Head Socket Screw (M3–M12)
│   ├── iso-4017/                        # Metric Hex Head Bolt / Full Thread (M3–M20)
│   ├── asme-b18-3/                      # Inch Socket Head Cap Screw (#4–1/2")
│   └── asme-b18-2-1/                    # Inch Hex Head Cap Screw (1/4"–1/2")
├── nuts/
│   ├── iso-4032/                        # Metric Hex Nut (M2–M20)
│   └── iso-10511/                       # Metric Prevailing Torque Nyloc Nut (M3–M16)
├── washers/
│   ├── iso-7089/                        # Metric Plain Flat Washer (M2–M20)
│   └── din-127/                         # Metric Spring Lock Washer (M3–M16)
├── pins/
│   └── iso-8734/                        # Metric Parallel Dowel Pin (Ø2–Ø16)
├── bearings/
│   └── iso-15-6000/                     # Deep-Groove Ball Bearings (608, 6000–6210)
└── extrusions/
    ├── tslot-2020/                      # 20×20 mm T-Slot Aluminum Extrusion
    └── tslot-4040/                      # 40×40 mm T-Slot Aluminum Extrusion
```

---

## How Each Family Works

Each component folder contains:
- **`template.pcad`** — A real, standalone parametric PraxisCAD part file (`praxiscad.part/1`) with sensible defaults so it opens immediately in PraxisCAD.
- **`sizes.json`** — An OCF v1.0 sizes table (`ocf.sizes/1`) with `urn`, cross-standard equivalents (`standards`), generic `material`, canonical mating `ports`, multi-format `geometry` references, `extensions`, and nominal `mm` dimension rows (`sizes`).
- **`preview.stl`** — Exact B-rep STL mesh exported by PraxisCAD for the default size (interactive 3D preview on GitHub).
- **`preview.png`** — Isometric 512×384 studio render generated from `preview.stl` via `node tools/render-previews.mjs`.
- **`README.md`** — Quick reference, coordinate convention, and direct viewer/desktop links.

### Viewing & Editing
- **In the browser:** Open any component or `.pcad` file in the Praxverse viewer (`https://view.praxverse.com`).
- **In PraxisCAD Desktop:** Clone this repository and open any `template.pcad` file directly in PraxisCAD to inspect, measure, or edit its parametric features.

---

## Validating Locally

Requires Node.js 18+ (zero external dependencies):

```bash
node tools/validate.mjs
```

---

## Contributing

Found a wrong dimension or want to improve a component template? See [CONTRIBUTING.md](CONTRIBUTING.md). All contributions are licensed to Praxverse under Section 4 of [LICENSE](LICENSE).
