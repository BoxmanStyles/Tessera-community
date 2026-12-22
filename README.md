# Tessera Community

Optional, independently installed modules for Tessera (formerly Virga), and the reviewed catalog of Forum, its community. The base application does not ship their code, and every profile selects its own modules.

## Build
Install dependencies with `npm ci`, run `npm run build -- v1.0.0`. Upload the four .virgamodule files and registry.json to the corresponding release. Registry entries pin a package SHA-256, size and manifest. A module package is JSON with api, manifest and a self-contained HTML string.

- Sculta Studio uses the official Windows x64 Sculta engine (GPL-3.0, upstream https://github.com/wrong-nebula/sculta) downloaded separately on first render.
- Image Studio connects to a local ComfyUI server and installed image checkpoints (https://github.com/Comfy-Org/ComfyUI). Optional text planning uses the user's selected AI provider.
- PDF Studio supports local editing with PDF-lib and PDF.js. Additional conversions use a separately installed local Stirling PDF server (https://github.com/Stirling-Tools/Stirling-PDF).
- Interface Customization accepts declarative theme tokens and applies them to Virga.

## Forum catalog
Forum, inside Tessera, reads `forum/catalog.json`. Projects are approved by pull request.

- `forum/entries/<id>.json`: one approved project. Each request changes only one file.
- `forum/revoked.json`: blocked projects or versions, with the reason. Tessera turns them off.
- `forum/featured.json`: featured ids, in order.
- `forum/catalog.json`: the index. The *Forum index* workflow writes it; don't edit it by hand.

See [CONTRIBUTING.md](CONTRIBUTING.md) to publish a project.

## Submit a module without Forum
Open an issue with the proposed module name, purpose, source code repository, license, requested capabilities and instructions to reproduce it. Do not include credentials or personal files. Local modules may use HTML, CSS, JavaScript and the export file dialog. The application runs them in an opaque-origin sandbox with a restricted bridge; native integrations are reserved for reviewed modules. A reviewed contribution is not published until approved by the maintainer.
