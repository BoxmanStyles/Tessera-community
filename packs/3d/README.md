# Sculta Studio

The downloadable Virga module uses an isolated native Sculta 0.4.7 engine to evaluate Sculta-Pipe geometry. Its UI provides AI provider/model selection, prompt and image references, import of a GLB/OBJ/STL mesh, editable scripts, interactive GLB preview, PNG preview and exports using approved bridge actions.

Sculta is a separate GPL-3.0 dependency from [the official project](https://github.com/wrong-nebula/sculta). The optional pack contains original Virga UI and Three.js viewer code. The engine is fetched and validated separately; this repository does not include its executable.

## Host bridge

- `ai` with `provider`, `model`, `prompt`, and `images` (base64 file objects containing name, mime and data). Returns `{text}`.
- `sculta.render` with script, format, unit, view and optional reference (a base64 GLB/OBJ/STL file). The result contains model (GLB), preview (PNG), export (selected format), name, mime and diagnostics.
- `export` with name, mime and data opens Virga's save workflow.
- MCP action `sculta.render` generates the scene and updates the Studio, replying with compact diagnostics. It uses a reference already selected in the UI and accepts script, format, unit and view.

The original skills directory supplies guidance for geometry and materials, game assets, fabrication and references. The AI prompt embeds the key practices directly and the manifest exposes them to agents.
