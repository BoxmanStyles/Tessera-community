const translations = {
  en: {
    title: "Image Studio", subtitle: "Create individual images and connected sequences.",
    disconnected: "Disconnected", connected: "Connected", connecting: "Connecting…",
    port: "Port", connect: "Connect ComfyUI", settings: "Generation settings",
    checkpoint: "Image model (checkpoint)", connectFirst: "Connect to load models",
    checkpointHint: "Uses a supported Stable Diffusion or SDXL checkpoint installed in ComfyUI.",
    noModels: "No compatible checkpoints found", width: "Width", height: "Height", steps: "Steps",
    guidance: "Guidance (CFG)", batch: "Images / shots", seed: "Seed (optional)", draft: "Quick draft preview (extra render)",
    negative: "Negative prompt", negativePlaceholder: "Elements to avoid",
    references: "Reference images", attach: "Add references", refsHint: "Up to 3 images, 3 MB each. Each generated image uses one reference in rotation.",
    strength: "Transformation strength", director: "AI director", provider: "Provider",
    local: "Local model", free: "Free API", model: "Model (optional)", modelPlaceholder: "Use the provider's default",
    directorHint: "Directs prompts and storyboards using your chosen agent. ComfyUI renders the images.",
    refine: "Refine prompt", plan: "Plan sequence", preview: "Preview", board: "Send to Board",
    empty: "Generated images appear here as each job finishes.", prompt: "Describe your image or storyboard",
    promptPlaceholder: "Subject, composition, lighting, material, mood…", shots: "Sequence prompts (one per line)",
    generate: "Generate images", working: "Generating…", export: "Export", remove: "Remove reference",
    selected: "Include on Board", shot: "Image", ready: "Ready", submitting: "Submitting…",
    render: "Waiting for ComfyUI output…", draftRender: "Rendering draft…", draftReady: "Draft preview · rendering final",
    failed: "Generation failed", completed: "Completed", progress: "finished", noPrompt: "Write a prompt or sequence first.",
    referenceError: "Use PNG, JPEG or WebP images no larger than 3 MB.", refLimit: "A maximum of three references can be used.",
    aiWorking: "Preparing with the AI director…", aiDone: "AI direction ready. Review the editable prompts.",
    planError: "The AI response did not contain a valid list of shots. Try again or enter prompts manually.",
    exportDone: "Export complete.", boardDone: "Selected images were sent to the Board.",
    missingBridge: "Open this module inside Virga.", portError: "Use a port between 1024 and 65535.",
    timeout: "ComfyUI did not return an output in time. Check the ComfyUI queue.",
    missingOutput: "The job completed without an image output.",
    unavailable: "Unable to connect. Start your local ComfyUI server and try again.",
    planCount: "A sequence must contain between one and six prompts.",
    renderLimit: "Choose a supported checkpoint and valid generation settings.",
  },
  es: {
    title: "Estudio de imágenes", subtitle: "Crea imágenes individuales y secuencias conectadas.",
    disconnected: "Desconectado", connected: "Conectado", connecting: "Conectando…",
    port: "Puerto", connect: "Conectar ComfyUI", settings: "Ajustes de generación",
    checkpoint: "Modelo de imagen (checkpoint)", connectFirst: "Conecta para cargar modelos",
    checkpointHint: "Utiliza un checkpoint compatible de Stable Diffusion o SDXL instalado en ComfyUI.",
    noModels: "No se encontraron checkpoints compatibles", width: "Ancho", height: "Alto", steps: "Pasos",
    guidance: "Guía (CFG)", batch: "Imágenes / tomas", seed: "Semilla (opcional)", draft: "Borrador rápido (render adicional)",
    negative: "Prompt negativo", negativePlaceholder: "Elementos que quieres evitar",
    references: "Imágenes de referencia", attach: "Añadir referencias", refsHint: "Hasta 3 imágenes de 3 MB cada una. Cada resultado usa una referencia por turno.",
    strength: "Intensidad de la transformación", director: "Dirección con IA", provider: "Proveedor",
    local: "Modelo local", free: "API gratuita", model: "Modelo (opcional)", modelPlaceholder: "Usar el modelo predeterminado del proveedor",
    directorHint: "Dirige prompts y storyboards con el agente que elijas. ComfyUI renderiza las imágenes.",
    refine: "Refinar prompt", plan: "Planificar secuencia", preview: "Previsualización", board: "Enviar al Board",
    empty: "Las imágenes aparecen aquí a medida que terminan.", prompt: "Describe tu imagen o storyboard",
    promptPlaceholder: "Sujeto, composición, iluminación, material, atmósfera…", shots: "Prompts de la secuencia (uno por línea)",
    generate: "Generar imágenes", working: "Generando…", export: "Exportar", remove: "Eliminar referencia",
    selected: "Incluir en el Board", shot: "Imagen", ready: "Listo", submitting: "Enviando…",
    render: "Esperando la imagen de ComfyUI…", draftRender: "Renderizando borrador…", draftReady: "Borrador · renderizando la imagen final",
    failed: "Falló la generación", completed: "Completado", progress: "finalizadas", noPrompt: "Escribe primero un prompt o una secuencia.",
    referenceError: "Usa imágenes PNG, JPEG o WebP de hasta 3 MB.", refLimit: "Puedes usar hasta tres referencias.",
    aiWorking: "Preparando con el director de IA…", aiDone: "Dirección de IA lista. Revisa los prompts editables.",
    planError: "La respuesta de IA no incluyó una lista de tomas válida. Vuelve a intentarlo o escribe los prompts manualmente.",
    exportDone: "Exportación completada.", boardDone: "Se enviaron las imágenes seleccionadas al Board.",
    missingBridge: "Abre este módulo dentro de Virga.", portError: "Utiliza un puerto entre 1024 y 65535.",
    timeout: "ComfyUI tardó demasiado en devolver una imagen. Comprueba su cola de tareas.",
    missingOutput: "La tarea terminó sin una imagen de salida.",
    unavailable: "No se pudo conectar. Inicia tu servidor local de ComfyUI y vuelve a intentarlo.",
    planCount: "La secuencia debe contener entre uno y seis prompts.",
    renderLimit: "Elige un checkpoint compatible y ajustes de generación válidos.",
  },
};

