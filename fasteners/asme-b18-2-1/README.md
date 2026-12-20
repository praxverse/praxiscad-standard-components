# ASME B18.2.1 — Inch Hex Head Cap Screw

Parametric PraxisCAD template for **ASME B18.2.1** (unified inch hexagon head cap screws, 1/4-20 to 1/2-13). All nominal dimensions in `sizes.json` are converted to millimetres (`mm`).

- **View in browser:** https://view.praxverse.com/components/asme-b18-2-1
- **Template:** [template.pcad](template.pcad)
- **Dimensions:** [sizes.json](sizes.json)

## Coordinate Convention

- Origin `[0, 0, 0]` on the under-head bearing face.
- Shank extends along **`-Z`** (`0` to `-length`).
- Hexagon head extends along **`+Z`** (`0` to `+k`).

## Parameters

| Parameter | Meaning |
|---|---|
| `d` | Nominal shank diameter (mm) |
| `s` | Hexagon head width across flats (mm) |
| `k` | Hexagon head height (mm) |
| `length` | Nominal length under head (mm) |
