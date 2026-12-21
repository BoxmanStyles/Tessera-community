# Image Studio

Optional Virga community module for locally generated images and storyboards. It is distributed separately from the main application.

Start a local [ComfyUI](https://github.com/comfyanonymous/ComfyUI) installation (default port 8188) with a supported SD/SDXL checkpoint in its checkpoint library. The module queries the checkpoint list and creates workflows using built-in nodes. Connection and image generation use Virga's constrained local bridge. GPU jobs are submitted concurrently and ComfyUI manages scheduling.

The AI director can use Virga's configured Claude Code, Codex, Antigravity, local and free providers for prompt and sequence planning. The selected ComfyUI checkpoint renders images. The module supports individual or batch text-to-image and reference transformations, an optional draft render, PNG/JPEG/WebP export, and Board integration. See [SKILLS.md](SKILLS.md) for original guidance and MCP tool usage.

The sandboxed package does not include ComfyUI, AI models or custom executable nodes.