const $ = (id) => document.getElementById(id);
let language = String(window.virga?.locale || navigator.language).startsWith("es") ? "es" : "en";
const t = (key) => translations[language][key] || key;
let connected = false;
let activePort = 8188;
let busy = false;
let connecting = false;
let directing = false;
let boardBusy = false;
let references = [];
let jobs = [];
let agentRun = null;
const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

function localize() {
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll("[data-i18n]")) {
    element.textContent = t(element.dataset.i18n);
  }
  for (const element of document.querySelectorAll("[data-placeholder]")) {
    element.placeholder = t(element.dataset.placeholder);
  }
}

async function call(action, args) {
  if (typeof window.virga?.call !== "function") throw new Error(t("missingBridge"));
  return window.virga.call(action, args);
}

function comfy(action, port, args = {}) {
  return call("comfy", { action, port, args });
}

function notice(message) {
  $("notice").textContent = String(message || "");
}

function errorMessage(error) {
  return String(error?.message || error).slice(0, 800);
}

function setConnection(statusKey) {
  $("engine-status").textContent = t(statusKey);
  $("engine-status").classList.toggle("connected", statusKey === "connected");
}

function syncButtons() {
  const starting = agentRun?.phase === "starting";
  $("connect").disabled = busy || connecting || starting;
  $("port").disabled = busy || connecting || starting;
  $("generate").disabled = !connected || !$("checkpoint").value || busy || directing || connecting || boardBusy || starting;
  $("generate").textContent = t(busy ? "working" : "generate");
  $("refine").disabled = busy || directing || starting;
  $("plan").disabled = busy || directing || starting;
  $("board").disabled = boardBusy || busy || starting || !jobs.some((job) => job.result && job.checkbox.checked);
  $("references").disabled = busy || directing || starting || references.length >= 3;
}

function checkpointNames(response) {
  const raw = response?.checkpoints || response?.models || response?.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0] || response;
  if (!Array.isArray(raw)) return [];
  return raw.filter((name) => typeof name === "string" && name.length > 0 && name.length < 500);
}

function setCheckpoints(names, previous) {
  const select = $("checkpoint");
  select.replaceChildren();
  if (!names.length) {
    const option = new Option(t(connected ? "noModels" : "connectFirst"), "");
    select.add(option);
  } else {
    for (const name of names) select.add(new Option(name, name));
    if (names.includes(previous)) select.value = previous;
  }
}

