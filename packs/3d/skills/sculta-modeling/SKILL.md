---
name: virga-sculta-modeling
description: Build, edit and inspect declarative Sculta-Pipe meshes and materials within Virga Sculta Studio.
---

# Sculta modeling

Use the Studio's Sculta 0.4.7 renderer with a complete script each iteration. Define named parts using assignments and pipes. Temporary construction geometry can use underscore-prefixed names. Keep assemblies separated if parts require different materials or movement.

- Choose the unit and real dimensions before modeling. Geometry coordinates are Z-up. Use the selected unit consistently.
- Place primitives with `at=(x,y,z)` or `z0=Z`. Example: `base = box(0.2, 0.1, 0.01, z0=0)`.
- Use `| cut(cyl(...))` for a hole that crosses both faces. Extend cutters beyond the target solid and avoid coincident surfaces. Prefer simple primitives with bounded segment counts.
- Apply materials using the documented `mat` operation. Choose the color and metallic/roughness factors with the intended material in mind.
- Keep independent parts and all prior unrelated changes when revising a scene.
- Call `sculta.render` with the complete script and chosen view. Review diagnostics and the updated native or interactive preview. Fix geometry issues before exporting.

Within Virga, import files using the Studio picker. Only the active reference name is available to `load()`. Never request arbitrary filesystem paths.

Reference: [Sculta 0.4.7 reference](https://github.com/wrong-nebula/sculta/tree/v0.4.7/docs/reference).
