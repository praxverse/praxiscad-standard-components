# ASME B18.3 — Inch Socket Head Cap Screw

Parametric PraxisCAD template for **ASME B18.3** (unified inch hexagon socket head cap screws, #4-40 to 1/2-13). All nominal dimensions in `sizes.json` are converted to millimetres (`mm`).

[![Inch Socket Head Cap Screw Preview](./preview.png)](https://view.praxverse.com/components/asme-b18-3)

- **[View Interactive 3D on Praxverse](https://view.praxverse.com/components/asme-b18-3)**
- **[Quick 3D Preview on GitHub](./preview.stl)**
- **[Open in PraxisCAD Desktop](praxiscad://standard/asme-b18-3)**
- **[Inspect template.pcad](./template.pcad)** | **[View sizes.json](./sizes.json)**

## Coordinate Convention

- Origin `[0, 0, 0]` on the under-head bearing face.
- Shank extends along **`-Z`** (`0` to `-length`).
- Cylindrical head extends along **`+Z`** (`0` to `+k`).

## Parameters

| Parameter | Meaning |
|---|---|
| `d` | Nominal shank diameter (mm) |
| `dk` | Head diameter (mm) |
| `k` | Head height (mm) |
| `s` | Hexagon socket across flats (mm) |
| `t` | Socket depth (mm) |
| `length` | Nominal length under head (mm) |