async function connect() {
  if (connecting || busy) return;
  const port = Number($("port").value);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    notice(t("portError"));
    return;
  }
  const previous = $("checkpoint").value;
  connecting = true;
  connected = false;
  setConnection("connecting");
  syncButtons();
  try {
    const status = await comfy("status", port);
    if (status?.connected === false || status?.ok === false || status?.available === false) throw new Error(t("unavailable"));
    const names = checkpointNames(await comfy("checkpoints", port));
    activePort = port;
    connected = true;
    setConnection("connected");
    setCheckpoints(names, previous);
    notice(names.length ? "" : t("noModels"));
  } catch (error) {
    setConnection("disconnected");
    setCheckpoints([], "");
    notice(t("unavailable") + " " + errorMessage(error));
  } finally {
    connecting = false;
    syncButtons();
  }
}

function toBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function imageUrl(image) {
  return "data:" + image.mime + ";base64," + image.data;
}

function renderReferences() {
  $("reference-list").replaceChildren();
  for (const reference of references) {
    const item = document.createElement("div");
    item.className = "reference-item";
    const img = new Image();
    img.src = imageUrl(reference);
    img.alt = reference.name;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "×";
    button.title = t("remove");
    button.setAttribute("aria-label", t("remove") + " " + reference.name);
    button.addEventListener("click", () => {
      if (busy || directing || agentRun?.phase === "starting") return;
      references = references.filter((entry) => entry !== reference);
      renderReferences();
      syncButtons();
    });
    item.append(img, button);
    $("reference-list").append(item);
  }
}

async function addReferences(event) {
  const files = [...event.target.files];
  event.target.value = "";
  for (const file of files) {
    if (references.length >= 3) {
      notice(t("refLimit"));
      break;
    }
    if (!Object.values(MIME).includes(file.type) || file.size > 3 * 1024 * 1024 || !file.size) {
      notice(t("referenceError"));
      continue;
    }
    try {
      const data = await toBase64(file);
      const reference = { name: file.name.slice(0, 120), mime: file.type, data };
      const img = new Image();
      img.src = imageUrl(reference);
      await img.decode();
      if (img.naturalWidth * img.naturalHeight > 24_000_000) throw new Error(t("referenceError"));
      if (references.length < 3) references.push(reference);
    } catch (_) {
      notice(t("referenceError"));
    }
  }
  renderReferences();
  syncButtons();
}

function number(id, min, max) {
  const value = Number($(id).value);
  if (!Number.isFinite(value) || value < min || value > max) throw new Error(t("renderLimit"));
  return value;
}

function promptsForBatch() {
  const shots = $("shots").value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (shots.length > 6) throw new Error(t("planCount"));
  if (shots.length) return shots;
  const prompt = $("prompt").value.trim();
  if (!prompt) throw new Error(t("noPrompt"));
  return Array.from({ length: Math.floor(number("count", 1, 6)) }, () => prompt);
}

function randomSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

function configuration() {
  return {
    port: activePort,
    checkpoint: $("checkpoint").value,
    width: Math.floor(number("width", 512, 1536)),
    height: Math.floor(number("height", 512, 1536)),
    steps: Math.floor(number("steps", 1, 50)),
    cfg: number("cfg", 1, 15),
    denoise: number("denoise", .1, 1),
    negative: $("negative").value.trim().slice(0, 8000),
    seed: $("seed").value === "" ? randomSeed() : Math.floor(number("seed", 0, 4294967295)),
    draft: $("draft").checked,
    references: references.slice(),
  };
}

