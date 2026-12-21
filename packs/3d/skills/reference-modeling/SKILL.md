---
name: virga-reference-modeling
description: Use reference images or imported GLB, OBJ and STL meshes as inputs for geometry and material revisions.
---

# Reference modeling

Use a provided image to infer the bounding proportions, major surfaces, silhouette and local details. Select a known measurement if the user has given one, and treat other dimensions as estimates. Multiple images of different sides reduce ambiguity.

- Plan the main volumes and their orientation before small details. Use simple named geometry first.
- For an imported mesh, use only the reference path supplied by the Studio, for example `load("reference.glb")`. Preserve the full source shape unless a change requires removing or adding geometry.
- Choose material factors for appearance changes. Material-factor adjustment is appropriate for color, metallic character and roughness. Recovering a baked texture or a detailed organic sculpt from photos requires a different reconstruction workflow.
- Keep copies of source scripts and exported revisions. Check the native preview and use the interactive camera to examine occluded parts before accepting the final result.
