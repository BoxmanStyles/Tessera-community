# Image Studio skills

Practical guidance for a Virga agent directing and generating images. This guide is original to the module and contains no executable instructions or third-party scripts.

## Image direction

- Ask for the asset purpose when it affects generation: concept art, texture reference, product visual, storyboard, presentation or print.
- Translate the brief into a concrete subject, camera position, framing, environment, light, palette, surface finish and image dimensions. Preserve intentional omissions.
- Phrase the wanted image directly. Keep negatives short and specific to artifacts the user wants removed.
- Select a compatible installed Stable Diffusion or SDXL checkpoint. Use the canvas dimensions appropriate for that model and its available GPU memory.
- Iterate one variable at a time and record the checkpoint, prompt, negative prompt, generation dimensions, steps, CFG and seed when reproducing a successful result.

## Reference editing

- Preserve the original reference unchanged. Use a reference with the same general aspect ratio as the requested crop.
- Use lower transformation strength to preserve structure and higher strength for a more substantial variation. Evaluate a draft before the final image.
- The studio rotates references across generated images. Combining distinct references into a single image may require a more specialized workflow outside this pack.
- When choosing an online AI director, verify that the user permits its access to the reference images. Local ComfyUI performs rendering. Cloud directors need access only to the context needed to draft or revise the prompt.
- Prefer standard built-in ComfyUI nodes. Do not instruct a user to install unreviewed nodes or download executable assets.

## Storyboard continuity

- Establish a compact visual specification first: subject identifying details, wardrobe, set, dominant colors, lighting, and orientation.
- Give each shot its own explicit camera angle and action while repeating the continuity anchors. List shots in narrative order and avoid relying on ambiguous pronouns.
- For the same setting and subject, follow a generated reference, reuse compatible generation settings, and inspect variations individually. A fixed seed helps reproduce a setup but does not guarantee consistent identity.
- Use a draft to judge composition and readability at thumbnail size. Render selected variants at final dimensions. Send the finished ordered shots and their descriptions to Board only when requested.
- Retain the text for shot descriptions and identify intentional discontinuities or transitions.

## Review and delivery

- Inspect for unwanted text, deformed objects, geometry, duplicated details, inconsistent color, visible seams, excessive blur, and confusing silhouette.
- Retain a lossless PNG master. Use WebP for compact previews and JPEG where appropriate for photographic deliverables. JPEG is not suitable when transparency is needed.
- Verify the exported artifact opens, preserve orientation, dimensions and source prompts, and report generation failures honestly.

## Agent tools

With this installed module open, use the Virga community MCP bridge.

- `image.plan` accepts a brief, provider, model, count and optional sequence boolean. It drafts editable prompts.
- `image.generate` accepts prompt or shots, compatible checkpoint, dimensions, seed, count (1–6), negative prompt, steps, CFG, draft option and optional references. Start the job and check `image.status` until completion or error.
- `image.storyboard` sends selected completed results to the active Board. The `board: true` generation option requests this when every render has settled and at least one result succeeded.
- `image.status` returns progress, names, seeds and errors without transferring generated image bytes to the agent.

ComfyUI must be running locally with a compatible checkpoint installed. See the [built-in nodes overview](https://docs.comfy.org/built-in-nodes/overview), [workflow dependencies](https://docs.comfy.org/basic-concepts/dependencies) and [developer API documentation](https://docs.comfy.org/development/overview).