function workflow(config, job, reference, draft) {
  const scale = draft ? Math.min(1, 768 / Math.max(config.width, config.height)) : 1;
  const width = Math.max(64, Math.floor(config.width * scale / 8) * 8);
  const height = Math.max(64, Math.floor(config.height * scale / 8) * 8);
  const graph = {
    "1": { class_type: "CheckpointLoaderSimple", inputs: { ckpt_name: config.checkpoint } },
    "2": { class_type: "CLIPTextEncode", inputs: { clip: ["1", 1], text: job.prompt } },
    "3": { class_type: "CLIPTextEncode", inputs: { clip: ["1", 1], text: config.negative } },
    "4": reference
      ? { class_type: "LoadImage", inputs: { image: reference } }
      : { class_type: "EmptyLatentImage", inputs: { width, height, batch_size: 1 } },
    "5": { class_type: "KSampler", inputs: {
      model: ["1", 0], positive: ["2", 0], negative: ["3", 0],
      latent_image: reference ? ["9", 0] : ["4", 0],
      seed: job.seed, steps: draft ? Math.min(8, config.steps) : config.steps, cfg: config.cfg,
      sampler_name: "euler", scheduler: "normal", denoise: reference ? config.denoise : 1,
    } },
    "6": { class_type: "VAEDecode", inputs: { samples: ["5", 0], vae: ["1", 2] } },
    "7": { class_type: "SaveImage", inputs: { images: ["6", 0], filename_prefix: draft ? "Virga-draft" : "Virga" } },
  };
  if (reference) {
    graph["8"] = { class_type: "ImageScale", inputs: { image: ["4", 0], upscale_method: "lanczos", width, height, crop: "center" } };
    graph["9"] = { class_type: "VAEEncode", inputs: { pixels: ["8", 0], vae: ["1", 2] } };
  }
  return graph;
}

async function uploadReference(config, reference) {
  const extension = reference.mime === "image/jpeg" ? "jpg" : reference.mime.split("/")[1];
  const name = "Virga-reference-" + randomSeed() + "." + extension;
  const response = await comfy("upload", config.port, { name, data: reference.data, mime: reference.mime });
  const filename = response?.name || response?.filename;
  if (typeof filename !== "string" || !filename || filename.includes("/") || filename.includes("\\") || filename === "." || filename === "..") throw new Error("Invalid ComfyUI upload response");
  const subfolder = typeof response.subfolder === "string" ? response.subfolder : "";
  if (subfolder.startsWith("/") || subfolder.split(/[\\/]/).some((part) => part === "..")) throw new Error("Invalid ComfyUI upload folder");
  return subfolder ? subfolder + "/" + filename : filename;
}

function statusLine(job, text, spinner) {
  job.state.textContent = text;
  job.spinner.hidden = !spinner;
}

function resultImage(job, image, alt) {
  const img = new Image();
  img.alt = alt;
  img.src = imageUrl(image);
  job.visual.replaceChildren(img);
}

async function renderOutput(config, job, reference, draft) {
  const response = await comfy("submit", config.port, { workflow: workflow(config, job, reference, draft) });
  const id = response?.prompt_id || response?.id;
  if (typeof id !== "string" || !id) throw new Error("ComfyUI did not return a prompt ID");
  statusLine(job, t(draft ? "draftRender" : job.draftResult ? "draftReady" : "render"), true);
  const deadline = Date.now() + 10 * 60 * 1000;
  let output;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 1400));
    const history = await comfy("history", config.port, { id, prompt_id: id });
    const entry = history?.[id] || history;
    if (entry?.status?.status_str === "error" || entry?.status?.status_str === "execution_error") {
      throw new Error(t("failed"));
    }
    output = Object.values(entry?.outputs || {}).flatMap((node) => node.images || []).find((image) => image?.filename);
    if (output) break;
    if (entry?.status?.completed) throw new Error(t("missingOutput"));
  }
  if (!output) throw new Error(t("timeout"));
  const responseImage = await comfy("view", config.port, {
    filename: output.filename, subfolder: output.subfolder || "", type: output.type || "output",
  });
  const data = responseImage?.data;
  const mime = MIME[String(output.filename).split(".").pop().toLowerCase()] || "image/png";
  if (typeof data !== "string" || !data || data.length > 30 * 1024 * 1024 || !/^[A-Za-z0-9+/=]+$/.test(data)) {
    throw new Error("Invalid ComfyUI image response");
  }
  return { data, mime };
}

function updateProgress() {
  const finished = jobs.filter((job) => job.finished).length;
  $("progress").max = Math.max(1, jobs.length);
  $("progress").value = finished;
  $("progress-label").textContent = jobs.length ? finished + "/" + jobs.length + " " + t("progress") : "";
  syncButtons();
}

