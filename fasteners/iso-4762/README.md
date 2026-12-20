# ISO 4762 — Metric Socket Head Cap Screw

Parametric PraxisCAD template for **ISO 4762** (metric hexagon socket head cap screws, M2–M20).

- **View in browser:** https://view.praxverse.com/components/iso-4762
- **Template:** [template.pcad](template.pcad)
- **Dimensions:** [sizes.json](sizes.json)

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
