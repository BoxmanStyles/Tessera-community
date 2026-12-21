---
name: virga-game-assets
description: Produce efficient small game props and environment meshes using Sculta Studio and glTF.
---

# Game assets

Build in metres with a grounded, useful pivot. For an object that hinges or rotates, place its pivot at the intended axis. Preserve separate pieces for moving parts. Use meaningful part and material names.

- Plan the silhouette first. Add geometric detail where it affects the outline, then add material variation.
- A moderate segment count on cylinders, bevels and rounds is usually enough for small props. Check the displayed triangle total. Reduce topology only when the visible result and collisions remain suitable.
- Keep the visual model at real scale, avoiding accidental intersections and tiny disconnected polygons. Decide collision geometry and animation separately if the engine needs them.
- Prefer GLB. glTF uses metres and the Sculta exporter performs the coordinate conversion. Inspect orientation and scale in the game engine before replacing an earlier asset.
- Keep editable Sculta source alongside incremental exports so revisions remain possible.