function createCard(prompt, index, seed) {
  const card = document.createElement("article");
  card.className = "result";
  const visual = document.createElement("div");
  const pending = document.createElement("div");
  pending.className = "pending";
  const spinner = document.createElement("div");
  spinner.className = "spinner";
  const pendingText = document.createElement("span");
  pendingText.textContent = t("render");
  pending.append(spinner, pendingText);
  visual.append(pending);
  const details = document.createElement("div");
  details.className = "result-details";
  const title = document.createElement("h3");
  title.textContent = t("shot") + " " + (index + 1);
  const state = document.createElement("span");
  state.className = "hint";
  state.textContent = t("submitting");
  const description = document.createElement("p");
  description.textContent = prompt;
  const label = document.createElement("label");
  label.className = "check";
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.disabled = true;
  checkbox.checked = true;
  checkbox.addEventListener("change", syncButtons);
  label.append(checkbox, document.createTextNode(t("selected")));
  const actions = document.createElement("div");
  actions.className = "actions";
  const formats = document.createElement("select");
  formats.setAttribute("aria-label", t("export") + " " + title.textContent);
  for (const format of ["png", "webp", "jpg"]) formats.add(new Option(format.toUpperCase(), format));
  formats.disabled = true;
  const button = document.createElement("button");
  button.disabled = true;
  button.textContent = t("export");
  actions.append(formats, button);
  details.append(title, description, state, label, actions);
  card.append(visual, details);
  $("gallery").append(card);
  const job = { prompt, index, seed, name: title.textContent, visual, pending, pendingText, spinner, state, checkbox, formats, button, finished: false, result: null, draftResult: null };
  button.addEventListener("click", () => exportImage(job));
  return job;
}

async function generateJob(config, job, uploads) {
  try {
    let reference = null;
    if (config.references.length) reference = await uploads[job.index % uploads.length];
    if (config.draft) {
      job.draftResult = await renderOutput(config, job, reference, true);
      resultImage(job, job.draftResult, t("draftReady"));
      statusLine(job, t("draftReady"), false);
    }
    job.result = await renderOutput(config, job, reference, false);
    job.draftResult = null;
    resultImage(job, job.result, job.name);
    statusLine(job, t("completed"), false);
    job.checkbox.disabled = false;
    job.formats.disabled = false;
    job.button.disabled = false;
  } catch (error) {
    job.error = errorMessage(error);
    statusLine(job, t("failed") + ": " + job.error, false);
    job.pendingText.textContent = t("failed");
  } finally {
    job.finished = true;
    updateProgress();
  }
}

async function generate() {
  if (busy || !connected || directing || boardBusy || !$("checkpoint").value) throw new Error(t("renderLimit"));
  let prompts;
  let config;
  try {
    prompts = promptsForBatch();
    config = configuration();
  } catch (error) {
    notice(errorMessage(error));
    throw error;
  }
  busy = true;
  notice("");
  $("gallery").replaceChildren();
  jobs = prompts.map((prompt, index) => createCard(prompt, index, (config.seed + index) >>> 0));
  updateProgress();
  const uploads = config.references.slice(0, jobs.length).map((reference) => uploadReference(config, reference));
  await Promise.all(jobs.map((job) => generateJob(config, job, uploads)));
  busy = false;
  updateProgress();
}

