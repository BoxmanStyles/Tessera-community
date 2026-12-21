---
name: virga-print-ready
description: Prepare watertight mechanical geometry and printable model exports from Sculta Studio.
---

# Print-ready geometry

Choose millimetres and real target dimensions. Model volumes, not just surfaces. Consider the intended nozzle size, layer orientation, support demands and material-specific tolerances when supplied by the user.

- Use through-cut holes with cutters extending beyond the body, and allow meaningful wall thickness.
- Make mating clearance explicit. Keep separate moving pieces in the scene rather than merging them.
- Inspect the model in multiple views. Check diagnostic output for non-manifold boundaries, and revise geometry if needed.
- Use STL for straightforward slicer import and verify the assumed millimetre scale. 3MF carries units. STEP is useful for downstream CAD edits when supported.
- Check the exported part in a slicer for thin walls and floating islands before printing. The Studio preview alone cannot validate every slicer's support or material settings.
