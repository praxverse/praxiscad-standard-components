# PraxisCAD Standard Components

Official public library of parametric mechanical standard components for **PraxisCAD** by **Praxverse**.

Every component family in this repository is defined using **native PraxisCAD `.pcad` templates** paired with **standard dimension tables (`sizes.json`)** — so anyone can inspect dimensions, open a template directly in PraxisCAD to fix or improve geometry, and submit a pull request.

> **License:** Owned by **Praxverse**. All rights reserved. Free to download, clone, and use with PraxisCAD for personal and commercial engineering designs. See [LICENSE](LICENSE) and [NOTICE](NOTICE) for full terms.

---

## Repository Structure

```text
praxiscad-standard-components/
├── LICENSE                      # PraxisCAD Standard Components License (Praxverse)
├── NOTICE                       # Ownership, trademark & standards attribution
├── CONTRIBUTING.md              # How to clone, edit in PraxisCAD, validate & PR
├── catalog.json                 # Master index of all component families
├── schemas/
│   ├── catalog.schema.json      # JSON Schema for catalog.json
│   └── sizes.schema.json        # JSON Schema for per-family sizes.json
├── tools/
│   └── validate.mjs             # Zero-dependency schema & parameter validator
├── fasteners/
│   ├── iso-4762/                # Metric Socket Head Cap Screw (M2–M20)
│   ├── iso-10642/               # Metric Countersunk Socket Head Screw (M3–M16)
│   ├── iso-7380/                # Metric Button Head Socket Screw (M3–M12)
│   ├── iso-4017/                # Metric Hex Head Bolt / Full Thread (M3–M20)
│   ├── asme-b18-3/              # Inch Socket Head Cap Screw (#4–1/2")
│   └── asme-b18-2-1/            # Inch Hex Head Cap Screw (1/4"–1/2")
├── nuts/
│   ├── iso-4032/                # Metric Hex Nut (M2–M20)
│   └── iso-10511/               # Metric Prevailing Torque Nyloc Nut (M3–M16)
├── washers/
│   ├── iso-7089/                # Metric Plain Flat Washer (M2–M20)
│   └── din-127/                 # Metric Spring Lock Washer (M3–M16)
├── pins/
│   └── iso-8734/                # Metric Parallel Dowel Pin (Ø2–Ø16)
├── bearings/
│   └── iso-15-6000/             # Deep-Groove Ball Bearings (608, 6000–6210)
└── extrusions/
    ├── tslot-2020/              # 20×20 mm T-Slot Aluminum Extrusion
    └── tslot-4040/              # 40×40 mm T-Slot Aluminum Extrusion
```

---

## How Each Family Works

Each component folder contains:
- **`template.pcad`** — A real, standalone parametric PraxisCAD part file (`praxiscad.part/1`) with sensible defaults so it opens immediately in PraxisCAD.
- **`sizes.json`** — Standard nominal dimensions (`praxiscad.standard-sizes/1`) mapping each size (e.g., `M6`) and standard lengths (e.g., `10..60 mm`) to the template's parameters.
- **`README.md`** — Quick reference, coordinate convention, and direct viewer link.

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