async function direct(sequence) {
  if (directing || busy) throw new Error(t("renderLimit"));
  const prompt = $("prompt").value.trim();
  if (!prompt) {
    notice(t("noPrompt"));
    throw new Error(t("noPrompt"));
  }
  directing = true;
  notice(t("aiWorking"));
  syncButtons();
  try {
    const count = Math.floor(number("count", 1, 6));
    const instruction = sequence
      ? "Create exactly " + count + " complete, coherent image generation prompts for shots in a sequence. Maintain consistent characters, setting, palette, and continuity. Return only a JSON array of strings, one prompt for each shot, no markdown.\n\n"
      : "Rewrite this brief as one concrete image generation prompt for Stable Diffusion or SDXL. Preserve the user's intent. Describe composition, viewpoint, lighting, materials, and visual continuity where relevant. Return only the prompt, no headings or extra explanation.\n\n";
    const response = await call("ai", {
      provider: $("provider").value,
      model: $("model").value.trim(),
      prompt: instruction + prompt,
      images: references.map(({ name, mime, data }) => ({ name, mime, data })),
    });
    const text = typeof response === "string" ? response : response?.text;
    if (typeof text !== "string" || !text.trim() || text.length > 24000) throw new Error(t("planError"));
    if (sequence) {
      let shots;
      try {
        shots = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1));
      } catch (_) {
        throw new Error(t("planError"));
      }
      if (!Array.isArray(shots) || shots.length !== count || !shots.every((shot) => typeof shot === "string" && shot.trim() && shot.length <= 4000)) throw new Error(t("planError"));
      $("shots-label").hidden = false;
      $("shots").value = shots.map((shot) => shot.replace(/\s+/g, " ").trim()).join("\n");
    } else {
      $("prompt").value = text.trim();
      $("shots").value = "";
      $("shots-label").hidden = true;
    }
    notice(t("aiDone"));
    return { prompt: $("prompt").value, shots: $("shots").value.split(/\r?\n/).filter(Boolean) };
  } catch (error) {
    notice(errorMessage(error));
    throw error;
  } finally {
    directing = false;
    syncButtons();
  }
}

async function convertedImage(image, mime) {
  if (image.mime === mime) return image.data;
  const img = new Image();
  img.src = imageUrl(image);
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image conversion unavailable");
  if (mime === "image/jpeg") {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, .94));
  if (!blob || blob.type !== mime) throw new Error("Requested format is unavailable");
  return toBase64(blob);
}

async function exportImage(job) {
  if (!job.result || job.button.disabled) return;
  job.button.disabled = true;
  try {
    const format = job.formats.value;
    const mime = MIME[format];
    const data = await convertedImage(job.result, mime);
    const result = await call("export", { name: "Virga-image-" + (job.index + 1) + "." + format, mime, data });
    if (result !== false && !result?.cancelled) notice(t("exportDone"));
  } catch (error) {
    notice(errorMessage(error));
  } finally {
    job.button.disabled = false;
  }
}

async function sendBoard() {
  if (boardBusy || busy) throw new Error(t("renderLimit"));
  const selected = jobs.filter((job) => job.result && job.checkbox.checked);
  if (!selected.length) throw new Error("No completed images selected");
  boardBusy = true;
  syncButtons();
  try {
    await call("board.storyboard", {
      items: selected.map((job) => ({
        name: job.name, description: job.prompt, mime: job.result.mime, data: job.result.data,
      })),
    });
    notice(t("boardDone"));
    return { count: selected.length };
  } catch (error) {
    notice(errorMessage(error));
    throw error;
  } finally {
    boardBusy = false;
    syncButtons();
  }
}

$("connect").addEventListener("click", connect);
$("port").addEventListener("input", () => {
  if (Number($("port").value) !== activePort) {
    connected = false;
    setConnection("disconnected");
    setCheckpoints([], "");
    syncButtons();
  }
});
$("checkpoint").addEventListener("change", syncButtons);
$("references").addEventListener("change", addReferences);
$("denoise").addEventListener("input", () => { $("denoise-value").value = Number($("denoise").value).toFixed(2); });
$("generate").addEventListener("click", () => generate().catch(error => notice(errorMessage(error))));
$("refine").addEventListener("click", () => direct(false).catch(error => notice(errorMessage(error))));
$("plan").addEventListener("click", () => direct(true).catch(error => notice(errorMessage(error))));
$("board").addEventListener("click", () => sendBoard().catch(error => notice(errorMessage(error))));
localize();
syncButtons();

// Jobs submitted through Virga's MCP use the same controls and bridge as manual work.
function summary() {
  return {
    phase: busy ? "generating" : directing ? "planning" : agentRun?.phase || "idle",
    id: agentRun?.id,
    error: agentRun?.error,
    plan: agentRun?.plan && { prompt: agentRun.plan.prompt.slice(0, 1200), shots: agentRun.plan.shots.map(shot => shot.slice(0, 1200)) },
    board: agentRun?.board,
    connected,
    checkpoint: $("checkpoint").value,
    images: jobs.map(job => ({ name: job.name, description: job.prompt.slice(0, 400),
      seed: job.seed, status: job.result ? "complete" : job.finished ? "failed" : "pending", error: job.error })),
  };
}

