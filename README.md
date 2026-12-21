# Virga Community

Optional, independently installed modules for Virga. The base application does not ship their code, and every profile selects its own modules.

## Build
Install dependencies with `npm ci`, run `npm run build -- v1.0.0`. Upload the four .virgamodule files and registry.json to the corresponding release. Registry entries pin a package SHA-256, size and manifest. A module package is JSON with api, manifest and a self-contained HTML string.

- Sculta Studio uses the official Windows x64 Sculta engine (GPL-3.0, upstream https://github.com/wrong-nebula/sculta) downloaded separately on first render.
- Image Studio connects to a local ComfyUI server and installed image checkpoints (https://github.com/Comfy-Org/ComfyUI). Optional text planning uses the user's selected AI provider.
- PDF Studio supports local editing with PDF-lib and PDF.js. Additional conversions use a separately installed local Stirling PDF server (https://github.com/Stirling-Tools/Stirling-PDF).
- Interface Customization accepts declarative theme tokens and applies them to Virga.

## Submit a module
Open an issue with the proposed module name, purpose, source code repository, license, requested capabilities and instructions to reproduce it. Do not include credentials or personal files. Local modules may use HTML, CSS, JavaScript and the export file dialog. The application runs them in an opaque-origin sandbox with a restricted bridge; native integrations are reserved for reviewed modules. A reviewed contribution is not published until approved by the maintainer.
