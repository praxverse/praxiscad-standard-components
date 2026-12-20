# ISO 4017 — Metric Hex Head Bolt

Parametric PraxisCAD template for **ISO 4017** (metric hexagon head screws / full-thread bolts, M3–M20).

- **View in browser:** https://view.praxverse.com/components/iso-4017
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