function applyJobSettings(args) {
  const numeric = { port: [1024, 65535], count: [1, 6], steps: [1, 50], cfg: [1, 15],
    seed: [0, 4294967295], denoise: [.1, 1] };
  for (const [key, [min, max]] of Object.entries(numeric)) {
    if (args[key] === undefined) continue;
    const value = args[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max ||
        (!["cfg", "denoise"].includes(key) && !Number.isInteger(value))) throw new Error("Invalid " + key);
    $(key).value = String(value);
  }
  for (const key of ["width", "height", "provider"]) {
    if (args[key] === undefined) continue;
    const value = String(args[key]);
    if (![...$(key).options].some(option => option.value === value)) throw new Error("Invalid " + key);
    $(key).value = value;
  }
  for (const [key, limit] of [["prompt", 24000], ["negative", 8000], ["model", 120]]) {
    if (args[key] === undefined) continue;
    if (typeof args[key] !== "string" || args[key].length > limit) throw new Error("Invalid " + key);
    $(key).value = args[key];
  }
  if (args.shots !== undefined) {
    if (!Array.isArray(args.shots) || !args.shots.length || args.shots.length > 6 ||
        !args.shots.every(shot => typeof shot === "string" && shot.trim() && shot.length <= 4000)) throw new Error("Invalid shots");
    $("shots").value = args.shots.map(shot => shot.replace(/\s+/g, " ").trim()).join("\n");
    $("shots-label").hidden = false;
  } else if (args.prompt !== undefined) {
    $("shots").value = "";
    $("shots-label").hidden = true;
  }
  if (typeof args.draft === "boolean") $("draft").checked = args.draft;
  $("denoise-value").value = Number($("denoise").value).toFixed(2);
}

async function jobReferences(files) {
  if (files === undefined) return;
  if (!Array.isArray(files) || files.length > 3) throw new Error(t("refLimit"));
  const next = [];
  for (const entry of files) {
    const { name, mime, data } = entry || {};
    if (typeof name !== "string" || !Object.values(MIME).includes(mime) ||
        typeof data !== "string" || !data.length || data.length > 4 * 1024 * 1024 ||
        !/^[A-Za-z0-9+/=]+$/.test(data)) throw new Error(t("referenceError"));
    const reference = { name: name.slice(0,120), mime, data };
    const image = new Image();
    image.src = imageUrl(reference);
    await image.decode();
    if (image.naturalWidth * image.naturalHeight > 24_000_000) throw new Error(t("referenceError"));
    next.push(reference);
  }
  references = next;
  renderReferences();
  syncButtons();
}

if (typeof window.virga?.onJob === "function") {
  window.virga.onJob(async (action, args = {}) => {
    if (action === "image.status") return summary();
    if (busy || directing || connecting || boardBusy || ["starting", "generating", "planning"].includes(agentRun?.phase)) {
      throw new Error("Image Studio is already working");
    }
    if (action === "image.storyboard") return sendBoard();
    if (!["image.generate", "image.plan"].includes(action)) throw new Error("Unknown image tool");
    applyJobSettings(args);
    const run = { id: crypto.getRandomValues(new Uint32Array(1))[0].toString(16), phase: "starting" };
    agentRun = run;
    syncButtons();
    // Return an ID immediately so agents can observe long-running GPU renders through image.status.
    void (async () => {
      try {
        await jobReferences(args.references);
        if (action === "image.plan") {
          run.phase = "planning";
          run.plan = await direct(args.sequence !== false);
        } else {
          if (!connected || Number($("port").value) !== activePort) await connect();
          if (args.checkpoint !== undefined) {
            if (![...$("checkpoint").options].some(option => option.value === args.checkpoint)) throw new Error("Checkpoint unavailable");
            $("checkpoint").value = args.checkpoint;
          }
          run.phase = "generating";
          await generate();
          if (!jobs.some(job => job.result)) throw new Error(t("failed"));
          if (args.board === true) run.board = await sendBoard();
        }
        run.phase = "complete";
      } catch (error) {
        run.phase = "failed";
        run.error = errorMessage(error);
        notice(run.error);
      } finally {
        syncButtons();
      }
    })();
    return { id: run.id, phase: run.phase, message: "Use image.status to check progress." };
  });
} else if (typeof window.virga?.call !== "function") {
  notice(t("missingBridge"));
}
