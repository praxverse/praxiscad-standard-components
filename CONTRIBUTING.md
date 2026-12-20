# Contributing to PraxisCAD Standard Components

Thank you for helping improve the PraxisCAD Standard Components library!

By submitting a pull request or patch to this repository, you agree to Section 4 (Contributions) of [LICENSE](LICENSE).

---

## Workflow: Fixing or Adding a Component

1. **Clone the repository:**
   ```bash
   git clone https://github.com/praxverse/praxiscad-standard-components.git
   cd praxiscad-standard-components
   ```

2. **Open `template.pcad` directly in PraxisCAD:**
   - Every `template.pcad` is a standard `praxiscad.part/1` file with named `parameters`.
   - Edit sketches, dimensions, chamfers, or features inside PraxisCAD and save back to `template.pcad`.
   - Keep parameter names in sync with `sizes.json`.

3. **Follow the Canonical Coordinate Convention** (for one-click assembly mating):
   - **Bolts & Screws:** Origin `[0, 0, 0]` on the **under-head bearing face** (countersunk: top flush face at `Z = 0`). Shank extends along **`-Z`** (`0` to `-length`); head extends along **`+Z`**. Axis = `Z`.
   - **Nuts & Washers:** Bottom bearing face at `Z = 0`, thickness along **`+Z`**. Axis = `Z`.
   - **Dowel Pins:** Bottom end at `Z = 0`, length along **`+Z`**. Axis = `Z`.
   - **Ball Bearings:** Bottom face at `Z = 0`, width along **`+Z`**, bore centered on `Z`.
   - **Structural Extrusions:** Cross-section centered at `(0, 0)` on `XY`, extruded along **`+Z`** from `0` to `length`.

4. **Check Standard Dimensions:**
   - All dimensions in `sizes.json` are stored in **millimetres (`mm`)**, including ASME inch standards (converted to exact mm, e.g., `1/4"` = `6.35 mm`).
   - Do not copy copyrighted text from ISO/DIN/ASME documents; only record factual nominal dimensions.

5. **Run the Validator:**
   ```bash
   node tools/validate.mjs
   ```

6. **Open a Pull Request:**
   - Describe which standard/size was fixed or added, and note the reference standard (e.g., `ISO 4762`, `ASME B18.3`).
   - Keep PRs clean and focused on one component family or fix per PR.
