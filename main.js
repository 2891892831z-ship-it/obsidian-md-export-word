var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => MdExportWordPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian3 = require("obsidian");
var import_node_child_process3 = require("node:child_process");
var fs8 = __toESM(require("node:fs"), 1);
var path8 = __toESM(require("node:path"), 1);

// src/export-fonts.ts
var DEFAULT_EAST_ASIA_FONT = "\u5B8B\u4F53";
var DEFAULT_WESTERN_FONT = "Times New Roman";
var EAST_ASIA_FONTS = [
  DEFAULT_EAST_ASIA_FONT,
  "\u9ED1\u4F53",
  "\u6977\u4F53",
  "\u4EFF\u5B8B",
  "\u5FAE\u8F6F\u96C5\u9ED1",
  "\u7B49\u7EBF",
  "\u601D\u6E90\u5B8B\u4F53",
  "\u601D\u6E90\u9ED1\u4F53",
  "PingFang SC",
  "Noto Serif CJK SC",
  "Noto Sans CJK SC"
];
var WESTERN_FONTS = [
  DEFAULT_WESTERN_FONT,
  "Arial",
  "Calibri",
  "Cambria",
  "Aptos",
  "Georgia",
  "Garamond",
  "Palatino Linotype",
  "Helvetica",
  "Verdana"
];
function effectiveEastAsiaFont(config, english) {
  return english && config.use_east_asia_font_in_english !== true ? config.western_font || DEFAULT_WESTERN_FONT : config.east_asia_font || DEFAULT_EAST_ASIA_FONT;
}

// src/output-path.ts
var import_node_fs = require("node:fs");
var path = __toESM(require("node:path"), 1);
function fileTimestamp(date = /* @__PURE__ */ new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}
function uniqueOutputPath(requestedPath) {
  if (!(0, import_node_fs.existsSync)(requestedPath)) {
    return requestedPath;
  }
  const directory = path.dirname(requestedPath);
  const extension = path.extname(requestedPath) || ".docx";
  const stem = path.basename(requestedPath, extension);
  const stampedStem = `${stem}-${fileTimestamp()}`;
  let candidate = path.join(directory, `${stampedStem}${extension}`);
  let sequence = 2;
  while ((0, import_node_fs.existsSync)(candidate)) {
    candidate = path.join(
      directory,
      `${stampedStem}-${sequence}${extension}`
    );
    sequence += 1;
  }
  return candidate;
}
async function publishPreviewFile(source, requestedPath) {
  for (; ; ) {
    const destination = uniqueOutputPath(requestedPath);
    try {
      await import_node_fs.promises.copyFile(source, destination, import_node_fs.constants.COPYFILE_EXCL);
      return destination;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
}

// src/page-margins.ts
var DEFAULT_MARGIN_CM = 2.54;
var MIN_MARGIN_CM = 1;
var MAX_MARGIN_CM = 5;
var PAGE_MARGIN_SIDES = ["top", "right", "bottom", "left"];
function pageMarginKey(side) {
  return "margin_" + side + "_cm";
}
function validMarginCm(value) {
  return value >= MIN_MARGIN_CM && value <= MAX_MARGIN_CM;
}
function pageMarginsCm(config = {}) {
  const legacy = Number(config.margin_cm);
  const fallback = validMarginCm(legacy) ? legacy : DEFAULT_MARGIN_CM;
  return Object.fromEntries(PAGE_MARGIN_SIDES.map((side) => {
    const value = Number(config[pageMarginKey(side)]);
    return [side, validMarginCm(value) ? value : fallback];
  }));
}

// src/runtime-install.ts
var fs2 = __toESM(require("node:fs"), 1);
var path2 = __toESM(require("node:path"), 1);
var RUNTIME_DOWNLOAD_TIMEOUT_MS = 5 * 60 * 1e3;
var RUNTIME_INSTALL_LOCK_INITIALIZATION_GRACE_MS = 10 * 1e3;
function runSingleFlight(owner, key, task, onDuplicate) {
  const current = owner[key];
  if (current) {
    onDuplicate?.();
    return current;
  }
  const work = Promise.resolve().then(task);
  const tracked = work.finally(() => {
    if (owner[key] === tracked) {
      owner[key] = null;
    }
  });
  owner[key] = tracked;
  return tracked;
}
function withTimeout(promise, timeoutMs, createError, timers = globalThis) {
  let timeoutId;
  const timeout = new Promise((_resolve, reject) => {
    timeoutId = timers.setTimeout(() => reject(createError()), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timeoutId !== void 0) {
      timers.clearTimeout(timeoutId);
    }
  });
}
var RuntimeInstallBusyError = class extends Error {
  constructor() {
    super(
      "\u68C0\u6D4B\u5230\u53E6\u4E00\u4E2A\u8FD0\u884C\u65F6\u5B89\u88C5\u4EFB\u52A1\u4ECD\u5728\u6267\u884C\uFF0C\u8BF7\u7B49\u5F85\u5176\u5B8C\u6210\u540E\u518D\u8BD5"
    );
    this.name = "RuntimeInstallBusyError";
  }
};
function processIsAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && "code" in error && error.code !== "ESRCH";
  }
}
function acquireRuntimeInstallLock(pluginRoot, now = Date.now(), isProcessAlive = processIsAlive) {
  const lockPath = path2.join(pluginRoot, ".runtime-install.lock");
  const token = `${process.pid}-${now}-` + Math.random().toString(36).slice(2);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const descriptor = fs2.openSync(lockPath, "wx");
      let writeError = null;
      try {
        fs2.writeFileSync(
          descriptor,
          JSON.stringify({
            token,
            pid: process.pid,
            createdAt: now
          }),
          "utf8"
        );
      } catch (error) {
        writeError = error;
      } finally {
        fs2.closeSync(descriptor);
      }
      if (writeError) {
        try {
          fs2.rmSync(lockPath, { force: true });
        } catch {
        }
        throw writeError;
      }
      return { path: lockPath, token };
    } catch (error) {
      if (!(error instanceof Error) || !("code" in error) || error.code !== "EEXIST") {
        throw error;
      }
      let stale = false;
      try {
        const existing = JSON.parse(fs2.readFileSync(lockPath, "utf8"));
        stale = !isProcessAlive(Number(existing.pid));
      } catch {
        try {
          const age = Math.max(0, now - fs2.statSync(lockPath).mtimeMs);
          stale = age > RUNTIME_INSTALL_LOCK_INITIALIZATION_GRACE_MS;
        } catch (statError) {
          if (statError instanceof Error && "code" in statError && statError.code === "ENOENT") {
            continue;
          }
          throw new RuntimeInstallBusyError();
        }
      }
      if (!stale || attempt > 0) {
        throw new RuntimeInstallBusyError();
      }
      const stalePath = `${lockPath}.stale-${token}`;
      try {
        fs2.renameSync(lockPath, stalePath);
        fs2.rmSync(stalePath, { force: true });
      } catch (cleanupError) {
        if (cleanupError instanceof Error && "code" in cleanupError && cleanupError.code === "ENOENT") {
          continue;
        }
        throw new RuntimeInstallBusyError();
      }
    }
  }
  throw new RuntimeInstallBusyError();
}
function releaseRuntimeInstallLock(lock) {
  if (!lock) {
    return null;
  }
  try {
    const existing = JSON.parse(fs2.readFileSync(lock.path, "utf8"));
    if (existing.token === lock.token) {
      fs2.rmSync(lock.path, { force: true });
    }
    return null;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return null;
    }
    return error instanceof Error ? error : new Error(String(error));
  }
}
function createRuntimeInstallWorkspace(pluginRoot, targetId, assetName) {
  const safeTarget = targetId.replace(/[^A-Za-z0-9_.-]/g, "-");
  const root = fs2.mkdtempSync(
    path2.join(pluginRoot, `.runtime-install-${safeTarget}-`)
  );
  const zipPath = path2.join(root, path2.basename(assetName));
  return {
    root,
    zipPath,
    partialZipPath: `${zipPath}.part`,
    stagePath: path2.join(root, "stage"),
    backupPath: path2.join(root, "backup")
  };
}
function removeTreeBestEffort(target) {
  if (!target) {
    return null;
  }
  try {
    fs2.rmSync(target, { recursive: true, force: true });
    return null;
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
}
function formatMegabytes(bytes) {
  return `${(bytes / 1e6).toFixed(1)} MB`;
}

// src/runtime-download.ts
var import_node_crypto = require("node:crypto");
var http = __toESM(require("node:http"), 1);
var https = __toESM(require("node:https"), 1);
var import_promises = require("node:fs/promises");
var RUNTIME_DOWNLOAD_IDLE_TIMEOUT_MS = 9e4;
var RUNTIME_DOWNLOAD_MAX_REDIRECTS = 5;
var RUNTIME_CHECKSUM_MAX_BYTES = 1024 * 1024;
var RUNTIME_DOWNLOAD_RANGE_BYTES = 4 * 1024 * 1024;
var RUNTIME_BUFFERED_INITIAL_TIMEOUT_MS = 15 * 60 * 1e3;
var RUNTIME_BUFFERED_CHUNK_TIMEOUT_MS = 5 * 60 * 1e3;
var RuntimeDownloadError = class extends Error {
  code;
  details;
  constructor(code, message, options = {}) {
    super(
      message,
      options.cause === void 0 ? void 0 : { cause: options.cause }
    );
    this.name = "RuntimeDownloadError";
    this.code = code;
    this.details = options.details;
  }
};
var REDIRECT_STATUSES = /* @__PURE__ */ new Set([301, 302, 303, 307, 308]);
function runtimeError(code, message, details, cause) {
  return new RuntimeDownloadError(code, message, { cause, details });
}
function errorCode(error) {
  if (error && typeof error === "object" && "code" in error) {
    const code = error.code;
    return typeof code === "string" ? code : void 0;
  }
  return void 0;
}
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
function abortedError(url) {
  return runtimeError(
    "ABORTED",
    "Runtime download was cancelled.",
    url ? { url } : void 0
  );
}
function idleTimeoutError(url, idleTimeoutMs) {
  return runtimeError(
    "IDLE_TIMEOUT",
    `Runtime download received no data for ${idleTimeoutMs} ms.`,
    { url, idleTimeoutMs }
  );
}
function bufferedTimeoutError(url, timeoutMs) {
  return runtimeError(
    "IDLE_TIMEOUT",
    `Runtime buffered request did not complete within ${timeoutMs} ms.`,
    { url, idleTimeoutMs: timeoutMs, bufferedRequest: true }
  );
}
function parseHttpUrl(input, label) {
  let url;
  try {
    url = new URL(input instanceof URL ? input.href : input);
  } catch (error) {
    throw runtimeError(
      "INVALID_ARGUMENT",
      `${label} must be a valid absolute URL.`,
      { label, value: String(input) },
      error
    );
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw runtimeError(
      "UNSUPPORTED_PROTOCOL",
      `${label} must use http: or https:.`,
      { label, protocol: url.protocol }
    );
  }
  return url;
}
function validateOptions(options) {
  if (!options || typeof options !== "object") {
    throw runtimeError("INVALID_ARGUMENT", "Download options are required.");
  }
  if (!options.assetName || typeof options.assetName !== "string") {
    throw runtimeError("INVALID_ARGUMENT", "assetName must not be empty.");
  }
  if (!options.partPath || typeof options.partPath !== "string" || !options.partPath.endsWith(".part")) {
    throw runtimeError(
      "INVALID_ARGUMENT",
      "partPath must name a .part file.",
      { partPath: options.partPath }
    );
  }
  const idleTimeoutMs = options.idleTimeoutMs ?? RUNTIME_DOWNLOAD_IDLE_TIMEOUT_MS;
  if (!Number.isFinite(idleTimeoutMs) || idleTimeoutMs <= 0) {
    throw runtimeError(
      "INVALID_ARGUMENT",
      "idleTimeoutMs must be a positive finite number.",
      { idleTimeoutMs }
    );
  }
  const maxRedirects = options.maxRedirects ?? RUNTIME_DOWNLOAD_MAX_REDIRECTS;
  if (!Number.isInteger(maxRedirects) || maxRedirects < 0) {
    throw runtimeError(
      "INVALID_ARGUMENT",
      "maxRedirects must be a non-negative integer.",
      { maxRedirects }
    );
  }
  const rangeChunkBytes = options.rangeChunkBytes ?? RUNTIME_DOWNLOAD_RANGE_BYTES;
  if (!Number.isSafeInteger(rangeChunkBytes) || rangeChunkBytes <= 0) {
    throw runtimeError(
      "INVALID_ARGUMENT",
      "rangeChunkBytes must be a positive safe integer.",
      { rangeChunkBytes }
    );
  }
  const bufferedInitialTimeoutMs = options.bufferedInitialTimeoutMs ?? RUNTIME_BUFFERED_INITIAL_TIMEOUT_MS;
  if (!Number.isFinite(bufferedInitialTimeoutMs) || bufferedInitialTimeoutMs <= 0) {
    throw runtimeError(
      "INVALID_ARGUMENT",
      "bufferedInitialTimeoutMs must be a positive finite number.",
      { bufferedInitialTimeoutMs }
    );
  }
  const bufferedChunkTimeoutMs = options.bufferedChunkTimeoutMs ?? RUNTIME_BUFFERED_CHUNK_TIMEOUT_MS;
  if (!Number.isFinite(bufferedChunkTimeoutMs) || bufferedChunkTimeoutMs <= 0) {
    throw runtimeError(
      "INVALID_ARGUMENT",
      "bufferedChunkTimeoutMs must be a positive finite number.",
      { bufferedChunkTimeoutMs }
    );
  }
  return {
    idleTimeoutMs,
    maxRedirects,
    rangeChunkBytes,
    bufferedInitialTimeoutMs,
    bufferedChunkTimeoutMs
  };
}
function requestOnce(url, signal, idleTimeoutMs) {
  return new Promise((resolve2, reject) => {
    if (signal?.aborted) {
      reject(abortedError(url.href));
      return;
    }
    let settled = false;
    let idleTimer;
    const requestFactory = url.protocol === "https:" ? https.request : http.request;
    const request3 = requestFactory(
      url,
      {
        method: "GET",
        headers: {
          Accept: "application/octet-stream",
          "Accept-Encoding": "identity",
          "User-Agent": "obsidian-md-export-word-runtime-downloader"
        }
      },
      (response) => {
        if (settled) {
          response.destroy();
          return;
        }
        settled = true;
        cleanup();
        resolve2(response);
      }
    );
    const cleanup = () => {
      if (idleTimer !== void 0) {
        clearTimeout(idleTimer);
        idleTimer = void 0;
      }
      signal?.removeEventListener("abort", onAbort);
    };
    const fail = (error) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(error);
    };
    const onAbort = () => {
      const error = abortedError(url.href);
      fail(error);
      request3.destroy(error);
    };
    const resetIdleTimer = () => {
      if (idleTimer !== void 0) {
        clearTimeout(idleTimer);
      }
      idleTimer = setTimeout(() => {
        const error = idleTimeoutError(url.href, idleTimeoutMs);
        fail(error);
        request3.destroy(error);
      }, idleTimeoutMs);
    };
    request3.once("error", (error) => {
      if (settled) {
        return;
      }
      if (signal?.aborted) {
        fail(abortedError(url.href));
        return;
      }
      if (error instanceof RuntimeDownloadError) {
        fail(error);
        return;
      }
      fail(
        runtimeError(
          "NETWORK_ERROR",
          `Runtime download request failed: ${errorMessage(error)}`,
          { url: url.href, networkCode: errorCode(error) },
          error
        )
      );
    });
    signal?.addEventListener("abort", onAbort, { once: true });
    resetIdleTimer();
    request3.end();
  });
}
async function openHttpResponse(input, label, signal, idleTimeoutMs, maxRedirects) {
  let url = parseHttpUrl(input, label);
  for (let redirectCount = 0; ; redirectCount += 1) {
    const response = await requestOnce(url, signal, idleTimeoutMs);
    if (signal?.aborted) {
      response.destroy();
      throw abortedError(url.href);
    }
    const statusCode = response.statusCode ?? 0;
    if (REDIRECT_STATUSES.has(statusCode)) {
      const location = response.headers.location;
      response.destroy();
      if (!location) {
        throw runtimeError(
          "REDIRECT_LOCATION_MISSING",
          `HTTP ${statusCode} response did not include a Location header.`,
          { url: url.href, statusCode }
        );
      }
      if (redirectCount >= maxRedirects) {
        throw runtimeError(
          "TOO_MANY_REDIRECTS",
          `Runtime download exceeded ${maxRedirects} redirects.`,
          { url: url.href, maxRedirects }
        );
      }
      let redirectUrl;
      try {
        redirectUrl = new URL(location, url);
      } catch (error) {
        throw runtimeError(
          "INVALID_ARGUMENT",
          "The server returned an invalid redirect URL.",
          { url: url.href, location },
          error
        );
      }
      url = parseHttpUrl(redirectUrl, "redirect URL");
      continue;
    }
    if (statusCode < 200 || statusCode >= 300) {
      response.destroy();
      throw runtimeError(
        "HTTP_STATUS",
        `Runtime download returned HTTP ${statusCode}.`,
        { url: url.href, statusCode }
      );
    }
    return { response, finalUrl: url };
  }
}
async function readResponseText(response, finalUrl, signal, idleTimeoutMs, maxBytes) {
  const chunks = [];
  let receivedBytes = 0;
  let timeoutFailure = null;
  let abortFailure = null;
  let idleTimer;
  const resetIdleTimer = () => {
    if (idleTimer !== void 0) {
      clearTimeout(idleTimer);
    }
    idleTimer = setTimeout(() => {
      timeoutFailure = idleTimeoutError(finalUrl.href, idleTimeoutMs);
      response.destroy(timeoutFailure);
    }, idleTimeoutMs);
  };
  const onAbort = () => {
    abortFailure = abortedError(finalUrl.href);
    response.destroy(abortFailure);
  };
  signal?.addEventListener("abort", onAbort, { once: true });
  if (signal?.aborted) {
    onAbort();
  }
  resetIdleTimer();
  try {
    for await (const value of response) {
      resetIdleTimer();
      const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value);
      receivedBytes += chunk.byteLength;
      if (receivedBytes > maxBytes) {
        throw runtimeError(
          "CHECKSUM_TOO_LARGE",
          `Checksum response exceeded ${maxBytes} bytes.`,
          { url: finalUrl.href, maxBytes, receivedBytes }
        );
      }
      chunks.push(chunk);
    }
  } catch (error) {
    if (abortFailure || signal?.aborted) {
      throw abortFailure ?? abortedError(finalUrl.href);
    }
    if (timeoutFailure) {
      throw timeoutFailure;
    }
    if (error instanceof RuntimeDownloadError) {
      throw error;
    }
    throw runtimeError(
      "NETWORK_ERROR",
      `Failed while reading the checksum response: ${errorMessage(error)}`,
      { url: finalUrl.href, networkCode: errorCode(error) },
      error
    );
  } finally {
    if (idleTimer !== void 0) {
      clearTimeout(idleTimer);
    }
    signal?.removeEventListener("abort", onAbort);
  }
  if (!response.complete) {
    throw runtimeError(
      "NETWORK_ERROR",
      "The checksum response ended before it was complete.",
      { url: finalUrl.href, receivedBytes }
    );
  }
  return Buffer.concat(chunks, receivedBytes).toString("utf8");
}
function bufferedHeader(response, name) {
  const normalizedName = name.toLowerCase();
  for (const [key, value] of Object.entries(response.headers || {})) {
    if (key.toLowerCase() === normalizedName) {
      return value;
    }
  }
  return void 0;
}
function bufferedBody(response, url) {
  const { body } = response;
  if (body instanceof ArrayBuffer) {
    return Buffer.from(body);
  }
  if (ArrayBuffer.isView(body)) {
    return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  }
  throw runtimeError(
    "NETWORK_ERROR",
    "The buffered runtime response did not contain binary data.",
    { url: url.href }
  );
}
function bufferedContentLength(response) {
  const header = bufferedHeader(response, "content-length");
  if (header === void 0 || !/^\d+$/.test(header) || !Number.isSafeInteger(Number(header))) {
    return null;
  }
  return Number(header);
}
function bufferedHttpStatusError(url, statusCode) {
  return runtimeError(
    "HTTP_STATUS",
    `Runtime download returned HTTP ${statusCode}.`,
    { url: url.href, statusCode }
  );
}
function runBufferedRequest(request3, url, headers, signal, timeoutMs) {
  return new Promise((resolve2, reject) => {
    if (signal?.aborted) {
      reject(abortedError(url.href));
      return;
    }
    let settled = false;
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    };
    const succeed = (response) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve2(response);
    };
    const fail = (error) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(error);
    };
    const onAbort = () => fail(abortedError(url.href));
    const timer = setTimeout(
      () => fail(bufferedTimeoutError(url.href, timeoutMs)),
      timeoutMs
    );
    signal?.addEventListener("abort", onAbort, { once: true });
    let pending;
    try {
      pending = Promise.resolve(request3({ url: url.href, headers, signal }));
    } catch (error) {
      pending = Promise.reject(error);
    }
    pending.then(
      (response) => {
        if (signal?.aborted) {
          fail(abortedError(url.href));
          return;
        }
        succeed(response);
      },
      (error) => {
        if (signal?.aborted) {
          fail(abortedError(url.href));
          return;
        }
        if (error instanceof RuntimeDownloadError) {
          fail(error);
          return;
        }
        fail(
          runtimeError(
            "NETWORK_ERROR",
            `Runtime download request failed: ${errorMessage(error)}`,
            { url: url.href, networkCode: errorCode(error) },
            error
          )
        );
      }
    );
  });
}
function validateBufferedResponse(response, url) {
  if (!response || !Number.isInteger(response.status) || response.status < 0) {
    throw runtimeError(
      "NETWORK_ERROR",
      "The buffered runtime request returned an invalid response.",
      { url: url.href }
    );
  }
}
function parseSha256Sums(contents) {
  if (typeof contents !== "string") {
    throw runtimeError(
      "CHECKSUM_FORMAT_INVALID",
      "Checksum contents must be text."
    );
  }
  const entries = /* @__PURE__ */ new Map();
  const lines = contents.replace(/^\uFEFF/, "").split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.trim() || line.trimStart().startsWith("#")) {
      continue;
    }
    const match = /^([A-Fa-f0-9]{64})[ \t]+\*?(.+)$/.exec(line);
    if (!match || !match[2]) {
      throw runtimeError(
        "CHECKSUM_FORMAT_INVALID",
        `Invalid SHA256SUMS entry on line ${index + 1}.`,
        { lineNumber: index + 1 }
      );
    }
    const digest = match[1].toLowerCase();
    const filename = match[2];
    const existing = entries.get(filename);
    if (existing && existing !== digest) {
      throw runtimeError(
        "CHECKSUM_ENTRY_CONFLICT",
        `Conflicting checksums were provided for ${filename}.`,
        { filename, firstSha256: existing, secondSha256: digest }
      );
    }
    entries.set(filename, digest);
  }
  if (entries.size === 0) {
    throw runtimeError(
      "CHECKSUM_FORMAT_INVALID",
      "The checksum file did not contain any SHA-256 entries."
    );
  }
  return entries;
}
function checksumForAsset(entries, assetName) {
  if (!assetName || typeof assetName !== "string") {
    throw runtimeError("INVALID_ARGUMENT", "assetName must not be empty.");
  }
  const matches = [assetName, `./${assetName}`].map((filename) => ({ filename, sha256: entries.get(filename) })).filter(
    (entry) => entry.sha256 !== void 0
  );
  if (matches.length === 0) {
    throw runtimeError(
      "CHECKSUM_ENTRY_MISSING",
      `No checksum entry matched ${assetName}.`,
      { assetName }
    );
  }
  const expectedSha256 = matches[0].sha256;
  const conflict = matches.find(
    (entry) => entry.sha256 !== expectedSha256
  );
  if (conflict) {
    throw runtimeError(
      "CHECKSUM_ENTRY_CONFLICT",
      `Checksum entries for ${assetName} conflict.`,
      { assetName, matches }
    );
  }
  return expectedSha256;
}
function contentLength(response) {
  const header = response.headers["content-length"];
  if (typeof header !== "string" || !/^\d+$/.test(header) || !Number.isSafeInteger(Number(header))) {
    return null;
  }
  return Number(header);
}
function createProgress(receivedBytes, totalBytes, startedAt) {
  const elapsedSeconds = Math.max((Date.now() - startedAt) / 1e3, 1e-3);
  const bytesPerSecond = receivedBytes === 0 ? 0 : receivedBytes / elapsedSeconds;
  const percent = totalBytes === null ? null : totalBytes === 0 ? receivedBytes === 0 ? 100 : null : Math.min(100, receivedBytes / totalBytes * 100);
  const etaSeconds = totalBytes === null || bytesPerSecond <= 0 ? null : Math.max(0, (totalBytes - receivedBytes) / bytesPerSecond);
  return {
    receivedBytes,
    totalBytes,
    percent,
    bytesPerSecond,
    etaSeconds
  };
}
function emitProgress(onProgress, progress) {
  try {
    onProgress?.(progress);
  } catch {
  }
}
async function writeChunk(file, chunk) {
  let offset = 0;
  while (offset < chunk.byteLength) {
    try {
      const result = await file.write(
        chunk,
        offset,
        chunk.byteLength - offset,
        null
      );
      if (result.bytesWritten <= 0) {
        throw new Error("The file write completed without writing data.");
      }
      offset += result.bytesWritten;
    } catch (error) {
      if (error instanceof RuntimeDownloadError) {
        throw error;
      }
      throw runtimeError(
        "FILE_WRITE_ERROR",
        `Failed to write the runtime partial file: ${errorMessage(error)}`,
        { fileCode: errorCode(error) },
        error
      );
    }
  }
}
async function streamResponseToFile(response, finalUrl, file, totalBytes, signal, idleTimeoutMs, onProgress) {
  const hash = (0, import_node_crypto.createHash)("sha256");
  const startedAt = Date.now();
  let receivedBytes = 0;
  let timeoutFailure = null;
  let abortFailure = null;
  let idleTimer;
  const resetIdleTimer = () => {
    if (idleTimer !== void 0) {
      clearTimeout(idleTimer);
    }
    idleTimer = setTimeout(() => {
      timeoutFailure = idleTimeoutError(finalUrl.href, idleTimeoutMs);
      response.destroy(timeoutFailure);
    }, idleTimeoutMs);
  };
  const onAbort = () => {
    abortFailure = abortedError(finalUrl.href);
    response.destroy(abortFailure);
  };
  signal?.addEventListener("abort", onAbort, { once: true });
  if (signal?.aborted) {
    onAbort();
  }
  resetIdleTimer();
  emitProgress(onProgress, createProgress(0, totalBytes, startedAt));
  try {
    for await (const value of response) {
      resetIdleTimer();
      const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value);
      await writeChunk(file, chunk);
      hash.update(chunk);
      receivedBytes += chunk.byteLength;
      emitProgress(
        onProgress,
        createProgress(receivedBytes, totalBytes, startedAt)
      );
    }
    if (signal?.aborted) {
      throw abortFailure ?? abortedError(finalUrl.href);
    }
  } catch (error) {
    if (abortFailure || signal?.aborted) {
      throw abortFailure ?? abortedError(finalUrl.href);
    }
    if (timeoutFailure) {
      throw timeoutFailure;
    }
    if (error instanceof RuntimeDownloadError) {
      throw error;
    }
    if (totalBytes !== null && receivedBytes !== totalBytes) {
      throw runtimeError(
        "CONTENT_LENGTH_MISMATCH",
        "The runtime response ended before Content-Length bytes arrived.",
        { url: finalUrl.href, receivedBytes, totalBytes },
        error
      );
    }
    throw runtimeError(
      "NETWORK_ERROR",
      `Runtime download stream failed: ${errorMessage(error)}`,
      {
        url: finalUrl.href,
        receivedBytes,
        networkCode: errorCode(error)
      },
      error
    );
  } finally {
    if (idleTimer !== void 0) {
      clearTimeout(idleTimer);
    }
    signal?.removeEventListener("abort", onAbort);
  }
  if (!response.complete || totalBytes !== null && receivedBytes !== totalBytes) {
    throw runtimeError(
      "CONTENT_LENGTH_MISMATCH",
      "The downloaded byte count did not match Content-Length.",
      { url: finalUrl.href, receivedBytes, totalBytes }
    );
  }
  const progress = createProgress(receivedBytes, totalBytes, startedAt);
  return {
    ...progress,
    sha256: hash.digest("hex")
  };
}
function parseContentRange(response, url) {
  const header = bufferedHeader(response, "content-range") || "";
  const match = /^bytes\s+(\d+)-(\d+)\/(\d+)$/i.exec(header.trim());
  if (!match) {
    throw runtimeError(
      "CONTENT_LENGTH_MISMATCH",
      "A partial runtime response had an invalid Content-Range header.",
      { url: url.href, contentRange: header }
    );
  }
  const start = Number(match[1]);
  const end = Number(match[2]);
  const total = Number(match[3]);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || !Number.isSafeInteger(total) || start < 0 || end < start || total <= end) {
    throw runtimeError(
      "CONTENT_LENGTH_MISMATCH",
      "A partial runtime response described an invalid byte range.",
      { url: url.href, contentRange: header }
    );
  }
  return { start, end, total };
}
function responseValidator(response) {
  const etag = bufferedHeader(response, "etag")?.trim();
  if (etag && !/^W\//i.test(etag)) {
    return etag;
  }
  const lastModified = bufferedHeader(response, "last-modified")?.trim();
  return lastModified || void 0;
}
async function downloadBufferedRanges(assetUrl, file, request3, rangeChunkBytes, initialTimeoutMs, chunkTimeoutMs, signal, onProgress) {
  const url = parseHttpUrl(assetUrl, "assetUrl");
  const hash = (0, import_node_crypto.createHash)("sha256");
  const startedAt = Date.now();
  let receivedBytes = 0;
  let totalBytes = null;
  let validator;
  let finalUrl = url.href;
  emitProgress(onProgress, createProgress(0, null, startedAt));
  for (; ; ) {
    if (signal?.aborted) {
      throw abortedError(url.href);
    }
    const requestedEnd = Math.min(
      Number.MAX_SAFE_INTEGER,
      receivedBytes + rangeChunkBytes - 1
    );
    const headers = {
      Accept: "application/octet-stream",
      "Accept-Encoding": "identity",
      Range: `bytes=${receivedBytes}-${requestedEnd}`
    };
    if (validator) {
      headers["If-Range"] = validator;
    }
    const response = await runBufferedRequest(
      request3,
      url,
      headers,
      signal,
      receivedBytes === 0 ? initialTimeoutMs : chunkTimeoutMs
    );
    validateBufferedResponse(response, url);
    if (response.finalUrl) {
      finalUrl = parseHttpUrl(response.finalUrl, "finalUrl").href;
    }
    if (response.status < 200 || response.status >= 300) {
      throw bufferedHttpStatusError(url, response.status);
    }
    const body = bufferedBody(response, url);
    const declaredLength = bufferedContentLength(response);
    if (declaredLength !== null && declaredLength !== body.byteLength) {
      throw runtimeError(
        "CONTENT_LENGTH_MISMATCH",
        "The buffered response body did not match Content-Length.",
        {
          url: url.href,
          declaredLength,
          receivedLength: body.byteLength
        }
      );
    }
    let responseCompletesDownload = false;
    if (response.status === 200) {
      if (receivedBytes !== 0) {
        throw runtimeError(
          "CONTENT_LENGTH_MISMATCH",
          "The server stopped honoring byte ranges during the runtime download.",
          { url: url.href, receivedBytes }
        );
      }
      totalBytes = body.byteLength;
      responseCompletesDownload = true;
    } else if (response.status === 206) {
      const range = parseContentRange(response, url);
      if (range.start !== receivedBytes || range.end > requestedEnd || body.byteLength !== range.end - range.start + 1 || totalBytes !== null && range.total !== totalBytes) {
        throw runtimeError(
          "CONTENT_LENGTH_MISMATCH",
          "The runtime byte range did not match the requested range.",
          {
            url: url.href,
            requestedStart: receivedBytes,
            requestedEnd,
            responseStart: range.start,
            responseEnd: range.end,
            responseTotal: range.total,
            receivedLength: body.byteLength,
            expectedTotal: totalBytes
          }
        );
      }
      totalBytes = range.total;
      validator ??= responseValidator(response);
      responseCompletesDownload = range.end + 1 === range.total;
    } else {
      throw runtimeError(
        "CONTENT_LENGTH_MISMATCH",
        "The runtime server returned neither a complete nor partial response.",
        { url: url.href, statusCode: response.status }
      );
    }
    if (signal?.aborted) {
      throw abortedError(url.href);
    }
    await writeChunk(file, body);
    hash.update(body);
    receivedBytes += body.byteLength;
    const progress = createProgress(receivedBytes, totalBytes, startedAt);
    emitProgress(onProgress, progress);
    if (signal?.aborted) {
      throw abortedError(url.href);
    }
    if (responseCompletesDownload) {
      return {
        ...progress,
        finalUrl,
        sha256: hash.digest("hex")
      };
    }
    if (body.byteLength === 0) {
      throw runtimeError(
        "CONTENT_LENGTH_MISMATCH",
        "The runtime byte range response was empty before completion.",
        { url: url.href, receivedBytes, totalBytes }
      );
    }
  }
}
async function fetchExpectedSha256(checksumUrl, assetName, signal, idleTimeoutMs, maxRedirects, bufferedRequest) {
  if (bufferedRequest) {
    const url = parseHttpUrl(checksumUrl, "checksumUrl");
    const response2 = await runBufferedRequest(
      bufferedRequest,
      url,
      {
        Accept: "text/plain, application/octet-stream",
        "Accept-Encoding": "identity"
      },
      signal,
      idleTimeoutMs
    );
    validateBufferedResponse(response2, url);
    if (response2.status < 200 || response2.status >= 300) {
      throw bufferedHttpStatusError(url, response2.status);
    }
    const body = bufferedBody(response2, url);
    if (body.byteLength > RUNTIME_CHECKSUM_MAX_BYTES) {
      throw runtimeError(
        "CHECKSUM_TOO_LARGE",
        `Checksum response exceeded ${RUNTIME_CHECKSUM_MAX_BYTES} bytes.`,
        {
          url: url.href,
          maxBytes: RUNTIME_CHECKSUM_MAX_BYTES,
          receivedBytes: body.byteLength
        }
      );
    }
    if (signal?.aborted) {
      throw abortedError(url.href);
    }
    return checksumForAsset(
      parseSha256Sums(body.toString("utf8")),
      assetName
    );
  }
  const { response, finalUrl } = await openHttpResponse(
    checksumUrl,
    "checksumUrl",
    signal,
    idleTimeoutMs,
    maxRedirects
  );
  const contents = await readResponseText(
    response,
    finalUrl,
    signal,
    idleTimeoutMs,
    RUNTIME_CHECKSUM_MAX_BYTES
  );
  return checksumForAsset(parseSha256Sums(contents), assetName);
}
function mapPartOpenError(error, partPath) {
  if (errorCode(error) === "EEXIST") {
    return runtimeError(
      "PART_FILE_EXISTS",
      "The runtime partial file already exists.",
      { partPath },
      error
    );
  }
  return runtimeError(
    "FILE_WRITE_ERROR",
    `Could not create the runtime partial file: ${errorMessage(error)}`,
    { partPath, fileCode: errorCode(error) },
    error
  );
}
async function removeOwnedPart(partPath, originalError) {
  try {
    await (0, import_promises.unlink)(partPath);
  } catch (cleanupError) {
    if (errorCode(cleanupError) === "ENOENT") {
      return;
    }
    throw runtimeError(
      "PART_CLEANUP_FAILED",
      `Could not remove the failed runtime partial file: ${errorMessage(cleanupError)}`,
      {
        partPath,
        originalCode: originalError.code,
        cleanupCode: errorCode(cleanupError)
      },
      cleanupError
    );
  }
}
async function downloadRuntimeAsset(options) {
  const {
    idleTimeoutMs,
    maxRedirects,
    rangeChunkBytes,
    bufferedInitialTimeoutMs,
    bufferedChunkTimeoutMs
  } = validateOptions(options);
  parseHttpUrl(options.assetUrl, "assetUrl");
  parseHttpUrl(options.checksumUrl, "checksumUrl");
  if (options.signal?.aborted) {
    throw abortedError();
  }
  const expectedSha256 = await fetchExpectedSha256(
    options.checksumUrl,
    options.assetName,
    options.signal,
    idleTimeoutMs,
    maxRedirects,
    options.bufferedRequest
  );
  if (options.signal?.aborted) {
    throw abortedError();
  }
  let partFile;
  try {
    partFile = await (0, import_promises.open)(options.partPath, "wx");
  } catch (error) {
    throw mapPartOpenError(error, options.partPath);
  }
  let failure = null;
  try {
    let streamed;
    let finalUrl;
    if (options.bufferedRequest) {
      const buffered = await downloadBufferedRanges(
        options.assetUrl,
        partFile,
        options.bufferedRequest,
        rangeChunkBytes,
        bufferedInitialTimeoutMs,
        bufferedChunkTimeoutMs,
        options.signal,
        options.onProgress
      );
      streamed = buffered;
      finalUrl = parseHttpUrl(buffered.finalUrl, "finalUrl");
    } else {
      const opened = await openHttpResponse(
        options.assetUrl,
        "assetUrl",
        options.signal,
        idleTimeoutMs,
        maxRedirects
      );
      finalUrl = opened.finalUrl;
      const totalBytes = contentLength(opened.response);
      streamed = await streamResponseToFile(
        opened.response,
        finalUrl,
        partFile,
        totalBytes,
        options.signal,
        idleTimeoutMs,
        options.onProgress
      );
    }
    try {
      await partFile.close();
    } catch (error) {
      throw runtimeError(
        "FILE_WRITE_ERROR",
        `Could not close the runtime partial file: ${errorMessage(error)}`,
        { partPath: options.partPath, fileCode: errorCode(error) },
        error
      );
    }
    if (options.signal?.aborted) {
      throw abortedError(finalUrl.href);
    }
    if (streamed.sha256 !== expectedSha256) {
      throw runtimeError(
        "CHECKSUM_MISMATCH",
        "The downloaded runtime SHA-256 did not match SHA256SUMS.",
        {
          assetName: options.assetName,
          expectedSha256,
          actualSha256: streamed.sha256
        }
      );
    }
    return {
      ...streamed,
      partPath: options.partPath,
      finalUrl: finalUrl.href,
      expectedSha256
    };
  } catch (error) {
    failure = error instanceof RuntimeDownloadError ? error : runtimeError(
      "NETWORK_ERROR",
      `Runtime download failed: ${errorMessage(error)}`,
      { assetName: options.assetName },
      error
    );
    try {
      await partFile.close();
    } catch {
    }
    await removeOwnedPart(options.partPath, failure);
    throw failure;
  }
}
function isRetryableRuntimeDownloadError(error) {
  if (!(error instanceof RuntimeDownloadError)) {
    return false;
  }
  if (error.code === "IDLE_TIMEOUT") {
    return error.details?.bufferedRequest !== true;
  }
  if (error.code === "NETWORK_ERROR" || error.code === "CONTENT_LENGTH_MISMATCH") {
    return true;
  }
  if (error.code !== "HTTP_STATUS") {
    return false;
  }
  const statusCode = Number(error.details?.statusCode);
  return statusCode === 408 || statusCode === 425 || statusCode === 429 || statusCode >= 500 && statusCode <= 599;
}
function isManuallyRetryableRuntimeDownloadError(error) {
  if (!(error instanceof RuntimeDownloadError)) {
    return false;
  }
  return ![
    "ABORTED",
    "INVALID_ARGUMENT",
    "UNSUPPORTED_PROTOCOL",
    "PART_FILE_EXISTS",
    "FILE_WRITE_ERROR",
    "PART_CLEANUP_FAILED"
  ].includes(error.code);
}
function waitForRetryDelay(delayMs, signal) {
  if (signal?.aborted) {
    return Promise.reject(abortedError());
  }
  if (delayMs <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve2, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve2();
    }, delayMs);
    const onAbort = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      reject(abortedError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
async function downloadRuntimeAssetWithRetry(options) {
  const {
    maxAttempts = 3,
    retryDelayMs = 750,
    onRetry,
    ...downloadOptions
  } = options;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw runtimeError(
      "INVALID_ARGUMENT",
      "maxAttempts must be a positive integer.",
      { maxAttempts }
    );
  }
  if (!Number.isFinite(retryDelayMs) || retryDelayMs < 0) {
    throw runtimeError(
      "INVALID_ARGUMENT",
      "retryDelayMs must be a non-negative finite number.",
      { retryDelayMs }
    );
  }
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await downloadRuntimeAsset(downloadOptions);
    } catch (error) {
      if (attempt >= maxAttempts || !isRetryableRuntimeDownloadError(error)) {
        throw error;
      }
      try {
        onRetry?.(error, attempt + 1, maxAttempts);
      } catch {
      }
      await waitForRetryDelay(retryDelayMs * attempt, options.signal);
    }
  }
}

// src/locales/en.ts
var en = {
  "common.cancel": "Cancel",
  "common.continue": "Continue",
  "common.close": "Close",
  "common.unknown": "Unknown",
  "common.enabled": "On",
  "common.disabled": "Off",
  "common.default": "Default",
  "common.savedValue": "{value} (saved value)",
  "common.errorWithMessage": "{action}: {message}",
  "duration.seconds": "{seconds} sec",
  "duration.minutesSeconds": "{minutes} min {seconds} sec",
  "command.exportKeepFigures": "Export current Markdown to Word (keep figure positions)",
  "command.exportReflowFigures": "Export current Markdown to Word (auto-fill figure page gaps)",
  "command.reapplyBlueCitations": "Reapply blue Zotero citations to exported Word",
  "command.exportPreview": "Preview export result (no Word file)",
  "preview.editorMenu.name": "Preview export result (no Word file)",
  "command.companionBibliography": "Preview: generate a companion .bib for this note",
  "preview.companionBib.none": "No citations (@key) found in this note.",
  "preview.companionBib.noSource": "No source bibliography found. Configure bibliography in the note's frontmatter first.",
  "preview.companionBib.readFailed": "Failed to read the source bibliography: {message}",
  "preview.companionBib.noMatch": "No entries matched the cited keys in: {source}",
  "preview.companionBib.done": "Companion bibliography written: {file} ({found} entries).",
  "preview.companionBib.missingPart": " {count} keys missing: {missing}.",
  "preview.companionBib.frontmatterHint": " This note's frontmatter has no bibliography; consider adding: bibliography: {relative}",
  "command.installRuntime": "Install or repair Word export runtime",
  "command.checkRuntime": "Check Word export runtime",
  "preview.view.title": "Export preview",
  "preview.banner": "<b>Export preview</b> \xB7 Page numbers are approximate. <b>Ctrl+click</b> a citation or cross-reference to jump to its target. Right-click an image to adjust its width. Press Ctrl+Z (Cmd+Z on Mac) to undo. Click a table to drag its column boundaries.",
  "preview.tableBoundary": "Column boundary",
  "preview.imageWidth": "Image width (% of text area)",
  "preview.imageWidthDefault": "Restore default width (100%)",
  "preview.imageWidthCustom": "Custom width\u2026",
  "preview.imageWidthCustomValue": "Custom width ({width}%)\u2026",
  "preview.imageWidthCustomDesc": "Enter a value like 85.5% or 1.1\xD7. 100% is the text area width. Larger images stay within the page.",
  "preview.imageWidthApply": "Apply",
  "preview.imageWidthInvalid": "Enter a percentage or a multiplier greater than zero.",
  "preview.pageLandscape": "Set page {page} to landscape",
  "preview.pagePortrait": "Restore portrait on page {page}",
  "preview.working": "Building the dry-run preview\u2026",
  "preview.needMarkdown": "Open a Markdown note first, then preview.",
  "preview.orderSafetyFallback": "Preview pagination integrity check failed; fell back to safe pagination (content intact, paragraph page-splitting disabled for this run).",
  "preview.orphanTableLabels": "{count} table label(s) ({labels}) are inside table cells instead of a caption line, so those tables get no number (same as the Word export). To number them, add a caption line starting with a colon: Caption text {#tbl:label}",
  "preview.bibMissing": "No bibliography in this note's frontmatter; citations stay as written. Add the library path to render them.",
  "preview.cslMissing": "The citation style file is missing on this machine ({path}); rendering with the default style. Put the style in the vault with a relative frontmatter path, or install a style with the same name in local Zotero.",
  "preview.pandocMissing": "Pandoc not found: install or repair the Word export runtime first.",
  "preview.vaultPathMissing": "Cannot determine the vault path; preview aborted.",
  "preview.pandocFailed": "Preview failed: {message}",
  "preview.viewMissing": "Preview pane not ready; please retry.",
  "preview.pdf": "Save PDF",
  "preview.bibliography": "Bibliography",
  "preview.word": "Save Word",
  "preview.wordWorking": "Saving the current preview as a Word document\u2026",
  "preview.wordSaved": "Saved Word document: {file}",
  "preview.wordUnavailable": "Could not save a Word preview. Check the plugin runtime and Obsidian desktop installation.",
  "preview.wordImagesFailed": "Some original images did not load in the preview. Refresh the preview and try again.",
  "preview.wordFailed": "Could not save Word document: {message}",
  "preview.openFailed": "{file} was saved, but the system could not open it: {message}",
  "preview.pdfName": "Export filename",
  "preview.pdfNameDescription": "Defaults to the article title. You can also change it when saving.",
  "preview.pdfNotReady": "Generate a paginated preview first.",
  "preview.pdfUnavailable": "This Obsidian installer does not support saving PDFs directly. Install a newer desktop build.",
  "preview.pdfWorking": "Generating PDF\u2026",
  "preview.pdfSaved": "Saved PDF: {file}",
  "preview.pdfTimeout": "PDF generation timed out. Try again.",
  "preview.pdfImagesFailed": "Some images failed to load during PDF rendering. Refresh the preview and try again.",
  "preview.pdfFailed": "PDF export failed: {message}",
  "preview.modifyFormat": "Change preview formatting",
  "preview.formatTitle": "Configure export preview formatting",
  "preview.formatDescription": "The preview starts with the strict-mode layout. Set the Word template, figure reflow, and Word citation refresh during export.",
  "preview.formatSummary": "Current preview format",
  "preview.resetFormat": "Reset formatting",
  "preview.citationStyleDescription": "Choose a Zotero citation style. The preview uses the manuscript's local bibliography.",
  "preview.citationStyleParentMissing": "This style is missing its local parent. Reinstall it in Zotero or use the manuscript settings.",
  "preview.citationStyleFailed": 'The preview could not render "{style}": {message}',
  "preview.refresh": "Refresh preview",
  "settings.title": "MD Export Word",
  "settings.language.name": "Interface language / \u754C\u9762\u8BED\u8A00",
  "settings.language.desc": "Change the language used by the plugin interface, commands, and progress messages.",
  "settings.language.system": "Follow Obsidian",
  "settings.language.zhCN": "\u7B80\u4F53\u4E2D\u6587",
  "settings.language.en": "English",
  "settings.repository.name": "Runtime release repository",
  "settings.repository.desc": "Normally stamped by an official release. Change this only for a fork or private repository.",
  "settings.repository.placeholder": "owner/obsidian-md-export-word",
  "settings.autoOpen.name": "Open Word after a successful export",
  "settings.autoOpen.desc": "Enabled by default. The generated .docx opens only after export and automatic checks both succeed.",
  "settings.paragraphSplit.name": "Split paragraphs across preview pages",
  "settings.paragraphSplit.desc": "Continue long paragraphs on the next page. Turn this off to move paragraphs as whole blocks.",
  "settings.scrollSync.name": "Two-way scroll sync (preview \u21C4 editor)",
  "settings.scrollSync.desc": "Off by default: each side scrolls independently. When enabled, scrolling either side follows the other.",
  "settings.runtimePlatform.name": "Runtime platform",
  "settings.runtimePlatform.desc": "Detected automatically. Change this only when an Apple Silicon Mac must run Intel binaries through Rosetta.",
  "settings.runtimePlatform.auto": "Auto-detect ({target})",
  "settings.runtime.name": "Word export runtime",
  "settings.runtime.installingDesc": "The runtime is being installed. No further action is needed until this task finishes.",
  "settings.runtime.installing": "Installing...",
  "settings.runtime.installOrRepair": "Install or repair",
  "settings.runtime.doctor": "Run diagnostics",
  "exportMode.title": "Choose a Markdown \u2192 Word export mode",
  "exportMode.desc": "The source Markdown will not be changed. Choose how missing Zotero citations should be handled.",
  "exportMode.strict.name": "Strict mode",
  "exportMode.strict.desc": "For your own manuscripts: stop the export if Zotero cannot find any citekey.",
  "exportMode.strict.action": "Use strict mode",
  "exportMode.compatible.name": "Compatible mode",
  "exportMode.compatible.desc": "For imported Markdown: keep missing citekeys as red, yellow-highlighted placeholders and write them to the log.",
  "exportMode.compatible.action": "Use compatible mode",
  "exportMode.preview.name": "See the export result first",
  "exportMode.preview.desc": "Choose citation and layout settings, then open the paginated preview in the side panel.",
  "exportMode.preview.action": "Preview (no export)",
  "wordSelect.title": "Restore blue Zotero citations in Word",
  "wordSelect.desc": "Refresh Zotero fields in Word and save the document first, preferably with the document closed. A new copy will be created without overwriting the source. In-text citations become blue while the bibliography remains black.",
  "wordSelect.file.name": "Choose a Word file",
  "wordSelect.file.desc": "Lists .docx files beside the current Markdown file, with the most recently modified first.",
  "wordSelect.action": "Create blue-citation copy",
  "format.title": "Configure Word export formatting",
  "format.intro": "If no options are changed, the current journal template is used ({summary}).",
  "format.defaultValue": "Default: {value}",
  "format.figureFlow.name": "Figure pagination",
  "format.figureFlow.desc": "By default, figures and text remain in Markdown order. Auto-fill may move consecutive paragraphs from the same section ahead of a figure to reduce blank space before a page break.",
  "format.figureFlow.keep": "Keep figure positions (default)",
  "format.figureFlow.reflow": "Auto-fill page gaps",
  "format.outputName.name": "Word file name",
  "format.outputName.desc": "Defaults to the first-level article heading in Markdown. You can edit it without adding .docx; a timestamp is added if the name already exists.",
  "format.outputName.placeholder": "Enter a Word file name",
  "format.outputName.empty": "The Word file name cannot be empty.",
  "format.outputName.invalidCharacters": 'The Word file name cannot contain < > : " / \\ | ? * or control characters.',
  "format.outputName.trailingCharacter": "The Word file name cannot end with a period or space.",
  "format.outputName.reserved": '"{name}" is a reserved Windows file name. Choose another name.',
  "format.defaultOutputName": "Exported document",
  "format.preset.name": "Formatting preset",
  "format.preset.desc": "Reuse a previously saved thesis, journal, or other formatting preset.",
  "format.preset.default": "Current journal template (default)",
  "format.preset.defaultName": "Current journal template",
  "format.preset.customName": "Custom for this export",
  "format.template.name": "Reference Word template",
  "format.template.default": "Default: {file}",
  "format.includeBibliography.name": "Include bibliography",
  "format.includeBibliography.desc": "Add a heading when missing. Turn off to keep in-text citations only.",
  "format.section.body": "Body text and fonts",
  "format.eastAsiaFont.name": "East Asian font",
  "format.eastAsiaFont.default": "Default: {font}",
  "format.westernFont.name": "Latin and numeric font",
  "format.westernFont.default": "Default: {font}",
  "format.font.followWestern": "Use the Latin and numeric font",
  "format.font.followWesternDefault": "English manuscripts use the Latin and numeric font by default.",
  "format.font.custom": "Custom font\u2026",
  "format.font.customDesc": "Enter the font name shown in Word or your system.",
  "format.bodySize.name": "Body font size",
  "format.bodyLineSpacing.name": "Body line spacing",
  "format.bodyIndent.name": "Body first-line indent",
  "format.documentLanguage.name": "Manuscript language",
  "format.englishCaptions.name": "Include English figure/table captions",
  "format.englishCaptions.desc": "On by default: export existing English captions. Turn off to omit Figure Caption EN and Table Caption EN blocks from this Word output only. Markdown is unchanged; no translation is generated. Can be saved in a format preset.",
  "format.documentLanguage.desc": "Defaults to the note's lang. English uses a two-halfwidth-character indent (1 em). Chinese uses two fullwidth characters (2 em). In English manuscripts, the East Asian font follows the Latin font by default and can be set separately.",
  "format.documentLanguage.zhCN": "Chinese",
  "format.documentLanguage.en": "English",
  "format.section.headings": "Title and headings",
  "format.titleSize.name": "Document title size (frontmatter title, Word Title)",
  "format.titleLineSpacing.name": "Article title line spacing",
  "format.heading1Size.name": "Level 1 heading size (Markdown #)",
  "format.heading2Size.name": "Level 2 heading size (Markdown ##)",
  "format.heading3Size.name": "Level 3 heading size (Markdown ###)",
  "format.heading4Size.name": "Level 4 heading size (Markdown ####)",
  "format.headingLineSpacing.name": "Section heading line spacing",
  "format.section.tablesCaptionsNotes": "Tables, captions, and notes",
  "format.tableSize.name": "Table font size (including formulas)",
  "format.tableLineSpacing.name": "Table line spacing",
  "format.captionSize.name": "Figure and table caption size",
  "format.captionLineSpacing.name": "Figure and table caption line spacing",
  "format.noteSize.name": "Figure and table note size",
  "format.noteLineSpacing.name": "Figure and table note line spacing",
  "format.formulaSize.name": "Body formula size",
  "format.section.page": "Page",
  "format.thesisChapterPageBreaks.name": "Thesis chapter page breaks",
  "format.thesisChapterPageBreaks.desc": "Start the English abstract and each top-level section on a new page in thesis layouts.",
  "format.margin.top": "A4 top margin (cm)",
  "format.margin.bottom": "A4 bottom margin (cm)",
  "format.margin.left": "A4 left margin (cm)",
  "format.margin.right": "A4 right margin (cm)",
  "format.margin.summary": "top {top}, bottom {bottom}, left {left}, right {right} cm",
  "format.margin.invalid": "Enter a value from {min} to {max} cm for each margin.",
  "format.saveName.name": "Preset name (optional)",
  "format.saveName.desc": "Enter a name to save these settings as a thesis, journal, or other preset.",
  "format.saveName.placeholder": "For example: Thesis",
  "format.saveName.required": "Enter a preset name, such as a thesis or journal name.",
  "format.action.useDefault": "Use default template",
  "format.action.preview": "Preview current format (no export)",
  "format.action.saveAndExport": "Save preset and export",
  "format.action.export": "Export with current settings",
  "format.summary": "East Asian font {eastAsiaFont}; Latin/numeric font {westernFont}; body {bodySize} pt, {bodyLineSpacing} line spacing, {bodyIndent}-character first-line indent; tables {tableSize} pt, {tableLineSpacing} line spacing; captions {captionSize} pt; notes {noteSize} pt; A4 margins {margins}; figure gap fill {figureReflow}",
  "format.option.size.7_5": "7.5 pt",
  "format.option.size.9": "9 pt",
  "format.option.size.10_5": "10.5 pt",
  "format.option.size.12": "12 pt",
  "format.option.size.14": "14 pt",
  "format.option.size.15": "15 pt",
  "format.option.size.16": "16 pt",
  "format.option.size.18": "18 pt",
  "format.option.size.22": "22 pt",
  "format.option.line.1": "Single",
  "format.option.line.1_25": "1.25",
  "format.option.line.1_5": "1.5",
  "format.option.line.1_75": "1.75",
  "format.option.line.2": "Double",
  "format.option.indent.0": "No indent",
  "format.option.indent.1": "1-character first-line indent",
  "format.option.indent.2": "2-character first-line indent",
  "progressModal.export.title": "Exporting Word",
  "progressModal.export.success": "Export complete",
  "progressModal.export.failure": "Export failed",
  "progressModal.recolor.title": "Restoring Zotero citation colors",
  "progressModal.recolor.success": "Citation coloring complete",
  "progressModal.recolor.failure": "Citation coloring failed",
  "progressModal.starting": "Preparing to start the exporter...",
  "progressModal.processing": "Processing...",
  "progressModal.liveProcess": "Live process",
  "progressModal.processAria": "Live Word export process; text can be selected and copied",
  "progressModal.copyCurrent": "Copy current process",
  "progressModal.hide": "Hide window",
  "progressModal.noLog": "There is no process log to copy.",
  "progressModal.copyRejected": "The system rejected the copy operation",
  "progressModal.copyFailed": "Copy failed: {message}",
  "progressModal.failureLogCopied": "The failure log was copied to the clipboard.",
  "progressModal.processCopied": "The current export process was copied.",
  "progressModal.logNotFound": "The failure log file was not found.",
  "progressModal.openLogFailed": "Could not open the failure log: {message}",
  "progressModal.copyProcess": "Copy process",
  "progressModal.doneAndClose": "Done and close",
  "progressModal.errorLog": "Failure log: {path}",
  "progressModal.copyErrorLog": "Copy failure log",
  "progressModal.openLog": "Open log file",
  "progressModal.parseEventFailed": "Could not parse the progress event: {message}",
  "repositoryModal.title": "Set runtime repository",
  "repositoryModal.desc": "The plugin downloads the matching system runtime from the same-version GitHub Release. Enter the repository added to BRAT.",
  "repositoryModal.name": "GitHub repository",
  "repositoryModal.format": "Format: owner/repository",
  "runtime.compatibility.unsupported": "{platform}/{arch} is not supported.",
  "runtime.compatibility.platformMismatch": "The selected {target} runtime does not match the current system ({platform}/{arch}).",
  "runtime.compatibility.archMismatch": "The selected {target} runtime is incompatible with the current CPU architecture ({arch}).",
  "runtime.status.noLocalFs": "This vault is not on a local file system.",
  "runtime.status.incomplete": "The {target} runtime is not installed or is incomplete ({count} files missing).",
  "runtime.status.versionMismatch": "Runtime version {runtimeVersion} does not match plugin version {pluginVersion}.",
  "runtime.status.platformMismatch": "The installed runtime is {installed}; {required} is required.",
  "runtime.status.installed": "{target} runtime {version} is installed.",
  "runtime.status.manifestDamaged": "The runtime manifest is invalid: {message}",
  "runtime.install.duplicate": "The Word export runtime is already being installed. Wait for the current task; no additional click is needed.",
  "runtime.install.cannotInstall": "Cannot install the runtime: {message}",
  "runtime.install.noLocalFs": "The runtime cannot be installed because this vault is not on a local file system.",
  "runtime.install.cancelled": "Runtime installation was cancelled.",
  "runtime.install.invalidRepository": "The GitHub repository must use the owner/repository format.",
  "runtime.install.saveRepositoryFailed": "Could not save the runtime repository setting: {message}",
  "runtime.install.stage.prepare": "Preparing runtime installation",
  "runtime.install.stage.download": "Downloading the {target} Word export runtime {version}",
  "runtime.install.detail.download": "The package is about {size}. A slow GitHub connection may take several minutes.",
  "runtime.install.progress": "{stage}\nElapsed: {elapsed}. {detail}",
  "runtime.install.timeout": "The download request did not complete within {seconds} seconds and stopped. Check GitHub connectivity and retry.",
  "runtime.install.httpError": "GitHub Release returned HTTP {status}. Confirm that {version} is published and includes {asset}.",
  "runtime.install.stage.validateDownload": "Validating the download",
  "runtime.install.detail.validateDownload": "Checking the ZIP format, locally written size, and SHA-256.",
  "runtime.install.archiveMissing": "The runtime ZIP disappeared or changed size before extraction",
  "runtime.install.stage.extract": "Download complete ({size}); extracting",
  "runtime.install.detail.extract": "Keep Obsidian running.",
  "runtime.install.extractFailed": "Runtime extraction failed: {code}",
  "runtime.install.stage.validatePackage": "Validating the runtime package",
  "runtime.install.detail.validatePackage": "Checking the version and CPU platform.",
  "runtime.install.manifestMissing": "The runtime package is missing runtime/runtime-manifest.json",
  "runtime.install.packageMismatch": "Runtime package mismatch: version {version}, platform {platform}",
  "runtime.install.stage.replace": "Replacing the old runtime",
  "runtime.install.detail.replace": "The old runtime is backed up first and restored automatically if installation fails.",
  "runtime.install.stage.configurePython": "Configuring the private Python environment",
  "runtime.install.detail.configurePython": "Creating the virtual environment or accessing PyPI for the first time may take several minutes.",
  "runtime.install.pythonFailed": "Python environment setup failed: {code}",
  "runtime.install.stage.doctor": "Running final environment diagnostics",
  "runtime.install.detail.doctor": "Installation is almost complete.",
  "runtime.install.complete": "Word export runtime installation complete: {status}",
  "runtime.install.backupMissing": "The old runtime backup is missing",
  "runtime.install.restoreFailed": "Automatic restoration of the old runtime failed: {message}",
  "runtime.install.networkHint": "Confirm that a browser can open this version's GitHub Release, then retry after connectivity returns.",
  "runtime.install.retryHint": 'Run "Install or repair" again. If it still fails, run diagnostics and read the troubleshooting guide.',
  "runtime.install.backupRetained": "The old runtime backup was retained at: {path}.",
  "runtime.install.cleanupIncomplete": "The failed new runtime could not be cleaned up. Quit Obsidian completely before repairing it.",
  "runtime.install.failed": "Runtime installation failed during {stage}: {message}. {hint}{recovery}",
  "runtime.install.cleanupFailed": "Runtime installation ended, but its temporary directory could not be removed: {message}",
  "runtime.install.lockCleanupFailed": "The runtime installation lock could not be removed: {message}",
  "runtime.install.busy": "Another runtime installation is still running. Wait for it to finish and try again.",
  "runtime.install.archiveEmpty": "The downloaded file is empty or incomplete",
  "runtime.install.archiveNotZip": "GitHub returned content that is not a ZIP file. A proxy or sign-in page may have replaced the download.",
  "runtime.install.archiveWriteIncomplete": "The runtime ZIP was not written completely: expected {expected} bytes, wrote {actual} bytes",
  "runtime.doctor.notReady": "Environment diagnostics failed: {status}",
  "runtime.doctor.missing": "The cross-platform diagnostics program is missing. Install or repair the runtime first.",
  "runtime.doctor.passed": "Environment diagnostics passed: {summary}",
  "runtime.doctor.failed": "Environment diagnostics failed: {summary}",
  "runtimeDownload.title": "Download Word export runtime",
  "runtimeDownload.language": "Interface language / \u754C\u9762\u8BED\u8A00",
  "runtimeDownload.elapsed": "Elapsed: {elapsed}",
  "runtimeDownload.preparing": "Preparing the download",
  "runtimeDownload.checksum": "Fetching the SHA-256 checksum",
  "runtimeDownload.downloading": "Downloading {file}",
  "runtimeDownload.progressKnown": "{downloaded} / {total} \xB7 {percent}% \xB7 {speed} \xB7 about {eta} remaining",
  "runtimeDownload.progressKnownCalculating": "{downloaded} / {total} \xB7 {percent}% \xB7 {speed} \xB7 estimating remaining time",
  "runtimeDownload.progressUnknown": "Downloaded {downloaded} \xB7 {speed} \xB7 estimating remaining time",
  "runtimeDownload.verifying": "Verifying SHA-256",
  "runtimeDownload.cancel": "Cancel download",
  "runtimeDownload.retry": "Retry",
  "runtimeDownload.hide": "Continue in background",
  "runtimeDownload.retrying": "Temporary network error. Starting download attempt {attempt}/{max}\u2026",
  "runtimeDownload.cancelled": "The download was cancelled.",
  "runtimeDownload.failed": "Download failed: {message}",
  "runtimeDownload.networkError": "The GitHub connection was interrupted. Check the network or proxy and retry.",
  "runtimeDownload.checksumError": "A valid SHA-256 checksum for this runtime asset could not be read.",
  "runtimeDownload.fileError": "The runtime temporary download file could not be written.",
  "runtimeDownload.partExists": "A temporary file from an earlier download remains. Restart Obsidian and retry.",
  "runtimeDownload.responseIncomplete": "The download ended before all expected bytes arrived.",
  "runtimeDownload.unknownError": "The runtime download did not complete.",
  "runtimeDownload.shaMismatch": "SHA-256 verification failed. The download may be incomplete or replaced.",
  "runtimeDownload.shaPassed": "SHA-256 verification passed.",
  "runtimeDownload.complete": "Download complete. Continuing installation.",
  "recolor.noLocalFs": "Word files cannot be processed because this vault is not on a local file system.",
  "recolor.runtimeUnavailable": "The runtime is still unavailable: {status}",
  "recolor.toolMissing": "The Zotero citation coloring tool is missing. Install or repair the runtime.",
  "recolor.readFolderFailed": "Could not read Word files in the current folder: {message}",
  "recolor.noFiles": "There are no .docx files to process beside the current Markdown file.",
  "recolor.cancelled": "Zotero citation coloring was cancelled.",
  "recolor.fileMissing": "The selected Word file no longer exists: {path}",
  "recolor.launchStage": "Starting citation coloring",
  "recolor.launchDetail": "The source Word file will not be overwritten; Zotero fields remain refreshable",
  "recolor.launchFailed": "Could not start citation coloring: {message}",
  "recolor.completed": "Zotero citations were restored to blue: {file}",
  "recolor.failedWithDetails": "Citation coloring failed ({code}): {details}",
  "recolor.failedWithCode": "Citation coloring failed with exit code {code}.",
  "recolor.running": "Creating a blue-citation copy: {file}",
  "export.cancelled": "Word export was cancelled.",
  "export.noLocalFs": "The local exporter cannot start because this vault is not on a local file system.",
  "export.readMarkdownFailed": "Could not read the current Markdown: {message}",
  "export.runtimeUnavailable": "The runtime is still unavailable: {status}",
  "export.templateDirectoryFailed": "Could not create the user template directory.",
  "export.pythonMissing": "The Python exporter for this system is missing. Install or repair the runtime.",
  "export.readTemplatesFailed": "Could not read the Word template directory: {message}",
  "export.noTemplates": "The Word template directory contains no .docx files: {path}",
  "export.templateMissing": "The selected Word template was not found: {path}",
  "export.presetSaved": "Formatting preset saved: {name}",
  "export.outputRenamed": "A Word file with the same name already exists and was not changed. This export was saved as: {file}",
  "export.launchStage": "Starting the exporter",
  "export.launchDetail": "{mode} \xB7 {format}",
  "export.launchFailed": "Could not start Word export: {message}",
  "export.completed": "Word export complete: {file}",
  "export.failedWithDetails": "Word export failed ({code}): {details}",
  "export.failedWithCode": "Word export failed with exit code {code}.",
  "export.running": "Exporting ({mode} | {format}): {file}",
  "export.mode.strict": "Strict mode",
  "export.mode.compatible": "Compatible mode",
  "progress.export.init": "Initializing the export environment",
  "progress.export.readMarkdown": "Reading Markdown",
  "progress.export.normalizeMarkdown": "Normalizing Markdown",
  "progress.export.normalizeMarkdownDetail": "Headings, images, citation spacing, and equation labels",
  "progress.export.parseDocument": "Parsing document structure",
  "progress.export.parseDocumentDetail": "Scanning images, tables, equations, and citations",
  "progress.export.checkResources": "Checking document resources",
  "progress.export.checkResourcesDetail": "Images {images}; tables {tables}; equations {equations}",
  "progress.export.checkCitations": "Checking Zotero citations",
  "progress.export.checkCitationsDetail": "citekeys {count}",
  "progress.export.preflight": "Preflight complete",
  "progress.export.preflightDetail": "Mode {mode}; missing citekeys {missing}",
  "progress.export.generateDraft": "Generating the Word draft",
  "progress.export.generateDraftDetail": "Running Pandoc and pandoc-crossref",
  "progress.export.draftReady": "Word draft generated",
  "progress.export.formatDocument": "Formatting the Word document",
  "progress.export.formatDocumentDetail": "Fonts, scripts, equations, figures, tables, and Zotero fields",
  "progress.export.validateDocument": "Checking the Word document",
  "progress.export.validateDocumentDetail": "Figure gaps filled {reflowed}; structure, numbering, citation fields, and formatting checked",
  "progress.export.verifySource": "Verifying the source file",
  "progress.export.verifySourceDetail": "Checking whether the Markdown changed during export",
  "progress.export.openWord": "Opening Word",
  "progress.export.complete": "Export complete",
  "progress.export.failed": "Export failed",
  "progress.export.cancelled": "Cancelled",
  "progress.export.cancelledDetail": "The user cancelled the export",
  "progress.recolor.init": "Initializing citation coloring",
  "progress.recolor.readWord": "Reading Word",
  "progress.recolor.detectFields": "Detecting Zotero fields",
  "progress.recolor.detectFieldsDetail": "In-text citations and the bibliography",
  "progress.recolor.checkColors": "Checking citation colors",
  "progress.recolor.checkColorsDetail": "In-text citation fields {citations}; bibliography fields {bibliography}",
  "progress.recolor.openWord": "Opening Word",
  "progress.recolor.complete": "Citation coloring complete",
  "progress.recolor.failed": "Citation coloring failed",
  "progress.recolor.cancelled": "Cancelled",
  "progress.recolor.cancelledDetail": "The user cancelled citation coloring",
  "format.citationStyle.name": "Citation style (Zotero)",
  "format.citationStyle.desc": "Read styles installed in local Zotero for this export. Refresh and style changes remain available in Word.",
  "format.citationStyle.empty": "No local Zotero styles found. Install styles and reload, or keep manuscript settings.",
  "format.citationStyle.follow": "Use manuscript settings",
  "format.citationStyle.refresh": "Reload styles",
  "format.citationStyle.parentMissing": "The local parent style is missing. Use manual Word refresh, or reinstall this style in Zotero first.",
  "format.citationDisplay.name": "Initial citation display",
  "format.citationDisplay.desc": "Both modes preserve Zotero fields. Initial rendering falls back to Word Zotero Refresh for unsupported styles.",
  "progress.export.citationFallback": "Refresh citations with Zotero in Word",
  "format.citationDisplay.manual": "Refresh manually in Word",
  "format.citationDisplay.rendered": "Render readable citations during export (default)"
};

// src/locales/zh-cn.ts
var zhCN = {
  "common.cancel": "\u53D6\u6D88",
  "common.continue": "\u7EE7\u7EED",
  "common.close": "\u5173\u95ED",
  "common.unknown": "\u672A\u77E5",
  "common.enabled": "\u5F00\u542F",
  "common.disabled": "\u5173\u95ED",
  "common.default": "\u9ED8\u8BA4",
  "common.savedValue": "{value}\uFF08\u5DF2\u4FDD\u5B58\u503C\uFF09",
  "common.errorWithMessage": "{action}\uFF1A{message}",
  "duration.seconds": "{seconds} \u79D2",
  "duration.minutesSeconds": "{minutes} \u5206 {seconds} \u79D2",
  "command.exportKeepFigures": "\u5BFC\u51FA\u5F53\u524D Markdown \u5230 Word\uFF08\u4FDD\u6301\u56FE\u7247\u4F4D\u7F6E\uFF09",
  "command.exportReflowFigures": "\u5BFC\u51FA\u5F53\u524D Markdown \u5230 Word\uFF08\u81EA\u52A8\u56DE\u586B\u56FE\u7247\u5206\u9875\u7A7A\u767D\uFF09",
  "command.reapplyBlueCitations": "\u6062\u590D\u5BFC\u51FA Word \u4E2D\u7684\u84DD\u8272 Zotero \u5F15\u6587",
  "command.exportPreview": "\u9884\u89C8\u5BFC\u51FA\u6548\u679C\uFF08\u4E0D\u751F\u6210 Word\uFF09",
  "preview.editorMenu.name": "\u9884\u89C8\u5BFC\u51FA\u6548\u679C\uFF08\u4E0D\u751F\u6210 Word\uFF09",
  "command.companionBibliography": "\u9884\u89C8\uFF1A\u4E3A\u5F53\u524D\u7B14\u8BB0\u751F\u6210\u968F\u7A3F\u6587\u732E\u5E93\uFF08\u7CBE\u7B80 .bib\uFF09",
  "preview.companionBib.none": "\u5F53\u524D\u7B14\u8BB0\u6CA1\u6709\u53EF\u63D0\u53D6\u7684\u5F15\u7528\uFF08@key\uFF09\u3002",
  "preview.companionBib.noSource": "\u627E\u4E0D\u5230\u6E90\u6587\u732E\u5E93\uFF1A\u8BF7\u5148\u5728 frontmatter \u914D\u7F6E bibliography\uFF0C\u518D\u751F\u6210\u968F\u7A3F\u6587\u732E\u5E93\u3002",
  "preview.companionBib.readFailed": "\u8BFB\u53D6\u6E90\u6587\u732E\u5E93\u5931\u8D25\uFF1A{message}",
  "preview.companionBib.noMatch": "\u6E90\u6587\u732E\u5E93\u4E2D\u6CA1\u6709\u547D\u4E2D\u4EFB\u4F55\u5F15\u7528\u6761\u76EE\uFF1A{source}",
  "preview.companionBib.done": "\u968F\u7A3F\u6587\u732E\u5E93\u5DF2\u751F\u6210\uFF1A{file}\uFF0C\u6536\u5F55 {found} \u6761\u3002",
  "preview.companionBib.missingPart": "\u7F3A\u5931 {count} \u6761\uFF1A{missing}\u3002",
  "preview.companionBib.frontmatterHint": " \u672C\u7B14\u8BB0 frontmatter \u672A\u914D bibliography\uFF0C\u5EFA\u8BAE\u52A0\u4E00\u884C\uFF1Abibliography: {relative}",
  "command.installRuntime": "\u5B89\u88C5\u6216\u4FEE\u590D Word \u5BFC\u51FA\u8FD0\u884C\u65F6",
  "command.checkRuntime": "\u68C0\u67E5 Word \u5BFC\u51FA\u8FD0\u884C\u65F6",
  "preview.view.title": "\u5BFC\u51FA\u9884\u89C8",
  "preview.banner": "<b>\u6F14\u7EC3\u9884\u89C8</b> \xB7 \u9875\u7801\u4E3A\u4F30\u7B97\u503C\u3002<b>\u6309\u4F4F Ctrl \u70B9\u51FB</b>\u5F15\u6587\u6216\u56FE\u8868\u7F16\u53F7\u53EF\u8DF3\u8F6C\u3002 \u53F3\u952E\u70B9\u51FB\u56FE\u7247\u53EF\u8C03\u6574\u5BBD\u5EA6\uFF0CCtrl+Z \u64A4\u56DE\u3002 \u70B9\u51FB\u8868\u683C\u53EF\u62D6\u52A8\u5217\u8FB9\u754C\u3002",
  "preview.tableBoundary": "\u5217\u8FB9\u754C",
  "preview.imageWidth": "\u56FE\u7247\u5BBD\u5EA6\uFF08\u5360\u7248\u5FC3\uFF09",
  "preview.imageWidthDefault": "\u6062\u590D\u9ED8\u8BA4\u5BBD\u5EA6\uFF08100%\uFF09",
  "preview.imageWidthCustom": "\u81EA\u5B9A\u4E49\u5BBD\u5EA6\u2026",
  "preview.imageWidthCustomValue": "\u81EA\u5B9A\u4E49\u5BBD\u5EA6\uFF08{width}%\uFF09\u2026",
  "preview.imageWidthCustomDesc": "\u53EF\u8F93\u5165 85.5% \u6216 1.1 \u500D\u3002100% \u4E3A\u7248\u5FC3\u5BBD\u5EA6\uFF0C\u653E\u5927\u65F6\u56FE\u7247\u4ECD\u4F1A\u9002\u914D\u7EB8\u5F20\u3002",
  "preview.imageWidthApply": "\u5E94\u7528",
  "preview.imageWidthInvalid": "\u8BF7\u8F93\u5165\u5927\u4E8E\u96F6\u7684\u767E\u5206\u6BD4\u6216\u500D\u6570\u3002",
  "preview.pageLandscape": "\u5C06\u7B2C {page} \u9875\u8BBE\u4E3A\u6A2A\u5411",
  "preview.pagePortrait": "\u5C06\u7B2C {page} \u9875\u6062\u590D\u4E3A\u7AD6\u5411",
  "preview.working": "\u6B63\u5728\u751F\u6210\u6F14\u7EC3\u9884\u89C8\u2026",
  "preview.needMarkdown": "\u8BF7\u5148\u6253\u5F00\u4E00\u4E2A Markdown \u7B14\u8BB0\u518D\u9884\u89C8\u3002",
  "preview.orderSafetyFallback": "\u9884\u89C8\u5206\u9875\u5B8C\u6574\u6027\u6821\u9A8C\u672A\u901A\u8FC7\uFF0C\u5DF2\u81EA\u52A8\u56DE\u9000\u5230\u5B89\u5168\u5206\u9875\u6A21\u5F0F\uFF08\u5185\u5BB9\u5B8C\u6574\uFF0C\u4F46\u672C\u9875\u4E0D\u518D\u505A\u6BB5\u843D\u8DE8\u9875\u5207\u5206\uFF09\u3002",
  "preview.orphanTableLabels": "\u6709 {count} \u4E2A\u8868\u6807\u7B7E\uFF08{labels}\uFF09\u5199\u5728\u4E86\u8868\u5934/\u8868\u4F53\u91CC\u800C\u4E0D\u662F\u9898\u6CE8\u884C\uFF0C\u8FD9\u4E9B\u8868\u5C06\u6CA1\u6709\u7F16\u53F7\uFF08\u4E0E\u5BFC\u51FA Word \u4E00\u81F4\uFF09\u3002\u5982\u9700\u7F16\u53F7\uFF0C\u8BF7\u53E6\u8D77\u4E00\u884C\u5199\u9898\u6CE8\uFF08\u4EE5\u5192\u53F7\u5F00\u5934\uFF09\uFF1A\u8868\u9898\u6587\u672C {#tbl:\u6807\u7B7E}",
  "preview.bibMissing": "\u5F53\u524D\u7B14\u8BB0\u672A\u914D\u7F6E bibliography\uFF0C\u5F15\u7528\u6309\u539F\u6837\u663E\u793A\uFF1B\u8BF7\u5728 frontmatter \u8865\u5145\u6587\u732E\u5E93\u8DEF\u5F84\u3002",
  "preview.cslMissing": "\u5F15\u7528\u6837\u5F0F\u6587\u4EF6\u5728\u672C\u673A\u4E0D\u5B58\u5728\uFF08{path}\uFF09\uFF0C\u9884\u89C8\u6539\u7528\u9ED8\u8BA4\u6837\u5F0F\u6E32\u67D3\uFF1B\u53EF\u628A\u6837\u5F0F\u6587\u4EF6\u653E\u8FDB\u5E93\u5185\u5E76\u5728 frontmatter \u7528\u76F8\u5BF9\u8DEF\u5F84\u5F15\u7528\uFF0C\u6216\u5728\u672C\u673A Zotero \u5B89\u88C5\u540C\u540D\u6837\u5F0F\u3002",
  "preview.pandocMissing": "\u672A\u627E\u5230 Pandoc\uFF1A\u8BF7\u5148\u5B89\u88C5\u6216\u4FEE\u590D Word \u5BFC\u51FA\u8FD0\u884C\u65F6\u3002",
  "preview.vaultPathMissing": "\u65E0\u6CD5\u786E\u5B9A\u5E93\u8DEF\u5F84\uFF0C\u9884\u89C8\u4E2D\u6B62\u3002",
  "preview.pandocFailed": "\u9884\u89C8\u5931\u8D25\uFF1A{message}",
  "preview.viewMissing": "\u9884\u89C8\u9762\u677F\u672A\u5C31\u7EEA\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  "preview.pdf": "\u4FDD\u5B58 PDF",
  "preview.bibliography": "\u6587\u732E\u8868",
  "preview.word": "\u4FDD\u5B58 Word",
  "preview.wordWorking": "\u6B63\u5728\u5C06\u5F53\u524D\u9884\u89C8\u4FDD\u5B58\u4E3A Word\u2026",
  "preview.wordSaved": "\u5DF2\u4FDD\u5B58 Word\uFF1A{file}",
  "preview.wordUnavailable": "\u5F53\u524D\u65E0\u6CD5\u76F4\u63A5\u4FDD\u5B58\u9884\u89C8 Word\uFF0C\u8BF7\u68C0\u67E5\u63D2\u4EF6\u8FD0\u884C\u73AF\u5883\u548C Obsidian \u684C\u9762\u5BA2\u6237\u7AEF\u3002",
  "preview.wordImagesFailed": "\u9884\u89C8\u4E2D\u6709\u539F\u56FE\u672A\u52A0\u8F7D\u3002\u8BF7\u5237\u65B0\u9884\u89C8\u540E\u91CD\u8BD5\u3002",
  "preview.wordFailed": "\u4FDD\u5B58 Word \u5931\u8D25\uFF1A{message}",
  "preview.openFailed": "{file} \u5DF2\u4FDD\u5B58\uFF0C\u4F46\u7CFB\u7EDF\u6CA1\u6709\u6253\u5F00\u5B83\uFF1A{message}",
  "preview.pdfName": "\u5BFC\u51FA\u6587\u4EF6\u540D",
  "preview.pdfNameDescription": "\u9ED8\u8BA4\u4F7F\u7528\u6587\u7AE0\u6B63\u6807\u9898\uFF0C\u4FDD\u5B58\u65F6\u4E5F\u53EF\u6539\u540D\u3002",
  "preview.pdfNotReady": "\u8BF7\u5148\u751F\u6210\u5206\u9875\u9884\u89C8\u3002",
  "preview.pdfUnavailable": "\u5F53\u524D Obsidian \u5B89\u88C5\u7A0B\u5E8F\u4E0D\u652F\u6301\u76F4\u63A5\u4FDD\u5B58 PDF\u3002\u8BF7\u5B89\u88C5\u65B0\u7248\u684C\u9762\u5BA2\u6237\u7AEF\u3002",
  "preview.pdfWorking": "\u6B63\u5728\u751F\u6210 PDF\u2026",
  "preview.pdfSaved": "\u5DF2\u4FDD\u5B58 PDF\uFF1A{file}",
  "preview.pdfTimeout": "\u751F\u6210 PDF \u8D85\u65F6\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002",
  "preview.pdfImagesFailed": "PDF \u6E32\u67D3\u65F6\u6709\u56FE\u7247\u52A0\u8F7D\u5931\u8D25\u3002\u8BF7\u5237\u65B0\u9884\u89C8\u540E\u91CD\u8BD5\u3002",
  "preview.pdfFailed": "\u5BFC\u51FA PDF \u5931\u8D25\uFF1A{message}",
  "preview.modifyFormat": "\u4FEE\u6539\u9884\u89C8\u683C\u5F0F",
  "preview.formatTitle": "\u8BBE\u7F6E\u5BFC\u51FA\u9884\u89C8\u683C\u5F0F",
  "preview.formatDescription": "\u9ED8\u8BA4\u4F7F\u7528\u4E25\u683C\u6A21\u5F0F\u7684\u7248\u5F0F\u3002Word \u6A21\u677F\u3001\u56FE\u7247\u56DE\u586B\u548C Word \u5F15\u7528\u5237\u65B0\u5728\u6B63\u5F0F\u5BFC\u51FA\u65F6\u8BBE\u7F6E\u3002",
  "preview.formatSummary": "\u5F53\u524D\u9884\u89C8\u683C\u5F0F",
  "preview.resetFormat": "\u6062\u590D\u9ED8\u8BA4\u683C\u5F0F",
  "preview.citationStyleDescription": "\u9009\u62E9 Zotero \u5F15\u7528\u6837\u5F0F\u3002\u9884\u89C8\u4F7F\u7528\u7A3F\u4EF6\u7684\u672C\u5730\u6587\u732E\u5E93\u3002",
  "preview.citationStyleParentMissing": "\u6B64\u6837\u5F0F\u7F3A\u5C11\u672C\u673A\u7236\u6837\u5F0F\u3002\u8BF7\u5728 Zotero \u4E2D\u91CD\u88C5\u6837\u5F0F\uFF0C\u6216\u6CBF\u7528\u7A3F\u4EF6\u8BBE\u7F6E\u3002",
  "preview.citationStyleFailed": "\u65E0\u6CD5\u5728\u9884\u89C8\u4E2D\u6E32\u67D3\u6837\u5F0F\u300C{style}\u300D\uFF1A{message}",
  "preview.refresh": "\u5237\u65B0\u9884\u89C8",
  "settings.title": "MD Export Word",
  "settings.language.name": "\u754C\u9762\u8BED\u8A00 / Interface language",
  "settings.language.desc": "\u5207\u6362\u63D2\u4EF6\u754C\u9762\u3001\u547D\u4EE4\u548C\u8FDB\u5EA6\u63D0\u793A\u7684\u8BED\u8A00\u3002",
  "settings.language.system": "\u8DDF\u968F Obsidian",
  "settings.language.zhCN": "\u7B80\u4F53\u4E2D\u6587",
  "settings.language.en": "English",
  "settings.repository.name": "\u8FD0\u884C\u65F6\u53D1\u5E03\u4ED3\u5E93",
  "settings.repository.desc": "\u901A\u5E38\u7531\u6B63\u5F0F Release \u81EA\u52A8\u5199\u5165\uFF1B\u4EC5\u5728\u81EA\u5EFA\u5206\u652F\u6216\u79C1\u6709\u4ED3\u5E93\u4E2D\u9700\u8981\u4FEE\u6539\u3002",
  "settings.repository.placeholder": "owner/obsidian-md-export-word",
  "settings.autoOpen.name": "\u5BFC\u51FA\u6210\u529F\u540E\u81EA\u52A8\u6253\u5F00 Word",
  "settings.autoOpen.desc": "\u9ED8\u8BA4\u5F00\u542F\uFF1B\u53EA\u6709\u5BFC\u51FA\u548C\u81EA\u52A8\u81EA\u68C0\u5747\u6210\u529F\u65F6\u624D\u4F1A\u6253\u5F00\u751F\u6210\u7684 .docx\u3002",
  "settings.paragraphSplit.name": "\u9884\u89C8\u6BB5\u843D\u8DE8\u9875\u7EED\u884C",
  "settings.paragraphSplit.desc": "\u957F\u6BB5\u843D\u5728\u4E0B\u4E00\u9875\u7EED\u6392\u3002\u5173\u95ED\u540E\u6309\u6574\u6BB5\u5206\u9875\u3002",
  "settings.scrollSync.name": "\u9884\u89C8\u4E0E\u7F16\u8F91\u5668\u53CC\u5411\u6EDA\u52A8\u540C\u6B65",
  "settings.scrollSync.desc": "\u9ED8\u8BA4\u5173\u95ED\uFF1A\u4E24\u4FA7\u5404\u81EA\u72EC\u7ACB\u6EDA\u52A8\u3002\u5F00\u542F\u540E\u6EDA\u52A8\u4EFB\u4E00\u4FA7\u53E6\u4E00\u4FA7\u6309\u6BD4\u4F8B\u8DDF\u968F\u3002",
  "settings.runtimePlatform.name": "\u8FD0\u884C\u65F6\u5E73\u53F0",
  "settings.runtimePlatform.desc": "\u9ED8\u8BA4\u81EA\u52A8\u8BC6\u522B\uFF1B\u4EC5\u5728 Apple Silicon Mac \u9700\u8981\u7528 Rosetta \u8FD0\u884C Intel \u4E8C\u8FDB\u5236\u65F6\u624B\u52A8\u8C03\u6574\u3002",
  "settings.runtimePlatform.auto": "\u81EA\u52A8\u68C0\u6D4B\uFF08{target}\uFF09",
  "settings.runtime.name": "Word \u5BFC\u51FA\u8FD0\u884C\u65F6",
  "settings.runtime.installingDesc": "\u6B63\u5728\u5B89\u88C5\u8FD0\u884C\u65F6\u3002\u5F53\u524D\u4EFB\u52A1\u5B8C\u6210\u524D\u65E0\u9700\u91CD\u590D\u64CD\u4F5C\u3002",
  "settings.runtime.installing": "\u6B63\u5728\u5B89\u88C5...",
  "settings.runtime.installOrRepair": "\u5B89\u88C5\u6216\u4FEE\u590D",
  "settings.runtime.doctor": "\u73AF\u5883\u81EA\u68C0",
  "exportMode.title": "\u9009\u62E9 Markdown \u2192 Word \u5BFC\u51FA\u6A21\u5F0F",
  "exportMode.desc": "\u6E90 Markdown \u4E0D\u4F1A\u88AB\u4FEE\u6539\u3002\u8BF7\u9009\u62E9\u672C\u6B21\u5BF9 Zotero \u7F3A\u5931\u5F15\u7528\u7684\u5904\u7406\u65B9\u5F0F\u3002",
  "exportMode.strict.name": "\u4E25\u683C\u6A21\u5F0F",
  "exportMode.strict.desc": "\u7528\u4E8E\u81EA\u5DF1\u7684\u8BBA\u6587\uFF1AZotero \u7F3A\u5C11\u4EFB\u4E00 citekey \u5C31\u505C\u6B62\u5BFC\u51FA\u3002",
  "exportMode.strict.action": "\u4F7F\u7528\u4E25\u683C\u6A21\u5F0F",
  "exportMode.compatible.name": "\u517C\u5BB9\u6A21\u5F0F",
  "exportMode.compatible.desc": "\u7528\u4E8E\u5916\u6765 Markdown\uFF1A\u7F3A\u5931 citekey \u4FDD\u7559\u4E3A\u7EA2\u5B57\u9EC4\u5E95\u5360\u4F4D\u7B26\uFF0C\u5E76\u5199\u5165\u65E5\u5FD7\u3002",
  "exportMode.compatible.action": "\u4F7F\u7528\u517C\u5BB9\u6A21\u5F0F",
  "exportMode.preview.name": "\u5148\u770B\u770B\u5BFC\u51FA\u6548\u679C",
  "exportMode.preview.desc": "\u5148\u9009\u62E9\u6837\u5F0F\u548C\u7248\u5F0F\uFF0C\u518D\u5728\u53F3\u4FA7\u67E5\u770B\u5206\u9875\u9884\u89C8\u3002",
  "exportMode.preview.action": "\u9884\u89C8\uFF08\u4E0D\u5BFC\u51FA\uFF09",
  "wordSelect.title": "\u6062\u590D Word \u4E2D\u7684\u84DD\u8272 Zotero \u5F15\u6587",
  "wordSelect.desc": "\u8BF7\u5148\u5728 Word \u4E2D\u5B8C\u6210 Zotero Refresh \u5E76\u4FDD\u5B58\u6587\u6863\uFF0C\u6700\u597D\u5173\u95ED\u8BE5\u6587\u6863\u3002\u7A0B\u5E8F\u4F1A\u751F\u6210\u65B0\u526F\u672C\uFF0C\u4E0D\u8986\u76D6\u6E90 Word\uFF1B\u6B63\u6587\u5F15\u6587\u8BBE\u4E3A\u84DD\u8272\uFF0C\u6587\u672B\u53C2\u8003\u6587\u732E\u4FDD\u6301\u9ED1\u8272\u3002",
  "wordSelect.file.name": "\u9009\u62E9 Word \u6587\u4EF6",
  "wordSelect.file.desc": "\u5217\u51FA\u5F53\u524D Markdown \u6240\u5728\u6587\u4EF6\u5939\u4E2D\u7684 .docx\uFF0C\u6700\u8FD1\u4FEE\u6539\u7684\u6392\u5728\u6700\u524D\u3002",
  "wordSelect.action": "\u751F\u6210\u84DD\u8272\u5F15\u6587\u526F\u672C",
  "format.title": "\u8BBE\u7F6E Word \u5BFC\u51FA\u683C\u5F0F",
  "format.intro": "\u4E0D\u4FEE\u6539\u4EFB\u4F55\u9009\u9879\u65F6\u4F7F\u7528\u5F53\u524D\u671F\u520A\u6A21\u677F\uFF08{summary}\uFF09\u3002",
  "format.defaultValue": "\u9ED8\u8BA4\uFF1A{value}",
  "format.figureFlow.name": "\u56FE\u7247\u5206\u9875\u65B9\u5F0F",
  "format.figureFlow.desc": "\u9ED8\u8BA4\u4FDD\u6301 Markdown \u4E2D\u7684\u56FE\u7247\u4F4D\u7F6E\u548C\u56FE\u6587\u987A\u5E8F\uFF1B\u53EA\u6709\u9009\u62E9\u81EA\u52A8\u56DE\u586B\u65F6\uFF0C\u624D\u4F1A\u628A\u56FE\u7247\u540E\u540C\u4E00\u5C0F\u8282\u7684\u8FDE\u7EED\u6B63\u6587\u63D0\u524D\uFF0C\u4EE5\u51CF\u5C11\u5927\u56FE\u6362\u9875\u524D\u7684\u7A7A\u767D\u3002",
  "format.figureFlow.keep": "\u4FDD\u6301\u56FE\u7247\u539F\u4F4D\uFF08\u9ED8\u8BA4\uFF09",
  "format.figureFlow.reflow": "\u81EA\u52A8\u56DE\u586B\u5206\u9875\u7A7A\u767D",
  "format.outputName.name": "Word \u6587\u4EF6\u540D",
  "format.outputName.desc": "\u9ED8\u8BA4\u8BFB\u53D6 Markdown \u7684\u6587\u7AE0\u4E00\u7EA7\u6807\u9898\uFF1B\u53EF\u76F4\u63A5\u4FEE\u6539\uFF0C\u65E0\u9700\u8F93\u5165 .docx\uFF1B\u540C\u540D\u6587\u4EF6\u81EA\u52A8\u6DFB\u52A0\u65F6\u95F4\u6233\u3002",
  "format.outputName.placeholder": "\u8BF7\u8F93\u5165 Word \u6587\u4EF6\u540D",
  "format.outputName.empty": "Word \u6587\u4EF6\u540D\u4E0D\u80FD\u4E3A\u7A7A\u3002",
  "format.outputName.invalidCharacters": 'Word \u6587\u4EF6\u540D\u4E0D\u80FD\u5305\u542B < > : " / \\ | ? * \u7B49\u5B57\u7B26\u3002',
  "format.outputName.trailingCharacter": "Word \u6587\u4EF6\u540D\u4E0D\u80FD\u4EE5\u53E5\u70B9\u6216\u7A7A\u683C\u7ED3\u5C3E\u3002",
  "format.outputName.reserved": "\u201C{name}\u201D\u662F Windows \u4FDD\u7559\u6587\u4EF6\u540D\uFF0C\u8BF7\u66F4\u6362\u3002",
  "format.defaultOutputName": "\u5BFC\u51FA\u6587\u6863",
  "format.preset.name": "\u683C\u5F0F\u65B9\u6848",
  "format.preset.desc": "\u53EF\u8C03\u7528\u4E4B\u524D\u4FDD\u5B58\u7684\u6BD5\u4E1A\u8BBA\u6587\u6216\u5176\u4ED6\u671F\u520A\u65B9\u6848\u3002",
  "format.preset.default": "\u5F53\u524D\u671F\u520A\u6A21\u677F\uFF08\u9ED8\u8BA4\uFF09",
  "format.preset.defaultName": "\u5F53\u524D\u671F\u520A\u6A21\u677F",
  "format.preset.customName": "\u672C\u6B21\u81EA\u5B9A\u4E49",
  "format.template.name": "\u53C2\u8003 Word \u6A21\u677F",
  "format.template.default": "\u9ED8\u8BA4\uFF1A{file}",
  "format.includeBibliography.name": "\u8F93\u51FA\u6587\u672B\u53C2\u8003\u6587\u732E",
  "format.includeBibliography.desc": "\u7F3A\u5C11\u6807\u9898\u65F6\u81EA\u52A8\u6DFB\u52A0\u3002\u5173\u95ED\u540E\u53EA\u4FDD\u7559\u6B63\u6587\u5F15\u6587\u3002",
  "format.section.body": "\u6B63\u6587\u4E0E\u5B57\u4F53",
  "format.eastAsiaFont.name": "\u4E2D\u6587\u5B57\u4F53",
  "format.eastAsiaFont.default": "\u9ED8\u8BA4\uFF1A{font}",
  "format.westernFont.name": "\u82F1\u6587\u548C\u6570\u5B57\u5B57\u4F53",
  "format.westernFont.default": "\u9ED8\u8BA4\uFF1A{font}",
  "format.font.followWestern": "\u8DDF\u968F\u82F1\u6587\u548C\u6570\u5B57\u5B57\u4F53",
  "format.font.followWesternDefault": "\u82F1\u6587\u7A3F\u9ED8\u8BA4\u8DDF\u968F\u82F1\u6587\u548C\u6570\u5B57\u5B57\u4F53\u3002",
  "format.font.custom": "\u81EA\u5B9A\u4E49\u5B57\u4F53\u2026",
  "format.font.customDesc": "\u8F93\u5165\u7CFB\u7EDF\u6216 Word \u4E2D\u663E\u793A\u7684\u5B57\u4F53\u540D\u79F0\u3002",
  "format.bodySize.name": "\u6B63\u6587\u5B57\u53F7",
  "format.bodyLineSpacing.name": "\u6B63\u6587\u884C\u8DDD",
  "format.bodyIndent.name": "\u6B63\u6587\u9996\u884C\u7F29\u8FDB",
  "format.documentLanguage.name": "\u7A3F\u4EF6\u8BED\u8A00",
  "format.englishCaptions.name": "\u5305\u542B\u82F1\u6587\u56FE\u9898\uFF0F\u8868\u9898",
  "format.englishCaptions.desc": "\u9ED8\u8BA4\u5F00\u542F\uFF0C\u5BFC\u51FA\u7A3F\u4EF6\u4E2D\u5DF2\u6709\u7684\u5BF9\u5E94\u82F1\u6587\u9898\u540D\u3002\u5173\u95ED\u540E\u4EC5\u4ECE\u672C\u6B21 Word \u8F93\u51FA\u4E2D\u7701\u7565 Figure Caption EN \u548C Table Caption EN \u9898\u6CE8\u5757\uFF0C\u4E0D\u4FEE\u6539 Markdown\uFF0C\u4E5F\u4E0D\u81EA\u52A8\u751F\u6210\u7FFB\u8BD1\u3002\u53EF\u4FDD\u5B58\u5230\u683C\u5F0F\u65B9\u6848\u3002",
  "format.documentLanguage.desc": "\u9ED8\u8BA4\u6CBF\u7528\u7B14\u8BB0\u7684 lang\u3002\u82F1\u6587\u7A3F\u9996\u884C\u7F29\u8FDB\u4E24\u4E2A\u534A\u89D2\u5B57\u7B26\u5BBD\uFF081 em\uFF09\uFF0C\u4E2D\u6587\u7A3F\u9996\u884C\u7F29\u8FDB\u4E24\u4E2A\u5168\u89D2\u5B57\u7B26\u5BBD\uFF082 em\uFF09\u3002\u82F1\u6587\u7A3F\u7684\u4E2D\u6587\u5B57\u4F53\u9ED8\u8BA4\u8DDF\u968F\u897F\u6587\u5B57\u4F53\uFF0C\u53EF\u5355\u72EC\u8BBE\u7F6E\u3002",
  "format.documentLanguage.zhCN": "\u4E2D\u6587\u7A3F",
  "format.documentLanguage.en": "\u82F1\u6587\u7A3F",
  "format.section.headings": "\u9898\u76EE\u4E0E\u6807\u9898",
  "format.titleSize.name": "\u603B\u9898\u76EE\u5B57\u53F7\uFF08frontmatter title\uFF0CWord Title\uFF09",
  "format.titleLineSpacing.name": "\u6587\u7AE0\u9898\u76EE\u884C\u8DDD",
  "format.heading1Size.name": "\u4E00\u7EA7\u6807\u9898\u5B57\u53F7\uFF08Markdown #\uFF09",
  "format.heading2Size.name": "\u4E8C\u7EA7\u6807\u9898\u5B57\u53F7\uFF08Markdown ##\uFF09",
  "format.heading3Size.name": "\u4E09\u7EA7\u6807\u9898\u5B57\u53F7\uFF08Markdown ###\uFF09",
  "format.heading4Size.name": "\u56DB\u7EA7\u6807\u9898\u5B57\u53F7\uFF08Markdown ####\uFF09",
  "format.headingLineSpacing.name": "\u8282\u6807\u9898\u884C\u8DDD",
  "format.section.tablesCaptionsNotes": "\u8868\u683C\u3001\u56FE\u8868\u9898\u4E0E\u6CE8\u91CA",
  "format.tableSize.name": "\u8868\u683C\u5B57\u53F7\uFF08\u542B\u8868\u5185\u516C\u5F0F\uFF09",
  "format.tableLineSpacing.name": "\u8868\u683C\u884C\u8DDD",
  "format.captionSize.name": "\u56FE\u540D\u3001\u8868\u540D\u5B57\u53F7",
  "format.captionLineSpacing.name": "\u56FE\u540D\u3001\u8868\u540D\u884C\u8DDD",
  "format.noteSize.name": "\u56FE\u6CE8\u3001\u8868\u6CE8\u5B57\u53F7",
  "format.noteLineSpacing.name": "\u56FE\u6CE8\u3001\u8868\u6CE8\u884C\u8DDD",
  "format.formulaSize.name": "\u6B63\u6587\u516C\u5F0F\u5B57\u53F7",
  "format.section.page": "\u9875\u9762",
  "format.thesisChapterPageBreaks.name": "\u8BBA\u6587\u5206\u7AE0\u5206\u9875",
  "format.thesisChapterPageBreaks.desc": "\u9002\u7528\u4E8E\u5B66\u4F4D\u8BBA\u6587\u3002\u82F1\u6587\u6458\u8981\u548C\u5404\u4E00\u7EA7\u7AE0\u8282\u53E6\u8D77\u4E00\u9875\u3002",
  "format.margin.top": "A4 \u4E0A\u8FB9\u8DDD\uFF08cm\uFF09",
  "format.margin.bottom": "A4 \u4E0B\u8FB9\u8DDD\uFF08cm\uFF09",
  "format.margin.left": "A4 \u5DE6\u8FB9\u8DDD\uFF08cm\uFF09",
  "format.margin.right": "A4 \u53F3\u8FB9\u8DDD\uFF08cm\uFF09",
  "format.margin.summary": "\u4E0A {top}\u3001\u4E0B {bottom}\u3001\u5DE6 {left}\u3001\u53F3 {right} cm",
  "format.margin.invalid": "\u8BF7\u5C06\u56DB\u8FB9\u9875\u8FB9\u8DDD\u5206\u522B\u8BBE\u4E3A {min}\u2013{max} cm \u5185\u7684\u6570\u503C\u3002",
  "format.saveName.name": "\u65B9\u6848\u540D\u79F0\uFF08\u53EF\u9009\uFF09",
  "format.saveName.desc": "\u586B\u5199\u540E\u53EF\u4FDD\u5B58\u4E3A\u201C\u6BD5\u4E1A\u8BBA\u6587\u201D\u201C\u67D0\u671F\u520A\u201D\u7B49\u65B9\u6848\u3002",
  "format.saveName.placeholder": "\u4F8B\u5982\uFF1A\u6BD5\u4E1A\u8BBA\u6587",
  "format.saveName.required": "\u8BF7\u5148\u586B\u5199\u683C\u5F0F\u65B9\u6848\u540D\u79F0\uFF0C\u4F8B\u5982\u201C\u6BD5\u4E1A\u8BBA\u6587\u201D\u6216\u671F\u520A\u540D\u79F0\u3002",
  "format.action.useDefault": "\u4F7F\u7528\u9ED8\u8BA4\u6A21\u677F",
  "format.action.preview": "\u9884\u89C8\u5F53\u524D\u683C\u5F0F\uFF08\u4E0D\u5BFC\u51FA\uFF09",
  "format.action.saveAndExport": "\u4FDD\u5B58\u65B9\u6848\u5E76\u5BFC\u51FA",
  "format.action.export": "\u6309\u5F53\u524D\u8BBE\u7F6E\u5BFC\u51FA",
  "format.summary": "\u4E2D\u6587 {eastAsiaFont}\uFF1B\u82F1\u6587/\u6570\u5B57 {westernFont}\uFF1B\u6B63\u6587 {bodySize} pt\u3001{bodyLineSpacing} \u500D\u884C\u8DDD\u3001\u9996\u884C {bodyIndent} \u5B57\uFF1B\u8868\u683C {tableSize} pt\u3001{tableLineSpacing} \u500D\u884C\u8DDD\uFF1B\u56FE\u8868\u9898 {captionSize} pt\uFF1B\u56FE\u8868\u6CE8 {noteSize} pt\uFF1BA4 \u9875\u8FB9\u8DDD {margins}\uFF1B\u56FE\u7247\u5206\u9875\u56DE\u586B {figureReflow}",
  "format.option.size.7_5": "\u516D\u53F7\uFF087.5 pt\uFF09",
  "format.option.size.9": "\u5C0F\u4E94\uFF089 pt\uFF09",
  "format.option.size.10_5": "\u4E94\u53F7\uFF0810.5 pt\uFF09",
  "format.option.size.12": "\u5C0F\u56DB\uFF0812 pt\uFF09",
  "format.option.size.14": "\u56DB\u53F7\uFF0814 pt\uFF09",
  "format.option.size.15": "\u5C0F\u4E09\uFF0815 pt\uFF09",
  "format.option.size.16": "\u4E09\u53F7\uFF0816 pt\uFF09",
  "format.option.size.18": "\u5C0F\u4E8C\uFF0818 pt\uFF09",
  "format.option.size.22": "\u4E8C\u53F7\uFF0822 pt\uFF09",
  "format.option.line.1": "\u5355\u500D\u884C\u8DDD",
  "format.option.line.1_25": "1.25 \u500D\u884C\u8DDD",
  "format.option.line.1_5": "1.5 \u500D\u884C\u8DDD",
  "format.option.line.1_75": "1.75 \u500D\u884C\u8DDD",
  "format.option.line.2": "2 \u500D\u884C\u8DDD",
  "format.option.indent.0": "\u4E0D\u7F29\u8FDB",
  "format.option.indent.1": "\u9996\u884C\u7F29\u8FDB 1 \u5B57",
  "format.option.indent.2": "\u9996\u884C\u7F29\u8FDB 2 \u5B57",
  "progressModal.export.title": "\u6B63\u5728\u5BFC\u51FA Word",
  "progressModal.export.success": "\u5BFC\u51FA\u5B8C\u6210",
  "progressModal.export.failure": "\u5BFC\u51FA\u5931\u8D25",
  "progressModal.recolor.title": "\u6B63\u5728\u6062\u590D Zotero \u5F15\u6587\u989C\u8272",
  "progressModal.recolor.success": "\u5F15\u6587\u7740\u8272\u5B8C\u6210",
  "progressModal.recolor.failure": "\u5F15\u6587\u7740\u8272\u5931\u8D25",
  "progressModal.starting": "\u51C6\u5907\u542F\u52A8\u5BFC\u51FA\u7A0B\u5E8F\u2026",
  "progressModal.processing": "\u6B63\u5728\u5904\u7406\u2026",
  "progressModal.liveProcess": "\u5B9E\u65F6\u8FC7\u7A0B",
  "progressModal.processAria": "Word \u5BFC\u51FA\u5B9E\u65F6\u8FC7\u7A0B\uFF0C\u53EF\u9009\u62E9\u5E76\u590D\u5236",
  "progressModal.copyCurrent": "\u590D\u5236\u5F53\u524D\u8FC7\u7A0B",
  "progressModal.hide": "\u9690\u85CF\u7A97\u53E3",
  "progressModal.noLog": "\u5F53\u524D\u6CA1\u6709\u53EF\u590D\u5236\u7684\u65E5\u5FD7\u5185\u5BB9\u3002",
  "progressModal.copyRejected": "\u7CFB\u7EDF\u62D2\u7EDD\u590D\u5236\u64CD\u4F5C",
  "progressModal.copyFailed": "\u590D\u5236\u5931\u8D25\uFF1A{message}",
  "progressModal.failureLogCopied": "\u9519\u8BEF\u65E5\u5FD7\u5DF2\u590D\u5236\u5230\u526A\u8D34\u677F\u3002",
  "progressModal.processCopied": "\u5F53\u524D\u5BFC\u51FA\u8FC7\u7A0B\u5DF2\u590D\u5236\u3002",
  "progressModal.logNotFound": "\u672A\u627E\u5230\u9519\u8BEF\u65E5\u5FD7\u6587\u4EF6\u3002",
  "progressModal.openLogFailed": "\u65E0\u6CD5\u6253\u5F00\u9519\u8BEF\u65E5\u5FD7\uFF1A{message}",
  "progressModal.copyProcess": "\u590D\u5236\u8FC7\u7A0B",
  "progressModal.doneAndClose": "\u5B8C\u6210\u5E76\u5173\u95ED",
  "progressModal.errorLog": "\u9519\u8BEF\u65E5\u5FD7\uFF1A{path}",
  "progressModal.copyErrorLog": "\u590D\u5236\u9519\u8BEF\u65E5\u5FD7",
  "progressModal.openLog": "\u6253\u5F00\u65E5\u5FD7\u6587\u4EF6",
  "progressModal.parseEventFailed": "\u65E0\u6CD5\u89E3\u6790\u8FDB\u5EA6\u4E8B\u4EF6\uFF1A{message}",
  "repositoryModal.title": "\u8BBE\u7F6E\u8FD0\u884C\u65F6\u4ED3\u5E93",
  "repositoryModal.desc": "\u63D2\u4EF6\u9700\u8981\u4ECE\u540C\u7248\u672C GitHub Release \u4E0B\u8F7D\u5F53\u524D\u7CFB\u7EDF\u8FD0\u884C\u65F6\u3002\u7C98\u8D34\u4F60\u5728 BRAT \u4E2D\u6DFB\u52A0\u7684\u4ED3\u5E93\u5730\u5740\u3002",
  "repositoryModal.name": "GitHub \u4ED3\u5E93",
  "repositoryModal.format": "\u683C\u5F0F\uFF1Aowner/repository",
  "runtime.compatibility.unsupported": "\u5C1A\u4E0D\u652F\u6301 {platform}/{arch}\u3002",
  "runtime.compatibility.platformMismatch": "\u6240\u9009 {target} \u4E0E\u5F53\u524D\u7CFB\u7EDF {platform}/{arch} \u4E0D\u4E00\u81F4\u3002",
  "runtime.compatibility.archMismatch": "\u6240\u9009 {target} \u4E0E\u5F53\u524D CPU \u67B6\u6784 {arch} \u4E0D\u517C\u5BB9\u3002",
  "runtime.status.noLocalFs": "\u5F53\u524D\u77E5\u8BC6\u5E93\u4E0D\u662F\u672C\u5730\u6587\u4EF6\u7CFB\u7EDF\u3002",
  "runtime.status.incomplete": "{target} \u8FD0\u884C\u65F6\u672A\u5B89\u88C5\u6216\u4E0D\u5B8C\u6574\uFF08\u7F3A\u5C11 {count} \u4E2A\u6587\u4EF6\uFF09\u3002",
  "runtime.status.versionMismatch": "\u8FD0\u884C\u65F6\u7248\u672C {runtimeVersion} \u4E0E\u63D2\u4EF6\u7248\u672C {pluginVersion} \u4E0D\u4E00\u81F4\u3002",
  "runtime.status.platformMismatch": "\u5DF2\u5B89\u88C5\u8FD0\u884C\u65F6\u4E3A {installed}\uFF0C\u5F53\u524D\u9700\u8981 {required}\u3002",
  "runtime.status.installed": "\u5DF2\u5B89\u88C5 {target} \u8FD0\u884C\u65F6 {version}\u3002",
  "runtime.status.manifestDamaged": "\u8FD0\u884C\u65F6\u6E05\u5355\u635F\u574F\uFF1A{message}",
  "runtime.install.duplicate": "Word \u5BFC\u51FA\u8FD0\u884C\u65F6\u6B63\u5728\u5B89\u88C5\uFF0C\u8BF7\u7B49\u5F85\u5F53\u524D\u4EFB\u52A1\u5B8C\u6210\uFF0C\u65E0\u9700\u91CD\u590D\u70B9\u51FB\u3002",
  "runtime.install.cannotInstall": "\u65E0\u6CD5\u5B89\u88C5\u8FD0\u884C\u65F6\uFF1A{message}",
  "runtime.install.noLocalFs": "\u5F53\u524D\u77E5\u8BC6\u5E93\u4E0D\u662F\u672C\u5730\u6587\u4EF6\u7CFB\u7EDF\uFF0C\u65E0\u6CD5\u5B89\u88C5\u8FD0\u884C\u65F6\u3002",
  "runtime.install.cancelled": "\u5DF2\u53D6\u6D88\u8FD0\u884C\u65F6\u5B89\u88C5\u3002",
  "runtime.install.invalidRepository": "GitHub \u4ED3\u5E93\u683C\u5F0F\u4E0D\u6B63\u786E\uFF0C\u5E94\u4E3A owner/repository\u3002",
  "runtime.install.saveRepositoryFailed": "\u65E0\u6CD5\u4FDD\u5B58\u8FD0\u884C\u65F6\u4ED3\u5E93\u8BBE\u7F6E\uFF1A{message}",
  "runtime.install.stage.prepare": "\u51C6\u5907\u5B89\u88C5\u8FD0\u884C\u65F6",
  "runtime.install.stage.download": "\u6B63\u5728\u4E0B\u8F7D {target} Word \u5BFC\u51FA\u8FD0\u884C\u65F6 {version}",
  "runtime.install.detail.download": "\u5B89\u88C5\u5305\u7EA6 {size}\uFF0CGitHub \u7F51\u7EDC\u8F83\u6162\u65F6\u53EF\u80FD\u9700\u8981\u6570\u5206\u949F\u3002",
  "runtime.install.progress": "{stage}\n\u5DF2\u7528\u65F6 {elapsed}\u3002{detail}",
  "runtime.install.timeout": "\u4E0B\u8F7D\u8BF7\u6C42\u672A\u5728 {seconds} \u79D2\u5185\u5B8C\u6210\uFF0C\u5DF2\u505C\u6B62\u7B49\u5F85\u3002\u8BF7\u68C0\u67E5 GitHub \u7F51\u7EDC\u540E\u91CD\u8BD5\u3002",
  "runtime.install.httpError": "GitHub Release \u8FD4\u56DE HTTP {status}\uFF0C\u8BF7\u786E\u8BA4 {version} \u5DF2\u53D1\u5E03\u4E14\u5305\u542B {asset}",
  "runtime.install.stage.validateDownload": "\u6B63\u5728\u6821\u9A8C\u4E0B\u8F7D\u5185\u5BB9",
  "runtime.install.detail.validateDownload": "\u6B63\u5728\u786E\u8BA4 ZIP \u683C\u5F0F\u3001\u672C\u5730\u5199\u5165\u5927\u5C0F\u548C SHA-256\u3002",
  "runtime.install.archiveMissing": "\u8FD0\u884C\u65F6 ZIP \u5728\u89E3\u538B\u524D\u4E22\u5931\u6216\u5927\u5C0F\u53D1\u751F\u53D8\u5316",
  "runtime.install.stage.extract": "\u4E0B\u8F7D\u5B8C\u6210\uFF08{size}\uFF09\uFF0C\u6B63\u5728\u89E3\u538B",
  "runtime.install.detail.extract": "\u8BF7\u4FDD\u6301 Obsidian \u8FD0\u884C\u3002",
  "runtime.install.extractFailed": "\u89E3\u538B\u8FD0\u884C\u65F6\u5931\u8D25\uFF1A{code}",
  "runtime.install.stage.validatePackage": "\u6B63\u5728\u6821\u9A8C\u8FD0\u884C\u65F6\u5305",
  "runtime.install.detail.validatePackage": "\u6B63\u5728\u68C0\u67E5\u7248\u672C\u548C CPU \u5E73\u53F0\u3002",
  "runtime.install.manifestMissing": "\u8FD0\u884C\u65F6\u5305\u7F3A\u5C11 runtime/runtime-manifest.json",
  "runtime.install.packageMismatch": "\u8FD0\u884C\u65F6\u5305\u4E0D\u5339\u914D\uFF1A\u7248\u672C {version}\uFF0C\u5E73\u53F0 {platform}",
  "runtime.install.stage.replace": "\u6B63\u5728\u66FF\u6362\u65E7\u8FD0\u884C\u65F6",
  "runtime.install.detail.replace": "\u539F\u8FD0\u884C\u65F6\u4F1A\u5148\u5907\u4EFD\uFF0C\u5931\u8D25\u65F6\u81EA\u52A8\u6062\u590D\u3002",
  "runtime.install.stage.configurePython": "\u6B63\u5728\u914D\u7F6E\u79C1\u6709 Python \u73AF\u5883",
  "runtime.install.detail.configurePython": "\u9996\u6B21\u521B\u5EFA\u865A\u62DF\u73AF\u5883\u6216\u8BBF\u95EE PyPI \u65F6\u53EF\u80FD\u9700\u8981\u51E0\u5206\u949F\u3002",
  "runtime.install.pythonFailed": "Python \u73AF\u5883\u5B89\u88C5\u5931\u8D25\uFF1A{code}",
  "runtime.install.stage.doctor": "\u6B63\u5728\u6267\u884C\u6700\u7EC8\u73AF\u5883\u81EA\u68C0",
  "runtime.install.detail.doctor": "\u5373\u5C06\u5B8C\u6210\u5B89\u88C5\u3002",
  "runtime.install.complete": "Word \u5BFC\u51FA\u8FD0\u884C\u65F6\u5B89\u88C5\u5B8C\u6210\uFF1A{status}",
  "runtime.install.backupMissing": "\u65E7\u8FD0\u884C\u65F6\u5907\u4EFD\u4E0D\u5B58\u5728",
  "runtime.install.restoreFailed": "\u81EA\u52A8\u6062\u590D\u65E7\u8FD0\u884C\u65F6\u5931\u8D25\uFF1A{message}",
  "runtime.install.networkHint": "\u8BF7\u786E\u8BA4\u6D4F\u89C8\u5668\u80FD\u6253\u5F00\u8BE5\u7248\u672C\u7684 GitHub Release\uFF0C\u7F51\u7EDC\u6062\u590D\u540E\u91CD\u8BD5\u3002",
  "runtime.install.retryHint": "\u8BF7\u91CD\u65B0\u6267\u884C\u201C\u5B89\u88C5\u6216\u4FEE\u590D\u201D\uFF1B\u82E5\u4ECD\u5931\u8D25\uFF0C\u8FD0\u884C\u73AF\u5883\u81EA\u68C0\u5E76\u67E5\u770B\u6545\u969C\u6392\u67E5\u6587\u6863\u3002",
  "runtime.install.backupRetained": "\u65E7\u8FD0\u884C\u65F6\u5907\u4EFD\u4FDD\u7559\u5728\uFF1A{path}\u3002",
  "runtime.install.cleanupIncomplete": "\u81EA\u52A8\u6E05\u7406\u5931\u8D25\u7684\u65B0\u8FD0\u884C\u65F6\u672A\u5B8C\u6210\uFF0C\u8BF7\u5B8C\u5168\u9000\u51FA Obsidian \u540E\u518D\u4FEE\u590D\u3002",
  "runtime.install.failed": "\u8FD0\u884C\u65F6\u5B89\u88C5\u5931\u8D25\uFF08{stage}\uFF09\uFF1A{message}\u3002{hint}{recovery}",
  "runtime.install.cleanupFailed": "\u8FD0\u884C\u65F6\u5B89\u88C5\u5DF2\u7ED3\u675F\uFF0C\u4F46\u4E34\u65F6\u76EE\u5F55\u6E05\u7406\u5931\u8D25\uFF1A{message}",
  "runtime.install.lockCleanupFailed": "\u8FD0\u884C\u65F6\u5B89\u88C5\u9501\u6E05\u7406\u5931\u8D25\uFF1A{message}",
  "runtime.install.busy": "\u68C0\u6D4B\u5230\u53E6\u4E00\u4E2A\u8FD0\u884C\u65F6\u5B89\u88C5\u4EFB\u52A1\u4ECD\u5728\u6267\u884C\uFF0C\u8BF7\u7B49\u5F85\u5176\u5B8C\u6210\u540E\u518D\u8BD5",
  "runtime.install.archiveEmpty": "\u4E0B\u8F7D\u6587\u4EF6\u4E3A\u7A7A\u6216\u4E0D\u5B8C\u6574",
  "runtime.install.archiveNotZip": "GitHub \u8FD4\u56DE\u7684\u5185\u5BB9\u4E0D\u662F ZIP\uFF0C\u53EF\u80FD\u88AB\u7F51\u7EDC\u4EE3\u7406\u6216\u767B\u5F55\u9875\u9762\u66FF\u6362",
  "runtime.install.archiveWriteIncomplete": "\u8FD0\u884C\u65F6 ZIP \u5199\u5165\u4E0D\u5B8C\u6574\uFF1A\u5E94\u4E3A {expected} \u5B57\u8282\uFF0C\u5B9E\u9645\u4E3A {actual} \u5B57\u8282",
  "runtime.doctor.notReady": "\u73AF\u5883\u81EA\u68C0\u672A\u901A\u8FC7\uFF1A{status}",
  "runtime.doctor.missing": "\u8DE8\u5E73\u53F0\u73AF\u5883\u81EA\u68C0\u7A0B\u5E8F\u4E0D\u5B58\u5728\uFF0C\u8BF7\u5148\u5B89\u88C5\u6216\u4FEE\u590D\u8FD0\u884C\u65F6\u3002",
  "runtime.doctor.passed": "\u73AF\u5883\u81EA\u68C0\u901A\u8FC7\uFF1A{summary}",
  "runtime.doctor.failed": "\u73AF\u5883\u81EA\u68C0\u5931\u8D25\uFF1A{summary}",
  "runtimeDownload.title": "\u4E0B\u8F7D Word \u5BFC\u51FA\u8FD0\u884C\u65F6",
  "runtimeDownload.language": "\u754C\u9762\u8BED\u8A00 / Interface language",
  "runtimeDownload.elapsed": "\u5DF2\u7528\u65F6 {elapsed}",
  "runtimeDownload.preparing": "\u6B63\u5728\u51C6\u5907\u4E0B\u8F7D",
  "runtimeDownload.checksum": "\u6B63\u5728\u83B7\u53D6 SHA-256 \u6821\u9A8C\u503C",
  "runtimeDownload.downloading": "\u6B63\u5728\u4E0B\u8F7D {file}",
  "runtimeDownload.progressKnown": "{downloaded} / {total} \xB7 {percent}% \xB7 {speed} \xB7 \u9884\u8BA1\u5269\u4F59 {eta}",
  "runtimeDownload.progressKnownCalculating": "{downloaded} / {total} \xB7 {percent}% \xB7 {speed} \xB7 \u6B63\u5728\u4F30\u7B97\u5269\u4F59\u65F6\u95F4",
  "runtimeDownload.progressUnknown": "\u5DF2\u4E0B\u8F7D {downloaded} \xB7 {speed} \xB7 \u6B63\u5728\u4F30\u7B97\u5269\u4F59\u65F6\u95F4",
  "runtimeDownload.verifying": "\u6B63\u5728\u9A8C\u8BC1 SHA-256",
  "runtimeDownload.cancel": "\u53D6\u6D88\u4E0B\u8F7D",
  "runtimeDownload.retry": "\u91CD\u8BD5",
  "runtimeDownload.hide": "\u540E\u53F0\u7EE7\u7EED",
  "runtimeDownload.retrying": "\u4E34\u65F6\u7F51\u7EDC\u9519\u8BEF\uFF0C\u6B63\u5728\u8FDB\u884C\u7B2C {attempt}/{max} \u6B21\u4E0B\u8F7D\u5C1D\u8BD5\u2026",
  "runtimeDownload.cancelled": "\u4E0B\u8F7D\u5DF2\u53D6\u6D88\u3002",
  "runtimeDownload.failed": "\u4E0B\u8F7D\u5931\u8D25\uFF1A{message}",
  "runtimeDownload.networkError": "\u4E0E GitHub \u7684\u8FDE\u63A5\u4E2D\u65AD\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u6216\u4EE3\u7406\u540E\u91CD\u8BD5\u3002",
  "runtimeDownload.checksumError": "\u65E0\u6CD5\u8BFB\u53D6\u5F53\u524D\u8FD0\u884C\u65F6\u8D44\u4EA7\u7684\u6709\u6548 SHA-256 \u6821\u9A8C\u503C\u3002",
  "runtimeDownload.fileError": "\u65E0\u6CD5\u5199\u5165\u8FD0\u884C\u65F6\u4E34\u65F6\u4E0B\u8F7D\u6587\u4EF6\u3002",
  "runtimeDownload.partExists": "\u68C0\u6D4B\u5230\u4E0A\u6B21\u9057\u7559\u7684\u4E34\u65F6\u4E0B\u8F7D\u6587\u4EF6\uFF0C\u8BF7\u91CD\u542F Obsidian \u540E\u91CD\u8BD5\u3002",
  "runtimeDownload.responseIncomplete": "\u4E0B\u8F7D\u63D0\u524D\u7ED3\u675F\uFF0C\u6536\u5230\u7684\u5B57\u8282\u6570\u4E0D\u5B8C\u6574\u3002",
  "runtimeDownload.unknownError": "\u8FD0\u884C\u65F6\u4E0B\u8F7D\u672A\u5B8C\u6210\u3002",
  "runtimeDownload.shaMismatch": "SHA-256 \u6821\u9A8C\u5931\u8D25\uFF0C\u4E0B\u8F7D\u5185\u5BB9\u53EF\u80FD\u4E0D\u5B8C\u6574\u6216\u5DF2\u88AB\u66FF\u6362\u3002",
  "runtimeDownload.shaPassed": "SHA-256 \u6821\u9A8C\u901A\u8FC7\u3002",
  "runtimeDownload.complete": "\u4E0B\u8F7D\u5B8C\u6210\uFF0C\u6B63\u5728\u7EE7\u7EED\u5B89\u88C5\u3002",
  "recolor.noLocalFs": "\u5F53\u524D\u77E5\u8BC6\u5E93\u4E0D\u662F\u672C\u5730\u6587\u4EF6\u7CFB\u7EDF\uFF0C\u65E0\u6CD5\u5904\u7406 Word\u3002",
  "recolor.runtimeUnavailable": "\u8FD0\u884C\u65F6\u4ECD\u4E0D\u53EF\u7528\uFF1A{status}",
  "recolor.toolMissing": "\u672A\u627E\u5230 Zotero \u5F15\u6587\u7740\u8272\u7A0B\u5E8F\uFF0C\u8BF7\u5B89\u88C5\u6216\u4FEE\u590D\u8FD0\u884C\u65F6\u3002",
  "recolor.readFolderFailed": "\u65E0\u6CD5\u8BFB\u53D6\u5F53\u524D\u6587\u4EF6\u5939\u4E2D\u7684 Word\uFF1A{message}",
  "recolor.noFiles": "\u5F53\u524D Markdown \u6240\u5728\u6587\u4EF6\u5939\u4E2D\u6CA1\u6709\u53EF\u5904\u7406\u7684 .docx \u6587\u4EF6\u3002",
  "recolor.cancelled": "\u5DF2\u53D6\u6D88 Zotero \u5F15\u6587\u7740\u8272\u3002",
  "recolor.fileMissing": "\u6240\u9009 Word \u5DF2\u4E0D\u5B58\u5728\uFF1A{path}",
  "recolor.launchStage": "\u542F\u52A8\u5F15\u6587\u7740\u8272\u7A0B\u5E8F",
  "recolor.launchDetail": "\u6E90 Word \u4E0D\u8986\u76D6\uFF1BZotero \u57DF\u4FDD\u6301\u53EF\u5237\u65B0",
  "recolor.launchFailed": "\u542F\u52A8\u5F15\u6587\u7740\u8272\u5931\u8D25\uFF1A{message}",
  "recolor.completed": "Zotero \u5F15\u6587\u5DF2\u6062\u590D\u4E3A\u84DD\u8272\uFF1A{file}",
  "recolor.failedWithDetails": "\u5F15\u6587\u7740\u8272\u5931\u8D25\uFF08{code}\uFF09\uFF1A{details}",
  "recolor.failedWithCode": "\u5F15\u6587\u7740\u8272\u5931\u8D25\uFF0C\u9000\u51FA\u4EE3\u7801 {code}\u3002",
  "recolor.running": "\u6B63\u5728\u751F\u6210\u84DD\u8272\u5F15\u6587\u526F\u672C\uFF1A{file}",
  "export.cancelled": "\u5DF2\u53D6\u6D88 Word \u5BFC\u51FA\u3002",
  "export.noLocalFs": "\u5F53\u524D\u77E5\u8BC6\u5E93\u4E0D\u662F\u672C\u5730\u6587\u4EF6\u7CFB\u7EDF\uFF0C\u65E0\u6CD5\u542F\u52A8\u672C\u5730\u5BFC\u51FA\u7A0B\u5E8F\u3002",
  "export.readMarkdownFailed": "\u65E0\u6CD5\u8BFB\u53D6\u5F53\u524D Markdown\uFF1A{message}",
  "export.runtimeUnavailable": "\u8FD0\u884C\u65F6\u4ECD\u4E0D\u53EF\u7528\uFF1A{status}",
  "export.templateDirectoryFailed": "\u65E0\u6CD5\u521B\u5EFA\u7528\u6237\u6A21\u677F\u76EE\u5F55\u3002",
  "export.pythonMissing": "\u672A\u627E\u5230\u5F53\u524D\u7CFB\u7EDF\u7684 Python \u5BFC\u51FA\u7A0B\u5E8F\uFF0C\u8BF7\u5B89\u88C5\u6216\u4FEE\u590D\u8FD0\u884C\u65F6\u3002",
  "export.readTemplatesFailed": "\u65E0\u6CD5\u8BFB\u53D6 Word \u6A21\u677F\u76EE\u5F55\uFF1A{message}",
  "export.noTemplates": "Word \u6A21\u677F\u76EE\u5F55\u4E2D\u6CA1\u6709 .docx \u6587\u4EF6\uFF1A{path}",
  "export.templateMissing": "\u672A\u627E\u5230\u6240\u9009 Word \u6A21\u677F\uFF1A{path}",
  "export.presetSaved": "\u5DF2\u4FDD\u5B58\u683C\u5F0F\u65B9\u6848\uFF1A{name}",
  "export.outputRenamed": "\u540C\u540D Word \u5DF2\u5B58\u5728\uFF0C\u539F\u6587\u4EF6\u4FDD\u6301\u4E0D\u53D8\uFF1B\u672C\u6B21\u53E6\u5B58\u4E3A\uFF1A{file}",
  "export.launchStage": "\u542F\u52A8\u5BFC\u51FA\u7A0B\u5E8F",
  "export.launchDetail": "{mode} \xB7 {format}",
  "export.launchFailed": "\u542F\u52A8 Word \u5BFC\u51FA\u5931\u8D25\uFF1A{message}",
  "export.completed": "Word \u5BFC\u51FA\u5B8C\u6210\uFF1A{file}",
  "export.failedWithDetails": "Word \u5BFC\u51FA\u5931\u8D25\uFF08{code}\uFF09\uFF1A{details}",
  "export.failedWithCode": "Word \u5BFC\u51FA\u5931\u8D25\uFF0C\u9000\u51FA\u4EE3\u7801 {code}\u3002",
  "export.running": "\u6B63\u5728\u5BFC\u51FA\uFF08{mode}\uFF5C{format}\uFF09\uFF1A{file}",
  "export.mode.strict": "\u4E25\u683C\u6A21\u5F0F",
  "export.mode.compatible": "\u517C\u5BB9\u6A21\u5F0F",
  "progress.export.init": "\u521D\u59CB\u5316\u5BFC\u51FA\u73AF\u5883",
  "progress.export.readMarkdown": "\u8BFB\u53D6 Markdown",
  "progress.export.normalizeMarkdown": "\u89C4\u8303\u5316 Markdown",
  "progress.export.normalizeMarkdownDetail": "\u6807\u9898\u3001\u56FE\u7247\u3001\u5F15\u7528\u95F4\u8DDD\u4E0E\u516C\u5F0F\u6807\u7B7E",
  "progress.export.parseDocument": "\u89E3\u6790\u6587\u6863\u7ED3\u6784",
  "progress.export.parseDocumentDetail": "\u626B\u63CF\u56FE\u7247\u3001\u8868\u683C\u3001\u516C\u5F0F\u548C\u5F15\u7528",
  "progress.export.checkResources": "\u68C0\u67E5\u6587\u6863\u8D44\u6E90",
  "progress.export.checkResourcesDetail": "\u56FE\u7247 {images}\uFF1B\u8868\u683C {tables}\uFF1B\u516C\u5F0F {equations}",
  "progress.export.checkCitations": "\u68C0\u67E5 Zotero \u5F15\u7528",
  "progress.export.checkCitationsDetail": "citekey {count}",
  "progress.export.preflight": "\u9884\u68C0\u5B8C\u6210",
  "progress.export.preflightDetail": "\u6A21\u5F0F {mode}\uFF1B\u7F3A\u5931 citekey {missing}",
  "progress.export.generateDraft": "\u751F\u6210 Word \u521D\u7A3F",
  "progress.export.generateDraftDetail": "\u8FD0\u884C Pandoc \u4E0E pandoc-crossref",
  "progress.export.draftReady": "Word \u521D\u7A3F\u5DF2\u751F\u6210",
  "progress.export.formatDocument": "\u5904\u7406 Word \u683C\u5F0F",
  "progress.export.formatDocumentDetail": "\u5B57\u4F53\u3001\u4E0A\u4E0B\u6807\u3001\u516C\u5F0F\u3001\u56FE\u8868\u548C Zotero \u57DF",
  "progress.export.validateDocument": "\u81EA\u52A8\u68C0\u67E5 Word",
  "progress.export.validateDocumentDetail": "\u56FE\u7247\u5206\u9875\u56DE\u586B {reflowed} \u5904\uFF1B\u7ED3\u6784\u3001\u7F16\u53F7\u3001\u5F15\u7528\u57DF\u4E0E\u683C\u5F0F\u5747\u5DF2\u68C0\u67E5",
  "progress.export.verifySource": "\u786E\u8BA4\u6E90\u6587\u4EF6",
  "progress.export.verifySourceDetail": "\u68C0\u67E5\u5BFC\u51FA\u671F\u95F4 Markdown \u662F\u5426\u53D1\u751F\u53D8\u5316",
  "progress.export.openWord": "\u6B63\u5728\u6253\u5F00 Word",
  "progress.export.complete": "\u5BFC\u51FA\u5B8C\u6210",
  "progress.export.failed": "\u5BFC\u51FA\u5931\u8D25",
  "progress.export.cancelled": "\u5DF2\u53D6\u6D88",
  "progress.export.cancelledDetail": "\u7528\u6237\u4E2D\u6B62\u5BFC\u51FA",
  "progress.recolor.init": "\u521D\u59CB\u5316\u5F15\u6587\u7740\u8272",
  "progress.recolor.readWord": "\u8BFB\u53D6 Word",
  "progress.recolor.detectFields": "\u8BC6\u522B Zotero \u57DF",
  "progress.recolor.detectFieldsDetail": "\u6B63\u6587\u5F15\u6587\u4E0E\u6587\u672B\u53C2\u8003\u6587\u732E",
  "progress.recolor.checkColors": "\u68C0\u67E5\u5F15\u6587\u989C\u8272",
  "progress.recolor.checkColorsDetail": "\u6B63\u6587\u5F15\u6587\u57DF {citations}\uFF1B\u53C2\u8003\u6587\u732E\u57DF {bibliography}",
  "progress.recolor.openWord": "\u6B63\u5728\u6253\u5F00 Word",
  "progress.recolor.complete": "\u5F15\u6587\u7740\u8272\u5B8C\u6210",
  "progress.recolor.failed": "\u5F15\u6587\u7740\u8272\u5931\u8D25",
  "progress.recolor.cancelled": "\u5DF2\u53D6\u6D88",
  "progress.recolor.cancelledDetail": "\u7528\u6237\u4E2D\u6B62\u5F15\u6587\u7740\u8272",
  "format.citationStyle.name": "\u5F15\u7528\u6837\u5F0F\uFF08Zotero\uFF09",
  "format.citationStyle.desc": "\u8BFB\u53D6\u672C\u673A Zotero \u5DF2\u5B89\u88C5\u6837\u5F0F\uFF0C\u4EC5\u7528\u4E8E\u672C\u6B21\u5BFC\u51FA\uFF1BWord \u4E2D\u4ECD\u53EF\u5237\u65B0\u548C\u66F4\u6362\u6837\u5F0F\u3002",
  "format.citationStyle.empty": "\u672A\u627E\u5230\u672C\u673A Zotero \u6837\u5F0F\uFF1B\u53EF\u5B89\u88C5\u6837\u5F0F\u540E\u91CD\u65B0\u8BFB\u53D6\uFF0C\u6216\u6CBF\u7528\u7A3F\u4EF6\u8BBE\u7F6E\u3002",
  "format.citationStyle.follow": "\u6CBF\u7528\u7A3F\u4EF6\u8BBE\u7F6E",
  "format.citationStyle.refresh": "\u91CD\u65B0\u8BFB\u53D6",
  "format.citationStyle.parentMissing": "\u6B64\u6837\u5F0F\u7F3A\u5C11\u672C\u673A\u7236\u6837\u5F0F\u3002\u8BF7\u6539\u7528 Word \u624B\u52A8\u5237\u65B0\uFF0C\u6216\u5148\u5728 Zotero \u4E2D\u91CD\u88C5\u8BE5\u6837\u5F0F\u3002",
  "format.citationDisplay.name": "\u5F15\u7528\u521D\u59CB\u663E\u793A",
  "format.citationDisplay.desc": "\u4E24\u79CD\u65B9\u5F0F\u5747\u4FDD\u7559 Zotero \u5F15\u7528\u57DF\u3002\u63D0\u524D\u751F\u6210\u53EA\u586B\u5145\u521D\u59CB\u663E\u793A\uFF1B\u4E0D\u517C\u5BB9\u7684\u6837\u5F0F\u5C06\u4FDD\u7559\u63D0\u793A\uFF0C\u4EA4\u7531 Word \u4E2D\u7684 Zotero \u5237\u65B0\u3002",
  "progress.export.citationFallback": "\u5F15\u7528\u6539\u7531 Word \u4E2D\u7684 Zotero \u5237\u65B0",
  "format.citationDisplay.manual": "\u5728 Word \u4E2D\u624B\u52A8\u5237\u65B0",
  "format.citationDisplay.rendered": "\u5BFC\u51FA\u65F6\u5148\u751F\u6210\u53EF\u8BFB\u5F15\u7528\uFF08\u9ED8\u8BA4\uFF09"
};

// src/i18n.ts
var DEFAULT_LANGUAGE = "zh-CN";
var dictionaries = {
  "zh-CN": zhCN,
  en
};
function callDetector(detector) {
  if (!detector) {
    return null;
  }
  try {
    const value = detector();
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}
function normalizeLocaleMode(value) {
  return value === "system" || value === "zh-CN" || value === "en" ? value : "system";
}
function normalizeLanguage(value) {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().replace(/_/g, "-").toLowerCase();
  if (normalized === "en" || normalized.startsWith("en-")) {
    return "en";
  }
  if (normalized === "zh" || normalized.startsWith("zh-")) {
    return "zh-CN";
  }
  return null;
}
function resolveLanguage(mode = "system", detectors = {}) {
  if (mode === "zh-CN" || mode === "en") {
    return mode;
  }
  const publicLanguage = normalizeLanguage(
    callDetector(detectors.getLanguage)
  );
  if (publicLanguage) {
    return publicLanguage;
  }
  const momentLanguage = normalizeLanguage(
    callDetector(detectors.getMomentLocale)
  );
  return momentLanguage || DEFAULT_LANGUAGE;
}
function hasTranslationKey(key) {
  return Object.prototype.hasOwnProperty.call(zhCN, key);
}
function interpolate(template, params = {}) {
  return template.replace(
    /\{([A-Za-z][A-Za-z0-9_]*)\}/g,
    (match, name) => {
      if (!Object.prototype.hasOwnProperty.call(params, name)) {
        return match;
      }
      const value = params[name];
      return value === null || value === void 0 ? "" : String(value);
    }
  );
}
function translate(language, key, params) {
  const template = dictionaries[language][key] || zhCN[key] || key;
  return interpolate(template, params);
}
function translateDynamic(language, key, params) {
  if (!hasTranslationKey(key)) {
    return key;
  }
  return translate(language, key, params);
}
function createTranslator(language) {
  return (key, params) => translate(language, key, params);
}

// src/obsidian-buffered-request.ts
var import_obsidian = require("obsidian");
var obsidianBufferedRequest = async ({
  url,
  headers
}) => {
  const response = await (0, import_obsidian.requestUrl)({
    url,
    method: "GET",
    headers: { ...headers },
    throw: false
  });
  const normalizedHeaders = {};
  for (const [key, value] of Object.entries(response.headers || {})) {
    const rawValue = value;
    normalizedHeaders[key.toLowerCase()] = Array.isArray(rawValue) ? rawValue.join(", ") : String(rawValue ?? "");
  }
  return {
    status: response.status,
    headers: normalizedHeaders,
    body: response.arrayBuffer
  };
};

// src/zotero-styles.ts
var fs3 = __toESM(require("node:fs/promises"), 1);
var path3 = __toESM(require("node:path"), 1);
var os = __toESM(require("node:os"), 1);
function xmlText(value) {
  return value.replace(/&#(x[\da-f]+|\d+);|&(amp|lt|gt|quot|apos);/gi, (_, number, name) => {
    if (number) return String.fromCodePoint(number[0].toLowerCase() === "x" ? parseInt(number.slice(1), 16) : Number(number));
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[name.toLowerCase()];
  });
}
function styleMetadata(xml, file) {
  const info = xml.replace(/<!--[\s\S]*?-->/g, "").match(/<info\b[^>]*>([\s\S]*?)<\/info>/)?.[1];
  if (!info) return null;
  const id = xmlText(info.match(/<id\b[^>]*>([^<]+)<\/id>/)?.[1]?.trim() || "");
  const title = xmlText(info.match(/<title\b[^>]*>([^<]+)<\/title>/)?.[1]?.trim() || "");
  if (!/^https?:\/\/\S+$/.test(id) || !title) return null;
  const parentLink = [...info.matchAll(/<link\b([^>]+)\/?\s*>/g)].find((match) => /\brel\s*=\s*["']independent-parent["']/.test(match[1]));
  const parent = parentLink ? xmlText(parentLink[1].match(/\bhref\s*=\s*["']([^"']+)["']/)?.[1] || "") : "";
  const locale = xml.match(/<style\b[^>]*\bdefault-locale\s*=\s*["']([^"']+)["']/)?.[1] || "";
  return { id, title, path: file, parent, locale };
}
async function discoverZoteroStyles(home = os.homedir(), environment = process.env) {
  const profiles = [path3.join(home, ".zotero", "zotero"), path3.join(home, "Library", "Application Support", "Zotero")];
  if (environment.APPDATA) profiles.unshift(path3.join(environment.APPDATA, "Zotero", "Zotero"));
  const directories = /* @__PURE__ */ new Set([path3.join(home, "Zotero", "styles")]);
  for (const base of profiles) {
    try {
      const ini = await fs3.readFile(path3.join(base, "profiles.ini"), "utf8");
      for (const section of ini.split(/\r?\n\s*\[/)) {
        const profile = section.match(/^Path=(.+)$/m)?.[1]?.trim();
        if (!profile) continue;
        const absolute = /^IsRelative=0\s*$/m.test(section) ? profile : path3.resolve(base, profile);
        const prefs = await fs3.readFile(path3.join(absolute, "prefs.js"), "utf8");
        const raw = prefs.match(/user_pref\("extensions\.zotero\.dataDir",\s*("(?:\\.|[^"\\])*")\s*\)/)?.[1];
        if (raw && !/user_pref\("extensions\.zotero\.useDataDir",\s*false\s*\)/.test(prefs)) directories.add(path3.join(JSON.parse(raw), "styles"));
      }
    } catch {
    }
  }
  const records = [];
  const scanned = [];
  for (const directory of directories) {
    for (const folder of [directory, path3.join(directory, "hidden")]) {
      try {
        const files = (await fs3.readdir(folder)).filter((file) => file.toLowerCase().endsWith(".csl"));
        scanned.push(folder);
        const results = await Promise.all(files.map(async (file) => {
          try {
            const full = path3.join(folder, file);
            return styleMetadata(await fs3.readFile(full, "utf8"), full);
          } catch {
            return null;
          }
        }));
        records.push(...results.filter(Boolean).map((record) => ({ ...record, hidden: folder !== directory })));
      } catch {
      }
    }
  }
  const byId = new Map(records.map((record) => [record.id, record]));
  const styles = records.filter((record) => !record.hidden).map((record) => {
    let resolved = record;
    const seen = /* @__PURE__ */ new Set([record.id]);
    while (resolved.parent && byId.has(resolved.parent) && !seen.has(resolved.parent)) {
      seen.add(resolved.parent);
      resolved = byId.get(resolved.parent);
    }
    return { ...record, renderPath: resolved.parent ? "" : resolved.path };
  });
  return { styles: [...new Map(styles.map((style) => [style.id, style])).values()].sort((a, b) => a.title.localeCompare(b.title)), directories: scanned };
}

// src/preview.ts
var import_obsidian2 = require("obsidian");
var import_node_child_process2 = require("node:child_process");
var fs7 = __toESM(require("node:fs"), 1);
var os4 = __toESM(require("node:os"), 1);
var path7 = __toESM(require("node:path"), 1);

// src/preview-pdf.ts
var import_node_fs2 = require("node:fs");
var os2 = __toESM(require("node:os"), 1);
var path4 = __toESM(require("node:path"), 1);
var import_node_url = require("node:url");
var PDF_STYLES = [
  "@page mew-portrait{size:A4 portrait;margin:0}",
  "@page mew-landscape{size:A4 landscape;margin:0}",
  "html,body{padding:0;margin:0;background:#fff;print-color-adjust:exact}",
  // Clip sheet overflow to keep Chromium from shrinking the entire document.
  // The 1px height allowance prevents a rounding error from adding blank sheets.
  ".mew-pdf-sheet{page:mew-portrait;width:210mm;height:calc(297mm - 1px);position:relative;overflow:hidden;break-after:page;break-inside:avoid}",
  ".mew-pdf-sheet[data-mew-landscape]{page:mew-landscape;width:297mm;height:calc(210mm - 1px)}",
  ".mew-pdf-sheet:last-child{break-after:auto}",
  ".mew-pdf-sheet>.mew-page{position:absolute;top:0;left:50%;min-height:0;margin:0;box-shadow:none;break-before:auto;break-after:auto;overflow:visible;transform-origin:top center}"
].join("");
function previewPdfSnapshot(source, imageFiles = /* @__PURE__ */ new Map(), title = source.title) {
  const pages = Array.from(source.querySelectorAll("body > .mew-page"));
  if (pages.length === 0) return null;
  const snapshot = source.implementation.createHTMLDocument(title);
  const head = snapshot.head;
  const encoding = snapshot.createElement("meta");
  encoding.setAttribute("charset", "utf-8");
  head.prepend(encoding);
  const csp = snapshot.createElement("meta");
  csp.httpEquiv = "Content-Security-Policy";
  csp.content = "default-src 'none'; style-src 'unsafe-inline'; img-src file: app: data: https: http:; font-src file: data: https: http:";
  head.appendChild(csp);
  for (const style of Array.from(source.head.querySelectorAll("style"))) {
    head.appendChild(snapshot.importNode(style, true));
  }
  const pdfStyle = snapshot.createElement("style");
  pdfStyle.textContent = PDF_STYLES;
  head.appendChild(pdfStyle);
  const requiredImages = [];
  let imageIndex = 0;
  for (const page of pages) {
    const { width, height } = page.getBoundingClientRect();
    const landscape = page.hasAttribute("data-mew-landscape");
    const [sheetWidth, sheetHeight] = landscape ? [297, 210] : [210, 297];
    const sheet = snapshot.createElement("section");
    sheet.className = "mew-pdf-sheet";
    sheet.toggleAttribute("data-mew-landscape", landscape);
    const copy = snapshot.importNode(page, true);
    copy.style.width = width + "px";
    copy.style.height = height + "px";
    const scale = Math.min(1, (sheetWidth * 96 / 25.4 - 1) / width, (sheetHeight * 96 / 25.4 - 2) / height);
    copy.style.transform = "translateX(-50%) scale(" + scale + ")";
    for (const element of Array.from(copy.querySelectorAll("script, iframe, object, embed, link, meta, base"))) {
      element.remove();
    }
    const visibleImages = Array.from(page.querySelectorAll("img"));
    Array.from(copy.querySelectorAll("img")).forEach((image, index) => {
      const visible = visibleImages[index];
      const file = imageFiles.get(visible.currentSrc) || imageFiles.get(visible.getAttribute("src") || "");
      image.removeAttribute("srcset");
      image.removeAttribute("sizes");
      image.removeAttribute("loading");
      if (visible.currentSrc || file) image.src = file ? (0, import_node_url.pathToFileURL)(file).href : visible.currentSrc;
      if (visible.naturalWidth) requiredImages.push(imageIndex);
      imageIndex++;
    });
    for (const option of Array.from(copy.querySelectorAll("picture source"))) option.remove();
    sheet.appendChild(copy);
    snapshot.body.appendChild(sheet);
  }
  return { html: "<!doctype html>\n" + snapshot.documentElement.outerHTML, requiredImages };
}
function previewPdfElectron() {
  try {
    return require("@electron/remote");
  } catch {
    return require("electron").remote;
  }
}
async function writePreviewPdf(snapshot, destination, electron, messages) {
  const workDir = await import_node_fs2.promises.mkdtemp(path4.join(os2.tmpdir(), "mew-pdf-"));
  let printWindow;
  const run2 = (promise) => withTimeout(promise, 12e4, () => new Error(messages.timeout));
  try {
    const input = path4.join(workDir, "preview.html");
    await import_node_fs2.promises.writeFile(input, snapshot.html, "utf8");
    printWindow = new electron.BrowserWindow({
      show: false,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false
      }
    });
    await run2(printWindow.loadFile(input));
    const loaded = await run2(printWindow.webContents.executeJavaScript(
      "(async () => { await document.fonts.ready; const images = Array.from(document.images); await Promise.allSettled(images.map(image => image.decode())); return images.map(image => image.naturalWidth > 0);})()"
    ));
    if (snapshot.requiredImages.some((index) => !loaded[index])) {
      throw new Error(messages.missingImages);
    }
    const pdf = await run2(printWindow.webContents.printToPDF({
      preferCSSPageSize: true,
      printBackground: true,
      margins: { top: 0, right: 0, bottom: 0, left: 0 }
    }));
    await import_node_fs2.promises.writeFile(destination, pdf);
  } finally {
    try {
      if (printWindow && !printWindow.isDestroyed()) printWindow.destroy();
    } finally {
      await import_node_fs2.promises.rm(workDir, { recursive: true, force: true, maxRetries: 3 }).catch((error) => {
        console.warn("[md-export-word] Could not clean up PDF temporary files", error);
      });
    }
  }
}

// src/preview-docx.ts
var import_node_child_process = require("node:child_process");
var import_node_crypto2 = require("node:crypto");
var import_node_fs3 = require("node:fs");
var path5 = __toESM(require("node:path"), 1);
var import_node_util = require("node:util");

// src/preview-tables.ts
function tableColumns(table) {
  return Array.from(table.querySelectorAll(":scope > colgroup > col"));
}
function measureTableColumns(table) {
  const columns = tableColumns(table);
  if (columns.some((col) => col.span !== 1)) return [];
  const widths = columns.map((col) => col.getBoundingClientRect().width);
  const total = widths.reduce((sum, width) => sum + width, 0);
  return total && widths.every((width) => width > 0) ? widths.map((width) => width / total * 100) : [];
}
function setTableColumns(table, widths) {
  const columns = tableColumns(table);
  if (!widths.length || columns.length !== widths.length) return;
  table.style.tableLayout = "fixed";
  columns.forEach((column, index) => {
    column.style.width = widths[index] + "%";
  });
}
function optimizePreviewTable(table) {
  const initial = measureTableColumns(table);
  const width = table.clientWidth;
  const rows = Array.from(table.rows);
  if (initial.length < 2 || !width || rows.length < 2) return;
  if (rows.some((row) => row.cells.length !== initial.length || Array.from(row.cells).some((cell) => cell.colSpan !== 1 || cell.rowSpan !== 1))) return;
  const doc = table.ownerDocument;
  const win = doc.defaultView;
  const context = doc.createElement("canvas").getContext("2d");
  if (!context || !win) return;
  const cells = rows.map((row) => Array.from(row.cells));
  const demands = initial.map((_, column) => {
    const samples = cells.map((row) => {
      const cell = row[column];
      const style = win.getComputedStyle(cell);
      context.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
      const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const lines = (cell.innerText || cell.textContent || "").trim().split(/\n+/);
      const longest = Math.max(...lines.map((line) => context.measureText(line).width));
      return longest + padding;
    });
    const header = samples[0];
    const body = samples.slice(1).sort((a, b) => a - b);
    const typical = body[Math.floor((body.length - 1) * 0.75)];
    const maximum = body[body.length - 1];
    return {
      minimum: Math.max(27, Math.min(62, header * 0.65)),
      desired: Math.max(header, 0.65 * typical + 0.35 * maximum)
    };
  });
  const minTotal = demands.reduce((sum, demand) => sum + demand.minimum, 0);
  const minFactor = Math.min(1, width * 0.8 / minTotal);
  const minimums = demands.map((demand) => demand.minimum * minFactor / width * 100);
  const flexible = 100 - minimums.reduce((sum, value) => sum + value, 0);
  const score = (candidate) => {
    setTableColumns(table, candidate);
    let sum = 0;
    let tallest = 0;
    let overflow = 0;
    for (const row of rows) {
      const height = row.getBoundingClientRect().height;
      sum += height;
      tallest = Math.max(tallest, height);
      for (const cell of Array.from(row.cells)) overflow += Math.max(0, cell.scrollWidth - cell.clientWidth - 1);
    }
    return sum + tallest * 0.25 + overflow * 4;
  };
  let best = initial;
  let bestScore = score(initial);
  const consider = (candidate) => {
    const value = score(candidate);
    if (value < bestScore - 0.1) {
      best = candidate;
      bestScore = value;
    }
  };
  for (const exponent of [0.65, 1]) {
    const relative2 = demands.map((demand) => Math.pow(Math.max(1, demand.desired - demand.minimum), exponent));
    const total = relative2.reduce((sum, value) => sum + value, 0);
    consider(relative2.map((value, index) => minimums[index] + flexible * value / total));
  }
  for (let index = 0; index < best.length - 1; index++) {
    const base = best;
    for (const direction of [-1, 1]) {
      const donor = direction < 0 ? index : index + 1;
      const delta = Math.min(3, base[donor] - minimums[donor]);
      if (delta < 0.4) continue;
      const candidate = base.slice();
      candidate[index] += direction * delta;
      candidate[index + 1] -= direction * delta;
      consider(candidate);
    }
  }
  setTableColumns(table, best);
}
function tableRowCuts(table) {
  const cuts = [];
  let cursor = 0;
  for (const body of Array.from(table.querySelectorAll(":scope > tbody"))) {
    const rows = Array.from(body.querySelectorAll(":scope > tr"));
    let occupiedThrough = 0;
    rows.forEach((row, index) => {
      for (const cell of Array.from(row.querySelectorAll(":scope > td, :scope > th"))) {
        const declared = Number.parseInt(cell.getAttribute("rowspan") || "1", 10);
        const span = declared === 0 ? rows.length - index : Math.max(1, declared || 1);
        occupiedThrough = Math.max(occupiedThrough, Math.min(rows.length, index + span));
      }
      cursor++;
      if (index + 1 >= occupiedThrough) cuts.push(cursor);
    });
  }
  return cuts.slice(0, -1);
}
function tableFragment(table, first, last, widths) {
  const fragment = table.cloneNode(false);
  if (first > 0) fragment.removeAttribute("id");
  fragment.dataset.mewTableRow = String(Number(table.dataset.mewTableRow || 0) + first);
  let cursor = 0;
  for (const child of Array.from(table.children)) {
    switch (child.tagName) {
      case "CAPTION":
      case "THEAD":
        if (first === 0) fragment.appendChild(child.cloneNode(true));
        break;
      case "TBODY": {
        const group = child.cloneNode(false);
        const rows = Array.from(child.rows);
        for (const row of rows) {
          if (first <= cursor && cursor < last) group.appendChild(row.cloneNode(true));
          cursor++;
        }
        if (group.rows.length) {
          if (first > 0) group.removeAttribute("id");
          fragment.appendChild(group);
        }
        break;
      }
      case "TFOOT":
        if (last === Infinity) fragment.appendChild(child.cloneNode(true));
        break;
      case "COLGROUP":
        fragment.appendChild(child.cloneNode(true));
        break;
    }
  }
  setTableColumns(fragment, widths);
  return fragment;
}
function splitPreviewTable(table, pageBottom) {
  const cuts = tableRowCuts(table);
  if (!cuts.length || !table.parentElement) return null;
  const parent = table.parentElement;
  const widths = measureTableColumns(table);
  let split = 0;
  let head = null;
  let low = 0;
  let high = cuts.length - 1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const candidate = tableFragment(table, 0, cuts[middle], widths);
    parent.replaceChild(candidate, table);
    let fits;
    try {
      fits = candidate.getBoundingClientRect().bottom <= pageBottom;
    } finally {
      parent.replaceChild(table, candidate);
    }
    if (fits) {
      head = candidate;
      split = cuts[middle];
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return head ? { head, tail: tableFragment(table, split, Infinity, widths) } : null;
}

// src/preview-docx-layout.py
var preview_docx_layout_default = `"""Apply the measurements of the paginated preview to its Pandoc DOCX."""

from copy import deepcopy
import json
from pathlib import Path
import sys
from zipfile import ZipFile

from lxml import etree


NS = {
    "w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
    "wp": "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
}
PAGE_WIDTH = 11906
PAGE_HEIGHT = 16838
CAPTION_STYLES = ("Table Caption", "Preview Figure Caption", "Table Caption EN", "Figure Caption EN")


def w(name):
    return f"{{{NS['w']}}}{name}"


def ensure(parent, name, *, first=False):
    element = parent.find(w(name))
    if element is None:
        element = etree.Element(w(name))
        parent.insert(0 if first else len(parent), element)
    return element


def set_properties(parent, properties):
    for name, attributes in properties.items():
        element = ensure(parent, name)
        element.attrib.clear()
        for key, value in attributes.items():
            element.set(w(key), str(value))


def remove(parent, *names):
    for name in names:
        for element in parent.findall(w(name)):
            parent.remove(element)


def apply_paragraph(ppr, style):
    remove(ppr, "spacing", "ind", "jc", "keepNext", "keepLines", "widowControl", "contextualSpacing")
    align = {"justify": "both", "start": "left", "end": "right"}.get(style["align"], style["align"])
    settings = {
        "spacing": {"before": round(15 * (style["before"] or 0)), "after": round(15 * (style["after"] or 0))},
        "jc": {"val": align if align in ("left", "center", "right", "both") else "left"},
        "keepNext": {"val": 0}, "keepLines": {"val": 0}, "widowControl": {"val": 0},
    }
    if style["lineHeight"]:
        # Allow an inline image or formula taller than one text line to expand the line.
        settings["spacing"].update(line=round(15 * style["lineHeight"]), lineRule="atLeast")
    indent = round(15 * (style["indent"] or 0))
    settings["ind"] = {"left": 0, "right": 0, "firstLine": max(0, indent)}
    if indent < 0:
        settings["ind"] = {"left": -indent, "right": 0, "hanging": -indent}
    set_properties(ppr, settings)


def apply_font(rpr, layout, font_size):
    remove(rpr, "rFonts", "sz", "szCs")
    fonts = {key: layout["westernFont"] for key in ("ascii", "hAnsi", "cs")}
    fonts["eastAsia"] = layout["eastAsiaFont"]
    size = round(font_size * 1.5)
    set_properties(rpr, {"rFonts": fonts, "sz": {"val": size}, "szCs": {"val": size}})


def apply_styles(styles, layout):
    specs = layout["paragraphStyles"]
    names = {}
    for style in styles.findall(w("style")):
        name_node = style.find(w("name"))
        if name_node is None:
            continue
        name = name_node.get(w("val"), "")
        names[name] = style.get(w("styleId"))
        if name in specs:
            apply_paragraph(ensure(style, "pPr"), specs[name])
            apply_font(ensure(style, "rPr"), layout, specs[name]["fontSize"])
        if name in layout["characterStyles"]:
            colors = layout["characterStyles"][name]
            props = ensure(style, "rPr")
            if colors.get("foreground"):
                set_properties(props, {"color": {"val": colors["foreground"]}})
            if colors.get("background"):
                set_properties(props, {"shd": {"val": "clear", "fill": colors["background"]}})
            if colors.get("underline"):
                set_properties(props, {"u": {"val": colors["underline"]}})
    return names


def set_table_widths(table, spec, content_width, styles, layout):
    rows = table.findall(w("tr"))
    if len(rows) != spec["rows"]:
        raise ValueError("The Word table is missing rows from the preview")
    props = ensure(table, "tblPr", first=True)
    width = min(content_width, round(spec["width"] * 15))
    set_properties(props, {
        "tblW": {"type": "dxa", "w": width},
        "tblInd": {"type": "dxa", "w": 0},
        "tblLayout": {"type": "fixed"},
        "jc": {"val": "center"},
    })
    margins = ensure(props, "tblCellMar")
    set_properties(margins, {side: {"type": "dxa", "w": round(value * 15)}
                             for side, value in zip(("top", "right", "bottom", "left"), spec["padding"])})
    borders = ensure(props, "tblBorders")
    set_properties(borders, {side: {"val": "single", "sz": 12, "color": "000000"} for side in ("top", "bottom")})
    set_properties(borders, {side: {"val": "nil"} for side in ("left", "right", "insideH", "insideV")})
    grid = table.findall(f"{w('tblGrid')}/{w('gridCol')}")
    columns = spec["columns"]
    if columns and len(columns) != len(grid):
        raise ValueError("The Word table columns differ from the preview")
    widths = columns or [int(col.get(w("w"), "1")) or 1 for col in grid]
    total = sum(widths)
    boundaries = [0]
    cumulative = 0
    for grid_column, proportion in zip(grid, widths):
        cumulative += proportion
        boundaries.append(round(width * cumulative / total))
        grid_column.set(w("w"), str(boundaries[-1] - boundaries[-2]))
    for index, row in enumerate(rows):
        row_props = ensure(row, "trPr", first=True)
        remove(row_props, "tblHeader")
        set_properties(row_props, {"cantSplit": {"val": 1}})
        before = row_props.find(w("gridBefore"))
        start = int(before.get(w("val"), "0")) if before is not None else 0
        for cell in row.findall(w("tc")):
            cell_props = ensure(cell, "tcPr", first=True)
            span = cell_props.find(w("gridSpan"))
            stop = start + (int(span.get(w("val"), "1")) if span is not None else 1)
            set_properties(cell_props, {"tcW": {"type": "dxa", "w": boundaries[stop] - boundaries[start]}, "vAlign": {"val": "center"}})
            if index + 1 == spec["headers"]:
                set_properties(ensure(cell_props, "tcBorders"), {"bottom": {"val": "single", "sz": 6, "color": "000000"}})
            for paragraph in cell.findall(w("p")):
                ppr = ensure(paragraph, "pPr", first=True)
                if "Preview Cell" in styles:
                    set_properties(ppr, {"pStyle": {"val": styles["Preview Cell"]}})
                apply_paragraph(ppr, layout["paragraphStyles"]["Preview Cell"])
                for run in paragraph.findall(".//" + w("r")):
                    rpr = ensure(run, "rPr", first=True)
                    if index < spec["headers"]:
                        set_properties(rpr, {"b": {"val": 0}})
                    apply_font(rpr, layout, layout["paragraphStyles"]["Preview Cell"]["fontSize"])
            start = stop


def set_section_orientation(section, orientation):
    width, height = (PAGE_HEIGHT, PAGE_WIDTH) if orientation == "landscape" else (PAGE_WIDTH, PAGE_HEIGHT)
    set_properties(section, {"pgSz": {"w": width, "h": height, "orient": orientation}})
    return width


def mark_section_end(marker, previous, section):
    properties = deepcopy(section)
    if previous is not None and previous.tag == w("p"):
        ensure(previous, "pPr", first=True).append(properties)
        marker.getparent().remove(marker)
    else:
        # A table cannot carry a section break. Keep the required paragraph below it short.
        marker[:] = []
        ppr = ensure(marker, "pPr")
        set_properties(ppr, {"spacing": {"before": 0, "after": 0, "line": 1, "lineRule": "exact"}})
        ppr.append(properties)


def number_equations(block, prefix, content_width):
    equations = 0
    for text in block.xpath(".//w:t", namespaces=NS):
        if not (text.text or "").startswith(prefix + "EQ"):
            continue
        number = text.text[len(prefix + "EQ"):]
        run = text.getparent()
        paragraph = run.getparent()
        ppr = ensure(paragraph, "pPr", first=True)
        tabs = ensure(ppr, "tabs")
        for align, position in (("center", content_width // 2), ("right", content_width)):
            tab = etree.SubElement(tabs, w("tab"))
            tab.set(w("val"), align)
            tab.set(w("pos"), str(position))
        leading = etree.Element(w("r"))
        etree.SubElement(leading, w("tab"))
        ppr.addnext(leading)
        text.addprevious(etree.Element(w("tab")))
        text.text = number
        equations += 1
    return equations


def apply_document(document, styles, layout):
    body = document.find(w("body"))
    section = body.find(w("sectPr"))
    margins = {side: round(value * 15) for side, value in layout["margins"].items()}
    horizontal_margins = margins["left"] + margins["right"]
    orientations = layout["pageOrientations"]
    if not orientations or len(orientations) != layout["pageCount"] or set(orientations) - {"portrait", "landscape"}:
        raise ValueError("Invalid preview page orientations")
    remove(section, "headerReference", "titlePg", "pgNumType")
    for footer in section.findall(w("footerReference")):
        if footer.get(w("type")) != "default":
            section.remove(footer)
    content_width = set_section_orientation(section, orientations[0]) - horizontal_margins
    if len(set(orientations)) > 1:
        remove(section, "type")
        section_type = etree.Element(w("type"))
        section_type.set(w("val"), "nextPage")
        section.find(w("pgSz")).addprevious(section_type)
    set_properties(section, {
        "pgMar": {**margins, "header": 0, "footer": round(margins["bottom"] / 2.5), "gutter": 0},
    })
    prefix = layout["prefix"]
    caption_ids = {styles[name] for name in CAPTION_STYLES if name in styles}
    for ppr in body.xpath(".//w:pPr[w:pStyle]", namespaces=NS):
        if ppr.find(w("pStyle")).get(w("val")) in caption_ids:
            remove(ppr, "ind", "jc")
            set_properties(ppr, {"ind": {"left": 0, "right": 0, "firstLine": 0}, "jc": {"val": "center"}})
    page_breaks = 0
    page_index = 0
    pending_break = False
    pending_table = None
    table_count = 0
    equations = 0
    previous_content = None
    for block in list(body):
        if block.tag == w("p"):
            text = "".join(block.xpath(".//w:t/text()", namespaces=NS))
            if text == prefix + "PAGE":
                page_index += 1
                orientation = orientations[page_index]
                if orientation != orientations[page_index - 1]:
                    mark_section_end(block, previous_content, section)
                    content_width = set_section_orientation(section, orientation) - horizontal_margins
                    page_breaks += 1
                else:
                    pending_break = True
                    body.remove(block)
                continue
            if text.startswith(prefix + "TABLE"):
                pending_table = int(text[len(prefix + "TABLE"):])
                body.remove(block)
                continue
            if pending_break:
                set_properties(ensure(block, "pPr", first=True), {"pageBreakBefore": {"val": 1}})
                pending_break = False
                page_breaks += 1
            previous_content = block
        elif block.tag == w("tbl"):
            if pending_table is None:
                raise ValueError("Could not locate a table in the paginated preview")
            set_table_widths(block, layout["tables"][pending_table], content_width, styles, layout)
            pending_table = None
            table_count += 1
            previous_content = block
            if pending_break:
                paragraph = etree.Element(w("p"))
                ppr = ensure(paragraph, "pPr")
                set_properties(ppr, {"pageBreakBefore": {"val": 1}, "spacing": {"before": 0, "after": 0, "line": 1, "lineRule": "exact"}})
                block.addprevious(paragraph)
                pending_break = False
                page_breaks += 1
        equations += number_equations(block, prefix, content_width)

    image_count = 0
    for details in document.xpath(".//wp:docPr", namespaces=NS):
        title = details.get("title", "")
        if not title.startswith(prefix + "IMAGE"):
            continue
        image = layout["images"][int(title[len(prefix + "IMAGE"):])]
        drawing = details.getparent()
        for extent in drawing.xpath("./wp:extent | .//a:xfrm/a:ext", namespaces=NS):
            extent.set("cx", str(max(1, round(image["width"] * 9525))))
            extent.set("cy", str(max(1, round(image["height"] * 9525))))
        offset = round(image.get("extraWidth", 0) * 15 / 2)
        if offset > 0:
            paragraph = next(details.iterancestors(w("p")), None)
            if paragraph is not None:
                set_properties(ensure(paragraph, "pPr", first=True), {
                    "ind": {"left": -offset, "right": -offset, "firstLine": 0},
                    "jc": {"val": "center"},
                })
        details.set("title", image["title"])
        image_count += 1

    if (page_index != len(orientations) - 1 or page_breaks != page_index or table_count != len(layout["tables"])
            or image_count != len(layout["images"]) or equations != layout["numberedEquations"]):
        raise ValueError(f"The converted Word file differs from the preview (page breaks: {page_breaks}, "
                         f"tables: {table_count}, images: {image_count}, equations: {equations})")


def preview_footer(archive, document, layout):
    footer = document.find(f"{w('body')}/{w('sectPr')}/{w('footerReference')}")
    if footer is None:
        return {}
    relationship_id = footer.get(f"{{{NS['r']}}}id")
    relationships = etree.fromstring(archive.read("word/_rels/document.xml.rels"))
    target = next(rel.get("Target") for rel in relationships if rel.get("Id") == relationship_id)
    root = etree.Element(w("ftr"), nsmap={"w": NS["w"]})
    paragraph = etree.SubElement(root, w("p"))
    set_properties(ensure(paragraph, "pPr"), {"jc": {"val": "center"}, "spacing": {"before": 0, "after": 0}})
    for field, text in (("PAGE", "1"), (None, " / "), ("NUMPAGES", str(layout["pageCount"]))):
        parent = paragraph
        if field:
            parent = etree.SubElement(paragraph, w("fldSimple"))
            parent.set(w("instr"), field)
        run = etree.SubElement(parent, w("r"))
        apply_font(ensure(run, "rPr"), layout, 12)
        set_properties(ensure(run, "rPr"), {"color": {"val": "4A4A4A"}})
        content = etree.SubElement(run, w("t"))
        content.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
        content.text = text
    return {"word/" + target: xml(root)}


def xml(root):
    return etree.tostring(root, encoding="UTF-8", xml_declaration=True, standalone=True)


def main(source, destination, layout_path):
    layout = json.loads(layout_path.read_text(encoding="utf-8"))
    parser = etree.XMLParser(resolve_entities=False)
    with ZipFile(source) as archive:
        document = etree.fromstring(archive.read("word/document.xml"), parser)
        styles = etree.fromstring(archive.read("word/styles.xml"), parser)
        settings = etree.fromstring(archive.read("word/settings.xml"), parser)
        remove(settings, "evenAndOddHeaders")
        core = etree.fromstring(archive.read("docProps/core.xml"), parser)
        if layout["title"]:
            title_name = "{http://purl.org/dc/elements/1.1/}title"
            title = core.find(title_name)
            if title is None:
                title = etree.SubElement(core, title_name)
            title.text = layout["title"]
        set_properties(settings, {"doNotAutoCompressPictures": {"val": 1}})
        names = apply_styles(styles, layout)
        apply_document(document, names, layout)
        replacements = {
            "word/document.xml": xml(document),
            "word/styles.xml": xml(styles),
            "word/settings.xml": xml(settings),
            "docProps/core.xml": xml(core),
            **preview_footer(archive, document, layout),
        }
        with ZipFile(destination, "w") as output:
            for part in archive.infolist():
                data = replacements.get(part.filename)
                output.writestr(part, data if data is not None else archive.read(part))


if __name__ == "__main__":
    main(*(Path(arg) for arg in sys.argv[1:]))
`;

// src/preview-docx.ts
var run = (0, import_node_util.promisify)(import_node_child_process.execFile);
var processOptions = { windowsHide: true, timeout: 12e4, maxBuffer: 1024 * 1024 };
function previewWordSnapshot(source, imageFiles, config = {}) {
  const pages = Array.from(source.querySelectorAll("body > .mew-page > .mew-page-content"));
  const win = source.defaultView;
  if (!pages.length || !win) return null;
  const snapshot = source.implementation.createHTMLDocument("");
  const meta = snapshot.createElement("meta");
  meta.setAttribute("charset", "utf-8");
  snapshot.head.prepend(meta);
  const prefix = "MEW" + (0, import_node_crypto2.randomUUID)().replaceAll("-", "") + "_";
  const pageStyle = win.getComputedStyle(pages[0].parentElement);
  const westernFont = config.western_font || DEFAULT_WESTERN_FONT;
  const english = /^en(?:[-_]|$)/i.test(source.documentElement.lang || config.document_language || "");
  const margins = Object.fromEntries(["top", "right", "bottom", "left"].map((side) => [
    side,
    parseFloat(pageStyle.getPropertyValue("padding-" + side))
  ]));
  const layout = {
    prefix,
    margins,
    pageCount: pages.length,
    pageOrientations: pages.map((page) => page.parentElement?.hasAttribute("data-mew-landscape") ? "landscape" : "portrait"),
    title: source.querySelector(".mew-page h1.title")?.textContent?.replace(/\s+/g, " ").trim() || "",
    westernFont,
    eastAsiaFont: effectiveEastAsiaFont(config, english),
    paragraphStyles: {},
    characterStyles: {},
    images: [],
    tables: [],
    numberedEquations: 0
  };
  const paragraphStyle = (name, style, overrides = {}) => {
    layout.paragraphStyles[name] = {
      fontSize: parseFloat(style.fontSize),
      lineHeight: parseFloat(style.lineHeight),
      indent: parseFloat(style.textIndent),
      before: parseFloat(style.marginTop),
      after: parseFloat(style.marginBottom),
      align: style.textAlign,
      ...overrides
    };
  };
  paragraphStyle("Normal", win.getComputedStyle(source.body), { align: "justify", before: 0, after: 0 });
  const styleBlock = (block, name) => {
    const wrapper = snapshot.createElement("div");
    wrapper.setAttribute("custom-style", name);
    block.replaceWith(wrapper);
    wrapper.append(block);
  };
  const marker = (key) => {
    const element = snapshot.createElement("p");
    element.textContent = prefix + key;
    return element;
  };
  const color = (value) => {
    const rgb = value.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);
    return rgb?.slice(1).map((component) => Number(component).toString(16).padStart(2, "0")).join("").toUpperCase() || "";
  };
  for (const [pageIndex, page] of pages.entries()) {
    if (pageIndex) snapshot.body.append(marker("PAGE"));
    const contentWidth = page.getBoundingClientRect().width;
    if (!(contentWidth > 0)) return null;
    const copy = snapshot.importNode(page, true);
    const formats = "p, h1, h2, h3, h4, h5, h6, figure, figcaption, caption, th, td, li.mew-bibliography-entry, .csl-entry, .mew-eq-row";
    const before = Array.from(page.querySelectorAll(formats));
    const after = Array.from(copy.querySelectorAll(formats));
    for (const [index, original] of before.entries()) {
      const node = after[index];
      const style = win.getComputedStyle(original);
      const tag = original.tagName;
      if (original.classList.contains("mew-eq-row")) {
        const body = node.querySelector("math");
        const number = node.querySelector(".mew-eq-no");
        if (body && number) {
          const paragraph = snapshot.createElement("p");
          body.setAttribute("display", "inline");
          paragraph.append(body, prefix + "EQ", number.textContent || "");
          node.replaceChildren(paragraph);
          node.setAttribute("custom-style", "Preview Equation");
          layout.numberedEquations++;
          paragraphStyle("Preview Equation", win.getComputedStyle(original.querySelector(".mew-eq-body")), { align: "left" });
        }
      } else if (original.classList.contains("mew-bibliography-entry") && tag === "P") {
        const name = original.classList.contains("mew-bibliography-latin") ? "Preview References Latin" : "Preview References";
        paragraphStyle(name, style);
        styleBlock(node, name);
      } else if (original.classList.contains("csl-entry") || tag === "LI") {
        const name = original.classList.contains("mew-bibliography-latin") ? "Preview References Latin" : "Preview References";
        paragraphStyle(name, style);
        const paragraph = snapshot.createElement("p");
        if (tag === "LI") {
          const children = Array.from(node.childNodes);
          const list = children.find((child) => child.nodeType === 1 && child.matches("ol, ul"));
          node.prepend(paragraph);
          paragraph.append(...list ? children.slice(0, children.indexOf(list)) : children);
          styleBlock(paragraph, name);
        } else {
          paragraph.append(...Array.from(node.childNodes));
          node.append(paragraph);
          node.setAttribute("custom-style", name);
        }
      } else if (tag === "FIGURE") {
        const container = snapshot.createElement("div");
        if (node.id) container.id = node.id;
        const caption = node.querySelector(":scope > figcaption");
        caption?.remove();
        const paragraph = snapshot.createElement("p");
        paragraph.append(...Array.from(node.childNodes));
        container.append(paragraph);
        styleBlock(paragraph, "Preview Figure");
        if (caption) container.append(caption);
        node.replaceWith(container);
        paragraphStyle("Preview Figure", style, { indent: 0 });
      } else if (tag === "FIGCAPTION") {
        const paragraph = snapshot.createElement("p");
        paragraph.append(...Array.from(node.childNodes));
        node.replaceWith(paragraph);
        styleBlock(paragraph, "Preview Figure Caption");
        paragraphStyle("Preview Figure Caption", style, { align: "center", indent: 0 });
      } else if (tag === "CAPTION") {
        paragraphStyle("Table Caption", style, { align: "center", indent: 0 });
      } else if (tag === "TD" || tag === "TH") {
        paragraphStyle("Preview Cell", style, { align: "center" });
      } else if (/^H[1-6]$/.test(tag)) {
        if (original.classList.contains("title")) {
          const title = snapshot.createElement("p");
          title.append(...Array.from(node.childNodes));
          node.replaceWith(title);
          styleBlock(title, "Preview Title");
          paragraphStyle("Preview Title", style);
        } else {
          paragraphStyle("heading " + tag[1], style);
        }
      } else if (tag === "P" && !original.closest("table, figcaption, caption, .csl-entry")) {
        const custom = original.closest("[data-custom-style], [custom-style]");
        const customName = custom?.getAttribute("data-custom-style") ?? custom?.getAttribute("custom-style");
        const caption = customName === "Figure Caption EN" || customName === "Table Caption EN";
        const role = original.classList.contains("mew-p-cont") ? "Preview Continuation" : original.classList.contains("mew-table-note") ? "Preview Note" : caption ? customName : custom ? "Preview Caption" : original.querySelector("img") ? "Preview Image" : original.parentElement === page ? "Preview Body" : "";
        if (role) {
          paragraphStyle(role, style, caption ? { align: "center", indent: 0 } : {});
          styleBlock(node, role);
        }
      }
    }
    const linkStyles = ".citation, a.mew-cite-item, a.mew-xref";
    const links = Array.from(copy.querySelectorAll(linkStyles));
    Array.from(page.querySelectorAll(linkStyles)).forEach((original, index) => {
      const anchor = links[index];
      const crossReference = original.classList.contains("mew-xref");
      const name = crossReference ? "Preview Cross Reference" : "Preview Citation";
      const foreground = color(win.getComputedStyle(original).color) || "0000FF";
      layout.characterStyles[name] = { foreground, underline: "none" };
      if (anchor.tagName === "A") {
        const span = snapshot.createElement("span");
        span.setAttribute("custom-style", name);
        span.append(...Array.from(anchor.childNodes));
        anchor.append(span);
      } else {
        anchor.setAttribute("custom-style", name);
      }
    });
    const styled = "mark, [style*='background-color'], span[style*='color']";
    const originals = Array.from(page.querySelectorAll(styled));
    const styledCopies = Array.from(copy.querySelectorAll(styled));
    originals.forEach((original, index) => {
      const computed = win.getComputedStyle(original);
      const background = color(computed.backgroundColor);
      const foreground = original.style.color ? color(computed.color) : "";
      const node = styledCopies[index];
      if (!node || !background && !foreground) return;
      const name = "Preview Color " + (foreground || "None") + " " + (background || "None");
      layout.characterStyles[name] = { foreground, background };
      const span = snapshot.createElement("span");
      span.setAttribute("custom-style", name);
      span.append(...Array.from(node.childNodes));
      node.replaceWith(span);
    });
    const originalImages = Array.from(page.querySelectorAll("img"));
    Array.from(copy.querySelectorAll("img")).forEach((image, index) => {
      const original = originalImages[index];
      const src = original.currentSrc || original.src;
      const file = imageFiles.get(src) || imageFiles.get(original.getAttribute("src") || "");
      const localName = file ? "image-" + layout.images.length + path5.extname(file).toLowerCase() : "";
      image.setAttribute("src", localName || src);
      for (const attribute of ["style", "width", "height", "srcset", "sizes", "loading"]) image.removeAttribute(attribute);
      const { width, height } = original.getBoundingClientRect();
      const extraWidth = original.hasAttribute("data-mew-image-oversize") ? Math.max(0, width - contentWidth) : 0;
      const title = original.title;
      image.title = prefix + "IMAGE" + layout.images.length;
      layout.images.push({ width, height, extraWidth, title, file, localName, loaded: original.naturalWidth > 0 });
    });
    const originalTables = Array.from(page.querySelectorAll("table"));
    Array.from(copy.querySelectorAll("table")).forEach((table, index) => {
      const original = originalTables[index];
      const columns = measureTableColumns(original);
      const width = original.getBoundingClientRect().width;
      const cell = original.rows[0]?.cells[0];
      const style = cell && win.getComputedStyle(cell);
      const padding = style ? ["top", "right", "bottom", "left"].map((side) => parseFloat(style.getPropertyValue("padding-" + side))) : [0, 0, 0, 0];
      table.before(marker("TABLE" + layout.tables.length));
      layout.tables.push({ columns, width, padding, rows: original.rows.length, headers: original.tHead?.rows.length || 0 });
      if (table.caption?.id === table.id) table.caption.removeAttribute("id");
    });
    for (const element of Array.from(copy.querySelectorAll(
      ".mew-table-guides, script, style, iframe, object, embed, link, meta, base, picture source"
    ))) element.remove();
    snapshot.body.append(...Array.from(copy.childNodes));
  }
  return { html: "<!doctype html>\n" + snapshot.documentElement.outerHTML, layout };
}
async function writePreviewWord(snapshot, destination, runtime, missingImages) {
  if (snapshot.layout.images.some((image) => !image.loaded)) throw new Error(missingImages);
  const workDir = await import_node_fs3.promises.mkdtemp(path5.join(path5.dirname(destination), ".mew-word-"));
  try {
    const input = path5.join(workDir, "preview.html");
    const metadata = path5.join(workDir, "layout.json");
    const script = path5.join(workDir, "layout.py");
    const converted = path5.join(workDir, "converted.docx");
    const output = path5.join(workDir, "preview.docx");
    for (const image of snapshot.layout.images) {
      if (image.file) await import_node_fs3.promises.copyFile(image.file, path5.join(workDir, image.localName));
    }
    await import_node_fs3.promises.writeFile(input, snapshot.html, "utf8");
    await import_node_fs3.promises.writeFile(metadata, JSON.stringify(snapshot.layout), "utf8");
    await import_node_fs3.promises.writeFile(script, preview_docx_layout_default, "utf8");
    await run(runtime.pandoc, [
      input,
      "--from=html",
      "--to=docx",
      "--reference-doc=" + runtime.template,
      "--output=" + converted
    ], { ...processOptions, cwd: workDir });
    await run(runtime.python, ["-X", "utf8", "-B", script, converted, output, metadata], processOptions);
    await import_node_fs3.promises.rename(output, destination);
  } finally {
    await import_node_fs3.promises.rm(workDir, { recursive: true, force: true, maxRetries: 3 }).catch((error) => {
      console.warn("[md-export-word] Could not clean up Word temporary files", error);
    });
  }
}

// src/preview-bibliography.ts
var HEADING_NAME = /^(?:\d+(?:[.．-]\d+)*[.．、)]?\s*)?(?:参考文献|引用文献|参考书目|参考资料|references?|bibliography|works cited|literature cited)\s*[:：]?$/iu;
var HEADING_SELECTOR = "h1, h2, h3, h4, h5, h6";
function markIndent(element, english) {
  const letters = (element.textContent || "").match(/\p{L}/gu) || [];
  const han = letters.filter((letter) => /\p{Script=Han}/u.test(letter)).length;
  element.classList.add("mew-bibliography-entry");
  element.classList.toggle("mew-bibliography-latin", letters.length ? han / letters.length < 0.08 : english);
}
function preparePreviewBibliography(doc, include = true) {
  const english = /^en(?:[-_]|$)/i.test(doc.documentElement.lang);
  const references = doc.getElementById("refs");
  const headings = Array.from(doc.body.querySelectorAll(HEADING_SELECTOR)).filter(
    (heading) => !heading.classList.contains("title") && !heading.closest("table, figure, #refs") && HEADING_NAME.test((heading.textContent || "").replace(/\s+/gu, " ").trim())
  );
  let manual = false;
  for (const heading of headings) {
    const level = Number(heading.tagName[1]);
    const blocks = [];
    for (let sibling = heading.nextElementSibling; sibling; sibling = sibling.nextElementSibling) {
      if (sibling.matches(HEADING_SELECTOR) && Number(sibling.tagName[1]) <= level) break;
      if (sibling !== references) blocks.push(sibling);
    }
    if (include) {
      for (const block of blocks) {
        const selector = "p, li:not(:has(> p))";
        if (block.matches(selector)) markIndent(block, english);
        for (const entry of Array.from(block.querySelectorAll(selector))) markIndent(entry, english);
      }
      manual ||= blocks.some((block) => (block.textContent || "").trim() || block.matches("img, table, math") || block.querySelector("img, table, math"));
    } else {
      for (const block of blocks) block.remove();
      heading.remove();
    }
  }
  if (!include || manual) references?.remove();
  else if (references?.textContent?.trim()) {
    let heading = headings[0];
    if (!heading) {
      heading = doc.createElement("h1");
      heading.textContent = english ? "Reference" : "\u53C2\u8003\u6587\u732E";
      references.before(heading);
    } else if (heading.nextElementSibling !== references) {
      heading.after(references);
    }
    for (const entry of Array.from(references.querySelectorAll(".csl-entry"))) markIndent(entry, english);
  }
  if (!include || manual) {
    for (const link of Array.from(doc.querySelectorAll('.citation a[href^="#ref-"]'))) {
      const target = link.getAttribute("href").slice(1);
      let id = target;
      try {
        id = decodeURIComponent(target);
      } catch {
      }
      if (!doc.getElementById(id)) link.replaceWith(...Array.from(link.childNodes));
    }
  }
}

// src/preview-table-editor.ts
var PreviewTableEditor = class {
  table = null;
  overlay = null;
  restoreColumns = null;
  startDrag = null;
  resizeObserver = null;
  dragEvents = null;
  waitForDrag() {
    const signal = this.dragEvents?.signal;
    if (!signal || signal.aborted) return;
    return new Promise((resolve2) => signal.addEventListener("abort", () => resolve2(), { once: true }));
  }
  startAtBoundary(event) {
    if (!this.overlay || !this.startDrag || event.button !== 0) return;
    const box = this.overlay.getBoundingClientRect();
    if (event.clientY < box.top || event.clientY > box.bottom) return;
    const handle = Array.from(this.overlay.querySelectorAll(".mew-table-grip")).find((item) => {
      const bounds = item.getBoundingClientRect();
      return event.clientX >= bounds.left && event.clientX <= bounds.right;
    });
    if (handle) this.startDrag(handle, event);
  }
  clear() {
    this.startDrag = null;
    this.dragEvents?.abort();
    this.dragEvents = null;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.restoreColumns?.();
    this.restoreColumns = null;
    this.table?.classList.remove("mew-table-selected");
    this.overlay?.remove();
    this.table = null;
    this.overlay = null;
  }
  select(table, boundaryLabel, commit) {
    if (this.table === table) return;
    this.clear();
    if (!table) return;
    this.table = table;
    table.classList.add("mew-table-selected");
    const doc = table.ownerDocument;
    const widths = measureTableColumns(table);
    if (widths.length < 2) return;
    const overlay = doc.createElement("div");
    overlay.className = "mew-table-guides";
    this.overlay = overlay;
    doc.body.appendChild(overlay);
    const starters = /* @__PURE__ */ new Map();
    this.startDrag = (handle, event) => starters.get(handle)?.(event);
    const handles = widths.slice(0, -1).map((_, index) => {
      const handle = doc.createElement("div");
      handle.className = "mew-table-grip";
      handle.tabIndex = 0;
      handle.setAttribute("role", "separator");
      handle.setAttribute("aria-orientation", "vertical");
      handle.setAttribute("aria-label", boundaryLabel + " " + (index + 1));
      overlay.appendChild(handle);
      return handle;
    });
    const position = () => {
      const box = table.getBoundingClientRect();
      const scroll = doc.scrollingElement;
      const top = table.rows[0]?.getBoundingClientRect().top ?? box.top;
      const bottom = table.rows[table.rows.length - 1]?.getBoundingClientRect().bottom ?? box.bottom;
      overlay.style.left = box.left + (scroll?.scrollLeft || 0) + "px";
      overlay.style.top = top + (scroll?.scrollTop || 0) + "px";
      overlay.style.width = box.width + "px";
      overlay.style.height = Math.max(0, bottom - top) + "px";
      const columns = tableColumns(table);
      handles.forEach((handle, index) => {
        handle.style.left = columns[index].getBoundingClientRect().right - box.left + "px";
      });
    };
    const adjusted = (values, index, distance) => {
      const width = table.getBoundingClientRect().width;
      const delta = distance / width * 100;
      const minimum = Math.min(1800 / width, (values[index] + values[index + 1]) / 3);
      const leftMinimum = Math.min(minimum, values[index]);
      const rightMinimum = Math.min(minimum, values[index + 1]);
      const shift = Math.max(leftMinimum - values[index], Math.min(delta, values[index + 1] - rightMinimum));
      const result = values.slice();
      result[index] += shift;
      result[index + 1] -= shift;
      return result;
    };
    handles.forEach((handle, index) => {
      const start = (event) => {
        if (event.button !== 0 || this.dragEvents) return;
        const initial = measureTableColumns(table);
        if (initial.length !== widths.length) return;
        const originalStyle = table.getAttribute("style");
        const columns = tableColumns(table);
        const styles = columns.map((column) => column.getAttribute("style"));
        const drag = new AbortController();
        this.dragEvents = drag;
        const pointer = event.pointerId;
        const startX = event.clientX;
        let result = initial;
        this.restoreColumns = () => {
          if (originalStyle === null) table.removeAttribute("style");
          else table.setAttribute("style", originalStyle);
          columns.forEach((column, i) => {
            if (styles[i] === null) column.removeAttribute("style");
            else column.setAttribute("style", styles[i]);
          });
        };
        const stop = (save) => {
          drag.abort();
          this.dragEvents = null;
          handle.classList.remove("mew-table-dragging");
          this.restoreColumns?.();
          this.restoreColumns = null;
          if (save && Math.abs(result[index] - initial[index]) > 0.05) commit(table, result);
          else position();
        };
        const options = { capture: true, signal: drag.signal };
        doc.addEventListener("pointermove", (move) => {
          if (move.pointerId !== pointer) return;
          result = adjusted(initial, index, move.clientX - startX);
          setTableColumns(table, result);
          position();
        }, options);
        doc.addEventListener("pointerup", (up) => {
          if (up.pointerId === pointer) stop(true);
        }, options);
        doc.addEventListener("pointercancel", (cancel) => {
          if (cancel.pointerId === pointer) stop(false);
        }, options);
        doc.defaultView?.addEventListener("blur", () => stop(false), { signal: drag.signal });
        event.preventDefault();
        event.stopPropagation();
        handle.focus({ preventScroll: true });
        handle.classList.add("mew-table-dragging");
        try {
          event.target.setPointerCapture(pointer);
        } catch {
        }
      };
      starters.set(handle, start);
      handle.addEventListener("pointerdown", start);
      handle.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const initial = measureTableColumns(table);
        if (initial.length === widths.length) commit(table, adjusted(initial, index, event.key === "ArrowLeft" ? -8 : 8));
      });
    });
    position();
    this.resizeObserver = new ResizeObserver(position);
    this.resizeObserver.observe(table);
    if (doc.scrollingElement) this.resizeObserver.observe(doc.scrollingElement);
  }
};

// src/preview-logic.ts
var import_node_crypto3 = require("node:crypto");
var fs6 = __toESM(require("node:fs"), 1);
var os3 = __toESM(require("node:os"), 1);
var path6 = __toESM(require("node:path"), 1);

// src/bundled-style.ts
var BUNDLED_GBT_PANDOC_CSL = '<?xml version="1.0" encoding="utf-8"?>\n<style xmlns="http://purl.org/net/xbiblio/csl" version="1.0" class="in-text" delimiter-precedes-last="always" demote-non-dropping-particle="never" name-delimiter=", " initialize-with=" " names-delimiter=". " name-as-sort-order="all" sort-separator=" " default-locale="zh-CN">\n  <!-- comment -->\n  <info>\n    <title>JM-Chinese-GB7714-2015-author-date-QN-both</title>\n    <id>http://www.zotero.org/styles/JM-Chinese-GB7714-2015-author-date-QN-both</id>\n    <link href="http://www.zotero.org/styles/JM-Chinese-GB7714-2015-author-date-QN-both" rel="self"/>\n    <link href="http://www.zotero.org/styles/china-national-standard-gb-t-7714-2015-author-date" rel="template"/>\n    <link href="http://std.samr.gov.cn/gb/search/gbDetailed?id=71F772D8055ED3A7E05397BE0A0AB82A" rel="documentation"/>\n    <author>\n      <name>\u725B\u8015\u7530</name>\n      <email>buffalo_d@163.com</email>\n    </author>\n    <contributor>\n      <name>qnscholar</name>\n      <email>iseexuhs@icloud.com</email>\n    </contributor>\n    <contributor>\n      <name>Raymond</name>\n    </contributor>\n    <category citation-format="author-date"/>\n    <category field="generic-base"/>\n    <summary>\u4E3D\u6C34\u2014\u6912\u6C5F\u6C26\u6C14\u8BBA\u6587\u4E13\u7528\uFF1A\u4FDD\u7559 QN \u6837\u5F0F\u7684\u4E2D\u82F1\u6587\u53CC\u8BED\u8457\u8005\u683C\u5F0F\uFF1B\u540C\u4E00\u7B2C\u4E00\u4F5C\u8005\u540C\u5E74\u6587\u732E\u4EE5\u5E74\u4EFD\u540E\u7F00 a\u3001b \u6D88\u6B67\uFF0C\u4E0D\u6269\u5C55\u7B2C\u4E8C\u4F5C\u8005\u59D3\u540D\u3002</summary>\n    <updated>2026-07-27T01:05:26+08:00</updated>\n    <rights license="http://creativecommons.org/licenses/by-sa/3.0/">This work is licensed under a Creative Commons Attribution-ShareAlike 3.0 License</rights>\n  </info>\n  <locale xml:lang="zh">\n    <terms>\n      <term name="anonymous">\u4F5A\u540D</term>\n      <term name="edition">\u7248</term>\n      <term name="page" form="short">\n        <single>p.</single>\n        <multiple>pp.</multiple>\n      </term>\n    </terms>\n  </locale>\n  <locale>\n    <terms>\n      <term name="page-range-delimiter">-</term>\n    </terms>\n  </locale>\n  <macro name="accessed-date">\n    <date variable="accessed" delimiter="-" prefix="[" suffix="]">\n      <date-part name="year"/>\n      <date-part name="month" form="numeric-leading-zeros"/>\n      <date-part name="day" form="numeric-leading-zeros"/>\n    </date>\n  </macro>\n  <macro name="author">\n    <choose>\n      <if variable="author">\n        <names variable="author">\n          <name>\n            <name-part name="family" text-case="capitalize-first"/>\n            <name-part name="given"/>\n          </name>\n        </names>\n      </if>\n      <else>\n        <text term="anonymous"/>\n      </else>\n    </choose>\n  </macro>\n  <macro name="author-intext">\n    <choose>\n      <if variable="author">\n        <names variable="author">\n          <name form="short" delimiter=" " and="symbol" et-al-min="3">\n            <name-part name="family" text-case="capitalize-first"/>\n          </name>\n        </names>\n      </if>\n      <else>\n        <text term="anonymous"/>\n      </else>\n    </choose>\n  </macro>\n  <macro name="author-intext-long">\n    <choose>\n      <if variable="author">\n        <names variable="author">\n          <name delimiter="" and="text" et-al-min="3">\n            <name-part name="family" text-case="capitalize-first"/>\n          </name>\n        </names>\n      </if>\n      <else>\n        <text term="anonymous"/>\n      </else>\n    </choose>\n  </macro>\n  <macro name="container-author">\n    <names variable="container-author">\n      <name>\n        <name-part name="family" text-case="capitalize-first"/>\n        <name-part name="given"/>\n      </name>\n    </names>\n  </macro>\n  <macro name="edition">\n    <choose>\n      <if variable="edition">\n        <group delimiter=" ">\n          <text variable="edition"/>\n          <text term="edition"/>\n        </group>\n      </if>\n    </choose>\n  </macro>\n  <macro name="editor">\n    <names variable="editor translator">\n      <name>\n        <name-part name="family" text-case="capitalize-first"/>\n        <name-part name="given"/>\n      </name>\n      <label form="short" prefix=", "/>\n    </names>\n  </macro>\n  <macro name="issued-date">\n    <choose>\n      <if variable="issued">\n        <date variable="issued" delimiter="-">\n          <date-part name="year"/>\n          <date-part name="month" form="numeric-leading-zeros"/>\n          <date-part name="day" form="numeric-leading-zeros"/>\n        </date>\n      </if>\n      <else>\n        <text term="no date" prefix="[" suffix="]"/>\n      </else>\n    </choose>\n  </macro>\n  <macro name="issue-date-year">\n    <choose>\n      <if variable="issued">\n        <date variable="issued" date-parts="year" form="numeric"/>\n      </if>\n      <else>\n        <text term="no date" prefix="[" suffix="]"/>\n      </else>\n    </choose>\n  </macro>\n  <macro name="publishing">\n    <choose>\n      <if variable="publisher">\n        <group delimiter=": ">\n          <text variable="publisher-place"/>\n          <group delimiter=", ">\n            <text variable="publisher"/>\n          </group>\n        </group>\n        <text variable="page" prefix=": "/>\n      </if>\n    </choose>\n  </macro>\n  <macro name="serial-information">\n    <group delimiter=", ">\n      <text variable="volume" prefix=", "/>\n    </group>\n    <text variable="issue" prefix="(" suffix=")"/>\n    <text variable="page" prefix=": "/>\n  </macro>\n  <macro name="type-code">\n    <choose>\n      <if type="article-journal article-magazine" match="any">\n        <text value="J"/>\n      </if>\n      <else-if type="article-newspaper">\n        <text value="N"/>\n      </else-if>\n      <else-if type="bill legislation" match="any">\n        <text value="S"/>\n      </else-if>\n      <else-if type="book">\n        <text value="M"/>\n      </else-if>\n      <else-if type="chapter">\n        <text value="M"/>\n      </else-if>\n      <else-if type="dataset">\n        <text value="DS"/>\n      </else-if>\n      <else-if type="paper-conference">\n        <text value="C"/>\n      </else-if>\n      <else-if type="patent">\n        <text value="P"/>\n      </else-if>\n      <else-if type="post-weblog webpage" match="any">\n        <text value="EB"/>\n      </else-if>\n      <else-if type="report">\n        <text value="R"/>\n      </else-if>\n      <else-if type="thesis">\n        <text value="D"/>\n      </else-if>\n      <else>\n        <text value="Z"/>\n      </else>\n    </choose>\n  </macro>\n  <macro name="title">\n    <text variable="title"/>\n      <choose>\n         <if type="bill broadcast legal_case legislation patent report song" match="any">\n              <text variable="number" prefix=": "/>\n        </if>\n      </choose>\n    <group delimiter="/" prefix="[" suffix="]">\n      <text macro="type-code"/>\n      <choose>\n        <if variable="URL">\n          <text value="OL"/>\n        </if>\n      </choose>\n    </group>\n  </macro>\n  <macro name="bib-full" suffix=".">\n    <text macro="author" suffix=", "/>\n    <text macro="issue-date-year" suffix=". "/>\n    <text macro="title"/>\n    <choose>\n      <if type="book bill chapter legislation paper-conference report thesis" match="any">\n        <text macro="editor" prefix=". "/>\n        <choose>\n          <if variable="container-title">\n            <text value="//"/>\n            <text macro="container-author" suffix=". "/>\n            <text variable="container-title" suffix=". " text-case="title"/>\n          </if>\n          <else>\n            <text value=". "/>\n          </else>\n        </choose>\n        <text macro="edition" suffix=". "/>\n        <text macro="publishing"/>\n      </if>\n      <else-if type="article-journal article-magazine article-newspaper" match="any">\n        <group prefix=". ">\n          <choose>\n            <if variable="container-title">\n              <text variable="container-title" text-case="title"/>\n              <text macro="serial-information" prefix=""/>\n            </if>\n            <else>\n              <text macro="serial-information" suffix=". "/>\n              <text macro="publishing"/>\n            </else>\n          </choose>\n        </group>\n      </else-if>\n      <else-if type="patent">\n        <text macro="issued-date" prefix=". "/>\n      </else-if>\n      <else>\n        <text macro="publishing" prefix=". "/>\n        <text macro="issued-date" prefix="(" suffix=")"/>\n      </else>\n    </choose>\n    <text macro="accessed-date"/>\n</macro>\n  <citation et-al-min="2" et-al-use-first="1" disambiguate-add-year-suffix="true" collapse="year">\n    <sort>\n      <key macro="author-intext"/>\n      <key macro="issue-date-year" sort="ascending"/>\n    </sort>\n    \n    <layout prefix="\uFF08" suffix="\uFF09" delimiter="; ">\n      <group delimiter=", ">\n        <text macro="author-intext-long"/>\n        <text macro="issue-date-year"/>\n        <group>\n          <label variable="locator" form="short"/>\n          <text variable="locator"/>\n        </group>\n      </group>\n    </layout>\n  </citation>\n  <bibliography entry-spacing="0" et-al-min="4" et-al-use-first="3" line-spacing="1" hanging-indent="true">\n    <sort>\n      <key macro="author-intext"/>\n      <key macro="issue-date-year" sort="ascending"/>\n    </sort>\n    \n    <layout suffix=".">\n      <text macro="bib-full"/>\n    </layout>\n  </bibliography>\n</style>\n';

// src/preview-logic.ts
var PLACEHOLDER_PATTERN = /MEXWRREF(\d+)END/g;
var IMAGE_MIME = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
  ".avif": "image/avif"
};
function ptToPx(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n * (4 / 3) * 10) / 10 + "px" : "";
}
function isChineseEntry(text) {
  const value = String(text || "");
  const han = (value.match(/[一-鿿㐀-䶿]/g) || []).length;
  return value.length > 0 && han / value.length >= 0.08;
}
function parseBibLanguages(bibText) {
  const map = /* @__PURE__ */ new Map();
  const text = String(bibText || "");
  const headRe = /@([A-Za-z]+)\s*\{\s*([^,\s]+)\s*,/g;
  const heads = [];
  let m;
  while (m = headRe.exec(text)) {
    heads.push({ type: m[1].toLowerCase(), key: m[2], start: m.index });
  }
  for (let i = 0; i < heads.length; i++) {
    const entry = heads[i];
    if (["comment", "string", "preamble"].includes(entry.type)) continue;
    const body = text.slice(entry.start, i + 1 < heads.length ? heads[i + 1].start : text.length);
    const field = body.match(/(?:^|\r?\n\s*)(?:language|langid)\s*=\s*[{\s"]*([^\s}",]+)/i);
    if (field) map.set(entry.key.toLowerCase(), field[1]);
  }
  return map;
}
function entryLanguageType(langRaw, text) {
  const lang = String(langRaw || "").trim().toLowerCase();
  if (/^(?:(?:zh|zho|chi|cmn|yue|cn)(?:[-_]|$)|chinese$|中文$|汉语$|漢語$|普通话$|普通話$)/.test(lang)) return "zh";
  if (lang) return "west";
  return isChineseEntry(text) ? "zh" : "west";
}
function countLabelNumbers(text) {
  const maps = { fig: /* @__PURE__ */ new Map(), tbl: /* @__PURE__ */ new Map(), eq: /* @__PURE__ */ new Map() };
  const lines = text.split(/\r?\n/);
  let inFence = false;
  let fenceMark = "";
  let inFrontmatter = (lines[0] || "").trim() === "---";
  for (const raw of lines) {
    const line = raw.replace(/\r$/, "");
    if (inFrontmatter) {
      if (line.trim() === "---" || line.trim() === "...") inFrontmatter = false;
      continue;
    }
    const fence = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceMark = fence[1][0];
      } else if (fence[1][0] === fenceMark) {
        inFence = false;
        fenceMark = "";
      }
      continue;
    }
    if (inFence) continue;
    const match = /\{#(fig|tbl|eq):([A-Za-z0-9:_-]+)/.exec(line);
    if (match) {
      const map = maps[match[1]];
      if (!map || map.has(match[2])) continue;
      if (match[1] === "tbl" && !isTableCaptionLine(line)) continue;
      map.set(match[2], map.size + 1);
    }
  }
  return maps;
}
function isTableCaptionLine(line) {
  const trimmed = String(line || "").trim();
  if (!trimmed.startsWith(":")) return false;
  if (trimmed.startsWith(":::")) return false;
  return true;
}
function collectTableCaptions(source) {
  const out = [];
  const lines = String(source || "").split(/\r?\n/);
  let inFence = false;
  let fenceMark = "";
  let inFrontmatter = (lines[0] || "").trim() === "---";
  const re = /^[ \t]*:([^:\n][^\n]*?)\s*\{#tbl:([A-Za-z0-9:_-]+)\}\s*$/;
  for (const raw of lines) {
    const line = raw.replace(/\r$/, "");
    if (inFrontmatter) {
      if (line.trim() === "---" || line.trim() === "...") inFrontmatter = false;
      continue;
    }
    const fence = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceMark = fence[1][0];
      } else if (fence[1][0] === fenceMark) {
        inFence = false;
        fenceMark = "";
      }
      continue;
    }
    if (inFence) continue;
    const m = re.exec(line);
    if (m) out.push({ key: m[2], text: m[1].trim() });
  }
  return out;
}
function findOrphanTableLabels(source) {
  const captionKeys = new Set(collectTableCaptions(source).map((c) => c.key));
  const orphans = /* @__PURE__ */ new Set();
  const lines = String(source || "").split(/\r?\n/);
  let inFence = false;
  let fenceMark = "";
  let inFrontmatter = (lines[0] || "").trim() === "---";
  for (const raw of lines) {
    const line = raw.replace(/\r$/, "");
    if (inFrontmatter) {
      if (line.trim() === "---" || line.trim() === "...") inFrontmatter = false;
      continue;
    }
    const fence = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceMark = fence[1][0];
      } else if (fence[1][0] === fenceMark) {
        inFence = false;
        fenceMark = "";
      }
      continue;
    }
    if (inFence || isTableCaptionLine(line)) continue;
    const re = /\{#tbl:([A-Za-z0-9:_-]+)\}/g;
    let m;
    while (m = re.exec(line)) orphans.add(m[1]);
  }
  return [...orphans];
}
function replaceCrossReferences(text, targets) {
  text = text.replace(/\[(-?)@(fig|tbl|eq):([A-Za-z0-9:_-]+)((?:[ \t][^\]\r\n]*)?)\]/g, (_match, minus, kind, id) => {
    targets.push({ kind, id, refOnly: minus === "-" });
    return "MEXWRREF" + (targets.length - 1) + "END";
  });
  text = text.replace(/(?<![-\w[])@(fig|tbl|eq):([A-Za-z0-9:_-]+)/g, (_match, kind, id) => {
    targets.push({ kind, id, refOnly: false });
    return "MEXWRREF" + (targets.length - 1) + "END";
  });
  text = text.replace(/^[ \t]*\{#eq:([A-Za-z0-9:_-]+)\}[ \t]*$/gm, (_match, id) => {
    targets.push({ kind: "eq", id, refOnly: false });
    return "MEXWRREF" + (targets.length - 1) + "END";
  });
  return text;
}
function renderCrossReferences(html, targets, numbers, titles) {
  const replace = (part, attribute) => part.replace(PLACEHOLDER_PATTERN, (match, index) => {
    const target = targets[Number(index)];
    if (!target) return match;
    const { kind, id, refOnly } = target;
    const number = numbers[kind]?.get(id);
    if (number == null) return "";
    const text = refOnly ? String(number) : titles[kind] + " " + number;
    const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    if (attribute) return escaped.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    if (kind === "eq") return '<span class="mew-eq-anchor" data-eqid="' + id + '">' + escaped + "</span>";
    return '<a href="#' + kind + ":" + id + '" class="mew-xref" data-kind="' + kind + '" data-id="' + id + '">' + escaped + "</a>";
  });
  return html.replace(/<!--[\s\S]*?-->|<\/?[A-Za-z](?:[^"'<>]|"[^"]*"|'[^']*')*>|[^<]+|</g, (part) => {
    if (!part.includes("MEXWRREF")) return part;
    if (part.startsWith("<")) {
      return part.replace(
        /(\s(?:alt|title)=)("[^"]*"|'[^']*')/gi,
        (_match, name, value) => name + replace(value, true)
      );
    }
    return replace(part, false);
  });
}
function normalizeLocalPreviewImagePaths(source, vaultRoot, sourceDir) {
  let fence = "";
  let metadata = /^\uFEFF?---[ \t]*\r?\n/.test(source);
  let displayMath = false;
  return source.split(/(\r?\n)/).map((line, index) => {
    if (index % 2) return line;
    if (metadata) {
      if (index && /^(?:---|\.\.\.)[ \t]*$/.test(line)) metadata = false;
      return line;
    }
    const delimiter = /^ {0,3}(\x60{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (delimiter?.[1].startsWith(fence) && !delimiter[2].trim()) fence = "";
      return line;
    }
    if (line.trim() === "$$") {
      displayMath = !displayMath;
      return line;
    }
    if (displayMath) return line;
    if (delimiter) {
      fence = delimiter[1];
      return line;
    }
    return line.replace(
      /^( {0,3}!\[.*\]\()([^<>]*[()][^<>]*)(\)(?:[ \t]*\{[^{}]*\})?[ \t]*)$/,
      (match, start, destination, end) => resolveVaultPath(vaultRoot, destination, sourceDir) ? start + destination.replace(/\(/g, "%28").replace(/\)/g, "%29") + end : match
    );
  }).join("");
}
function resolveVaultPath(vaultRoot, rawPath, sourceDir) {
  let value = String(rawPath || "").trim();
  if (!value) return null;
  if (/^(https?:|data:|app:)/i.test(value)) return null;
  try {
    value = decodeURIComponent(value);
  } catch {
  }
  if (!value) return null;
  if (/^(https?:|data:|app:)/i.test(value)) return null;
  const candidates = path6.isAbsolute(value) ? [value] : [
    path6.join(vaultRoot, value),
    path6.join(sourceDir, value)
  ];
  for (const candidate of candidates) {
    try {
      const normalized = path6.normalize(candidate);
      if (fs6.existsSync(normalized) && fs6.statSync(normalized).isFile()) return normalized;
    } catch {
    }
  }
  return null;
}
function parsePreviewImageWidth(value) {
  const match = value.normalize("NFKC").trim().match(/^(\d+(?:[.,]\d+)?|[.,]\d+)\s*(%|x|×|倍)?$/i);
  if (!match) return;
  const amount = Number(match[1].replace(",", "."));
  const width = match[2] && match[2] !== "%" ? amount * 100 : amount;
  if (width > 0 && Number.isFinite(width)) return Number(width.toPrecision(12));
}
function applyPreviewImageWidths(doc, widths, naturalSizes) {
  const occurrences = /* @__PURE__ */ new Map();
  for (const image of Array.from(doc.querySelectorAll("img"))) {
    const figure = image.closest("figure");
    const paragraph = image.closest("p");
    const standalone = paragraph && !paragraph.textContent.trim() && paragraph.querySelectorAll("img").length === 1;
    if (!figure && !standalone && image.parentElement !== doc.body || image.closest("table")) continue;
    const src = image.getAttribute("src") || "";
    const fingerprint = (0, import_node_crypto3.createHash)("sha256").update(JSON.stringify([figure?.id || "", src])).digest("hex");
    const index = (occurrences.get(fingerprint) || 0) + 1;
    occurrences.set(fingerprint, index);
    const key = fingerprint + "-" + index;
    image.dataset.mewImageKey = key;
    image.tabIndex = 0;
    image.setAttribute("aria-haspopup", "menu");
    const width = widths?.get(key) ?? 100;
    image.toggleAttribute("data-mew-image-oversize", width > 100);
    image.style.width = width + "%";
    image.style.maxWidth = width > 100 ? "calc(100% + var(--mew-image-overflow))" : width + "%";
    image.style.height = "auto";
    const size = naturalSizes?.get(key);
    if (size) image.style.aspectRatio = "auto " + size[0] + " / " + size[1];
  }
}
function resolvePreviewImages(doc, sourcePath, vaultRoot, makeResourceUrl) {
  const sourceDir = path6.join(vaultRoot, path6.dirname(sourcePath));
  const urls = /* @__PURE__ */ new Map();
  for (const image of Array.from(doc.images || doc.querySelectorAll("img"))) {
    const resolved = resolveVaultPath(vaultRoot, image.getAttribute("src"), sourceDir);
    if (!resolved) continue;
    if (!urls.has(resolved)) urls.set(resolved, makeResourceUrl(resolved));
    const url = urls.get(resolved);
    if (url) image.setAttribute("src", url);
  }
}
function applyTableNoteStyle(html) {
  return html.replace(/<p>((?:<[^>]+>\s*)*注[：:])/g, (_m, head) => '<p class="mew-table-note">' + head);
}
function applyFigureCaptionNumbers(html, numbers, titles) {
  return html.replace(
    /<figure id="fig:([A-Za-z0-9:_-]+)">([\s\S]*?)<figcaption([^>]*)>/g,
    (match, id, middle, figAttr) => {
      const number = numbers.fig.get(id);
      if (number == null) return match;
      const separator = /[A-Za-z.]$/.test(titles.fig) ? " " : "";
      return '<figure id="fig:' + id + '">' + middle + "<figcaption" + figAttr + ">" + titles.fig + separator + number + " ";
    }
  );
}
function collectEnTableCaptions(html) {
  const captions = [];
  const cleaned = html.replace(
    /<div data-custom-style="Table Caption EN"[^>]*>\s*(?:<p>\s*)?([\s\S]*?)(?:\s*<\/p>)?\s*<\/div>/gi,
    (_match, inner) => {
      captions.push(String(inner).trim());
      return "";
    }
  );
  return { html: cleaned, captions };
}
function applyTableCaptions(html, numbers, titles, enTableCaptions, tableCaptions) {
  const tblEntries = [...numbers.tbl.entries()];
  const norm = (s) => String(s || "").replace(/<[^>]*>/g, "").replace(/\s+/g, "");
  const byText = (tableCaptions || []).map((c) => ({ key: c.key, norm: norm(c.text) }));
  const usedKeys = /* @__PURE__ */ new Set();
  let captionIndex = 0;
  const resolveEntry = (originalCaption) => {
    const text = norm(originalCaption);
    if (byText.length && text.length >= 2) {
      for (const candidate of byText) {
        if (usedKeys.has(candidate.key) || !candidate.norm) continue;
        if (candidate.norm === text || candidate.norm.startsWith(text) || text.startsWith(candidate.norm)) {
          usedKeys.add(candidate.key);
          const no = numbers.tbl.get(candidate.key);
          if (no == null) return null;
          return [candidate.key, no];
        }
      }
    }
    const entry = tblEntries[captionIndex];
    return entry ? entry : null;
  };
  return html.replace(/<caption>([\s\S]*?)<\/caption>/g, (_m, originalCaption) => {
    const entry = resolveEntry(originalCaption);
    captionIndex++;
    if (!entry) return _m;
    const orderNo = entry[1];
    const original = String(originalCaption).trim();
    const prefix = /表\s*\d+/.test(original) ? "" : titles.tbl + " " + orderNo + " ";
    const en2 = enTableCaptions[captionIndex - 1];
    const enFixed = en2 ? en2.replace(/Table \d+/g, "Table " + orderNo) : "";
    const enHtml = enFixed ? "<br>" + enFixed : "";
    return '<caption id="tbl:' + entry[0] + '">' + prefix + original + enHtml + "</caption>";
  });
}
function stripCellAlignment(html) {
  return html.replace(/(<(?:td|th)[^>]*?)\s*style="text-align:[^"]*"/gi, "$1");
}
function applyEqRowLayout(html) {
  return html.replace(
    /<p>\s*(<math[\s\S]*?<\/math>)\s*<span class="mew-eq-anchor" data-eqid="([A-Za-z0-9:_-]+)">([^<]*)<\/span>\s*<\/p>/g,
    (_m, mathPart, eqId, no) => '<div class="mew-eq-row" id="eq:' + eqId + '"><span class="mew-eq-body">' + mathPart + '</span><span class="mew-eq-no">' + no + "</span></div>"
  );
}
function fixResidualCrossrefsDoc(doc, labelNumbers, labelTitles) {
  const maps = labelNumbers;
  const titles = labelTitles || { fig: "\u56FE", tbl: "\u8868", eq: "\u5F0F" };
  if (!maps) return;
  const labels = { fig: titles.fig, tbl: titles.tbl, eq: titles.eq };
  const walker = doc.createTreeWalker(doc.body, 4);
  const nodes = [];
  let node;
  while (node = walker.nextNode()) {
    if (/@(fig|tbl|eq):[A-Za-z0-9:_-]+/.test(node.textContent || "")) nodes.push(node);
  }
  for (node of nodes) {
    node.nodeValue = (node.nodeValue || "").replace(
      /(?:\[?-\[?)?@(fig|tbl|eq):([A-Za-z0-9:_-]+)\]?/g,
      (match, kind, id) => {
        const map = maps[kind];
        const number = map ? map.get(id) : null;
        if (number == null) return match;
        const label = labels[kind] || "";
        return /^\[-\[?@/.test(match) ? String(number) : label + " " + number;
      }
    );
  }
}
function editCitationText(element, findEdits) {
  const walker = element.ownerDocument.createTreeWalker(element, 4);
  const runs = [];
  let text = "";
  let node;
  while (node = walker.nextNode()) {
    if (!node.nodeValue) continue;
    runs.push({ node, start: text.length, end: text.length + node.nodeValue.length });
    text += node.nodeValue;
  }
  for (const { index, length, replacement } of findEdits(text).reverse()) {
    const end = index + length;
    for (const run2 of runs) {
      if (run2.end <= index) continue;
      if (run2.start >= end) break;
      const left = Math.max(0, index - run2.start);
      const right = Math.min(run2.end, end) - run2.start;
      run2.node.nodeValue = run2.node.nodeValue.slice(0, left) + (run2.start <= index ? replacement : "") + run2.node.nodeValue.slice(right);
    }
  }
}
var CHINESE_OMISSION = /(?<![^\s,，、(（\p{L}])等(?=\s*(?:[,，.．。;；()（）]|[12]\d{3}\b|$))[.．。]?/gu;
var WESTERN_OMISSION = /\bet\s+al\./gi;
function fixCitationLanguageDoc(doc, langMap) {
  const english = /^en(?:[-_]|$)/i.test(doc.documentElement?.getAttribute("lang") || "");
  const entryLanguage = (key, text) => {
    try {
      key = decodeURIComponent(key);
    } catch {
    }
    return entryLanguageType(
      langMap?.get(key.toLowerCase()),
      text.replace(CHINESE_OMISSION, "").replace(WESTERN_OMISSION, "")
    );
  };
  const omissionEdits = (text, type, offset = 0) => Array.from(
    text.matchAll(type === "zh" ? WESTERN_OMISSION : CHINESE_OMISSION),
    (match) => ({
      index: offset + match.index,
      length: match[0].length,
      replacement: type === "zh" ? "\u7B49" : /\p{L}/u.test(text[match.index - 1] || "") ? " et al." : "et al."
    })
  );
  for (const element of doc.querySelectorAll("#refs .csl-entry")) {
    const key = (element.closest('[id^="ref-"]')?.id || "").slice(4);
    editCitationText(element, (text) => {
      const year = /(?:^|[\s,，.(（])(?:[12]\d{3}[a-z]?|n\.\s*d\.)(?=[\s.,，)）]|$)/i.exec(text);
      const authors = year && year.index > 0 ? text.slice(0, year.index) : text;
      return omissionEdits(authors, english ? "west" : entryLanguage(key, text));
    });
  }
  for (const citation of doc.querySelectorAll(".citation")) {
    if (english) {
      editCitationText(citation, (text) => omissionEdits(text, "west"));
      editCitationText(citation, (text) => Array.from(text.matchAll(/[（(]\s*|\s*[）)]/gu), (match) => {
        const opens = /^[（(]/u.test(match[0]);
        const afterAuthor = opens && /\bet al\.$/i.test(text.slice(0, match.index));
        return { index: match.index, length: match[0].length, replacement: opens ? afterAuthor ? " (" : "(" : ")" };
      }).filter((edit) => text.slice(edit.index, edit.index + edit.length) !== edit.replacement));
      continue;
    }
    const anchors = Array.from(citation.querySelectorAll('a[href^="#ref-"]'));
    for (const anchor of anchors) {
      const key = anchor.getAttribute("href").slice(5);
      editCitationText(anchor, (text) => omissionEdits(text, entryLanguage(key, text)));
    }
    if (anchors.length) continue;
    const keys = (citation.getAttribute("data-cites") || "").trim().split(/\s+/);
    editCitationText(citation, (text) => {
      const segments = Array.from(text.matchAll(/[^;；]+/gu));
      return segments.flatMap((segment, index) => omissionEdits(
        segment[0],
        entryLanguage(keys.length === segments.length ? keys[index] : "", segment[0]),
        segment.index
      ));
    });
  }
}
function smartTableColumnsDoc(doc) {
  for (const table of Array.from(doc.querySelectorAll("table"))) {
    if (table.getAttribute("data-col-sized") === "1") continue;
    table.setAttribute("data-col-sized", "1");
    if (table.querySelector(":scope > colgroup")) continue;
    const rows = Array.from(table.querySelectorAll(":scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr, :scope > tr"));
    if (!rows.length) continue;
    const colCount = Math.max(...rows.map((row) => Array.from(row.children).reduce((sum, cell) => sum + (Number(cell.getAttribute("colspan")) || 1), 0)));
    if (!colCount) continue;
    const rowLengths = rows.map(
      (row) => Array.from(row.querySelectorAll(":scope > td, :scope > th")).map(
        (cell) => String(cell.textContent || "").trim().length || 1
      )
    );
    const weights = computeColumnWeights(rowLengths, colCount);
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    if (!totalWeight) continue;
    const colgroup = doc.createElement("colgroup");
    for (let c = 0; c < colCount; c++) {
      const col = doc.createElement("col");
      col.style.width = (weights[c] / totalWeight * 100).toFixed(2) + "%";
      colgroup.appendChild(col);
    }
    const caption = table.querySelector(":scope > caption");
    table.insertBefore(colgroup, caption ? caption.nextElementSibling : table.firstElementChild);
  }
}
function computeColumnWeights(rowLengths, colCount) {
  const weights = new Array(colCount).fill(4);
  for (const lengths of rowLengths) {
    for (let c = 0; c < Math.min(lengths.length, colCount); c++) {
      weights[c] = Math.max(weights[c], Math.min(lengths[c] || 1, 60));
    }
  }
  return weights;
}
function mapScrollRatio(sourceTop, sourceMax, targetMax) {
  const sMax = Number(sourceMax);
  const tMax = Number(targetMax);
  const sTop = Number(sourceTop);
  if (!(sMax > 0) || !(tMax > 0)) return 0;
  if (!(sTop > 0)) return 0;
  const ratio = Math.min(1, Math.max(0, sTop / sMax));
  return Math.round(ratio * tMax);
}
function quoteCssFont(font) {
  return "'" + font.replace(/['\\<\n\r\f]/g, (char) => `\\${char.charCodeAt(0).toString(16)} `) + "'";
}
function buildPreviewCss(config = {}) {
  const f = {
    western_font: DEFAULT_WESTERN_FONT,
    body_size_pt: 12,
    body_line_spacing: 1.5,
    body_first_line_chars: 2,
    title_size_pt: 16,
    title_line_spacing: 1.5,
    heading1_size_pt: 16,
    heading2_size_pt: 14,
    heading3_size_pt: 12,
    heading4_size_pt: 12,
    heading_line_spacing: 1.5,
    table_size_pt: 7.5,
    table_line_spacing: 1,
    caption_size_pt: 10.5,
    caption_line_spacing: 1,
    formula_size_pt: 12,
    note_size_pt: 7.5,
    note_line_spacing: 1.2,
    ...config
  };
  const indent = Number(f.body_first_line_chars);
  const margins = pageMarginsCm(config);
  const padding = PAGE_MARGIN_SIDES.map((side) => margins[side] + "cm").join(" ");
  const imageOverflow = 2 * Math.min(margins.left, margins.right);
  const indentChars = Number.isFinite(indent) && indent >= 0 ? indent : 2;
  const textIndent = (f.doc_language === "en" ? indentChars / 2 : indentChars) + "em";
  const westernFont = quoteCssFont(f.western_font || DEFAULT_WESTERN_FONT);
  const eastAsiaFont = quoteCssFont(effectiveEastAsiaFont(f, f.doc_language === "en"));
  const textFonts = westernFont + "," + eastAsiaFont + ",serif";
  const lineFactor = 1.3;
  const L = (value, dflt) => {
    const multiple = Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : dflt;
    return Math.round(multiple * lineFactor * 100) / 100;
  };
  return [
    "body{margin:0;padding:34px 0 40px;background:#e3e3e3;color:#1a1a1a;",
    "font-family:" + textFonts + ";",
    "font-size:" + ptToPx(f.body_size_pt) + ";line-height:" + L(f.body_line_spacing, 1.5) + ";}",
    // 横幅不悬浮：随内容滚动。此前 position:fixed 让横幅永远钉在面板
    // 顶部，文档滚到中部时横幅仍在"顶部"，用户会误以为标题/摘要丢失。
    ".mew-preview-banner{position:static;background:#fff8e1;border-bottom:1px solid #dcc36a;color:#6b5b1e;",
    "font-family:system-ui,sans-serif;font-size:12px;line-height:1.4;padding:5px 14px;text-indent:0;text-align:left;}",
    ".mew-page{width:794px;min-height:1123px;padding:" + padding + ";background:#ffffff;margin:12px auto;box-shadow:0 1px 5px rgba(0,0,0,.28);box-sizing:border-box;position:relative;}",
    ".mew-page-content{min-height:calc(1123px - " + margins.top + "cm - " + margins.bottom + "cm);}",
    ".mew-page-content{--mew-image-overflow:calc(" + imageOverflow + "cm - 2px);}",
    ".mew-page[data-mew-landscape]{width:1123px;min-height:794px;}",
    ".mew-page[data-mew-landscape]>.mew-page-content{min-height:calc(794px - " + margins.top + "cm - " + margins.bottom + "cm);}",
    ".mew-page-no{position:absolute;bottom:" + margins.bottom / 2.5 + "cm;left:0;right:0;text-align:center;color:#4a4a4a;",
    "font-size:" + ptToPx(9) + ";font-family:" + textFonts + ";text-indent:0;}",
    "div[data-custom-style] p{text-indent:0;text-align:center;margin:0;}",
    // Word 正文段落段前/段后均为 0（styles 实测 line=360 before=0 after=0），段间距保持一致
    ".mew-page p{margin:0;text-align:justify;text-indent:" + textIndent + ";}",
    // 跨页段落的续段（下一页开头那半段）不带首行缩进，与 Word 一致
    ".mew-page p.mew-p-cont{text-indent:0;}",
    ".mew-page p.mew-p-break{text-align-last:justify;}",
    ".mew-page h1.title{text-align:center;font-size:" + ptToPx(f.title_size_pt) + ";line-height:" + L(f.title_line_spacing, 1.5) + ";}",
    "div[data-custom-style]{text-indent:0;text-align:center;font-size:" + ptToPx(f.caption_size_pt) + ";line-height:" + L(f.caption_line_spacing, 1) + ";margin:0;}",
    ".mew-page figure{margin:0;text-align:center;}",
    ".mew-page figure img,.mew-page p>img:only-child,.mew-page-content>img,.mew-page img[data-mew-image-key]{max-width:100%;height:auto;}",
    ".mew-page figcaption{text-indent:0;text-align:center;font-size:" + ptToPx(f.caption_size_pt) + ";line-height:" + L(f.caption_line_spacing, 1) + ";}",
    ".mew-page img[data-mew-image-key]{cursor:context-menu;}",
    ".mew-page img[data-mew-image-oversize]{display:block;position:relative;left:50%;transform:translateX(-50%);}",
    ".mew-page img[data-mew-image-key]:focus-visible{outline:2px solid #315ee8;outline-offset:2px;}",
    ".mew-page p:has(>img,>a>img[data-mew-image-key]){text-indent:0;text-align:center;}",
    ".mew-page h1,.mew-page h2,.mew-page h3,.mew-page h4{text-indent:0;font-weight:bold;line-height:" + L(f.heading_line_spacing, 1.5) + ";margin:0;}",
    ".mew-page h1{font-size:" + ptToPx(f.heading1_size_pt) + ";text-align:left;}",
    ".mew-page h2{font-size:" + ptToPx(f.heading2_size_pt) + ";}",
    ".mew-page h3{font-size:" + ptToPx(f.heading3_size_pt) + ";}",
    ".mew-page h4{font-size:" + ptToPx(f.heading4_size_pt) + ";}",
    ".mew-page table{width:100%;max-width:100%;table-layout:auto;border-collapse:collapse;margin:0 auto;font-size:" + ptToPx(f.table_size_pt) + ";line-height:" + L(f.table_line_spacing, 1) + ";border-top:2px solid #000;border-bottom:2px solid #000;}",
    ".mew-page th,.mew-page td{border:none;padding:3px 6px;vertical-align:middle !important;text-align:center !important;text-indent:0;min-width:3.5em;word-break:break-word;}",
    ".mew-page thead th{border-bottom:1px solid #000;font-weight:normal;}",
    "@media screen{.mew-table-selected th,.mew-table-selected td{box-shadow:inset -1px -1px #b3bdcc;}.mew-table-guides{position:absolute;z-index:2;pointer-events:none;}.mew-table-grip{position:absolute;top:0;height:100%;width:20px;transform:translateX(-50%);pointer-events:auto;cursor:col-resize;touch-action:none;}.mew-table-grip::before{content:'';position:absolute;top:0;bottom:0;left:calc(50% - .5px);border-left:1px dashed #7d95b7;}.mew-table-grip::after{content:'';position:absolute;top:4px;left:calc(50% - 4px);width:8px;height:12px;border:1px solid #7d95b7;border-radius:3px;background:white;}.mew-table-grip:is(:hover,:focus-visible,.mew-table-dragging){background:#376bc233;outline:0;}.mew-table-grip:is(:hover,:focus-visible,.mew-table-dragging)::before{border-left:2px solid #376bc2;}}",
    ".mew-page caption{text-indent:0;text-align:center;font-size:" + ptToPx(f.caption_size_pt) + ";line-height:" + L(f.caption_line_spacing, 1) + ";margin-bottom:0;}",
    ".mew-page math{font-size:inherit;font-family:'Cambria Math','STIX Two Math','Times New Roman'," + eastAsiaFont + ",serif;}",
    '.mew-page math[display="block"]{font-size:' + ptToPx(f.formula_size_pt) + ";}",
    ".mew-eq-row{display:flex;align-items:center;margin:0;}",
    ".mew-eq-body{flex:1 1 auto;text-align:center;text-indent:0;}",
    ".mew-eq-no{flex-shrink:0;margin-left:1em;text-indent:0;}",
    ".mew-page mark{padding:0 1px;}",
    // Word 导出后的 Zotero 正文引文为纯蓝、无下划线；文献表保持黑色。
    // 引用条目是真实锚点（<a>），必须显式压掉浏览器默认的下划线与配色。
    ".mew-page span.citation{color:#0000ff;}",
    f.doc_language === "en" ? ".mew-page .citation,.mew-page .citation a{font-family:" + westernFont + ",serif;}" : "",
    ".mew-page span.citation a,.mew-page a.mew-cite-item{color:#0000ff;text-decoration:none;}",
    ".mew-page span.citation a:hover,.mew-page a.mew-cite-item:hover{color:#0000ff;text-decoration:none;}",
    ".mew-page p.mew-table-note{font-size:" + ptToPx(f.note_size_pt) + ";line-height:" + L(f.note_line_spacing, 1.2) + ";color:#2a2a2a;}",
    ".mew-page .mew-xref{cursor:pointer;}",
    ".mew-page .mew-xref{text-decoration:none;}",
    ".mew-page .mew-xref:hover{text-decoration:underline;text-decoration-color:#888;}",
    ".mew-flash{background:#fff3a3;outline:2px solid #f59e0b;outline-offset:2px;transition:background .8s ease,outline-color .8s ease;}",
    "div#refs{text-indent:0;}",
    ".mew-page .mew-bibliography-entry{--mew-hanging-indent:2em;padding-left:var(--mew-hanging-indent);text-indent:calc(0px - var(--mew-hanging-indent));margin:0 0 .3em;text-align:justify;overflow-wrap:anywhere;}",
    ".mew-page .mew-bibliography-latin{--mew-hanging-indent:1em;}",
    // 打印 / 导出 PDF：隐藏界面元素、每张 A4 纸独占一页。打印页高必须用
    // 297mm 与 @page 精确相等——用 1123px 会让每页多出约 0.5px，逐页累积
    // 后 PDF 分割线漂移、出现窄条空白页。末页取消 break-after，避免多出
    // 一张空白尾页。
    "@media print{body{background:#ffffff;padding:0;}.mew-preview-banner{display:none !important;}",
    ".mew-page{width:210mm;min-height:0;height:297mm;margin:0;box-shadow:none;page-break-after:always;break-after:page;overflow:hidden;}",
    "body>.mew-page[data-mew-landscape]{page:mew-landscape;width:297mm;min-height:0;height:210mm;}",
    ".mew-page:last-of-type{page-break-after:auto;break-after:auto;}}",
    "@page{size:A4;margin:0;}@page mew-landscape{size:A4 landscape;margin:0;}"
  ].join("");
}
function buildPreviewDocument(bodyHtml, css, banner, sourcePath, documentLanguage) {
  const safePath = String(sourcePath || "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const lang = documentLanguage === "en" ? "en-US" : "zh-CN";
  return '<!DOCTYPE html><html lang="' + lang + '"><head><meta charset="utf-8"><title>' + safePath + "</title><style>" + css + '</style></head><body><div class="mew-preview-banner">' + banner + "</div>" + bodyHtml + "</body></html>";
}
function resolveBibliographyConfig(frontmatter, vaultRoot) {
  let bibliography = typeof frontmatter.bibliography === "string" ? frontmatter.bibliography.trim() : "";
  let csl = typeof frontmatter.csl === "string" ? frontmatter.csl.trim() : "";
  if (!bibliography || !csl) {
    try {
      const refListSettingsPath = path6.join(
        vaultRoot,
        ".obsidian",
        "plugins",
        "obsidian-pandoc-reference-list",
        "data.json"
      );
      if (fs6.existsSync(refListSettingsPath)) {
        const refSettings = JSON.parse(fs6.readFileSync(refListSettingsPath, "utf8"));
        if (!bibliography && typeof refSettings.pathToBibliography === "string" && refSettings.pathToBibliography.trim()) {
          bibliography = refSettings.pathToBibliography.trim();
        }
        if (!csl && typeof refSettings.cslStylePath === "string" && refSettings.cslStylePath.trim()) {
          csl = refSettings.cslStylePath.trim();
        }
      }
    } catch {
    }
  }
  const absolute = (raw) => {
    if (!raw) return "";
    const abs = path6.isAbsolute(raw) ? raw : path6.join(vaultRoot, raw);
    return fs6.existsSync(abs) ? abs : "";
  };
  return { bibliography: absolute(bibliography), csl: absolute(csl) };
}
function resolveStylePath(rawPath, vaultRoot, homedir4) {
  const value = String(rawPath || "").trim();
  if (!value) return "";
  const base = value.replace(/[\\/]+$/, "").split(/[\\/]/).pop();
  const home = homedir4 || (typeof os3.homedir === "function" ? os3.homedir() : "");
  const candidates = [];
  if (path6.isAbsolute(value)) candidates.push(value);
  else candidates.push(path6.join(String(vaultRoot || ""), value));
  if (home) candidates.push(path6.join(home, "Zotero", "styles", base));
  for (const candidate of candidates) {
    try {
      if (candidate && fs6.existsSync(candidate)) return candidate;
    } catch {
    }
  }
  return "";
}
function pandocStyleFallback(stylePath) {
  const value = String(stylePath || "").trim();
  if (!value || /-pandoc\.csl$/i.test(value)) return "";
  const dir = path6.dirname(value);
  const base = path6.basename(value, path6.extname(value));
  const candidate = path6.join(dir, base + "-pandoc.csl");
  try {
    return fs6.existsSync(candidate) ? candidate : "";
  } catch {
    return "";
  }
}
function ensureBundledPandocStyle(workDir) {
  try {
    fs6.mkdirSync(workDir, { recursive: true });
    const file = path6.join(workDir, "JM-Chinese-GB7714-2015-author-date-QN-both-pandoc.csl");
    fs6.writeFileSync(file, BUNDLED_GBT_PANDOC_CSL, "utf8");
    return file;
  } catch {
    return "";
  }
}
function buildDocTitleHtml(frontmatter, bodyHtml) {
  const title = String((frontmatter || {}).title || "").trim();
  if (/<h1(?=[\s>])/i.test(bodyHtml)) {
    const doc = new DOMParser().parseFromString("<html><body>" + bodyHtml + "</body></html>", "text/html");
    const heading = Array.from(doc.body.children).find((element) => element.tagName === "H1");
    if (heading) {
      const text = heading.textContent.replace(/\s+/g, " ").trim();
      if (text && (!isArticleSectionHeading(text) || text === title)) {
        heading.classList.add("title");
        return doc.body.innerHTML;
      }
    }
  }
  if (!title) return bodyHtml;
  const escaped = title.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return '<h1 class="title">' + escaped + "</h1>\n" + String(bodyHtml || "");
}
function isArticleSectionHeading(title) {
  return /^(?:第\s*[零〇一二三四五六七八九十百千\d]+\s*[章节篇部]|chapter\s*\d+|chapter\s+[ivxlcdm]+\b)/i.test(title) || /^\d{1,3}(?:\.\d+)*(?:\s+|[.．、)）]\s*)(?=\p{L})/u.test(title) || isChineseAbstractHeading(title) || /^(?:英文\s*摘\s*要|(?:english\s+)?abstract)\s*[:：]?$/i.test(title.trim()) || /^(?:引言|introduction|绪论|背景|background|方法|methods|结果|results|讨论|discussion|结论|conclusions?|目录|contents|致谢|acknowledg(?:e)?ments|参考文献|references?|bibliography)$/i.test(title);
}
function isChineseAbstractHeading(title) {
  return /^(?:中文\s*)?摘\s*要\s*[:：]?$/.test(title.trim());
}
function detectDocumentLanguage(source, frontmatter) {
  const fm = frontmatter || {};
  if (typeof fm.lang === "string" && fm.lang.trim()) {
    return fm.lang.trim().toLowerCase().startsWith("en") ? "en" : "zh";
  }
  const classes = Array.isArray(fm.cssclasses) ? fm.cssclasses : typeof fm.cssclasses === "string" ? [fm.cssclasses] : [];
  if (classes.some((c) => String(c).trim() === "en-doc")) return "en";
  const body = String(source || "").replace(/^---\r?\n[\s\S]*?\r?\n---/, "").replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, "").replace(/!\[[^\r\n]*|\[@[^\]]*\]|https?:\/\/\S+|<[^>]*>/g, "").slice(0, 3e4);
  const han = (body.match(/[\p{Script=Han}]/gu) || []).length;
  const latin = (body.match(/[A-Za-z]/g) || []).length;
  return latin >= 40 && han / (han + latin) < 0.15 ? "en" : "zh";
}
function isSplittableParagraph(el) {
  if (!el) return false;
  const tag = String(el.tagName || "").toLowerCase();
  if (tag !== "p") return false;
  if (typeof el.querySelector === "function" && el.querySelector('img, figure, table, math[display="block"]')) return false;
  if (el.classList.contains("mew-eq-row")) return false;
  return true;
}
function bibliographyPageBlocks(node) {
  const entries = Array.from(node.children);
  if (!entries.length || entries.some((entry) => !entry.matches(".csl-entry"))) return [node];
  if (Array.from(node.childNodes).some((child) => child.nodeType === 3 && child.textContent.trim())) return [node];
  return entries.map((entry, index) => {
    const block = node.cloneNode(false);
    block.classList.add("mew-reference-section");
    if (index > 0) {
      block.removeAttribute("id");
      block.removeAttribute("role");
    }
    block.appendChild(entry.cloneNode(true));
    return block;
  });
}
function splitPreviewParagraph(node, pageBottom) {
  if (!isSplittableParagraph(node)) return null;
  const doc = node.ownerDocument;
  const lineHeight = parseFloat(doc.defaultView.getComputedStyle(node).lineHeight) || 24;
  const minHeadHeight = 2 * lineHeight - 1;
  const minTailHeight = lineHeight - 1;
  const bounds = node.getBoundingClientRect();
  if (pageBottom - bounds.top < minHeadHeight || bounds.height < minHeadHeight + minTailHeight) return null;
  const points = [];
  const segmenter = new Intl.Segmenter(void 0, { granularity: "word" });
  const collect = (parent2) => {
    Array.from(parent2.childNodes).forEach((child, index) => {
      if (child.nodeType === 3) {
        for (const { index: offset } of segmenter.segment(child.data)) {
          points.push([child, offset]);
        }
        points.push([child, child.length]);
      } else if (child.nodeType === 1) {
        if (child.matches("a, .citation, math, sup, sub, code, br, [id]")) {
          points.push([parent2, index], [parent2, index + 1]);
        } else {
          collect(child);
        }
      }
    });
  };
  collect(node);
  const range = doc.createRange();
  let best = null;
  let low = 0;
  let high = points.length - 1;
  const parent = node.parentNode;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const [container, offset] = points[middle];
    range.selectNodeContents(node);
    range.setEnd(container, offset);
    const head = node.cloneNode(false);
    head.classList.add("mew-p-break");
    head.appendChild(range.cloneContents());
    range.selectNodeContents(node);
    range.setStart(container, offset);
    const tail = node.cloneNode(false);
    tail.classList.add("mew-p-cont");
    tail.removeAttribute("id");
    tail.appendChild(range.cloneContents());
    parent.replaceChild(head, node);
    let headFits;
    let headHeight;
    let tailHeight;
    try {
      const box = head.getBoundingClientRect();
      headFits = box.bottom <= pageBottom;
      headHeight = box.height;
      if (headFits) {
        parent.replaceChild(tail, head);
        tailHeight = tail.getBoundingClientRect().height;
      }
    } finally {
      parent.replaceChild(node, tail.parentNode === parent ? tail : head);
    }
    if (!headFits || tailHeight < minTailHeight || !tail.textContent.trim()) {
      high = middle - 1;
    } else {
      if (headHeight >= minHeadHeight) best = { head, tail };
      low = middle + 1;
    }
  }
  if (!best || best.head.textContent + best.tail.textContent !== node.textContent) return null;
  return best;
}
function extractCitedKeys(source) {
  const keys = /* @__PURE__ */ new Set();
  const re = /(^|[^\w@.-])@((?:fig|tbl|eq):)?([A-Za-z0-9][A-Za-z0-9_:.#$%&+?<>/-]*)/g;
  let m;
  while (m = re.exec(String(source || ""))) {
    if (m[2]) continue;
    if (m[3]) keys.add(m[3]);
  }
  return [...keys];
}
function extractBibEntries(bibText, citedKeys) {
  const text = String(bibText || "");
  const wanted = (Array.isArray(citedKeys) ? citedKeys : []).map((k) => String(k));
  const wantedLower = new Set(wanted.map((k) => k.toLowerCase()));
  const headRe = /@([A-Za-z]+)\s*\{\s*([^,\s{}]*)/g;
  const heads = [];
  let m;
  while (m = headRe.exec(text)) {
    heads.push({ type: m[1].toLowerCase(), key: (m[2] || "").trim(), start: m.index });
  }
  const parts = [];
  const foundLower = /* @__PURE__ */ new Set();
  const found = [];
  for (let i = 0; i < heads.length; i++) {
    const head = heads[i];
    if (["comment", "string", "preamble"].includes(head.type)) continue;
    if (!wantedLower.has(head.key.toLowerCase())) continue;
    const end = i + 1 < heads.length ? heads[i + 1].start : text.length;
    parts.push(text.slice(head.start, end).trim());
    foundLower.add(head.key.toLowerCase());
    found.push(head.key);
  }
  const missing = wanted.filter((k) => !foundLower.has(k.toLowerCase()));
  return { text: parts.join("\n\n"), found, missing };
}

// src/preview.ts
var PREVIEW_VIEW_TYPE = "md-export-word-export-preview";
var REFRESH_DEBOUNCE_MS = 1500;
var IMAGE_WIDTH_PRESETS = [50, 55, 65, 70, 75, 80, 85, 90, 95];
var SYNC_LOCK_MS = 160;
function decodeURIComponentSafe(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
var ExportPreviewView = class extends import_obsidian2.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.html = "";
    this.sourceName = "";
    this.sourceFile = null;
    this.previewConfig = null;
    this.refreshTimer = null;
    this.renderController = null;
    this.previewReady = Promise.resolve();
    this.imageWidthsBySource = /* @__PURE__ */ new Map();
    this.imageWidthHistory = /* @__PURE__ */ new Map();
    this.tableWidthsBySource = /* @__PURE__ */ new Map();
    this.landscapePagesBySource = /* @__PURE__ */ new Map();
    this.tableEditor = new PreviewTableEditor();
    this.labelNumbers = null;
    this.labelTitles = null;
    this.syncLock = 0;
    this.mdSyncFrame = 0;
    this.langMap = /* @__PURE__ */ new Map();
  }
  getViewType() {
    return PREVIEW_VIEW_TYPE;
  }
  getDisplayText() {
    const t = this.plugin.t.bind(this.plugin);
    const title = t("preview.view.title");
    return this.sourceName ? title + " \xB7 " + this.sourceName : title;
  }
  onOpen() {
    const t = this.plugin.t.bind(this.plugin);
    this.contentEl.empty();
    this.contentEl.classList.add("mew-export-preview-content");
    const toolbar = this.contentEl.createDiv({ cls: "mew-preview-toolbar" });
    const refreshButton = toolbar.createEl("button", {
      cls: "clickable-icon mew-preview-refresh",
      attr: { "aria-label": t("preview.refresh") }
    });
    (0, import_obsidian2.setIcon)(refreshButton, "refresh-cw");
    refreshButton.addEventListener("click", () => this.refresh());
    this.registerDomEvent(refreshButton, "contextmenu", (event) => this.showContextMenu(event));
    const formatButton = toolbar.createEl("button", {
      cls: "clickable-icon mew-preview-format",
      attr: { "aria-label": t("preview.modifyFormat") }
    });
    (0, import_obsidian2.setIcon)(formatButton, "sliders-horizontal");
    this.registerDomEvent(formatButton, "click", () => {
      if (this.sourceFile) void this.plugin.openPreviewFormat(this.sourceFile, {
        initialConfig: this.previewConfig,
        initialPreset: this.previewPreset,
        initialPdfName: this.previewPdfName,
        initialCitationStyleId: this.previewCitationStyle?.id || ""
      });
    });
    this.bibliographyButton = toolbar.createEl("button", {
      cls: "mew-preview-save mew-preview-bibliography",
      text: t("preview.bibliography"),
      attr: { "aria-label": t("format.includeBibliography.name") }
    });
    (0, import_obsidian2.setIcon)(this.bibliographyButton.createSpan(), "book-open");
    this.updateBibliographyButton();
    this.registerDomEvent(this.bibliographyButton, "click", () => {
      if (!this.sourceFile) return;
      this.previewConfig = {
        ...this.previewConfig,
        include_bibliography: this.previewConfig?.include_bibliography === false
      };
      this.updateBibliographyButton();
      this.applyHtml({ scrollTop: this.frame?.contentDocument?.scrollingElement?.scrollTop || 0 });
    });
    for (const [format, label, icon] of [["pdf", "PDF", "file-down"], ["word", "Word", "file-text"]]) {
      const button = toolbar.createEl("button", {
        cls: "mew-preview-save",
        text: label,
        attr: { "aria-label": t("preview." + format) }
      });
      (0, import_obsidian2.setIcon)(button.createSpan(), icon);
      this.registerDomEvent(button, "click", () => format === "pdf" ? this.exportPdf() : this.savePreview("word"));
      this.registerDomEvent(button, "contextmenu", (event) => this.showContextMenu(event));
    }
    this.frame = this.contentEl.createEl("iframe", {
      cls: "mew-export-preview-frame",
      attr: { sandbox: "allow-scripts allow-same-origin allow-modals" }
    });
    const frame = this.frame;
    this.registerDomEvent(this.contentEl, "keydown", (event) => this.handleImageUndo(event));
    this.registerDomEvent(frame, "load", () => {
      if (this.frame === frame && frame.contentDocument?.body !== this.renderedBody) this.applyHtml();
    });
    this.layoutObserver = new ResizeObserver(async () => {
      const ready = this.previewReady;
      await ready;
      if (this.frame === frame && ready === this.previewReady) this.paginateFrame();
    });
    this.layoutObserver.observe(frame);
    this.applyHtml();
    this.registerEvent(
      this.plugin.app.vault.on("modify", (file) => {
        if (!(this.sourceFile instanceof import_obsidian2.TFile) || !this.sourceFile) return;
        if (!file || file.path !== this.sourceFile.path) return;
        globalThis.clearTimeout(this.refreshTimer);
        this.refreshTimer = globalThis.setTimeout(() => {
          this.refreshTimer = null;
          void this.refresh();
        }, REFRESH_DEBOUNCE_MS);
      })
    );
    this.registerDomEvent(
      window,
      "scroll",
      (event) => this.handleWindowScrollCapture(event),
      { capture: true }
    );
  }
  bindPreviewEvents(doc, body, signal) {
    const frame = doc.defaultView.frameElement;
    doc.addEventListener("contextmenu", (event) => {
      if (!this.showImageWidthMenu(event, frame)) this.showContextMenu(event, frame);
    }, { signal });
    const closeMenu = () => this.previewContextMenu?.hide();
    doc.addEventListener("pointerdown", closeMenu, { capture: true, signal });
    doc.addEventListener("click", closeMenu, { capture: true, signal });
    doc.addEventListener("wheel", (event) => {
      if (event.defaultPrevented || !event.cancelable || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const mode = event.deltaMode;
      const { deltaX, deltaY } = event;
      if (!deltaY || Math.abs(deltaX) > Math.abs(deltaY)) return;
      const scroller = doc.scrollingElement;
      if (!scroller || scroller.scrollHeight <= scroller.clientHeight) return;
      event.preventDefault();
      closeMenu();
      const verticalUnit = mode === 1 ? parseFloat(doc.defaultView.getComputedStyle(body).lineHeight) || 16 : mode === 2 ? scroller.clientHeight : 1;
      const horizontalUnit = mode === 2 ? scroller.clientWidth : verticalUnit;
      scroller.scrollBy({ left: deltaX * horizontalUnit, top: deltaY * verticalUnit, behavior: "instant" });
    }, { passive: false, signal });
    body.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.target?.closest?.(".mew-table-guides")) return;
      const table = event.target?.closest?.("table[data-mew-table-key]") || null;
      this.selectPreviewTable(table);
      if (table) this.tableEditor.startAtBoundary(event);
    }, { signal });
    body.addEventListener("keydown", (event) => {
      this.handleImageUndo(event);
      if (event.key === "Escape") {
        closeMenu();
        this.tableEditor.clear();
      }
      if (event.key === "ContextMenu" || event.shiftKey && event.key === "F10") this.showImageWidthMenu(event, frame);
    }, { signal });
    body.addEventListener("click", (event) => this.handlePreviewClick(event, doc), { capture: true, signal });
    doc.addEventListener("scroll", () => this.syncFromPreview(doc.scrollingElement || doc.documentElement), { passive: true, signal });
  }
  addPageOrientationItem(menu, page) {
    const source = this.sourceFile?.path;
    if (!page || !source) return;
    const number = Number(page.dataset.mewPageNumber);
    const landscape = page.hasAttribute("data-mew-landscape");
    const t = this.plugin.t.bind(this.plugin);
    menu.addItem((item) => item.setTitle(t(landscape ? "preview.pagePortrait" : "preview.pageLandscape", { page: number })).setIcon(landscape ? "rectangle-vertical" : "rectangle-horizontal").onClick(() => {
      if (!page.isConnected || page.ownerDocument !== this.frame?.contentDocument || this.sourceFile?.path !== source) return;
      const selected = this.landscapePagesBySource.get(source) || /* @__PURE__ */ new Set();
      if (landscape) selected.delete(number);
      else selected.add(number);
      if (selected.size) this.landscapePagesBySource.set(source, selected);
      else this.landscapePagesBySource.delete(source);
      this.applyHtml({ pageNumber: number, top: page.getBoundingClientRect().top });
    }));
  }
  showPreviewMenu(menu, event, frame = null) {
    this.previewContextMenu?.hide();
    this.previewContextMenu = menu;
    menu.onHide(() => {
      if (this.previewContextMenu === menu) this.previewContextMenu = null;
    });
    menu.setUseNativeMenu(false);
    if (!frame) {
      menu.showAtPosition({ x: event.clientX, y: event.clientY }, this.contentEl.ownerDocument);
      return;
    }
    const bounds = frame.getBoundingClientRect();
    const scaleX = bounds.width / frame.offsetWidth || 1;
    const scaleY = bounds.height / frame.offsetHeight || 1;
    const anchor = event.target?.getBoundingClientRect?.();
    const keyboard = event.type === "keydown" || event.button !== 2 && !event.clientX && !event.clientY;
    const x = keyboard && anchor ? anchor.left + anchor.width / 2 : event.clientX;
    const y = keyboard && anchor ? anchor.top + anchor.height / 2 : event.clientY;
    const localX = Math.max(0, Math.min(x, frame.clientWidth));
    const localY = Math.max(0, Math.min(y, frame.clientHeight));
    menu.showAtPosition({
      x: bounds.left + (frame.clientLeft + localX) * scaleX,
      y: bounds.top + (frame.clientTop + localY) * scaleY,
      left: localX > frame.clientWidth / 2
    }, frame.ownerDocument);
  }
  handleImageUndo(event) {
    if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "z") return;
    if (event.target?.closest?.("input, textarea, [contenteditable]")) return;
    const source = this.sourceFile?.path;
    const history = this.imageWidthHistory.get(source);
    const doc = this.frame?.contentDocument;
    if (!history?.length || !doc) return;
    event.preventDefault();
    event.stopPropagation();
    const { key, width } = history.pop();
    this.setImageWidth(source, key, width);
    this.applyHtml({ key, reveal: true, focus: true });
  }
  setImageWidth(source, key, width) {
    let widths = this.imageWidthsBySource.get(source);
    if (width === void 0) {
      widths?.delete(key);
      if (!widths?.size) this.imageWidthsBySource.delete(source);
      return;
    }
    if (!widths) {
      widths = /* @__PURE__ */ new Map();
      this.imageWidthsBySource.set(source, widths);
    }
    widths.set(key, width);
  }
  openCustomImageWidth(current, apply) {
    const t = this.plugin.t.bind(this.plugin);
    const modal = new import_obsidian2.Modal(this.plugin.app).setTitle(t("preview.imageWidthCustom"));
    const form = modal.contentEl.createEl("form");
    let input;
    new import_obsidian2.Setting(form).setName(t("preview.imageWidth")).setDesc(t("preview.imageWidthCustomDesc")).addText((text) => {
      input = text.inputEl;
      text.setValue((current ?? 100) + "%");
      input.setAttribute("aria-label", t("preview.imageWidth"));
      input.addEventListener("input", () => input.setCustomValidity(""));
    });
    new import_obsidian2.Setting(form).addButton((button) => {
      button.setButtonText(t("preview.imageWidthApply")).setCta();
      button.buttonEl.type = "submit";
    }).addButton((button) => button.setButtonText(t("common.cancel")).onClick(() => modal.close()));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const width = parsePreviewImageWidth(input.value);
      if (width === void 0) {
        input.setCustomValidity(t("preview.imageWidthInvalid"));
        input.reportValidity();
        return;
      }
      modal.close();
      apply(width);
    });
    modal.open();
    input.focus();
    input.select();
  }
  showImageWidthMenu(event, frame) {
    const image = event.target?.closest?.("img[data-mew-image-key]");
    if (!image || !frame || image.ownerDocument !== frame.contentDocument || !this.sourceFile) return false;
    event.preventDefault();
    const t = this.plugin.t.bind(this.plugin);
    const source = this.sourceFile.path;
    const key = image.dataset.mewImageKey;
    const current = this.imageWidthsBySource.get(source)?.get(key);
    const selectWidth = (width) => {
      if (this.frame !== frame || this.sourceFile?.path !== source) return;
      const value = width === 100 ? void 0 : width;
      const previous = this.imageWidthsBySource.get(source)?.get(key);
      if (previous === value) return;
      const target = image.isConnected ? image : Array.from(frame.contentDocument?.images || []).find((img) => img.dataset.mewImageKey === key);
      if (!target) return;
      const history = this.imageWidthHistory.get(source) || [];
      history.push({ key, width: previous });
      this.imageWidthHistory.set(source, history);
      this.setImageWidth(source, key, value);
      this.applyHtml({ key, top: target.getBoundingClientRect().top, focus: true });
    };
    const menu = new import_obsidian2.Menu();
    menu.addItem((item) => item.setTitle(t("preview.imageWidth")).setDisabled(true));
    for (const width of IMAGE_WIDTH_PRESETS) {
      menu.addItem((item) => item.setTitle(width + "%").setChecked(current === width).onClick(() => selectWidth(width)));
    }
    const custom = current !== void 0 && !IMAGE_WIDTH_PRESETS.includes(current);
    menu.addItem((item) => item.setTitle(custom ? t("preview.imageWidthCustomValue", { width: current }) : t("preview.imageWidthCustom")).setChecked(custom).onClick(() => this.openCustomImageWidth(current, selectWidth)));
    menu.addItem((item) => item.setTitle(t("preview.imageWidthDefault")).setChecked(current === void 0).onClick(() => selectWidth(void 0)));
    this.addPageOrientationItem(menu, image.closest(".mew-page[data-mew-page-number]"));
    this.showPreviewMenu(menu, event, frame);
    return true;
  }
  showContextMenu(event, frame = null) {
    const t = this.plugin.t.bind(this.plugin);
    event.preventDefault();
    const menu = new import_obsidian2.Menu();
    this.addPageOrientationItem(menu, event.target?.closest?.(".mew-page[data-mew-page-number]"));
    menu.addItem(
      (item) => item.setTitle(t("preview.refresh")).setIcon("refresh-cw").onClick(() => this.refresh())
    );
    menu.addItem(
      (item) => item.setTitle(t("preview.pdf")).setIcon("file-down").onClick(() => this.exportPdf())
    );
    menu.addItem(
      (item) => item.setTitle(t("preview.word")).setIcon("file-text").onClick(() => this.savePreview("word"))
    );
    this.showPreviewMenu(menu, event, frame);
  }
  exportPdf() {
    return this.savePreview("pdf");
  }
  async savePreview(format) {
    if (this.savingPreview) return;
    this.savingPreview = true;
    const t = this.plugin.t.bind(this.plugin);
    const word = format === "word";
    let progress;
    let workDir;
    try {
      const frame = this.frame;
      const ready = this.previewReady;
      await ready;
      if (!frame || this.frame !== frame || this.previewReady !== ready) return;
      this.paginateFrame();
      const doc = frame.contentDocument;
      const file = this.sourceFile;
      const sourcePath = file?.path;
      const name = this.previewPdfName || this.sourceName || "preview";
      const articleTitle = doc?.querySelector(".mew-page h1.title")?.textContent.replace(/\s+/g, " ").trim() || name;
      const imageFiles = this.previewImageFiles;
      const wordSnapshot = doc && word ? previewWordSnapshot(doc, imageFiles, this.previewConfig || {}) : null;
      const pdfSnapshot = doc && !word ? previewPdfSnapshot(doc, imageFiles, articleTitle) : null;
      if (!wordSnapshot && !pdfSnapshot) throw new Error(t("preview.pdfNotReady"));
      const electron = previewPdfElectron();
      if (!electron?.dialog || !word && !electron?.BrowserWindow) {
        throw new Error(t(word ? "preview.wordUnavailable" : "preview.pdfUnavailable"));
      }
      const sourceFolder = sourcePath && this.previewVaultRoot ? path7.dirname(path7.join(this.previewVaultRoot, sourcePath)) : os4.homedir();
      const extension = word ? "docx" : "pdf";
      const { canceled, filePath } = await electron.dialog.showSaveDialog(electron.getCurrentWindow(), {
        title: t("preview." + format),
        defaultPath: uniqueOutputPath(path7.join(sourceFolder, name + "." + extension)),
        filters: [{ name: word ? "Word" : "PDF", extensions: [extension] }]
      });
      if (canceled || !filePath) return;
      const destination = filePath.toLowerCase().endsWith("." + extension) ? filePath : filePath + "." + extension;
      workDir = await fs7.promises.mkdtemp(path7.join(os4.tmpdir(), "mew-save-"));
      const staged = path7.join(workDir, "preview." + extension);
      if (wordSnapshot) {
        const runtime = this.plugin.runtimePaths();
        if (!runtime || !fs7.existsSync(runtime.pandoc) || !fs7.existsSync(runtime.python)) {
          throw new Error(t("preview.wordUnavailable"));
        }
        progress = new import_obsidian2.Notice(t("preview.wordWorking"), 0);
        await writePreviewWord(wordSnapshot, staged, runtime, t("preview.wordImagesFailed"));
      } else {
        progress = new import_obsidian2.Notice(t("preview.pdfWorking"), 0);
        await writePreviewPdf(pdfSnapshot, staged, electron, {
          timeout: t("preview.pdfTimeout"),
          missingImages: t("preview.pdfImagesFailed")
        });
      }
      const saved = await publishPreviewFile(staged, destination);
      const filename = path7.basename(saved);
      new import_obsidian2.Notice(t(word ? "preview.wordSaved" : "preview.pdfSaved", { file: filename }));
      try {
        const message = await require("electron").shell.openPath(saved);
        if (message) throw new Error(message);
      } catch (error) {
        new import_obsidian2.Notice(t("preview.openFailed", { file: filename, message: String(error?.message || error) }), 1e4);
      }
    } catch (error) {
      console.error("[md-export-word] Preview export failed", error);
      const diagnostic = error?.stderr?.trim().split(/\r?\n/).pop();
      const message = String(diagnostic || error?.message || error).slice(0, 450);
      new import_obsidian2.Notice(t(word ? "preview.wordFailed" : "preview.pdfFailed", { message }), 1e4);
    } finally {
      progress?.hide();
      if (workDir) await fs7.promises.rm(workDir, { recursive: true, force: true, maxRetries: 3 }).catch((error) => {
        console.warn("[md-export-word] Could not clean up preview temporary files", error);
      });
      this.savingPreview = false;
    }
  }
  onClose() {
    this.tableEditor.clear();
    this.previewContextMenu?.hide();
    this.renderController?.abort();
    this.layoutObserver?.disconnect();
    globalThis.clearTimeout(this.refreshTimer);
    this.refreshTimer = null;
    if (this.mdSyncFrame) {
      globalThis.cancelAnimationFrame(this.mdSyncFrame);
      this.mdSyncFrame = 0;
    }
    this.contentEl.classList.remove("mew-export-preview-content");
    this.contentEl.empty();
    this.frame = null;
    this.renderedBody = null;
    this.previewImageFiles = null;
  }
  updateBibliographyButton() {
    if (!this.bibliographyButton) return;
    this.bibliographyButton.disabled = !this.sourceFile;
    this.bibliographyButton.setAttribute("aria-pressed", String(this.previewConfig?.include_bibliography !== false));
  }
  setPreviewContext(sourceFile, config, vaultRoot, citationStyle, preset, pdfName) {
    this.previewPdfName = pdfName;
    this.previewPreset = preset;
    this.previewCitationStyle = citationStyle;
    this.previewVaultRoot = vaultRoot;
    this.sourceFile = sourceFile instanceof import_obsidian2.TFile ? sourceFile : null;
    this.previewConfig = config || null;
    this.updateBibliographyButton();
  }
  setPreview(html, sourceName, labelNumbers, titles, langMap, scrollTop = 0) {
    this.html = html;
    this.sourceName = sourceName || "";
    if (labelNumbers) this.labelNumbers = labelNumbers;
    if (titles) this.labelTitles = titles;
    if (langMap) this.langMap = langMap;
    this.applyHtml(scrollTop ? { scrollTop } : null);
  }
  applyHtml(viewAnchor = null) {
    const frame = this.frame;
    const doc = frame?.contentDocument;
    if (!doc?.documentElement || !this.html) return;
    this.tableEditor?.clear();
    this.previewContextMenu?.hide();
    const naturalSizes = /* @__PURE__ */ new Map();
    if (viewAnchor) {
      for (const image of doc.images) {
        if (image.dataset.mewImageKey && image.naturalWidth && image.naturalHeight) {
          naturalSizes.set(image.dataset.mewImageKey, [image.naturalWidth, image.naturalHeight]);
        }
      }
    }
    const parsed = new DOMParser().parseFromString(this.html, "text/html");
    if (!parsed.body.firstElementChild?.classList.contains("mew-preview-banner")) {
      throw new Error("Preview HTML is missing its opening banner");
    }
    this.renderController?.abort();
    const controller = new AbortController();
    this.renderController = controller;
    const imageFiles = /* @__PURE__ */ new Map();
    try {
      applyPreviewImageWidths(parsed, this.imageWidthsBySource?.get(this.sourceFile?.path), naturalSizes);
      if (this.sourceFile && this.previewVaultRoot) {
        const adapter = this.plugin.app.vault.adapter;
        const urls = [];
        controller.signal.addEventListener("abort", () => {
          for (const url of urls) URL.revokeObjectURL(url);
        }, { once: true });
        resolvePreviewImages(parsed, this.sourceFile.path, this.previewVaultRoot, (absolutePath) => {
          const relative2 = path7.relative(this.previewVaultRoot, absolutePath);
          if (relative2 !== ".." && !relative2.startsWith(".." + path7.sep) && !path7.isAbsolute(relative2) && typeof adapter.getResourcePath === "function") {
            const url = adapter.getResourcePath(relative2.split(path7.sep).join("/"));
            imageFiles.set(url, absolutePath);
            return url;
          }
          const mime = IMAGE_MIME[path7.extname(absolutePath).toLowerCase()];
          try {
            const bytes = fs7.readFileSync(absolutePath);
            const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
            urls.push(url);
            imageFiles.set(url, absolutePath);
            return url;
          } catch {
            return "";
          }
        });
      }
      (doc.scrollingElement || doc.body).scrollTop = 0;
      doc.replaceChild(doc.adoptNode(parsed.documentElement), doc.documentElement);
      this.previewImageFiles = imageFiles;
    } catch (error) {
      controller.abort();
      throw error;
    }
    const body = doc.body;
    this.renderedBody = body;
    this.bindPreviewEvents(doc, body, controller.signal);
    const isCurrent = () => !controller.signal.aborted && this.frame === frame && doc.body === body;
    this.previewReady = this.preparePreview(doc, controller.signal).then(() => {
      if (!isCurrent()) return;
      const scroller = doc.scrollingElement || body;
      const scrollTop = scroller.scrollTop;
      this.paginateFrame();
      if (viewAnchor?.tableKey) {
        const fragments = Array.from(doc.querySelectorAll("table[data-mew-table-key]")).filter((table2) => table2.dataset.mewTableKey === viewAnchor.tableKey);
        const table = fragments.reverse().find((part) => Number(part.dataset.mewTableRow || 0) <= viewAnchor.row);
        if (table) {
          scroller.scrollTop += table.getBoundingClientRect().top - viewAnchor.top;
          this.selectPreviewTable(table);
        }
      } else if (viewAnchor?.key) {
        const image = Array.from(doc.images).find((item) => item.dataset.mewImageKey === viewAnchor.key);
        if (image) {
          if (viewAnchor.reveal) {
            image.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
          } else {
            scroller.scrollTop += image.getBoundingClientRect().top - viewAnchor.top;
          }
          if (viewAnchor.focus) image.focus({ preventScroll: true });
        }
      } else if (viewAnchor?.pageNumber) {
        const page = doc.querySelector('.mew-page[data-mew-page-number="' + viewAnchor.pageNumber + '"]');
        if (page) scroller.scrollTop += page.getBoundingClientRect().top - viewAnchor.top;
      } else {
        scroller.scrollTop = scrollTop || viewAnchor?.scrollTop || 0;
      }
    }).catch((error) => {
      if (isCurrent()) console.error("[md-export-word] Preview preparation failed", error);
    });
  }
  async preparePreview(doc, signal) {
    if (this.previewConfig?.include_english_captions === false && this.previewConfig.document_language !== "en-US") {
      for (const caption of doc.querySelectorAll('[data-custom-style="Figure Caption EN"], [custom-style="Figure Caption EN"]')) caption.remove();
    }
    this.fixResidualCrossrefs(doc);
    this.fixCitationLanguage(doc);
    preparePreviewBibliography(doc, this.previewConfig?.include_bibliography !== false);
    this.smartTableColumns(doc);
    const widths = this.tableWidthsBySource?.get(this.sourceFile?.path);
    let topLevelIndex = 0;
    Array.from(doc.body.querySelectorAll("table")).forEach((table, index) => {
      const fallback = table.parentElement === doc.body ? "table-" + topLevelIndex++ : "nested-table-" + index;
      const key = table.id || fallback;
      table.dataset.mewTableKey = key;
      setTableColumns(table, widths?.get(key) || []);
    });
    const images = Array.from(doc.images);
    for (const image of images) {
      if (image.loading === "lazy") image.loading = "eager";
    }
    await new Promise((resolve2) => {
      const pending = new Set(images.filter((image) => !image.complete && !image.naturalWidth));
      const finish = () => {
        globalThis.clearTimeout(timeout);
        doc.removeEventListener("load", settle, true);
        doc.removeEventListener("error", settle, true);
        signal.removeEventListener("abort", finish);
        resolve2();
      };
      const settle = (event) => {
        if (pending.delete(event.target) && !pending.size) finish();
      };
      const timeout = globalThis.setTimeout(finish, 15e3);
      doc.addEventListener("load", settle, true);
      doc.addEventListener("error", settle, true);
      signal.addEventListener("abort", finish, { once: true });
      if (!pending.size || signal.aborted) finish();
    });
    if (signal.aborted) return;
    await doc.fonts.ready;
    if (signal.aborted) return;
    for (const image of images) {
      if (image.dataset.mewImageKey && image.naturalWidth && image.naturalHeight) {
        image.style.aspectRatio = "auto " + image.naturalWidth + " / " + image.naturalHeight;
      }
    }
  }
  // 深度兜底：预览文档里残留的 @fig:/@tbl:/@eq: 引用文本直接替换为编号
  //（正常管线已在 Pandoc 前占位符化，这里只在异常路径下兜住）。
  fixResidualCrossrefs(doc) {
    fixResidualCrossrefsDoc(doc, this.labelNumbers, this.labelTitles);
  }
  fixCitationLanguage(doc) {
    fixCitationLanguageDoc(doc, this.langMap);
  }
  // 智能列宽：按各列内容长度分配表格宽度，避免短列被压成一字一行。
  smartTableColumns(doc) {
    smartTableColumnsDoc(doc);
  }
  refresh() {
    if (!this.sourceFile) return;
    void runExportPreview(this.plugin, this.sourceFile, this.previewConfig, true, this.previewCitationStyle, this.previewPreset, this.previewPdfName).catch(() => {
    });
  }
  // 预览内点击跳转：文献引用 → 文献表条目；图表/公式引用 → 对应位置。
  // 判定逻辑在 resolvePreviewClickAction（纯函数，可单测）；无论是否按
  // Ctrl 都拦截锚点原生跳转（普通点击不动作，避免 iframe 原生锚点跳到
  // 空白处），按住 Ctrl/Cmd 才实际滚动。
  selectPreviewTable(table) {
    this.tableEditor.select(table, this.plugin.t("preview.tableBoundary"), (target, widths) => {
      const source = this.sourceFile?.path;
      if (!source || !target.isConnected) return;
      let overrides = this.tableWidthsBySource.get(source);
      if (!overrides) {
        overrides = /* @__PURE__ */ new Map();
        this.tableWidthsBySource.set(source, overrides);
      }
      overrides.set(target.dataset.mewTableKey, widths);
      this.applyHtml({
        tableKey: target.dataset.mewTableKey,
        row: Number(target.dataset.mewTableRow || 0),
        top: target.getBoundingClientRect().top
      });
    });
  }
  handlePreviewClick(event, doc) {
    if (event.target?.closest?.(".mew-table-guides")) return;
    this.selectPreviewTable(event.target?.closest?.("table[data-mew-table-key]") || null);
    const action = resolvePreviewClickAction(event.target, doc, {
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      clientX: event.clientX,
      clientY: event.clientY
    });
    if (!action) return;
    event.preventDefault();
    if (action.requiresCtrl && !(event.ctrlKey || event.metaKey)) return;
    if (action.type === "cite") {
      const el = doc.getElementById("ref-" + action.key) || doc.getElementById("ref-" + action.key.toLowerCase());
      if (el) this.scrollToElement(el);
    } else if (action.type === "xref") {
      const el = doc.getElementById(action.anchorId);
      if (el) this.scrollToElement(el);
    }
  }
  scrollToElement(el) {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("mew-flash");
    setTimeout(() => el.classList.remove("mew-flash"), 4e3);
  }
  // ── 双向滚动同步（默认关闭，用户明确不需要；开启后按比例跟随）──
  // 预览侧滚动容器是 iframe 内部文档（页高跟随内容）；
  // MD 侧是各叶子编辑器的 CM6 scrollDOM。两侧都按可滚动范围等比例映射，
  // 程序化滚动用时间戳锁防止乒乓。
  syncEnabled() {
    const settings = this.plugin.exportSettings;
    return !!(settings && settings.scrollSync === true);
  }
  // 源笔记当前在所有 markdown 叶子中的编辑器滚动容器（可能多窗格打开）。
  getMarkdownScrollers() {
    const out = [];
    if (!(this.sourceFile instanceof import_obsidian2.TFile)) return out;
    let leaves = [];
    try {
      leaves = this.plugin.app.workspace.getLeavesOfType("markdown") || [];
    } catch {
      return out;
    }
    for (const leaf of leaves) {
      const view = leaf && leaf.view;
      if (!view || typeof view.getFile !== "function") continue;
      let file = null;
      try {
        file = view.getFile();
      } catch {
        continue;
      }
      if (!file || file.path !== this.sourceFile.path) continue;
      const scroller = view.editor && view.editor.cm && view.editor.cm.scrollDOM;
      if (scroller) out.push(scroller);
    }
    return out;
  }
  // MD 编辑器滚动 → 预览跟随（rAF 节流，一帧最多写一次）。
  syncFromMarkdown(scroller) {
    if (this.mdSyncFrame) return;
    this.mdSyncFrame = globalThis.requestAnimationFrame(() => {
      this.mdSyncFrame = 0;
      if (!this.syncEnabled() || Date.now() < this.syncLock) return;
      const doc = this.frame && this.frame.contentDocument;
      const target = doc && (doc.scrollingElement || doc.documentElement);
      if (!target || !scroller || !scroller.isConnected) return;
      const top = mapScrollRatio(
        scroller.scrollTop,
        scroller.scrollHeight - scroller.clientHeight,
        target.scrollHeight - target.clientHeight
      );
      if (Math.abs(target.scrollTop - top) < 2) return;
      this.syncLock = Date.now() + SYNC_LOCK_MS;
      target.scrollTop = top;
    });
  }
  // 预览滚动 → MD 编辑器跟随。
  syncFromPreview(previewScroller) {
    if (!this.syncEnabled() || Date.now() < this.syncLock) return;
    const scrollers = this.getMarkdownScrollers();
    if (!scrollers.length) return;
    const srcMax = previewScroller.scrollHeight - previewScroller.clientHeight;
    for (const scroller of scrollers) {
      const top = mapScrollRatio(
        previewScroller.scrollTop,
        srcMax,
        scroller.scrollHeight - scroller.clientHeight
      );
      if (Math.abs(scroller.scrollTop - top) < 2) continue;
      this.syncLock = Date.now() + SYNC_LOCK_MS;
      scroller.scrollTop = top;
    }
  }
  // 主窗口捕获阶段滚动：只认源笔记编辑器的滚动容器，其余（设置页、
  // 其他笔记窗格等）一律忽略。单一绑定不随叶子开合失效。
  handleWindowScrollCapture(event) {
    const target = event && event.target;
    if (!target || target.nodeType !== 1) return;
    const scrollers = this.getMarkdownScrollers();
    if (!scrollers.length || scrollers.indexOf(target) === -1) return;
    this.syncFromMarkdown(target);
  }
  // Flow preview blocks into A4 pages using their rendered heights.
  paginateFrame() {
    const frame = this.frame;
    const doc = frame?.contentDocument;
    const body = doc?.body;
    const win = frame?.contentWindow;
    if (!win || !body || body.dataset.paginated === "1" || !frame.getClientRects().length) return;
    const banner = body.firstElementChild;
    if (!banner?.classList.contains("mew-preview-banner")) return;
    const original = Array.from(body.childNodes);
    const nodes = [];
    try {
      for (const node of original) {
        if (node === banner) continue;
        if (node.nodeType === 1) {
          nodes.push(...node.id === "refs" ? bibliographyPageBlocks(node) : [node]);
        } else if (node.nodeType === 3 && node.textContent.trim()) {
          const paragraph = doc.createElement("p");
          paragraph.appendChild(node.cloneNode());
          nodes.push(paragraph);
          body.replaceChild(paragraph, node);
        }
      }
      if (!nodes.length) return;
      const makePage = () => {
        const page = doc.createElement("div");
        page.className = "mew-page";
        const content2 = doc.createElement("div");
        content2.className = "mew-page-content";
        page.appendChild(content2);
        return { page, content: content2 };
      };
      const measure = makePage();
      body.appendChild(measure.page);
      measure.content.append(...nodes);
      const followingBlocks = /* @__PURE__ */ new Map();
      const englishCaption = '[data-custom-style="Figure Caption EN"], [custom-style="Figure Caption EN"]';
      for (const block of measure.content.querySelectorAll(":scope > figure, :scope > table")) {
        const following = block.nextElementSibling;
        const selector = block.tagName === "FIGURE" ? englishCaption : ".mew-table-note";
        if (following?.matches(selector)) followingBlocks.set(block, following);
      }
      const pages = [];
      const content = measure.content;
      const selected = this.landscapePagesBySource.get(this.sourceFile?.path);
      const pageStyle = win.getComputedStyle(measure.page);
      let landscape;
      let available;
      const measureNextPage = () => {
        const nextOrientation = selected?.has(pages.length + 1) === true;
        if (nextOrientation === landscape) return;
        landscape = nextOrientation;
        measure.page.toggleAttribute("data-mew-landscape", landscape);
        available = parseFloat(pageStyle.minHeight) - parseFloat(pageStyle.paddingTop) - parseFloat(pageStyle.paddingBottom);
      };
      measureNextPage();
      if (!(available > 0) || !measure.content.getBoundingClientRect().width) {
        body.replaceChildren(...original);
        return;
      }
      const manualWidths = this.tableWidthsBySource?.get(this.sourceFile?.path);
      const fitted = /* @__PURE__ */ new WeakMap();
      const fitBlock = (block, caption) => {
        if (fitted.get(block) === landscape) return;
        fitted.set(block, landscape);
        const images = Array.from(block.querySelectorAll("img"));
        if (block.matches("img")) images.push(block);
        for (const img of images) {
          if (img.hasAttribute("data-mew-unfitted-width")) {
            img.style.maxWidth = img.dataset.mewUnfittedWidth;
            delete img.dataset.mewUnfittedWidth;
          }
        }
        const tables = Array.from(block.querySelectorAll("table[data-mew-table-key]"));
        if (block.matches("table[data-mew-table-key]")) tables.unshift(block);
        for (const table of tables) {
          if (!manualWidths?.has(table.dataset.mewTableKey)) optimizePreviewTable(table);
        }
        const captionHeight = caption?.getBoundingClientRect().height || 0;
        for (const img of images) {
          const { height, width } = img.getBoundingClientRect();
          const container = img.closest("figure,p");
          const extra = container?.querySelectorAll("img").length === 1 ? container.getBoundingClientRect().height - height : 0;
          const usable = available - Math.max(24, extra + captionHeight + 2);
          if (usable > 0 && height > usable && width > 0) {
            img.dataset.mewUnfittedWidth = img.style.maxWidth;
            img.style.maxWidth = Math.floor(width * usable / height) + "px";
          }
        }
      };
      measure.content.replaceChildren();
      const splitEnabled = this.plugin.exportSettings.paragraphSplit !== false;
      const chapterPageBreaks = this.previewConfig?.thesis_chapter_page_breaks === true;
      const finishPage = () => {
        const page = makePage();
        page.page.toggleAttribute("data-mew-landscape", landscape);
        page.content.append(...content.children);
        pages.push(page);
        measureNextPage();
      };
      for (let index = 0; index < nodes.length; index++) {
        let next = nodes[index];
        if (chapterPageBreaks && content.firstElementChild && next.matches("h1:not(.title)") && !isChineseAbstractHeading(next.textContent)) {
          finishPage();
        }
        const caption = followingBlocks.get(next);
        const isTable = next.tagName === "TABLE";
        if (caption) index++;
        for (; ; ) {
          content.appendChild(next);
          if (caption) content.appendChild(caption);
          fitBlock(next, caption);
          const pageBottom = content.getBoundingClientRect().top + available;
          if ((caption || next).getBoundingClientRect().bottom <= pageBottom) break;
          const parts = isTable ? splitPreviewTable(next, pageBottom) : splitEnabled ? splitPreviewParagraph(next, pageBottom) : null;
          if (parts) {
            caption?.remove();
            next.replaceWith(parts.head);
            finishPage();
            next = parts.tail;
            continue;
          }
          const headings = [];
          let before = next.previousElementSibling;
          while (before && /^h[1-6]$/i.test(before.tagName)) {
            headings.unshift(before);
            before = before.previousElementSibling;
          }
          if (!before) break;
          next.remove();
          caption?.remove();
          for (const heading of headings) heading.remove();
          finishPage();
          content.append(...headings);
        }
      }
      if (content.firstElementChild) finishPage();
      pages.forEach(({ page }, index) => {
        page.dataset.mewPageNumber = String(index + 1);
        const pageNo = doc.createElement("div");
        pageNo.className = "mew-page-no";
        pageNo.textContent = index + 1 + " / " + pages.length;
        page.appendChild(pageNo);
      });
      body.replaceChildren(banner, ...pages.map(({ page }) => page));
      body.dataset.paginated = "1";
    } catch (error) {
      body.replaceChildren(...original);
      console.error("[md-export-word] Preview pagination failed", error);
    }
  }
};
function keyIndexAtOffset(text, offset, keys) {
  if (offset < 0) return 0;
  let count = 0;
  const sepRe = /;\s*/g;
  let m;
  while (m = sepRe.exec(text)) {
    if (offset < m.index) break;
    count++;
  }
  return Math.min(count, keys.length - 1);
}
function resolvePreviewClickAction(targetEl, doc, opts) {
  const o = opts || {};
  const ctrl = !!(o.ctrlKey || o.metaKey);
  if (!targetEl || typeof targetEl.closest !== "function") return null;
  const anchor = targetEl.closest("a.mew-cite-item");
  if (anchor) {
    const key = anchor.dataset && anchor.dataset.key || decodeURIComponentSafe((anchor.getAttribute("href") || "").replace(/^#ref-/, ""));
    return key ? { type: "cite", key, requiresCtrl: true } : null;
  }
  const refAnchor = targetEl.closest('a[href^="#ref"]');
  if (refAnchor) {
    const key = decodeURIComponentSafe((refAnchor.getAttribute("href") || "").replace(/^#ref[:-]/, ""));
    return key ? { type: "cite", key, requiresCtrl: true } : null;
  }
  const xref = targetEl.closest(".mew-xref");
  if (xref && xref.dataset && xref.dataset.kind && xref.dataset.id) {
    return { type: "xref", anchorId: xref.dataset.kind + ":" + xref.dataset.id, requiresCtrl: true };
  }
  const cite = targetEl.closest("span.citation");
  if (cite && cite.dataset && cite.dataset.cites) {
    const keys = String(cite.dataset.cites).split(/\s+/).filter(Boolean);
    if (!keys.length) return null;
    let key = "";
    const items = cite.querySelectorAll("a.mew-cite-item[data-key]");
    if (items.length && typeof items[0].getBoundingClientRect === "function") {
      let best = null;
      let bestDist = Infinity;
      let anyRect = false;
      for (const item of items) {
        const r = item.getBoundingClientRect();
        if (r && (r.width > 0 || r.height > 0)) {
          anyRect = true;
          const dx = (o.clientX || 0) - (r.left + r.width / 2);
          const dy = (o.clientY || 0) - (r.top + r.height / 2);
          const d = dx * dx + dy * dy;
          if (d < bestDist) {
            bestDist = d;
            best = item;
          }
        }
      }
      if (anyRect && best) key = best.dataset.key;
    }
    if (!key) key = keyAtClickSegment(cite, o.clientX, o.clientY, doc, keys);
    return key ? { type: "cite", key, requiresCtrl: true } : null;
  }
  return null;
}
function keyAtClickSegment(cite, clientX, clientY, doc, keys) {
  try {
    if (!doc.caretRangeFromPoint) return keys[0];
    const range = doc.caretRangeFromPoint(clientX, clientY);
    if (!range) return keys[0];
    const text = cite.textContent || "";
    let offset = -1;
    if (range.startContainer.nodeType === 3) {
      let base = 0;
      const walker = doc.createTreeWalker(cite, 4);
      let n;
      while (n = walker.nextNode()) {
        if (n === range.startContainer) {
          base += range.startOffset;
          offset = base;
          break;
        }
        base += (n.textContent || "").length;
      }
    }
    if (offset < 0) return keys[0];
    const index = keyIndexAtOffset(text, offset, keys);
    return keys[index] || keys[0];
  } catch {
    return keys[0];
  }
}
var previewRequests = /* @__PURE__ */ new WeakMap();
var nextPreviewRequest = 0;
async function runExportPreview(plugin, file, config, silent = false, citationStyle = null, preset = "__default__", pdfName = file?.basename) {
  const t = plugin.t.bind(plugin);
  if (!(file && typeof file.extension === "string" && file.extension.toLowerCase() === "md")) {
    new import_obsidian2.Notice(t("preview.needMarkdown"));
    return Promise.resolve();
  }
  if (!config) {
    config = plugin.exportSettings?.lastUsedFormat || null;
  }
  if (!silent) {
    new import_obsidian2.Notice(t("preview.working"));
  }
  const request3 = ++nextPreviewRequest;
  previewRequests.set(plugin, request3);
  const isLatest = () => previewRequests.get(plugin) === request3;
  const runtimeRoot = plugin.getRuntimeRoot();
  const runtimePaths = runtimeRoot ? plugin.runtimePaths(runtimeRoot) : null;
  const pandocPath = runtimePaths && runtimePaths.pandoc;
  if (!pandocPath || !fs7.existsSync(pandocPath)) {
    return Promise.reject(new Error(t("preview.pandocMissing")));
  }
  const adapter = plugin.app.vault.adapter;
  const vaultRoot = String(
    typeof adapter.getPath === "function" && adapter.getPath() || adapter.basePath || ""
  ).trim();
  if (!vaultRoot) {
    return Promise.reject(new Error(t("preview.vaultPathMissing")));
  }
  return plugin.app.vault.read(file).then((source) => {
    const numbers = countLabelNumbers(source);
    const tableCaptions = collectTableCaptions(source);
    const orphanLabels = findOrphanTableLabels(source);
    if (orphanLabels.length) {
      new import_obsidian2.Notice(t("preview.orphanTableLabels", { labels: orphanLabels.join("\u3001"), count: String(orphanLabels.length) }), 15e3);
    }
    const targets = [];
    const prepared = normalizeLocalPreviewImagePaths(source, vaultRoot, path7.dirname(path7.join(vaultRoot, file.path)));
    const text = replaceCrossReferences(prepared, targets);
    const workDir = path7.join(os4.tmpdir(), "md-export-word-preview");
    fs7.mkdirSync(workDir, { recursive: true });
    const stamp = process.pid + "-" + Date.now() + "-" + request3;
    const sourcePath = path7.join(workDir, "preview-source-" + stamp + ".md");
    const htmlPath = path7.join(workDir, "preview-output-" + stamp + ".html");
    fs7.writeFileSync(sourcePath, text, "utf8");
    const cache = plugin.app.metadataCache.getFileCache(file);
    const frontmatter = cache && cache.frontmatter || {};
    const { bibliography: bibliographyFromConfig, csl: cslConfigured } = resolveBibliographyConfig(frontmatter, vaultRoot);
    let bibliography = bibliographyFromConfig;
    if (!bibliography) {
      try {
        const companion = path7.join(vaultRoot, file.path, "..", file.basename + ".bib");
        const companionPath = path7.normalize(companion);
        if (fs7.existsSync(companionPath)) bibliography = companionPath;
      } catch {
      }
    }
    if (!bibliography) {
      new import_obsidian2.Notice(t("preview.bibMissing"));
    }
    const csl = citationStyle?.renderPath || resolveStylePath(cslConfigured, vaultRoot);
    if (cslConfigured && !csl) {
      new import_obsidian2.Notice(t("preview.cslMissing", { path: cslConfigured }), 12e3);
    }
    let langMap = /* @__PURE__ */ new Map();
    if (bibliography) {
      try {
        const bibPath = path7.isAbsolute(bibliography) ? bibliography : path7.join(vaultRoot, bibliography);
        langMap = parseBibLanguages(fs7.readFileSync(bibPath, "utf8"));
      } catch {
        langMap = /* @__PURE__ */ new Map();
      }
    }
    const buildArgs = (stylePath) => {
      const args = [
        sourcePath,
        "--from",
        "markdown",
        "--to",
        "html5",
        "--citeproc",
        "--mathml",
        "--output",
        htmlPath,
        // link-citations：citeproc 给每条引用输出自带正确 key 的锚点
        //（<a href="#ref-KEY">）。GB/T 等样式会按引用编号重排簇内条目，
        // 渲染顺序与源顺序不一致，只有 citeproc 自己的锚点能做到点哪条跳哪条。
        "-M",
        "link-citations=true",
        "-M",
        "reference-section-title=",
        "--resource-path",
        vaultRoot
      ];
      const scriptsDir = runtimeRoot ? path7.join(path7.dirname(runtimeRoot), "scripts") : "";
      if (scriptsDir && fs7.existsSync(path7.join(scriptsDir, "true_scripts.lua"))) {
        args.push("--lua-filter=" + path7.join(scriptsDir, "true_scripts.lua"));
      }
      if (bibliography) args.push("--bibliography=" + bibliography);
      if (stylePath) args.push("--csl=" + stylePath);
      return args;
    };
    const cleanup = () => {
      try {
        fs7.unlinkSync(sourcePath);
      } catch {
      }
    };
    return runPandoc(pandocPath, buildArgs(csl), vaultRoot, t).catch((primaryError) => {
      const sibling = pandocStyleFallback(csl);
      const bundled = citationStyle ? "" : ensureBundledPandocStyle(workDir);
      if (sibling) {
        return runPandoc(pandocPath, buildArgs(sibling), vaultRoot, t).catch((siblingError) => {
          if (!bundled) throw siblingError;
          return runPandoc(pandocPath, buildArgs(bundled), vaultRoot, t).catch(() => {
            throw primaryError;
          });
        });
      }
      if (bundled) {
        return runPandoc(pandocPath, buildArgs(bundled), vaultRoot, t).catch(() => {
          throw primaryError;
        });
      }
      if (citationStyle) throw new Error(t("preview.citationStyleFailed", { style: citationStyle.title, message: primaryError.message }));
      throw primaryError;
    }).then(async () => {
      let bodyHtml = fs7.readFileSync(htmlPath, "utf8");
      try {
        fs7.unlinkSync(htmlPath);
      } catch {
      }
      const titles = {
        fig: String(frontmatter.figureTitle || "\u56FE").trim() || "\u56FE",
        tbl: String(frontmatter.tableTitle || "\u8868").trim() || "\u8868",
        eq: String(frontmatter.eqnPrefix || "\u5F0F").trim() || "\u5F0F"
      };
      bodyHtml = renderCrossReferences(bodyHtml, targets, numbers, titles);
      bodyHtml = annotateCitationAnchors(bodyHtml);
      bodyHtml = applyTableNoteStyle(bodyHtml);
      bodyHtml = applyFigureCaptionNumbers(bodyHtml, numbers, titles);
      const en2 = collectEnTableCaptions(bodyHtml);
      const includeEnglishCaptions = config?.include_english_captions !== false || config?.document_language === "en-US";
      bodyHtml = applyTableCaptions(en2.html, numbers, titles, includeEnglishCaptions ? en2.captions : [], tableCaptions);
      bodyHtml = stripCellAlignment(bodyHtml);
      bodyHtml = applyEqRowLayout(bodyHtml);
      if (!isLatest()) return;
      const renderedAt = /* @__PURE__ */ new Date();
      const hh = String(renderedAt.getHours()).padStart(2, "0");
      const mm = String(renderedAt.getMinutes()).padStart(2, "0");
      const pluginVersion = plugin.manifest?.version || "";
      const banner = t("preview.banner") + " \xB7 v" + pluginVersion + " \xB7 " + hh + ":" + mm;
      const docLang = config?.document_language ? /^en(?:[-_]|$)/i.test(config.document_language) ? "en" : "zh" : detectDocumentLanguage(source, frontmatter);
      const withTitle = buildDocTitleHtml(frontmatter, bodyHtml);
      const page = buildPreviewDocument(
        withTitle,
        buildPreviewCss({ ...config, doc_language: docLang }),
        banner,
        file.basename,
        docLang
      );
      const existing = plugin.app.workspace.getLeavesOfType(PREVIEW_VIEW_TYPE)[0];
      const leaf = existing || plugin.app.workspace.getRightLeaf(false);
      if (!leaf) return;
      if (!existing) {
        await leaf.setViewState({ type: PREVIEW_VIEW_TYPE, active: true });
      }
      if (!isLatest()) return;
      plugin.app.workspace.revealLeaf(leaf);
      const view = leaf.view;
      if (view && view.setPreview) {
        let drag;
        while (drag = view.tableEditor.waitForDrag()) {
          await drag;
          await view.previewReady;
          if (!isLatest() || leaf.view !== view || !view.frame) return;
        }
        const scrollTop = silent && view.sourceFile === file ? view.frame?.contentDocument?.scrollingElement?.scrollTop || 0 : 0;
        view.setPreviewContext(file, config, vaultRoot, citationStyle, preset, pdfName);
        view.setPreview(page, file.basename, numbers, titles, langMap, scrollTop);
      } else if (!silent) {
        new import_obsidian2.Notice(t("preview.viewMissing"));
      }
    }).then(
      (result) => {
        cleanup();
        return result;
      },
      (error) => {
        cleanup();
        throw error;
      }
    );
  });
}
function annotateCitationAnchors(html) {
  let anchored = html.replace(
    /<a\s+href="#ref-([^"]+)"/g,
    (_match, rawKey) => {
      let key = rawKey;
      try {
        key = decodeURIComponent(rawKey);
      } catch {
      }
      return '<a href="#ref-' + rawKey + '" class="mew-cite-item" data-key="' + key + '"';
    }
  );
  anchored = anchored.replace(
    /(<span\s+class="citation"[^>]*data-cites="([^"]+)"[^>]*>)([\s\S]*?)(<\/span>)/gi,
    (match, head, keysAttr, body, tail) => {
      if (/<a\s/i.test(body)) return match;
      const keys = keysAttr.split(/\s+/).filter(Boolean);
      if (keys.length <= 1) return match;
      const rawParts = body.split(/;/);
      if (rawParts.length !== keys.length) return match;
      const parts = [];
      for (let i = 0; i < rawParts.length; i++) {
        const key = keys[i] || "";
        parts.push(
          '<a href="#ref-' + key + '" class="mew-cite-item" data-key="' + key + '">' + rawParts[i] + (i < rawParts.length - 1 ? ";" : "") + "</a>"
        );
      }
      return head + parts.join("") + tail;
    }
  );
  return anchored;
}
function runPandoc(pandocPath, args, cwd, t) {
  return new Promise((resolve2, reject) => {
    const child = (0, import_node_child_process2.spawn)(pandocPath, args, {
      cwd,
      windowsHide: true,
      stdio: ["ignore", "ignore", "pipe"]
    });
    let err = "";
    child.stderr.on("data", (data) => {
      err += data.toString("utf8");
      if (err.length > 2e4) err = err.slice(-2e4);
    });
    child.on("error", (error) => reject(new Error(String(error.message || error))));
    child.on("close", (code) => {
      if (code === 0) resolve2();
      else {
        const tail = err.trim().split(/\r?\n/).filter(Boolean).slice(-3).join("\uFF1B");
        reject(new Error(t("preview.pandocFailed", { message: tail || "exit " + code })));
      }
    });
  });
}

// runtime/scripts/md_export_word_template.py
var md_export_word_template_default = `#!/usr/bin/env python3
"""Export one Obsidian Markdown article to a formatted Word review draft.

Markdown is the only content authority. The program:
1. preflights local images and Zotero citekeys;
2. exports through Pandoc + pandoc-crossref + zotero.lua;
3. applies the confirmed Word typography/layout rules;
4. inserts a live Zotero bibliography field;
5. validates the DOCX package and writes a diagnostic log only on failure.
"""

from __future__ import annotations

import argparse
import copy
import datetime as dt
import hashlib
import html
import json
import math
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import traceback
import unicodedata
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path
from typing import Any, Iterable
from zipfile import ZIP_DEFLATED, ZipFile

from lxml import etree


W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
M_NS = "http://schemas.openxmlformats.org/officeDocument/2006/math"
WP_NS = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
PKG_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"
CUSTOM_PROP_NS = (
    "http://schemas.openxmlformats.org/officeDocument/2006/"
    "custom-properties"
)
VT_NS = "http://schemas.openxmlformats.org/officeDocument/2006/"
VT_NS += "docPropsVTypes"
XML_NS = "http://www.w3.org/XML/1998/namespace"

NS = {
    "w": W_NS,
    "r": R_NS,
    "m": M_NS,
    "wp": WP_NS,
    "a": A_NS,
    "pr": PKG_REL_NS,
    "cp": CUSTOM_PROP_NS,
    "vt": VT_NS,
}

CUSTOM_PROPERTY_FMTID = "{D5CDD505-2E9C-101B-9397-08002B2CF9AE}"
ZOTERO_PREF_CHUNK_SIZE = 240
CUSTOM_MARK_STYLE_PREFIX = "MDExportWordMark"
CSS_NAMED_COLORS = {
    "black": "000000",
    "silver": "C0C0C0",
    "gray": "808080",
    "white": "FFFFFF",
    "maroon": "800000",
    "red": "FF0000",
    "purple": "800080",
    "fuchsia": "FF00FF",
    "green": "008000",
    "lime": "00FF00",
    "olive": "808000",
    "yellow": "FFFF00",
    "navy": "000080",
    "blue": "0000FF",
    "teal": "008080",
    "aqua": "00FFFF",
}
MARKDOWN_INPUT_FORMAT = (
    "markdown+raw_html+tex_math_dollars+mark+bracketed_spans"
)


def W(name: str) -> str:
    return f"{{{W_NS}}}{name}"


def R(name: str) -> str:
    return f"{{{R_NS}}}{name}"


def M(name: str) -> str:
    return f"{{{M_NS}}}{name}"


def CP(name: str) -> str:
    return f"{{{CUSTOM_PROP_NS}}}{name}"


def VT(name: str) -> str:
    return f"{{{VT_NS}}}{name}"


class ExportError(RuntimeError):
    pass


DEFAULT_FORMAT_CONFIG: dict[str, Any] = {
    "preset_name": "\u5F53\u524D\u671F\u520A\u6A21\u677F",
    # \u9ED8\u8BA4\u7559\u7A7A\uFF1A\u672A\u663E\u5F0F\u914D\u7F6E\u65F6\u8DDF\u968F Markdown frontmatter \u7684 lang\uFF0C
    # \u4F7F language_aware_format_config \u7684\u82F1\u6587\u6587\u6863\u5206\u652F\uFF08\u897F\u6587\u5B57\u4F53
    # \u586B\u6EE1\u56DB\u4E2A\u5B57\u4F53\u69FD\uFF09\u5F97\u4EE5\u6309\u6587\u6863\u8BED\u8A00\u81EA\u52A8\u751F\u6548\u3002
    "document_language": "",
    "include_bibliography": True,
    "include_english_captions": True,
    "east_asia_font": "\u5B8B\u4F53",
    "western_font": "Times New Roman",
    "use_east_asia_font_in_english": False,
    "body_size_pt": 12.0,
    "body_line_spacing": 1.5,
    "body_first_line_chars": 2.0,
    "title_size_pt": 16.0,
    "title_line_spacing": 1.5,
    "heading1_size_pt": 16.0,
    "heading2_size_pt": 14.0,
    "heading3_size_pt": 12.0,
    "heading4_size_pt": 12.0,
    "heading_line_spacing": 1.5,
    "table_size_pt": 7.5,
    "table_line_spacing": 1.0,
    "caption_size_pt": 10.5,
    "caption_line_spacing": 1.0,
    "note_size_pt": 7.5,
    "note_line_spacing": 1.0,
    "formula_size_pt": 12.0,
    "margin_top_cm": 2.54,
    "margin_right_cm": 2.54,
    "margin_bottom_cm": 2.54,
    "margin_left_cm": 2.54,
    "thesis_chapter_page_breaks": False,
    "figure_reflow": False,
}

PAGE_MARGIN_SIDES = ("top", "right", "bottom", "left")
FORMAT_NUMERIC_LIMITS: dict[str, tuple[float, float]] = {
    "body_size_pt": (5.0, 36.0),
    "body_line_spacing": (0.8, 3.0),
    "body_first_line_chars": (0.0, 4.0),
    "title_size_pt": (5.0, 36.0),
    "title_line_spacing": (0.8, 3.0),
    "heading1_size_pt": (5.0, 36.0),
    "heading2_size_pt": (5.0, 36.0),
    "heading3_size_pt": (5.0, 36.0),
    "heading4_size_pt": (5.0, 36.0),
    "heading_line_spacing": (0.8, 3.0),
    "table_size_pt": (5.0, 24.0),
    "table_line_spacing": (0.8, 3.0),
    "caption_size_pt": (5.0, 24.0),
    "caption_line_spacing": (0.8, 3.0),
    "note_size_pt": (5.0, 24.0),
    "note_line_spacing": (0.8, 3.0),
    "formula_size_pt": (5.0, 36.0),
    **{f"margin_{side}_cm": (1.0, 5.0) for side in PAGE_MARGIN_SIDES},
}


def load_format_config(raw_json: str | None) -> dict[str, Any]:
    config = copy.deepcopy(DEFAULT_FORMAT_CONFIG)
    if not raw_json:
        return config
    try:
        supplied = json.loads(raw_json)
    except json.JSONDecodeError as exc:
        raise ExportError(f"\u683C\u5F0F\u8BBE\u7F6E JSON \u65E0\u6548\uFF1A{exc}") from exc
    if not isinstance(supplied, dict):
        raise ExportError("\u683C\u5F0F\u8BBE\u7F6E\u5FC5\u987B\u662F JSON \u5BF9\u8C61")
    if "margin_cm" in supplied:
        for side in PAGE_MARGIN_SIDES:
            supplied.setdefault(f"margin_{side}_cm", supplied["margin_cm"])

    for key in ("preset_name", "east_asia_font", "western_font"):
        if key not in supplied:
            continue
        value = str(supplied[key]).strip()
        if not value:
            raise ExportError(f"\u683C\u5F0F\u8BBE\u7F6E {key} \u4E0D\u80FD\u4E3A\u7A7A")
        config[key] = value

    if "document_language" in supplied:
        language = normalize_document_language(str(supplied["document_language"]))
        if language not in {"zh-CN", "en-US"}:
            raise ExportError("\u683C\u5F0F\u8BBE\u7F6E document_language \u5FC5\u987B\u662F zh-CN \u6216 en-US")
        config["document_language"] = language

    for key in (
        "figure_reflow", "include_english_captions", "include_bibliography",
        "thesis_chapter_page_breaks", "use_east_asia_font_in_english",
    ):
        if key in supplied:
            value = supplied[key]
            if not isinstance(value, bool):
                raise ExportError(f"\u683C\u5F0F\u8BBE\u7F6E {key} \u5FC5\u987B\u662F\u5E03\u5C14\u503C")
            config[key] = value

    for key, (minimum, maximum) in FORMAT_NUMERIC_LIMITS.items():
        if key not in supplied:
            continue
        try:
            value = float(supplied[key])
        except (TypeError, ValueError) as exc:
            raise ExportError(f"\u683C\u5F0F\u8BBE\u7F6E {key} \u5FC5\u987B\u662F\u6570\u5B57") from exc
        if not minimum <= value <= maximum:
            raise ExportError(
                f"\u683C\u5F0F\u8BBE\u7F6E {key} \u8D85\u51FA\u5141\u8BB8\u8303\u56F4 {minimum}\u2013{maximum}\uFF1A{value}"
            )
        config[key] = value
    return config


def line_twips(multiplier: float) -> int:
    return int(round(multiplier * 240))


def points_twips(points: float) -> int:
    return int(round(points * 20))


def cm_twips(value: float) -> int:
    return int(round(value / 2.54 * 1440))


def page_margins_cm(config: dict[str, Any]) -> dict[str, float]:
    return {
        side: float(config.get(f"margin_{side}_cm", config.get("margin_cm", 2.54)))
        for side in PAGE_MARGIN_SIDES
    }


def page_margins_twips(config: dict[str, Any]) -> dict[str, int]:
    return {side: cm_twips(value) for side, value in page_margins_cm(config).items()}


def content_width_dxa(config: dict[str, Any]) -> int:
    margins = page_margins_twips(config)
    return 11906 - margins["left"] - margins["right"]


def content_width_emu(config: dict[str, Any]) -> int:
    return int(round(content_width_dxa(config) / 1440 * 914400))


def content_height_dxa(config: dict[str, Any]) -> int:
    margins = page_margins_twips(config)
    return 16838 - margins["top"] - margins["bottom"]


def figure_image_max_height_dxa(config: dict[str, Any]) -> int:
    """Reserve printable height for a caption and a short figure note."""
    reserve = max(
        1440,
        3 * line_twips(float(config["caption_line_spacing"])),
    )
    return max(1440, content_height_dxa(config) - reserve)


def format_config_summary(config: dict[str, Any]) -> str:
    margins = page_margins_cm(config)
    indent_unit = (
        "\u4E2A\u534A\u89D2\u5B57\u7B26"
        if is_english_document_language(config.get("document_language"))
        else "\u4E2A\u5168\u89D2\u5B57"
    )
    return (
        f"{config['preset_name']}\uFF08\u4E2D\u6587 {config['east_asia_font']}\uFF1B"
        f"\u82F1\u6587/\u6570\u5B57 {config['western_font']}\uFF1B"
        f"\u6B63\u6587 {config['body_size_pt']} pt\u3001"
        f"{config['body_line_spacing']} \u500D\u884C\u8DDD\u3001"
        f"\u9996\u884C {config['body_first_line_chars']} {indent_unit}\uFF1B"
        f"\u8868\u683C {config['table_size_pt']} pt\u3001"
        f"{config['table_line_spacing']} \u500D\u884C\u8DDD\uFF1B"
        f"\u56FE\u8868\u9898 {config['caption_size_pt']} pt\uFF1B"
        f"\u56FE\u8868\u6CE8 {config['note_size_pt']} pt\u3001"
        f"{config['note_line_spacing']} \u500D\u884C\u8DDD\uFF1B"
        f"\u9875\u8FB9\u8DDD \u4E0A {margins['top']}\u3001\u4E0B {margins['bottom']}\u3001"
        f"\u5DE6 {margins['left']}\u3001\u53F3 {margins['right']} cm\uFF1B"
        f"\u56FE\u7247\u5206\u9875\u56DE\u586B "
        f"{'\u5F00\u542F' if config['figure_reflow'] else '\u5173\u95ED'}\uFF09"
    )


def configure_console() -> None:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(
                encoding="utf-8",
                errors="replace",
                line_buffering=True,
                write_through=True,
            )
        except Exception:
            pass


def emit_progress(
    percent: int,
    stage: str,
    detail: str = "",
    *,
    level: str = "info",
    stage_key: str = "",
    detail_key: str = "",
    params: dict[str, Any] | None = None,
) -> None:
    payload = {
        "percent": max(0, min(100, int(percent))),
        "stage": stage,
        "detail": detail,
        "level": level,
        "stageKey": stage_key,
        "params": dict(params or {}),
    }
    if detail_key:
        payload["detailKey"] = detail_key
    print(
        "@@MD_EXPORT_PROGRESS@@"
        + json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        flush=True,
    )


def failure_log_path() -> Path:
    configured = os.environ.get("MD_EXPORT_WORD_FAILURE_LOG", "").strip()
    if configured:
        return Path(configured).expanduser().resolve()
    if len(sys.argv) > 1:
        markdown = Path(sys.argv[1]).expanduser().resolve()
        return markdown.with_name(f"{markdown.stem}-\u5BFC\u51FA\u5931\u8D25.log.txt")
    return Path.cwd() / "MD\u5BFC\u51FAWord-\u5BFC\u51FA\u5931\u8D25.log.txt"


def write_failure_log(exc: BaseException, traceback_text: str = "") -> Path | None:
    try:
        path = failure_log_path()
        path.parent.mkdir(parents=True, exist_ok=True)
        lines = [
            "MD Export Word failure report",
            f"Time: {dt.datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",
            f"Error type: {type(exc).__name__}",
            f"Error: {exc}",
            f"Command: {subprocess.list2cmdline(sys.argv)}",
        ]
        if traceback_text:
            lines.extend(["", "Traceback:", traceback_text.rstrip()])
        path.write_text("\\n".join(lines) + "\\n", encoding="utf-8")
        return path
    except Exception as log_error:
        print(f"\u65E0\u6CD5\u5199\u5165\u9519\u8BEF\u65E5\u5FD7\uFF1A{log_error}", file=sys.stderr, flush=True)
        return None


def select_export_mode_gui() -> str | None:
    """Show a small native mode selector when no CLI mode was supplied."""
    if os.name == "nt":
        import ctypes

        message = (
            "\u8BF7\u9009\u62E9 Word \u5BFC\u51FA\u6A21\u5F0F\uFF1A\\n\\n"
            "\u3010\u662F\u3011\u4E25\u683C\u6A21\u5F0F\\n"
            "\u7528\u4E8E\u81EA\u5DF1\u7684\u8BBA\u6587\uFF1BZotero \u7F3A\u5C11\u4EFB\u4E00 citekey \u5C31\u505C\u6B62\u5BFC\u51FA\u3002\\n\\n"
            "\u3010\u5426\u3011\u517C\u5BB9\u6A21\u5F0F\\n"
            "\u7528\u4E8E\u5916\u6765 Markdown\uFF1B\u7F3A\u5931 citekey \u4FDD\u7559\u4E3A\u9192\u76EE\u5360\u4F4D\u7B26\uFF0C"
            "\u5E76\u5199\u5165\u65E5\u5FD7\u3002\\n\\n"
            "\u3010\u53D6\u6D88\u3011\u505C\u6B62\u5BFC\u51FA\u3002"
        )
        result = ctypes.windll.user32.MessageBoxW(  # type: ignore[attr-defined]
            None,
            message,
            "\u9009\u62E9 Markdown \u2192 Word \u5BFC\u51FA\u6A21\u5F0F",
            0x00000003 | 0x00000020 | 0x00010000,
        )
        if result == 6:
            return "strict"
        if result == 7:
            return "compatible"
        return None

    answer = input(
        "\u9009\u62E9\u5BFC\u51FA\u6A21\u5F0F\uFF1A[1] \u4E25\u683C\u6A21\u5F0F [2] \u517C\u5BB9\u6A21\u5F0F [Enter] \u53D6\u6D88\uFF1A"
    ).strip()
    if answer == "1":
        return "strict"
    if answer == "2":
        return "compatible"
    return None


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def find_vault_root(start: Path) -> Path:
    for candidate in (start, *start.parents):
        if (candidate / ".obsidian").is_dir():
            return candidate
    raise ExportError(
        f"\u672A\u627E\u5230 Obsidian \u5E93\u6839\u76EE\u5F55\uFF08\u7F3A\u5C11 .obsidian\uFF09\uFF1A{start}"
    )


def direct(parent: etree._Element, tag: str) -> etree._Element | None:
    for child in parent:
        if child.tag == tag:
            return child
    return None


def get_or_add(parent: etree._Element, tag: str) -> etree._Element:
    found = direct(parent, tag)
    if found is None:
        found = etree.SubElement(parent, tag)
    return found


def remove_direct(parent: etree._Element, tag: str) -> None:
    for child in list(parent):
        if child.tag == tag:
            parent.remove(child)


def set_on_off(parent: etree._Element, name: str, enabled: bool = True) -> None:
    remove_direct(parent, W(name))
    if enabled:
        etree.SubElement(parent, W(name))


def set_fonts(
    rpr: etree._Element,
    *,
    east_asia: str = "\u5B8B\u4F53",
    western: str = "Times New Roman",
) -> None:
    rfonts = get_or_add(rpr, W("rFonts"))
    for attr in (
        "asciiTheme",
        "hAnsiTheme",
        "eastAsiaTheme",
        "cstheme",
    ):
        rfonts.attrib.pop(W(attr), None)
    rfonts.set(W("ascii"), western)
    rfonts.set(W("hAnsi"), western)
    rfonts.set(W("cs"), western)
    rfonts.set(W("eastAsia"), east_asia)


def normalize_document_language(value: str | None) -> str:
    raw = str(value or "").strip().replace("_", "-")
    if not raw:
        return ""
    parts = [part for part in raw.split("-") if part]
    if not parts or not re.fullmatch(r"[A-Za-z]{2,3}", parts[0]):
        return raw
    normalized = [parts[0].lower()]
    for part in parts[1:]:
        if len(part) == 2 and part.isalpha():
            normalized.append(part.upper())
        elif len(part) == 4 and part.isalpha():
            normalized.append(part.title())
        else:
            normalized.append(part)
    language = "-".join(normalized)
    if language == "en":
        return "en-US"
    if language == "zh":
        return "zh-CN"
    return language


def is_english_document_language(value: str | None) -> bool:
    language = normalize_document_language(value)
    return bool(re.match(r"^en(?:-|$)", language, flags=re.IGNORECASE))


def body_first_line_indent_twips(config: dict[str, Any]) -> int:
    """Return a language-aware physical first-line indent.

    Chinese character units use one em each. English character units use a
    half-em each so a value of 2 means two Latin halfwidth characters rather
    than two fullwidth CJK characters.
    """
    character_width = (
        0.5
        if is_english_document_language(config.get("document_language"))
        else 1.0
    )
    return points_twips(
        float(config["body_size_pt"])
        * float(config["body_first_line_chars"])
        * character_width
    )


def language_aware_format_config(
    format_config: dict[str, Any],
    document_language: str | None,
) -> dict[str, Any]:
    """Default to one font in every Word font slot for English documents.

    Word may use the East Asian slot for ASCII punctuation in refreshed Zotero
    fields. English manuscripts default to Western fonts in all slots. The
    format dialog can set a separate East Asian font for mixed-script text.
    """
    effective = copy.deepcopy(format_config)
    # The format dialog supplies an explicit manuscript language.  Keep the
    # Markdown \`\`lang\`\` metadata only as a backwards-compatible fallback for
    # callers that do not provide the new setting.
    configured = normalize_document_language(format_config.get("document_language"))
    language = configured or normalize_document_language(document_language)
    effective["document_language"] = language
    if is_english_document_language(language) and not effective.get("use_east_asia_font_in_english"):
        effective["east_asia_font"] = str(effective["western_font"])
    return effective


BODY_STYLE_NAMES = frozenset({"Normal", "Body Text", "First Paragraph"})
FIRST_LINE_CONFLICTS = (W("firstLineChars"), W("hanging"), W("hangingChars"))


def inherited_body_indents(styles_root: etree._Element) -> Iterable[tuple[str, etree._Element]]:
    """Existing first-line settings in the body style chains and document defaults."""
    styles = {
        style.get(W("styleId")): style
        for style in styles_root.findall(W("style"))
        if style.get(W("type")) == "paragraph"
    }
    scopes = {}
    defaults = styles_root.find("w:docDefaults/w:pPrDefault", NS)
    if defaults is not None:
        scopes[defaults] = "docDefaults"
    for style in styles.values():
        name = style.find(W("name"))
        if name is None or name.get(W("val")) not in BODY_STYLE_NAMES:
            continue
        while style is not None and style not in scopes:
            scopes[style] = style.get(W("styleId"))
            base = style.find(W("basedOn"))
            style = styles.get(base.get(W("val"))) if base is not None else None

    for scope, label in scopes.items():
        indent = scope.find("w:pPr/w:ind", NS)
        if indent is not None and any(
            attr in indent.attrib for attr in (W("firstLine"), *FIRST_LINE_CONFLICTS)
        ):
            yield label, indent


def patch_english_body_style_indents(styles_root: etree._Element, format_config: dict[str, Any]) -> None:
    if not is_english_document_language(format_config.get("document_language")):
        return
    physical = str(body_first_line_indent_twips(format_config))
    for _, indent in inherited_body_indents(styles_root):
        # Word can apply inherited character units even to a paragraph with a direct twip indent.
        for attr in FIRST_LINE_CONFLICTS:
            indent.attrib.pop(attr, None)
        indent.set(W("firstLine"), physical)


def english_body_style_indent_issues(styles_root: etree._Element, format_config: dict[str, Any]) -> list[str]:
    if not is_english_document_language(format_config.get("document_language")):
        return []
    physical = str(body_first_line_indent_twips(format_config))
    return [
        f"{label}: English body indentation must use {physical} twips without character or hanging indents"
        for label, indent in inherited_body_indents(styles_root)
        if indent.get(W("firstLine")) != physical or any(attr in indent.attrib for attr in FIRST_LINE_CONFLICTS)
    ]


INHERITED_FONT_STYLE_NAMES = frozenset(
    {
        "Normal",
        "Default Paragraph Font",
        "Body Text",
        "First Paragraph",
        "Bibliography",
    }
)


def set_inherited_run_language(
    rpr: etree._Element,
    document_language: str | None,
) -> None:
    language = normalize_document_language(document_language)
    if not language:
        return
    lang = get_or_add(rpr, W("lang"))
    if is_english_document_language(language):
        lang.set(W("val"), language)
        lang.set(W("eastAsia"), language)
    elif re.match(r"^zh(?:-|$)", language, flags=re.IGNORECASE):
        lang.set(W("eastAsia"), language)


def patch_inherited_font_defaults(
    styles_root: etree._Element,
    *,
    document_language: str | None,
    format_config: dict[str, Any],
) -> dict[str, Any]:
    """Patch font inheritance used by Word and refreshed Zotero fields."""
    doc_defaults = direct(styles_root, W("docDefaults"))
    if doc_defaults is None:
        doc_defaults = etree.Element(W("docDefaults"))
        styles_root.insert(0, doc_defaults)
    rpr_default = direct(doc_defaults, W("rPrDefault"))
    if rpr_default is None:
        rpr_default = etree.Element(W("rPrDefault"))
        doc_defaults.insert(0, rpr_default)
    rpr = get_or_add(rpr_default, W("rPr"))
    east_asia = str(format_config["east_asia_font"])
    western = str(format_config["western_font"])
    set_fonts(rpr, east_asia=east_asia, western=western)
    set_inherited_run_language(rpr, document_language)

    patched_styles = 0
    for style in styles_root.findall(W("style")):
        name_node = direct(style, W("name"))
        style_name = name_node.get(W("val"), "") if name_node is not None else ""
        if style_name not in INHERITED_FONT_STYLE_NAMES:
            continue
        style_rpr = get_or_add(style, W("rPr"))
        set_fonts(style_rpr, east_asia=east_asia, western=western)
        set_inherited_run_language(style_rpr, document_language)
        patched_styles += 1

    return {
        "document_language": normalize_document_language(document_language),
        "english_all_western_slots": is_english_document_language(document_language) and east_asia == western,
        "east_asia_font": east_asia,
        "western_font": western,
        "styles_patched": patched_styles,
    }


def normalize_zotero_style_id(value: str | None) -> str:
    style = str(value or "").strip()
    if re.fullmatch(r"https?://[^\\s<>\\"]+", style) and not style.startswith("http://www.zotero.org/styles/"):
        return style
    prefix = "http://www.zotero.org/styles/"
    if style.startswith(prefix):
        style = style[len(prefix):]
    if style.lower().endswith(".csl"):
        style = Path(style).stem
    if style == "apa7":
        style = "apa"
    if not re.fullmatch(r"[A-Za-z0-9_.-]+", style):
        return "apa"
    return style or "apa"


def zotero_style_uri(value):
    style = normalize_zotero_style_id(value)
    return style if re.match(r"^https?://", style) else f"http://www.zotero.org/styles/{style}"


def selected_csl_metadata(value, vault_root):
    """Read the real CSL ID; filenames are not reliable Zotero style IDs."""
    csl_path = Path(value).expanduser()
    if not csl_path.is_absolute():
        csl_path = vault_root / csl_path
    if not csl_path.is_file():
        raise ExportError(f"\u6240\u9009\u5F15\u7528\u6837\u5F0F\u4E0D\u5B58\u5728\uFF1A{csl_path}")
    try:
        xml = etree.parse(str(csl_path), etree.XMLParser(resolve_entities=False, no_network=True))
    except etree.XMLSyntaxError as error:
        raise ExportError(f"\u5F15\u7528\u6837\u5F0F XML \u65E0\u6548\uFF1A{csl_path}") from error
    ns = {"csl":"http://purl.org/net/xbiblio/csl"}
    style_id = xml.findtext("csl:info/csl:id", namespaces=ns)
    if not style_id or not re.fullmatch(r"https?://[^\\s<>\\"]+", style_id.strip()):
        raise ExportError(f"\u5F15\u7528\u6837\u5F0F\u7F3A\u5C11\u6709\u6548 CSL ID\uFF1A{csl_path}")
    return csl_path.resolve(), style_id.strip()


def csl_file_language(csl_path):
    """\u8BFB\u53D6 CSL \u6587\u4EF6\u5934\u90E8\u5224\u65AD\u6837\u5F0F\u8BED\u8A00\uFF1Adefault-locale/xml:lang \u4E3A zh-* \u8FD4\u56DE "zh"\u3002"""
    try:
        head = csl_path.read_text(encoding="utf-8", errors="replace")[:3000]
    except OSError:
        return ""
    if re.search('default-locale\\s*=\\s*"zh', head) or re.search(
        'xml:lang\\s*=\\s*"zh', head
    ):
        return "zh"
    return "en"


def zotero_preference_properties(
    custom_root: etree._Element,
) -> list[etree._Element]:
    properties = [
        prop
        for prop in custom_root.findall(CP("property"))
        if re.fullmatch(r"ZOTERO_PREF_\\d+", prop.get("name", ""))
    ]
    return sorted(
        properties,
        key=lambda prop: int(prop.get("name", "").rsplit("_", 1)[1]),
    )


def zotero_preference_text(custom_root: etree._Element) -> str:
    chunks: list[str] = []
    for prop in zotero_preference_properties(custom_root):
        value = prop.find(VT("lpwstr"))
        chunks.append(value.text or "" if value is not None else "")
    return "".join(chunks)


def english_zotero_preferences(style_id: str) -> str:
    root = etree.Element("data")
    root.set("data-version", "3")
    root.set("zotero-version", "5.0.89")
    etree.SubElement(root, "session").set("id", "MDExportWord")
    style = etree.SubElement(root, "style")
    style.set("id", zotero_style_uri(style_id))
    style.set("locale", "en-US")
    style.set("hasBibliography", "1")
    style.set("bibliographyStyleHasBeenSet", "0")
    prefs = etree.SubElement(root, "prefs")
    field_type = etree.SubElement(prefs, "pref")
    field_type.set("name", "fieldType")
    field_type.set("value", "Field")
    return etree.tostring(root, encoding="unicode")


def patch_zotero_document_preferences(
    custom_root: etree._Element | None,
    *,
    document_language: str | None,
    style_id: str | None,
    force: bool = False,
) -> dict[str, Any]:
    """Keep Zotero Refresh on an English CSL style for English exports."""
    if not force and not is_english_document_language(document_language):
        return {"patched": False, "reason": "non-English document"}
    target_style = normalize_zotero_style_id(style_id)
    if custom_root is None:
        return {
            "patched": False,
            "reason": "docProps/custom.xml is missing",
            "style_id": target_style,
        }

    original = zotero_preference_text(custom_root)
    if original:
        try:
            preferences = etree.fromstring(original.encode("utf-8"))
        except etree.XMLSyntaxError:
            preferences = etree.fromstring(
                english_zotero_preferences(target_style).encode("utf-8")
            )
    else:
        preferences = etree.fromstring(
            english_zotero_preferences(target_style).encode("utf-8")
        )

    style = preferences.find("style")
    if style is None:
        style = etree.SubElement(preferences, "style")
    style.set("id", zotero_style_uri(target_style))
    style.set("locale", "en-US" if is_english_document_language(document_language) else "zh-CN")
    style.set("hasBibliography", "1")
    style.set("bibliographyStyleHasBeenSet", "0")
    prefs = preferences.find("prefs")
    if prefs is None:
        prefs = etree.SubElement(preferences, "prefs")
    field_type = next(
        (
            node
            for node in prefs.findall("pref")
            if node.get("name") == "fieldType"
        ),
        None,
    )
    if field_type is None:
        field_type = etree.SubElement(prefs, "pref")
        field_type.set("name", "fieldType")
    field_type.set("value", "Field")

    updated = etree.tostring(preferences, encoding="unicode")
    chunks = [
        updated[index:index + ZOTERO_PREF_CHUNK_SIZE]
        for index in range(0, len(updated), ZOTERO_PREF_CHUNK_SIZE)
    ]
    properties = zotero_preference_properties(custom_root)
    next_pid = max(
        (
            int(prop.get("pid", "1"))
            for prop in custom_root.findall(CP("property"))
            if prop.get("pid", "").isdigit()
        ),
        default=1,
    ) + 1
    for index, chunk in enumerate(chunks, start=1):
        if index <= len(properties):
            prop = properties[index - 1]
            for child in list(prop):
                prop.remove(child)
        else:
            prop = etree.SubElement(custom_root, CP("property"))
            prop.set("fmtid", CUSTOM_PROPERTY_FMTID)
            prop.set("pid", str(next_pid))
            next_pid += 1
        prop.set("name", f"ZOTERO_PREF_{index}")
        etree.SubElement(prop, VT("lpwstr")).text = chunk
    for extra in properties[len(chunks):]:
        custom_root.remove(extra)
    return {
        "patched": original != updated,
        "style_id": target_style,
        "chunks": len(chunks),
    }


ZOTERO_FORMATTED_CITATION_RE = re.compile(
    r'(\\"formattedCitation\\"\\s*:\\s*\\")((?:\\\\.|[^\\"\\\\])*)(\\")'
)


def normalize_english_citation_parentheses(value: str) -> tuple[str, int]:
    updated = value
    count = 0
    for old, new in (
        (r"\\\\uc0\\\\u65288{}", "("),
        (r"\\\\uc0\\\\u65289{}", ")"),
        (r"\\uc0\\u65288{}", "("),
        (r"\\uc0\\u65289{}", ")"),
        (r"\\\\u65288{}", "("),
        (r"\\\\u65289{}", ")"),
        (r"\\u65288{}", "("),
        (r"\\u65289{}", ")"),
        ("\uFF08", "("),
        ("\uFF09", ")"),
    ):
        occurrences = updated.count(old)
        if occurrences:
            updated = updated.replace(old, new)
            count += occurrences
    return updated, count


def normalize_zotero_formatted_citation(code: str) -> tuple[str, int]:
    replacements = 0

    def replace(match: re.Match[str]) -> str:
        nonlocal replacements
        normalized, count = normalize_english_citation_parentheses(
            match.group(2)
        )
        replacements += count
        return match.group(1) + normalized + match.group(3)

    return ZOTERO_FORMATTED_CITATION_RE.sub(replace, code), replacements


def set_xml_text(node: etree._Element, value: str) -> None:
    node.text = value
    if value[:1].isspace() or value[-1:].isspace():
        node.set(f"{{{XML_NS}}}space", "preserve")
    else:
        node.attrib.pop(f"{{{XML_NS}}}space", None)


def redistribute_field_code(
    code_nodes: list[etree._Element],
    code: str,
) -> None:
    remaining = code
    original_lengths = [len(node.text or "") for node in code_nodes]
    for index, node in enumerate(code_nodes):
        if index == len(code_nodes) - 1:
            chunk = remaining
        else:
            chunk = remaining[:original_lengths[index]]
            remaining = remaining[len(chunk):]
        set_xml_text(node, chunk)


def patch_english_zotero_citation_parentheses(
    document: etree._Element,
    *,
    document_language: str | None,
    western_font: str,
) -> dict[str, int]:
    if not is_english_document_language(document_language):
        return {"fields": 0, "field_code": 0, "display": 0}
    fields_patched = 0
    code_replacements = 0
    display_replacements = 0
    for field in field_inventory(document):
        if "ZOTERO_ITEM" not in field["code"].upper():
            continue
        updated_code, replacements = normalize_zotero_formatted_citation(
            field["code"]
        )
        if replacements:
            redistribute_field_code(field["code_nodes"], updated_code)
            code_replacements += replacements
            fields_patched += 1
        for text_node in field["result_nodes"]:
            value = text_node.text or ""
            normalized = value.replace("\uFF08", "(").replace("\uFF09", ")")
            if normalized != value:
                display_replacements += (
                    value.count("\uFF08") + value.count("\uFF09")
                )
                set_xml_text(text_node, normalized)
            if "(" not in normalized and ")" not in normalized:
                continue
            runs = text_node.xpath("ancestor::w:r[1]", namespaces=NS)
            if not runs:
                continue
            rpr = get_or_add(runs[0], W("rPr"))
            set_fonts(rpr, east_asia=western_font, western=western_font)
            fonts = direct(rpr, W("rFonts"))
            if fonts is not None:
                fonts.attrib.pop(W("hint"), None)
    return {
        "fields": fields_patched,
        "field_code": code_replacements,
        "display": display_replacements,
    }


def set_size(rpr: etree._Element, points: float) -> None:
    value = str(int(round(points * 2)))
    get_or_add(rpr, W("sz")).set(W("val"), value)
    get_or_add(rpr, W("szCs")).set(W("val"), value)


def set_run_visual(
    run: etree._Element,
    *,
    points: float | None,
    color: str | None = None,
    underline: str | None = None,
    east_asia: str | None = None,
    western: str | None = None,
) -> None:
    rpr = get_or_add(run, W("rPr"))
    if run.index(rpr) != 0:
        run.remove(rpr)
        run.insert(0, rpr)
    if east_asia is not None or western is not None:
        set_fonts(
            rpr,
            east_asia=east_asia or "\u5B8B\u4F53",
            western=western or "Times New Roman",
        )
    if points is not None:
        set_size(rpr, points)
    if color is not None:
        color_node = get_or_add(rpr, W("color"))
        color_node.set(W("val"), color)
        color_node.attrib.pop(W("themeColor"), None)
    if underline is not None:
        get_or_add(rpr, W("u")).set(W("val"), underline)
    rstyle = direct(rpr, W("rStyle"))
    if rstyle is not None and color is not None:
        rpr.remove(rstyle)


def paragraph_text(paragraph: etree._Element) -> str:
    return "".join(
        text or ""
        for text in paragraph.xpath(".//w:t/text()", namespaces=NS)
    ).strip()


def set_paragraph_style(paragraph: etree._Element, style_id: str) -> None:
    ppr = direct(paragraph, W("pPr"))
    if ppr is None:
        ppr = etree.Element(W("pPr"))
        paragraph.insert(0, ppr)
    pstyle = direct(ppr, W("pStyle"))
    if pstyle is None:
        pstyle = etree.Element(W("pStyle"))
        ppr.insert(0, pstyle)
    pstyle.set(W("val"), style_id)


def set_paragraph_format(
    paragraph: etree._Element,
    *,
    alignment: str,
    before: int,
    after: int,
    line: int,
    first_line: int,
    first_line_chars: float | None = None,
    use_character_indent: bool = True,
    keep_next: bool = False,
    keep_lines: bool = False,
    page_break_before: bool = False,
) -> None:
    ppr = direct(paragraph, W("pPr"))
    if ppr is None:
        ppr = etree.Element(W("pPr"))
        paragraph.insert(0, ppr)

    get_or_add(ppr, W("jc")).set(W("val"), alignment)
    spacing = get_or_add(ppr, W("spacing"))
    spacing.attrib.clear()
    spacing.set(W("before"), str(before))
    spacing.set(W("after"), str(after))
    spacing.set(W("line"), str(line))
    spacing.set(W("lineRule"), "auto")
    indent = get_or_add(ppr, W("ind"))
    indent.attrib.clear()
    indent.set(W("firstLine"), str(first_line))
    if use_character_indent:
        if first_line_chars is None:
            first_line_chars = 2.0 if first_line else 0.0
        indent.set(
            W("firstLineChars"),
            str(int(round(first_line_chars * 100))),
        )
    else:
        indent.attrib.pop(W("firstLineChars"), None)
    set_on_off(ppr, "keepNext", keep_next)
    set_on_off(ppr, "keepLines", keep_lines)
    set_on_off(ppr, "pageBreakBefore", page_break_before)
    set_on_off(ppr, "widowControl", True)


def style_id_map(styles_root: etree._Element) -> dict[str, str]:
    result: dict[str, str] = {}
    for style in styles_root.findall(W("style")):
        name = style.find(W("name"))
        if name is not None and name.get(W("val")):
            result[name.get(W("val"))] = style.get(W("styleId"))
    return result


def get_style_id(styles: dict[str, str], *names: str) -> str:
    for name in names:
        if name in styles:
            return styles[name]
    raise ExportError(f"\u8F93\u51FA Word \u7F3A\u5C11\u6837\u5F0F\uFF1A{names}")


def xml_text_nodes_in_order(root: etree._Element) -> list[etree._Element]:
    return list(root.xpath(".//w:t", namespaces=NS))


def field_inventory(root: etree._Element) -> list[dict[str, Any]]:
    stack: list[dict[str, Any]] = []
    fields: list[dict[str, Any]] = []
    for element in root.iter():
        if element.tag == W("fldChar"):
            kind = element.get(W("fldCharType"))
            if kind == "begin":
                stack.append(
                    {
                        "code": [],
                        "code_nodes": [],
                        "result_nodes": [],
                        "separated": False,
                    }
                )
            elif kind == "separate" and stack:
                stack[-1]["separated"] = True
            elif kind == "end" and stack:
                field = stack.pop()
                field["code"] = "".join(field["code"]).strip()
                fields.append(field)
        elif element.tag == W("instrText") and stack:
            stack[-1]["code"].append(element.text or "")
            stack[-1]["code_nodes"].append(element)
        elif element.tag == W("t") and stack and stack[-1]["separated"]:
            stack[-1]["result_nodes"].append(element)
    return fields


def protected_text_nodes(
    paragraph: etree._Element,
) -> set[etree._Element]:
    protected: set[etree._Element] = set()
    depth = 0
    for element in paragraph.iter():
        if element.tag == W("fldChar"):
            kind = element.get(W("fldCharType"))
            if kind == "begin":
                depth += 1
            elif kind == "end":
                depth = max(depth - 1, 0)
        elif element.tag == W("t") and depth:
            protected.add(element)
    for hyperlink in paragraph.xpath(".//w:hyperlink[@r:id]", namespaces=NS):
        protected.update(hyperlink.xpath(".//w:t", namespaces=NS))
    return protected


CJK_RE = re.compile(r"[\\u3400-\\u9fff\\u3000-\\u303f\\uff00-\\uffef]")
LATINLIKE_RE = re.compile(r"[A-Za-z0-9\u03B4\u0394\u03B1\u03B2\u03B3\u0393\u03BC\xB5\u03A9\u2032\u2033]")
UNIT_RE = re.compile(
    r"(?:km|cm|mm|m|g/cm|g|\u03BCg/g|\xB5g/g|MPa|kPa|Pa|Ma|ppm|STP|\xB0C)\\b",
    re.IGNORECASE,
)
CHINESE_PUNCT = "\uFF0C\u3002\uFF1B\uFF1A\uFF1F\uFF01\u3001\uFF09\u3011\u300D\u300F"
OPEN_PUNCT = "\uFF08\u3010\u300C\u300E"
CLOSE_PUNCT = "\uFF09\u3011\u300D\u300F)]}"


def is_cjk(char: str) -> bool:
    return bool(char and CJK_RE.fullmatch(char))


def is_latinlike(char: str) -> bool:
    return bool(char and LATINLIKE_RE.fullmatch(char))


def normalize_paragraph_text(
    paragraph: etree._Element,
    *,
    role: str,
    skip: bool,
) -> int:
    if skip:
        return 0

    nodes = xml_text_nodes_in_order(paragraph)
    if not nodes:
        return 0
    protected = protected_text_nodes(paragraph)

    items: list[dict[str, Any]] = []
    for node in nodes:
        value = node.text or ""
        for index, char in enumerate(value):
            items.append(
                {
                    "node": node,
                    "index": index,
                    "char": " " if char in ("\\u00a0", "\\u3000") else char,
                    "protected": node in protected,
                    "delete": False,
                }
            )

    caption_delimiter_index: int | None = None
    plain = "".join(item["char"] for item in items)
    if role in {"image_caption", "table_caption"}:
        caption_match = re.match(
            r"^(\u56FE|\u8868)\\s*(\\d+)\\s*[:\uFF1A]?\\s*",
            plain,
        )
        if caption_match:
            kind_start, kind_end = caption_match.span(1)
            number_start, number_end = caption_match.span(2)
            delimiter_candidates = list(
                range(number_end, caption_match.end())
            )
            delimiter_index = next(
                (
                    index
                    for index in delimiter_candidates
                    if items[index]["char"].isspace()
                ),
                delimiter_candidates[0] if delimiter_candidates else None,
            )
            protected_indexes = set(range(kind_start, kind_end))
            protected_indexes.update(range(number_start, number_end))
            if delimiter_index is not None:
                caption_delimiter_index = delimiter_index
                protected_indexes.add(delimiter_index)
                # \u4FDD\u7559\u539F\u6709\u5206\u9694\u7B26\uFF08\u5982 squeeze \u4EA7\u51FA\u7684\u5168\u89D2\u5192\u53F7\uFF09\uFF0C\u4E0D\u518D\u5F3A\u5236\u7A7A\u683C
                if items[delimiter_index]["char"] == ":":
                    items[delimiter_index]["char"] = "\uFF1A"
            for index in range(caption_match.end()):
                if index not in protected_indexes:
                    items[index]["delete"] = True
            plain = "".join(
                item["char"] for item in items if not item["delete"]
            )

    keep_spaces: set[int] = set()
    if role in {"heading2", "heading3", "heading4"}:
        match = re.match(r"^\\d+(?:\\.\\d+)*(\\s+)", plain)
        if match:
            keep_spaces.add(match.start(1))
    if role in {"image_caption", "table_caption"}:
        if caption_delimiter_index is not None:
            keep_spaces.add(caption_delimiter_index)

    changed = 0
    punctuation_map = {
        ",": "\uFF0C",
        ";": "\uFF1B",
        ":": "\uFF1A",
        "?": "\uFF1F",
        "!": "\uFF01",
    }

    for index, item in enumerate(items):
        if item["protected"]:
            continue
        char = item["char"]
        prev_char = items[index - 1]["char"] if index else ""
        next_char = items[index + 1]["char"] if index + 1 < len(items) else ""

        if char == "(" and (is_cjk(prev_char) or is_cjk(next_char)):
            item["char"] = "\uFF08"
            changed += 1
        elif char == ")" and (is_cjk(prev_char) or is_cjk(next_char)):
            item["char"] = "\uFF09"
            changed += 1
        elif char in punctuation_map and (
            is_cjk(prev_char) or is_cjk(next_char)
        ):
            item["char"] = punctuation_map[char]
            changed += 1
        elif char == "." and is_cjk(prev_char):
            item["char"] = "\u3002"
            changed += 1

    for index, item in enumerate(items):
        if item["protected"] or item["char"] != " ":
            continue
        if index in keep_spaces:
            continue

        prev_index = index - 1
        while prev_index >= 0 and items[prev_index]["delete"]:
            prev_index -= 1
        next_index = index + 1
        while next_index < len(items) and items[next_index]["char"] == " ":
            next_index += 1
        prev_char = items[prev_index]["char"] if prev_index >= 0 else ""
        next_char = items[next_index]["char"] if next_index < len(items) else ""
        tail = "".join(entry["char"] for entry in items[next_index : next_index + 12])

        remove = False
        if not prev_char or not next_char:
            remove = True
        elif index + 1 < len(items) and items[index + 1]["char"] == " ":
            remove = True
        elif (
            next_char in CHINESE_PUNCT
            or prev_char in OPEN_PUNCT
            or prev_char in CHINESE_PUNCT
            or (prev_char in CLOSE_PUNCT and is_cjk(next_char))
        ):
            remove = True
        elif prev_char.isdigit() and next_char == "%":
            remove = True
        elif prev_char.isdigit() and UNIT_RE.match(tail):
            remove = False
        elif is_cjk(prev_char) and is_cjk(next_char):
            remove = True
        elif (
            prev_char in ("\u56FE", "\u8868", "\u5F0F", "\u7AE0")
            and next_char.isdigit()
        ):
            # \u4E2D\u6587\u4EA4\u53C9\u5F15\u7528\u524D\u7F00\u4E0E\u7F16\u53F7\u4E4B\u95F4\u4E0D\u7559\u7A7A\u683C\uFF08"\u56FE 1" -> "\u56FE1"\uFF09
            remove = True

        if remove:
            item["delete"] = True
            changed += 1

    by_node: dict[etree._Element, list[str]] = {
        node: [] for node in nodes
    }
    for item in items:
        if not item["delete"]:
            by_node[item["node"]].append(item["char"])

    for node, chars in by_node.items():
        value = "".join(chars)
        node.text = value
        if value[:1].isspace() or value[-1:].isspace():
            node.set(f"{{{XML_NS}}}space", "preserve")
        else:
            node.attrib.pop(f"{{{XML_NS}}}space", None)
    return changed


QUOTE_CHARS = frozenset("\u201C\u201D\u2018\u2019")
OPENING_QUOTE_CHARS = frozenset("\u201C\u2018")


def is_western_context_character(character: str) -> bool:
    return (
        character.isalnum()
        and unicodedata.east_asian_width(character) not in {"W", "F"}
    )


def nearest_context_character(
    value: str,
    *,
    start: int,
    step: int,
) -> str | None:
    index = start + step
    while 0 <= index < len(value):
        character = value[index]
        if character.isalnum():
            return character
        index += step
    return None


def quote_font_role(value: str, index: int) -> str:
    quote = value[index]
    directions = (1, -1) if quote in OPENING_QUOTE_CHARS else (-1, 1)
    for step in directions:
        context = nearest_context_character(value, start=index, step=step)
        if context is not None:
            return (
                "western"
                if is_western_context_character(context)
                else "east_asia"
            )
    return "east_asia"


def paragraph_text_context(
    run: etree._Element,
    text_node: etree._Element,
) -> tuple[str, str]:
    paragraphs = run.xpath("ancestor::w:p[1]", namespaces=NS)
    if not paragraphs:
        return "", ""
    nodes = paragraphs[0].xpath(".//w:t", namespaces=NS)
    try:
        position = nodes.index(text_node)
    except ValueError:
        return "", ""
    before = "".join((node.text or "") for node in nodes[:position])
    after = "".join((node.text or "") for node in nodes[position + 1 :])
    return before, after


def expected_run_fonts(
    run: etree._Element,
    run_text: str,
    *,
    format_config: dict[str, Any],
) -> tuple[str, str]:
    east_asia = str(format_config["east_asia_font"])
    western = str(format_config["western_font"])
    if not run_text or not all(
        character in QUOTE_CHARS for character in run_text
    ):
        return east_asia, western
    text_node = run.find(W("t"))
    if text_node is None:
        return east_asia, east_asia
    before, after = paragraph_text_context(run, text_node)
    contextual_value = f"{before}{run_text}{after}"
    offset = len(before)
    roles = {
        quote_font_role(contextual_value, offset + index)
        for index in range(len(run_text))
    }
    font = western if roles == {"western"} else east_asia
    return font, font


def split_quote_runs(
    root: etree._Element,
    *,
    format_config: dict[str, Any],
) -> int:
    split_count = 0
    runs = list(root.xpath(".//w:r", namespaces=NS))
    for run in runs:
        if run.xpath("./w:instrText|./w:fldChar|./w:drawing", namespaces=NS):
            continue
        text_nodes = run.findall(W("t"))
        if len(text_nodes) != 1:
            continue
        value = text_nodes[0].text or ""
        if not any(char in QUOTE_CHARS for char in value):
            continue
        before, after = paragraph_text_context(run, text_nodes[0])
        contextual_value = f"{before}{value}{after}"
        offset = len(before)
        roles = [
            (
                quote_font_role(contextual_value, offset + index)
                if character in QUOTE_CHARS
                else None
            )
            for index, character in enumerate(value)
        ]
        groups: list[tuple[str, str | None]] = []
        start = 0
        current_role = roles[0]
        for index in range(1, len(value) + 1):
            boundary = index == len(value)
            next_role = roles[index] if not boundary else None
            if boundary or next_role != current_role:
                groups.append((value[start:index], current_role))
                start = index
                current_role = next_role
        if len(groups) == 1:
            rpr = get_or_add(run, W("rPr"))
            font = (
                str(format_config["western_font"])
                if groups[0][1] == "western"
                else str(format_config["east_asia_font"])
            )
            set_fonts(
                rpr,
                east_asia=font,
                western=font,
            )
            continue

        parent = run.getparent()
        position = parent.index(run)
        replacements: list[etree._Element] = []
        for segment, role in groups:
            clone = copy.deepcopy(run)
            clone_text = clone.find(W("t"))
            clone_text.text = segment
            if segment[:1].isspace() or segment[-1:].isspace():
                clone_text.set(f"{{{XML_NS}}}space", "preserve")
            else:
                clone_text.attrib.pop(f"{{{XML_NS}}}space", None)
            if role is not None:
                rpr = get_or_add(clone, W("rPr"))
                if clone.index(rpr) != 0:
                    clone.remove(rpr)
                    clone.insert(0, rpr)
                font = (
                    str(format_config["western_font"])
                    if role == "western"
                    else str(format_config["east_asia_font"])
                )
                set_fonts(
                    rpr,
                    east_asia=font,
                    western=font,
                )
            replacements.append(clone)
        parent.remove(run)
        for offset, clone in enumerate(replacements):
            parent.insert(position + offset, clone)
        split_count += 1
    return split_count


def omit_export_horizontal_rules(node: Any) -> None:
    """Keep Markdown separators in the note, but omit them from Word exports."""
    if isinstance(node, dict):
        for value in node.values():
            omit_export_horizontal_rules(value)
    elif isinstance(node, list):
        node[:] = [item for item in node if not (
            isinstance(item, dict) and item.get("t") == "HorizontalRule"
        )]
        for item in node:
            omit_export_horizontal_rules(item)


def apply_caption_language_defaults(
    ast: dict[str, Any], format_config: dict[str, Any]
) -> None:
    """Localize crossref captions in the export AST, never in the source note.

    The effective export language (including the dialog override) takes priority.
    Explicit manuscript metadata, even an empty delimiter, always wins.
    English and other explicit languages keep Pandoc-crossref's defaults.
    """
    meta = ast.setdefault("meta", {})
    language = normalize_document_language(
        format_config.get("document_language")
        or stringify_metadata(meta.get("lang"))
    )
    if language and language.split("-")[0] != "zh":
        return
    defaults = {
        "figureTitle": "\u56FE",
        "tableTitle": "\u8868",
        "figPrefix": "\u56FE",
        "tblPrefix": "\u8868",
        "titleDelim": " ",
    }
    for key, value in defaults.items():
        meta.setdefault(key, {"t": "MetaString", "c": value})


def inject_metadata(text: str) -> str:
    lines = text.splitlines()
    if lines and lines[0].strip() == "---":
        for index in range(1, len(lines)):
            if lines[index].strip() == "---":
                additions: list[str] = []
                frontmatter = lines[1:index]
                if not any(
                    re.match(r"^\\s*linkReferences\\s*:", line)
                    for line in frontmatter
                ):
                    additions.append("linkReferences: true")
                if not any(
                    re.match(r"^\\s*zotero[-_]client\\s*:", line)
                    for line in frontmatter
                ):
                    additions.append("zotero-client: zotero")
                if not any(
                    re.match(
                        r"^\\s*zotero[-_]author[-_]in[-_]text\\s*:",
                        line,
                        flags=re.IGNORECASE,
                    )
                    for line in frontmatter
                ):
                    additions.append("zotero-author-in-text: true")
                is_english = any(
                    re.match(
                        r"^\\s*lang\\s*:\\s*[\\"']?en(?:[-_][A-Za-z0-9]+)?",
                        line,
                        flags=re.IGNORECASE,
                    )
                    for line in frontmatter
                )
                if is_english and not any(
                    re.match(
                        r"^\\s*zotero[-_]csl[-_]style\\s*:",
                        line,
                        flags=re.IGNORECASE,
                    )
                    for line in frontmatter
                ):
                    # The Word reference template may carry Chinese Zotero
                    # document preferences.  Give the Zotero filter an
                    # explicit English style so a later Refresh cannot restore
                    # full-width citation parentheses.
                    additions.append("zotero-csl-style: apa")
                lines[index:index] = additions
                return "\\n".join(lines) + "\\n"
    return (
        "---\\n"
        "linkReferences: true\\n"
        "zotero-client: zotero\\n"
        "zotero-author-in-text: true\\n"
        "---\\n\\n"
        + text
    )


NOTE_PREFIX_PATTERN = re.compile(
    r"^(?:(?:\u6CE8|\u5907\u6CE8)\\s*[\uFF1A:]|(?:notes?)\\s*[\uFF1A:])",
    flags=re.IGNORECASE,
)


def is_note_paragraph_text(text: str) -> bool:
    return bool(NOTE_PREFIX_PATTERN.match(text.strip()))


def visible_markdown_heading(text: str) -> str:
    value = re.sub(r"\\s+#+\\s*$", "", text.strip())
    # Inline HTML such as CO<sub>2</sub> is invisible in Word; strip the tags
    # so the expected title matches the exported paragraph text ("CO2").
    value = re.sub(r"</?[A-Za-z][A-Za-z0-9-]*(?:\\s[^<>]*)?/?>", "", value)
    return re.sub(r"[*_\`~]", "", value).strip()


def is_chinese_abstract_heading(text: str) -> bool:
    return bool(re.fullmatch(r"(?:\u4E2D\u6587\\s*)?\u6458\\s*\u8981\\s*[:\uFF1A]?", text.strip()))


def suppress_frontmatter_title_when_h1_exists(
    text: str,
) -> tuple[str, str, bool]:
    """Use the opening manuscript title when metadata would duplicate it."""
    lines = text.splitlines()
    frontmatter_end: int | None = None
    body_start = 0
    if lines and lines[0].strip() == "---":
        for index in range(1, len(lines)):
            if lines[index].strip() == "---":
                frontmatter_end = index
                body_start = index + 1
                break

    document_title = ""
    heading_index: int | None = None
    fence = ""
    fence_length = 0
    in_comment: str | bool = False
    in_math = False
    for index in range(body_start, len(lines)):
        line = lines[index]
        delimiter = re.match(r"^ {0,3}(\`{3,}|~{3,})(.*)$", line)
        if fence:
            if delimiter:
                marker, tail = delimiter.groups()
                if marker[0] == fence and len(marker) >= fence_length and not tail.strip():
                    fence = ""
            continue
        if in_math:
            if line.strip() == "$$":
                in_math = False
            continue
        if in_comment or "<!--" in line or "%%" in line:
            if in_comment:
                if in_comment in line:
                    in_comment = False
            elif "<!--" in line:
                in_comment = False if "-->" in line.split("<!--", 1)[1] else "-->"
            elif line.count("%%") % 2:
                in_comment = "%%"
            continue
        if delimiter:
            marker, _ = delimiter.groups()
            fence, fence_length = marker[0], len(marker)
            continue
        if line.strip() == "$$":
            in_math = True
            continue
        match = re.match(r"^ {0,3}#\\s+(.+?)\\s*$", line)
        if match:
            document_title = visible_markdown_heading(match.group(1))
            heading_index = index
            break
    metadata_title = ""
    if frontmatter_end is not None:
        for line in lines[1:frontmatter_end]:
            match = re.match(
                r"^\\s*title\\s*:\\s*(.*?)\\s*$",
                line,
                flags=re.IGNORECASE,
            )
            if match and match.group(1) not in ("", "|", ">", "|-", ">-"):
                metadata_title = match.group(1).strip().strip("\\"'")
                break
    section_heading = (
        re.match(r"^(?:\u7B2C\\s*[\u96F6\u3007\u4E00\u4E8C\u4E09\u56DB\u4E94\u516D\u4E03\u516B\u4E5D\u5341\u767E\u5343\\d]+\\s*[\u7AE0\u8282\u7BC7\u90E8]|chapter\\s*(?:\\d+|[ivxlcdm]+\\b))", document_title, re.I)
        or re.match(r"^\\d{1,3}(?:\\.\\d+)*(?:\\s+|[.\uFF0E\u3001)\uFF09]\\s*)(?=[^\\W\\d_])", document_title)
        or is_chinese_abstract_heading(document_title)
        or re.fullmatch(r"(?:\u82F1\u6587\\s*\u6458\\s*\u8981|(?:english\\s+)?abstract)\\s*[:\uFF1A]?", document_title, re.I)
        or re.fullmatch(r"\u5F15\u8A00|introduction|\u7EEA\u8BBA|\u80CC\u666F|background|\u65B9\u6CD5|methods|\u7ED3\u679C|results|\u8BA8\u8BBA|discussion|\u7ED3\u8BBA|conclusions?|\u76EE\u5F55|contents|\u81F4\u8C22|acknowledg(?:e)?ments|\u53C2\u8003\u6587\u732E|references?|bibliography", document_title, re.I)
    )
    if not metadata_title or heading_index is None or (section_heading and document_title.casefold() != metadata_title.casefold()):
        return text, metadata_title, False

    title_content = re.sub(r"^ {0,3}#\\s+", "", lines[heading_index])
    title_content = re.sub(r"\\s+#+\\s*$", "", title_content)
    lines[heading_index:heading_index + 1] = [
        '::: {custom-style="Title"}', title_content, ':::',
    ]
    removed = False
    for index in range(1, frontmatter_end):
        if re.match(r"^\\s*title\\s*:", lines[index], flags=re.IGNORECASE):
            del lines[index]
            removed = True
            break
    suffix = "\\n" if text.endswith("\\n") else ""
    return "\\n".join(lines) + suffix, document_title, removed


def count_ast_note_paragraphs(ast: dict[str, Any]) -> int:
    return sum(
        1
        for node in walk_ast(ast)
        if node.get("t") in {"Para", "Plain"}
        and is_note_paragraph_text(stringify_inlines(node.get("c", [])))
    )


def convert_obsidian_image_embeds(text: str) -> str:
    pattern = re.compile(r"!\\[\\[([^\\]|]+)(?:\\|([^\\]]+))?\\]\\]")

    def replace(match: re.Match[str]) -> str:
        target = match.group(1).strip()
        size = (match.group(2) or "").strip()
        attr = ""
        if size and size.isdigit():
            attr = f'{{width="{size}px"}}'
        return f"![]({target}){attr}"

    return pattern.sub(replace, text)


def normalize_markdown_citation_spacing(text: str) -> tuple[str, int]:
    """Remove ordinary spaces around bracketed citations in prose.

    The source Markdown remains untouched; this operates only on the temporary
    export copy. Fenced code blocks are excluded.
    """
    lines = text.splitlines()
    in_fence = False
    changes = 0
    output: list[str] = []
    fence_pattern = re.compile(r"^\\s*(\`\`\`+|~~~+)")
    for line in lines:
        if fence_pattern.match(line):
            in_fence = not in_fence
            output.append(line)
            continue
        if in_fence:
            output.append(line)
            continue
        line, before_count = re.subn(
            r"(?<=[\\u3400-\\u9fff\uFF0C\u3002\uFF1B\uFF1A\uFF1F\uFF01\u3001])[ \\t]+(?=\\[@[^\\]\\r\\n]+\\])",
            "",
            line,
        )
        line, marked_before_count = re.subn(
            r"(?<=[\\u3400-\\u9fff\uFF0C\u3002\uFF1B\uFF1A\uFF1F\uFF01\u3001])[ \\t]+(?=\\[\\[@[^\\]\\r\\n]+\\]\\]\\{\\.mark\\})",
            "",
            line,
        )
        line, after_count = re.subn(
            r"(\\[@[^\\]\\r\\n]+\\])[ \\t]+(?=[\\u3400-\\u9fff\uFF0C\u3002\uFF1B\uFF1A\uFF1F\uFF01\u3001])",
            r"\\1",
            line,
        )
        changes += before_count + marked_before_count + after_count
        output.append(line)
    return "\\n".join(output) + ("\\n" if text.endswith("\\n") else ""), changes


def normalize_css_color(value: str) -> str | None:
    """Return a six-digit RGB value for a supported CSS color."""
    candidate = value.strip().lower()
    hex_match = re.fullmatch(r"#([0-9a-f]{3}|[0-9a-f]{6})", candidate)
    if hex_match:
        digits = hex_match.group(1)
        if len(digits) == 3:
            digits = "".join(character * 2 for character in digits)
        return digits.upper()
    rgb_match = re.fullmatch(
        r"rgb\\(\\s*(\\d{1,3})\\s*,\\s*(\\d{1,3})\\s*,\\s*(\\d{1,3})\\s*\\)",
        candidate,
    )
    if rgb_match:
        channels = [int(channel) for channel in rgb_match.groups()]
        if all(0 <= channel <= 255 for channel in channels):
            return "".join(f"{channel:02X}" for channel in channels)
    return CSS_NAMED_COLORS.get(candidate)


def css_mark_background_color(attributes: str) -> str | None:
    """Extract an exact, Word-compatible background color from mark attrs."""
    style_match = re.search(
        r"\\bstyle\\s*=\\s*(?:\\"([^\\"]*)\\"|'([^']*)'|([^\\s>]+))",
        attributes,
        flags=re.IGNORECASE,
    )
    if not style_match:
        return None
    style = next(
        (group for group in style_match.groups() if group is not None),
        "",
    )
    colors: list[str] = []
    for declaration in style.split(";"):
        if ":" not in declaration:
            continue
        property_name, property_value = declaration.split(":", 1)
        if property_name.strip().lower() not in {
            "background",
            "background-color",
        }:
            continue
        value = property_value.strip()
        color = normalize_css_color(value)
        if color is None and value:
            color = normalize_css_color(value.split()[0])
        if color is not None:
            colors.append(color)
    return colors[-1] if colors else None


def custom_mark_style_id(color: str) -> str:
    return CUSTOM_MARK_STYLE_PREFIX + color.upper()


def custom_mark_color_from_style_id(style_id: str) -> str | None:
    match = re.fullmatch(
        re.escape(CUSTOM_MARK_STYLE_PREFIX) + r"([0-9A-Fa-f]{6})",
        style_id,
    )
    return match.group(1).upper() if match else None


def normalize_html_mark_highlights(text: str) -> tuple[str, int]:
    """Convert HTML marks to Word-safe Pandoc highlight representations.

    Uncolored \`\`<mark>\`\` spans become native \`\`==mark==\`\` spans and therefore
    use Word's standard yellow highlighter.  A supported CSS background color
    becomes a Pandoc custom-style span whose exact RGB fill is materialized in
    the final DOCX. Fenced code blocks are intentionally excluded.
    """
    lines = text.splitlines()
    in_fence = False
    changes = 0
    output: list[str] = []
    fence_pattern = re.compile(r"^\\s*(\`\`\`+|~~~+)")
    mark_pattern = re.compile(
        r"<mark\\b(?P<attributes>[^>]*)>(?P<content>.*?)</mark>",
        flags=re.IGNORECASE,
    )

    def replace_mark(match: re.Match[str]) -> str:
        content = match.group("content")
        color = css_mark_background_color(match.group("attributes"))
        if color is None:
            return f"[{content}]{{.mark}}"
        return (
            f"[{content}]"
            f'{{custom-style="{custom_mark_style_id(color)}"}}'
        )

    for line in lines:
        if fence_pattern.match(line):
            in_fence = not in_fence
            output.append(line)
            continue
        if in_fence:
            output.append(line)
            continue
        line, line_changes = mark_pattern.subn(replace_mark, line)
        changes += line_changes
        output.append(line)
    return "\\n".join(output) + ("\\n" if text.endswith("\\n") else ""), changes


def normalize_markdown_highlights(text: str) -> tuple[str, int]:
    """Convert Markdown \`\`==...==\`\` marks to nestable Pandoc spans.

    Pandoc's mark delimiter parser leaves literal delimiters behind when
    marked text contains a custom HTML-derived span. Bracketed spans support
    the same mark class while allowing nested custom colors. Delimiters inside
    fenced code, inline code, or TeX math are left untouched.
    """
    lines = text.splitlines()
    in_fence = False
    output: list[str] = []
    changes = 0
    fence_pattern = re.compile(r"^\\s*(\`\`\`+|~~~+)")

    for line in lines:
        if fence_pattern.match(line):
            in_fence = not in_fence
            output.append(line)
            continue
        if in_fence:
            output.append(line)
            continue

        delimiters: list[int] = []
        index = 0
        code_ticks = 0
        math_dollars = 0
        while index < len(line):
            if line[index] == "\`":
                end = index + 1
                while end < len(line) and line[end] == "\`":
                    end += 1
                run_length = end - index
                if code_ticks == 0:
                    code_ticks = run_length
                elif code_ticks == run_length:
                    code_ticks = 0
                index = end
                continue
            if code_ticks:
                index += 1
                continue
            if line[index] == "$":
                end = index + 1
                while end < len(line) and line[end] == "$":
                    end += 1
                run_length = end - index
                if math_dollars == 0:
                    math_dollars = run_length
                elif math_dollars == run_length:
                    math_dollars = 0
                index = end
                continue
            if not math_dollars and line.startswith("==", index):
                delimiters.append(index)
                index += 2
                continue
            index += 1

        if len(delimiters) % 2:
            output.append(line)
            continue

        if not delimiters:
            output.append(line)
            continue

        pieces: list[str] = []
        cursor = 0
        for delimiter_index in range(0, len(delimiters), 2):
            opening = delimiters[delimiter_index]
            closing = delimiters[delimiter_index + 1]
            pieces.append(line[cursor:opening])
            pieces.append("[")
            pieces.append(line[opening + 2:closing])
            pieces.append("]{.mark}")
            cursor = closing + 2
        pieces.append(line[cursor:])
        output.append("".join(pieces))
        changes += len(delimiters)

    return "\\n".join(output) + ("\\n" if text.endswith("\\n") else ""), changes


def normalize_markdown_range_tildes(text: str) -> tuple[str, int]:
    r"""Escape bare \`\`~\`\` range separators Pandoc would pair as subscripts.

    Chinese manuscripts write numeric ranges as \`\`0.05%~0.1%\uFF08500~1000 ppm\uFF09\`\`.
    Pandoc's subscript extension consumes \`\`~...~\`\` whenever no whitespace
    lies between the two tildes, so that sentence exports with \`\`0.1%\uFF08500\`\`
    shrunk into a subscript and both separators gone. Escape tildes that sit
    between a digit-or-percent and a digit so deliberate letter-led subscripts
    (\`\`N~2~\`\`, \`\`O~2~\`\`, \`\`eta~He~\`\`) keep rendering as real subscripts, while
    numeric ranges stay literal. Metadata, code fences, inline code and math
    are left untouched, and already-escaped \`\`\\~\`\` is never double-escaped.
    """
    lines = text.splitlines()
    fence_char = ""
    fence_length = 0
    in_math = False
    in_metadata = bool(lines and lines[0].strip() == "---")
    fence_pattern = re.compile(r"^ {0,3}(\`{3,}|~{3,})")
    output: list[str] = []
    changes = 0

    for index, line in enumerate(lines):
        if in_metadata:
            if index and line.strip() in {"---", "..."}:
                in_metadata = False
            output.append(line)
            continue
        if fence_char:
            if re.fullmatch(
                rf" {{0,3}}{re.escape(fence_char)}{{{fence_length},}}[ \\t]*",
                line,
            ):
                fence_char = ""
            output.append(line)
            continue
        if line.strip() == "$$":
            in_math = not in_math
            output.append(line)
            continue
        if in_math:
            output.append(line)
            continue
        fence = fence_pattern.match(line)
        if fence:
            fence_char = fence.group(1)[0]
            fence_length = len(fence.group(1))
            output.append(line)
            continue

        escape_at: set[int] = set()
        code_ticks = 0
        math_dollars = 0
        cursor = 0
        while cursor < len(line):
            char = line[cursor]
            if char == "\`":
                end = cursor + 1
                while end < len(line) and line[end] == "\`":
                    end += 1
                run_length = end - cursor
                if code_ticks == 0:
                    code_ticks = run_length
                elif code_ticks == run_length:
                    code_ticks = 0
                cursor = end
                continue
            if code_ticks:
                cursor += 1
                continue
            if char == "$":
                end = cursor + 1
                while end < len(line) and line[end] == "$":
                    end += 1
                run_length = end - cursor
                if math_dollars == 0:
                    math_dollars = run_length
                elif math_dollars == run_length:
                    math_dollars = 0
                cursor = end
                continue
            if math_dollars:
                cursor += 1
                continue
            if (
                char == "~"
                and cursor > 0
                and line[cursor - 1] in "0123456789%"
                and cursor + 1 < len(line)
                and line[cursor + 1] in "0123456789"
            ):
                escape_at.add(cursor)
            cursor += 1

        if escape_at:
            pieces: list[str] = []
            for position, character in enumerate(line):
                if position in escape_at:
                    pieces.append("\\\\")
                pieces.append(character)
            line = "".join(pieces)
            changes += len(escape_at)
        output.append(line)

    newline = "\\r\\n" if "\\r\\n" in text else "\\n"
    return newline.join(output) + (newline if text.endswith("\\n") else ""), changes


def previous_nonempty(lines: list[str], index: int) -> str:
    for cursor in range(index - 1, -1, -1):
        if lines[cursor].strip():
            return lines[cursor].strip()
    return ""


def next_nonempty(lines: list[str], index: int) -> str:
    for cursor in range(index + 1, len(lines)):
        if lines[cursor].strip():
            return lines[cursor].strip()
    return ""


def label_numbered_equations(text: str) -> tuple[str, list[int]]:
    lines = text.splitlines()
    delimiter_indexes = [
        index
        for index, line in enumerate(lines)
        if re.match(r"^\\$\\$\\s*$", line.strip())
        or re.match(r"^\\$\\$\\s+\\{#eq:[^}]+\\}\\s*$", line.strip())
    ]
    if len(delimiter_indexes) % 2:
        raise ExportError("Markdown \u884C\u95F4\u516C\u5F0F\u7684 $$ \u5206\u9694\u7B26\u6570\u91CF\u4E0D\u662F\u5076\u6570")

    assigned: list[int] = []
    replacements: dict[int, list[str]] = {}
    for pair in range(0, len(delimiter_indexes), 2):
        opening = delimiter_indexes[pair]
        closing = delimiter_indexes[pair + 1]
        before = previous_nonempty(lines, opening)
        inline_label = re.match(
            r"^\\$\\$\\s+\\{#eq:([^}]+)\\}\\s*$",
            lines[closing].strip(),
        )
        standalone_label = None
        if closing + 1 < len(lines):
            standalone_label = re.match(
                r"^\\{#eq:([^}]+)\\}\\s*$",
                lines[closing + 1].strip(),
            )
        existing_label = inline_label or standalone_label
        after_index = closing + 1 if standalone_label else closing
        after = next_nonempty(lines, after_index)
        number: int | None = None
        equation_source = "\\n".join(lines[opening + 1 : closing])
        explicit_tags = re.findall(
            r"\\\\tag\\s*\\{\\s*(\\d+)\\s*\\}", equation_source
        )
        if explicit_tags:
            number = int(explicit_tags[-1])
            for index in range(opening + 1, closing):
                lines[index] = re.sub(
                    r"\\\\tag\\s*\\{\\s*\\d+\\s*\\}",
                    "",
                    lines[index],
                ).rstrip()
        else:
            match_after = re.match(r"^\u5F0F[\uFF08(](\\d+)[\uFF09)]\u4E2D", after)
            if match_after:
                number = int(match_after.group(1))
            else:
                matches_before = re.findall(
                    r"(?:\u89C1\u5F0F|\u5F0F)[\uFF08(](\\d+)[\uFF09)]", before
                )
                if matches_before:
                    number = int(matches_before[-1])
        if existing_label and number is None:
            number = max(assigned, default=0) + 1
        if inline_label:
            replacements[closing] = ["$$", f"{{#eq:{inline_label.group(1)}}}"]
        if number is not None and number not in assigned:
            if not existing_label:
                replacements[closing] = ["$$", f"{{#eq:paperbell-{number}}}"]
            assigned.append(number)

    for closing in sorted(replacements, reverse=True):
        lines[closing : closing + 1] = replacements[closing]
        label_index = closing + 1
        if label_index + 1 >= len(lines) or lines[label_index + 1].strip():
            lines.insert(label_index + 1, "")
    return "\\n".join(lines) + "\\n", assigned


def prepare_markdown(
    source: str, *, vault_root: Path | None = None, md_parent: Path | None = None
) -> tuple[str, dict[str, Any]]:
    prepared, document_title, frontmatter_title_suppressed = (
        suppress_frontmatter_title_when_h1_exists(source)
    )
    prepared = inject_metadata(prepared)
    prepared = convert_obsidian_image_embeds(prepared)
    prepared, image_space_changes = normalize_markdown_image_spacing(
        prepared, vault_root=vault_root, md_parent=md_parent
    )
    prepared, html_mark_changes = normalize_html_mark_highlights(prepared)
    prepared, markdown_mark_changes = normalize_markdown_highlights(prepared)
    prepared, citation_space_changes = normalize_markdown_citation_spacing(
        prepared
    )
    prepared, range_tilde_changes = normalize_markdown_range_tildes(prepared)
    prepared, equation_numbers = label_numbered_equations(prepared)
    return prepared, {
        "equation_numbers": equation_numbers,
        "citation_space_changes": citation_space_changes,
        "image_space_changes": image_space_changes,
        "html_mark_changes": html_mark_changes,
        "markdown_mark_changes": markdown_mark_changes,
        "range_tilde_changes": range_tilde_changes,
        "document_title": document_title,
        "frontmatter_title_suppressed": frontmatter_title_suppressed,
    }


def filter_english_caption_blocks(ast: dict[str, Any], config: dict[str, Any]) -> int:
    """Omit only bilingual EN caption Divs, before citation inventory/filtering.

    Work on Pandoc's parsed tree so code examples and enclosing landscape Divs
    stay intact. English manuscripts always retain their primary captions.
    """
    if config.get("include_english_captions", True) or is_english_document_language(config.get("document_language")):
        return 0
    count = 0

    def visit(value: Any) -> None:
        nonlocal count
        if isinstance(value, list):
            retained = []
            for item in value:
                if isinstance(item, dict) and item.get("t") == "Div":
                    attrs = item["c"][0]
                    style = dict(attrs[2]).get("custom-style", "").strip().casefold()
                    if style in {"figure caption en", "table caption en"}:
                        count += 1
                        continue
                visit(item)
                retained.append(item)
            value[:] = retained
        elif isinstance(value, dict):
            for child in value.values():
                visit(child)

    visit(ast.get("blocks", []))
    return count


def walk_ast(node: Any) -> Iterable[dict[str, Any]]:
    if isinstance(node, dict):
        yield node
        for value in node.values():
            yield from walk_ast(value)
    elif isinstance(node, list):
        for value in node:
            yield from walk_ast(value)


def visible_highlight_inventory(
    ast: dict[str, Any],
) -> tuple[int, Counter[str]]:
    """Count rendered, non-whitespace characters under effective marks.

    Nested Pandoc spans style a text run once; citations, math, images, code,
    and raw OpenXML do not become ordinary marked Word text. Whitespace is
    omitted because the DOCX typography pass may normalize it without
    changing the highlighted content.
    """
    mark_count = 0
    custom_counts: Counter[str] = Counter()
    excluded = {"Cite", "Code", "Image", "Math", "RawInline"}

    def visit(
        node: Any,
        *,
        marked: bool = False,
        custom_color: str | None = None,
    ) -> None:
        nonlocal mark_count
        if isinstance(node, list):
            for value in node:
                visit(value, marked=marked, custom_color=custom_color)
            return
        if not isinstance(node, dict):
            return
        kind = node.get("t")
        if kind in excluded:
            return
        content = node.get("c")
        if kind == "Span" and isinstance(content, list) and len(content) == 2:
            attributes = content[0]
            classes = attributes[1] if isinstance(attributes, list) else []
            key_values = (
                dict(attributes[2])
                if isinstance(attributes, list) and len(attributes) > 2
                else {}
            )
            own_color = custom_mark_color_from_style_id(
                key_values.get("custom-style", "")
            )
            visit(
                content[1],
                marked=marked or "mark" in classes,
                custom_color=own_color or custom_color,
            )
            return
        if kind == "Str":
            length = sum(
                not character.isspace()
                for character in str(content or "")
            )
            if marked:
                mark_count += length
            if custom_color:
                custom_counts[custom_color] += length
            return
        if kind in {"Space", "SoftBreak", "LineBreak"}:
            return
        if isinstance(content, (list, dict)):
            visit(content, marked=marked, custom_color=custom_color)

    visit(ast.get("blocks", []))
    return mark_count, custom_counts


def pandoc_ast(
    pandoc: Path,
    markdown: Path,
    *,
    cwd: Path,
    resource_path: str,
) -> dict[str, Any]:
    command = [
        str(pandoc),
        str(markdown),
        "--from",
        MARKDOWN_INPUT_FORMAT,
        "--to",
        "json",
        "--resource-path",
        resource_path,
    ]
    result = subprocess.run(
        command,
        cwd=cwd,
        text=True,
        encoding="utf-8",
        errors="replace",
        capture_output=True,
    )
    if result.returncode:
        raise ExportError(
            "Pandoc \u65E0\u6CD5\u89E3\u6790 Markdown\uFF1A\\n"
            + (result.stderr or result.stdout)
        )
    return json.loads(result.stdout)


def load_citekey_aliases(ast: dict[str, Any]) -> dict[str, str]:
    """Read document-local Zotero citekey aliases from Pandoc metadata."""
    meta = ast.get("meta", {})
    entry = meta.get("zotero-citekey-aliases")
    if entry is None:
        return {}
    if (
        not isinstance(entry, dict)
        or entry.get("t") != "MetaMap"
        or not isinstance(entry.get("c"), dict)
    ):
        raise ExportError(
            "zotero-citekey-aliases \u5FC5\u987B\u662F YAML \u6620\u5C04\uFF1A\u65E7\u952E: \u6587\u732E\u5E93\u73B0\u6709\u952E"
        )

    aliases: dict[str, str] = {}
    for source, value in entry["c"].items():
        if not isinstance(source, str) or not source.strip():
            raise ExportError("zotero-citekey-aliases \u4E2D\u5B58\u5728\u7A7A\u65E7\u952E")
        if not isinstance(value, dict):
            raise ExportError(
                f"zotero-citekey-aliases \u4E2D @{source} \u7684\u76EE\u6807\u952E\u683C\u5F0F\u65E0\u6548"
            )
        if value.get("t") == "MetaString":
            target = value.get("c")
        elif value.get("t") == "MetaInlines":
            inlines = value.get("c", [])
            target = (
                inlines[0].get("c")
                if len(inlines) == 1 and inlines[0].get("t") == "Str"
                else None
            )
        else:
            target = None
        if not isinstance(target, str) or not target.strip():
            raise ExportError(
                f"zotero-citekey-aliases \u4E2D @{source} \u7684\u76EE\u6807\u952E\u5FC5\u987B\u662F\u7EAF\u5B57\u7B26\u4E32"
            )
        if source == target:
            raise ExportError(f"zotero-citekey-aliases \u4E2D @{source} \u6307\u5411\u81EA\u8EAB")
        if re.match(r"^(?:fig|tbl|eq|sec|lst):", source, re.IGNORECASE) or re.match(
            r"^(?:fig|tbl|eq|sec|lst):", target, re.IGNORECASE
        ):
            raise ExportError("\u56FE\u3001\u8868\u3001\u516C\u5F0F\u548C\u7AE0\u8282\u7B49\u4EA4\u53C9\u5F15\u7528\u4E0D\u80FD\u8BBE\u7F6E\u4E3A Zotero citekey \u522B\u540D")
        aliases[source] = target

    resolved: dict[str, str] = {}
    for source in aliases:
        target = aliases[source]
        seen = {source}
        while target in aliases:
            if target in seen:
                raise ExportError(
                    f"zotero-citekey-aliases \u5B58\u5728\u5FAA\u73AF\u6620\u5C04\uFF1A@{source}"
                )
            seen.add(target)
            target = aliases[target]
        resolved[source] = target
    return resolved


def apply_citekey_aliases(
    ast: dict[str, Any], aliases: dict[str, str]
) -> dict[str, str]:
    """Map only Zotero citation IDs in the export AST; leave Markdown intact."""
    used: dict[str, str] = {}
    if not aliases:
        return used
    for node in walk_ast(ast):
        if node.get("t") != "Cite":
            continue
        for citation in node.get("c", [[], []])[0]:
            source = citation.get("citationId", "")
            if source in aliases:
                citation["citationId"] = aliases[source]
                used[source] = aliases[source]
    ast.get("meta", {}).pop("zotero-citekey-aliases", None)
    return used


def _dedupe_figure_alt_cites(node: Any) -> None:
    # pandoc Figure \u8282\u70B9: c = [attr, caption, blocks]
    # caption \u4E0E\u5185\u90E8 Image \u7684 alt \u5404\u542B\u540C\u4E00\u4EFD inline(\u542B Cite),\u904D\u5386
    # \u65F6\u540C\u4E00\u56FE\u9898\u5F15\u7528\u88AB\u8BA1\u6570\u4E24\u6B21\u3002\u6E05\u7A7A Figure \u5185\u90E8\u6240\u6709 Image \u7684 alt \u526F\u672C,
    # \u53EA\u4FDD\u7559 caption \u4E00\u4EFD;Image \u8DEF\u5F84\u5B57\u6BB5(c[2])\u4E0D\u52A8,\u56FE\u7247\u7EDF\u8BA1\u4E0D\u53D7\u5F71\u54CD\u3002
    if isinstance(node, dict):
        if node.get("t") == "Figure":
            c = node.get("c")
            if isinstance(c, list) and len(c) >= 3:
                def _clear_img_alt(sub: Any) -> None:
                    if isinstance(sub, dict):
                        if sub.get("t") == "Image":
                            cc = sub.get("c")
                            if isinstance(cc, list) and len(cc) >= 2:
                                cc[1] = []
                            return
                        for v in sub.values():
                            _clear_img_alt(v)
                    elif isinstance(sub, list):
                        for v in sub:
                            _clear_img_alt(v)
                _clear_img_alt(c[2])
            return
        for v in node.values():
            _dedupe_figure_alt_cites(v)
    elif isinstance(node, list):
        for v in node:
            _dedupe_figure_alt_cites(v)


def normalize_markdown_image_spacing(
    text: str, *, vault_root: Path | None = None, md_parent: Path | None = None
) -> tuple[str, int]:
    """Isolate standalone images in the temporary export copy.

    Pandoc needs paragraph boundaries to create figures with visible captions.
    Preserve existing blank lines and skip metadata, code and display math.
    """
    lines = text.splitlines()
    image_lines: set[int] = set()
    path_changes = 0
    fence_char = ""
    fence_length = 0
    in_math = False
    in_metadata = bool(lines and lines[0].strip() == "---")
    image_pattern = re.compile(
        r"^( {0,3}!\\[.*\\]\\()(.+)(\\)(?:[ \\t]*\\{[^}]*\\})?[ \\t]*)$"
    )
    for index, line in enumerate(lines):
        if in_metadata:
            if index and line.strip() in {"---", "..."}:
                in_metadata = False
            continue
        if fence_char:
            if re.fullmatch(
                rf" {{0,3}}{re.escape(fence_char)}{{{fence_length},}}[ \\t]*",
                line,
            ):
                fence_char = ""
            continue
        if line.strip() == "$$":
            in_math = not in_math
            continue
        if in_math:
            continue
        fence = re.match(r"^ {0,3}(\`{3,}|~{3,})", line)
        if fence:
            fence_char = fence.group(1)[0]
            fence_length = len(fence.group(1))
            continue
        match = image_pattern.fullmatch(line)
        if not match:
            continue
        image_lines.add(index)
        start, destination, end = match.groups()
        if (
            vault_root is not None
            and md_parent is not None
            and re.search(r"[()]", destination)
            and not destination.startswith("<")
        ):
            image = resolve_image(destination, vault_root=vault_root, md_parent=md_parent)
            if image is not None and image.is_file():
                lines[index] = start + destination.replace("(", "%28").replace(")", "%29") + end
                path_changes += 1

    attached_attributes = {
        index + 1 for index in image_lines
        if index + 1 < len(lines)
        and re.fullmatch(r"[ \\t]*\\{#fig:[^{}\\s]+(?:[ \\t]+[^{}]*)?\\}[ \\t]*", lines[index + 1])
        and lines[index].rstrip().endswith(")")
    }
    output: list[str] = []
    changes = 0
    for index, line in enumerate(lines):
        if index in attached_attributes:
            continue
        if index + 1 in attached_attributes:
            line = line.rstrip() + lines[index + 1].strip()
            changes += 1
        # Insert once per boundary, including between two adjacent images.
        if (
            index
            and (index in image_lines or index - 1 in image_lines
                 or index - 1 in attached_attributes)
            and lines[index - 1].strip()
            and line.strip()
        ):
            output.append("")
            changes += 1
        output.append(line)
    newline = "\\r\\n" if "\\r\\n" in text else "\\n"
    return newline.join(output) + (newline if text.endswith("\\n") else ""), changes + path_changes


def ast_inventory(ast: dict[str, Any]) -> dict[str, Any]:
    ast = copy.deepcopy(ast)
    _dedupe_figure_alt_cites(ast)
    citation_clusters = 0
    author_in_text_clusters = 0
    citekeys: list[str] = []
    image_targets: list[str] = []
    math_count = 0
    display_math_count = 0
    table_count = 0
    highlight_chars, custom_highlight_chars = visible_highlight_inventory(ast)
    headers: list[str] = []

    for node in walk_ast(ast):
        kind = node.get("t")
        content = node.get("c")
        if kind == "Cite":
            # Pandoc parses @fig:..., @tbl:... and @eq:... as Cite nodes
            # before pandoc-crossref handles them.  They are document
            # cross-references, not Zotero citekeys, and must never be sent to
            # Better BibTeX.
            zotero_citations = [
                citation
                for citation in content[0]
                if not re.match(
                    r"^(?:fig|tbl|eq|sec|lst):",
                    citation.get("citationId", ""),
                    re.IGNORECASE,
                )
            ]
            if zotero_citations:
                citation_clusters += 1
                if any(
                    citation.get("citationMode", {}).get("t") == "AuthorInText"
                    for citation in zotero_citations
                ):
                    author_in_text_clusters += 1
                for citation in zotero_citations:
                    citekeys.append(citation["citationId"])
        elif kind == "Image":
            image_targets.append(content[2][0])
        elif kind == "Math":
            math_count += 1
            math_kind = content[0].get("t")
            if math_kind == "DisplayMath":
                display_math_count += 1
        elif kind == "Table":
            table_count += 1
        elif kind == "Header":
            level = content[0]
            text = stringify_inlines(content[2])
            headers.append(f"{level}:{text}")

    return {
        "citation_clusters": citation_clusters,
        "author_in_text_clusters": author_in_text_clusters,
        "citekeys": sorted(set(citekeys)),
        "image_targets": image_targets,
        "math_count": math_count,
        "display_math_count": display_math_count,
        "table_count": table_count,
        "highlight_chars": highlight_chars,
        "custom_highlight_chars": dict(sorted(custom_highlight_chars.items())),
        "headers": headers,
        "document_language": stringify_metadata(
            ast.get("meta", {}).get("lang")
        ),
        "zotero_csl_style": stringify_metadata(
            ast.get("meta", {}).get("zotero-csl-style")
            or ast.get("meta", {}).get("zotero_csl_style")
        ),
        "caption_titles": {
            "figure": stringify_metadata(
                ast.get("meta", {}).get("figureTitle")
            ),
            "table": stringify_metadata(
                ast.get("meta", {}).get("tableTitle")
            ),
        },
    }


def unresolved_citation_cluster_count(
    ast: dict[str, Any],
    missing_citekeys: list[str],
) -> int:
    missing = set(missing_citekeys)
    if not missing:
        return 0
    count = 0
    for node in walk_ast(ast):
        if node.get("t") != "Cite":
            continue
        citations = node.get("c", [[], []])[0]
        zotero_ids = {
            citation.get("citationId", "")
            for citation in citations
            if not re.match(
                r"^(?:fig|tbl|eq|sec|lst):",
                citation.get("citationId", ""),
                re.IGNORECASE,
            )
        }
        if zotero_ids & missing:
            count += 1
    return count


def text_to_inlines(text: str) -> list[dict[str, Any]]:
    inlines: list[dict[str, Any]] = []
    for part in re.split(r"(\\s+)", text):
        if not part:
            continue
        if part.isspace():
            inlines.append({"t": "Space"})
        else:
            inlines.append({"t": "Str", "c": part})
    return inlines


def citation_placeholder_text(citations: list[dict[str, Any]]) -> str:
    values: list[str] = []
    author_in_text = len(citations) == 1 and (
        citations[0].get("citationMode", {}).get("t") == "AuthorInText"
    )
    for citation in citations:
        prefix = stringify_inlines(citation.get("citationPrefix", []))
        suffix = stringify_inlines(citation.get("citationSuffix", []))
        value = f"@{citation.get('citationId', '')}"
        if prefix:
            value = f"{prefix} {value}"
        if suffix:
            value = f"{value}, {suffix}"
        values.append(value)
    joined = "; ".join(values)
    return joined if author_in_text else f"[{joined}]"


def split_missing_citations_in_ast(
    ast: dict[str, Any],
    missing_citekeys: list[str],
) -> dict[str, Any]:
    """Keep known citations live while turning only missing items into text."""
    missing = set(missing_citekeys)
    if not missing:
        return ast

    def rewrite(value: Any) -> Any:
        if isinstance(value, list):
            rewritten: list[Any] = []
            for item in value:
                if isinstance(item, dict) and item.get("t") == "Cite":
                    citations = item.get("c", [[], []])[0]
                    unresolved = [
                        citation
                        for citation in citations
                        if citation.get("citationId", "") in missing
                    ]
                    if unresolved:
                        resolved = [
                            citation
                            for citation in citations
                            if citation.get("citationId", "") not in missing
                        ]
                        if resolved:
                            rewritten.append(
                                {
                                    "t": "Cite",
                                    "c": [
                                        resolved,
                                        text_to_inlines(
                                            citation_placeholder_text(resolved)
                                        ),
                                    ],
                                }
                            )
                            rewritten.append({"t": "Space"})
                        rewritten.extend(
                            text_to_inlines(
                                citation_placeholder_text(unresolved)
                            )
                        )
                        continue
                rewritten.append(rewrite(item))
            return rewritten
        if isinstance(value, dict):
            return {key: rewrite(child) for key, child in value.items()}
        return value

    return rewrite(copy.deepcopy(ast))


def stringify_inlines(node: Any) -> str:
    pieces: list[str] = []
    for part in walk_ast(node):
        if part.get("t") == "Str":
            pieces.append(part.get("c", ""))
        elif part.get("t") in ("Space", "SoftBreak", "LineBreak"):
            pieces.append(" ")
    return "".join(pieces).strip()


def stringify_metadata(node: Any) -> str:
    if not isinstance(node, dict):
        return ""
    if node.get("t") == "MetaString":
        return str(node.get("c", "")).strip()
    return stringify_inlines(node)


def is_bibliography_heading(text: str) -> bool:
    return bool(re.fullmatch(
        r"(?:\\d+(?:[.\uFF0E-]\\d+)*[.\uFF0E\u3001)]?\\s*)?"
        r"(?:\u53C2\u8003\u6587\u732E|\u5F15\u7528\u6587\u732E|\u53C2\u8003\u4E66\u76EE|\u53C2\u8003\u8D44\u6599|references?|bibliography|works cited|literature cited)\\s*[:\uFF1A]?",
        " ".join(text.split()), flags=re.IGNORECASE,
    ))


def prepare_bibliography(ast: dict[str, Any], format_config: dict[str, Any]) -> bool:
    """Find the authored bibliography before rendering Word and preserve later sections."""
    blocks = ast["blocks"]
    include = format_config.get("include_bibliography", True)
    heading_ranges = []
    for index, block in enumerate(blocks):
        if heading_ranges and index < heading_ranges[-1][1]:
            continue
        if block.get("t") != "Header" or not is_bibliography_heading(stringify_inlines(block["c"][2])):
            continue
        level = block["c"][0]
        end = next((i for i in range(index + 1, len(blocks))
                    if blocks[i].get("t") == "Header" and blocks[i]["c"][0] <= level), len(blocks))
        heading_ranges.append((index, end))
    if not include:
        for index, end in reversed(heading_ranges):
            del blocks[index:end]
        blocks[:] = [block for block in blocks if block.get("t") != "Div" or block["c"][0][0] != "refs"]
        return False

    heading = {
        "t": "Header",
        "c": [1, ["", ["unnumbered"], []], [{
            "t": "Str", "c": "Reference" if is_english_document_language(format_config.get("document_language")) else "\u53C2\u8003\u6587\u732E"
        }]],
    }
    manual = False
    for index, end in reversed(heading_ranges):
        entries = [block for block in blocks[index + 1:end]
                   if block.get("t") != "Div" or block["c"][1]]
        manual |= bool(entries)
        blocks[index + 1:end] = [
            {"t": "Div", "c": [["", [], [["custom-style", "Bibliography"]]], entries]}
        ] if entries else []
    if heading_ranges:
        return not manual
    for index, block in enumerate(blocks):
        if block.get("t") == "Div" and block["c"][0][0] == "refs":
            if not block["c"][1]:
                blocks[index] = heading
                return True
            block["c"][0][2].append(["custom-style", "Bibliography"])
            blocks.insert(index, heading)
            return False
    blocks.append(heading)
    return True


DEFAULT_CAPTION_TITLES = {
    "figure": ("\u56FE", "Fig.", "Figure"),
    "table": ("\u8868", "Table"),
}


def caption_title_candidates(
    source_inventory: dict[str, Any],
    caption_kind: str,
) -> tuple[str, ...]:
    configured = str(
        source_inventory.get("caption_titles", {}).get(caption_kind, "")
    ).strip()
    candidates = [
        configured,
        *DEFAULT_CAPTION_TITLES[caption_kind],
    ]
    return tuple(dict.fromkeys(value for value in candidates if value))


def valid_caption_text(text: str, titles: tuple[str, ...]) -> bool:
    title_pattern = "|".join(
        re.escape(title) for title in sorted(titles, key=len, reverse=True)
    )
    return bool(
        re.match(
            rf"^(?:{title_pattern})\\s*\\d+(?:[.\\-\u2014\u2013]\\d+)*(?:[.:\uFF1A]\\s*|\\s+)\\S",
            text,
            flags=re.IGNORECASE,
        )
    )


def mark_manual_captions(blocks: list[dict[str, Any]]) -> None:
    """Preserve literal, adjacent captions before crossref expands @fig:/@tbl:.

    At this stage a hand-written "\u56FE1 Title" is still distinct from a
    paragraph starting with a Cite, even with linkReferences disabled.
    """
    for index, block in enumerate(blocks):
        if block["t"] == "Div":
            attrs, children = block["c"]
            if "custom-style" not in dict(attrs[2]):
                mark_manual_captions(children)
        if block["t"] not in {"Figure", "Table"}:
            continue
        figure = block["t"] == "Figure"
        titles = DEFAULT_CAPTION_TITLES["figure" if figure else "table"]
        style = "Image Caption" if figure else "Table Caption"
        # A pair of bilingual captions can follow a figure or flank a table.
        directions = (1,) if figure else (-1, 1)
        for step in directions:
            for distance in (1, 2):
                pos = index + step * distance
                if not 0 <= pos < len(blocks) or blocks[pos]["t"] != "Para":
                    break
                para = blocks[pos]
                if not valid_caption_text(stringify_inlines(para["c"]), titles):
                    break
                blocks[pos] = {
                    "t": "Div",
                    "c": [["", [], [["custom-style", style]]], [para]],
                }


def resolve_image(
    target: str,
    *,
    vault_root: Path,
    md_parent: Path,
) -> Path | None:
    if re.match(r"^(?:https?|data):", target, re.IGNORECASE):
        return None
    clean = target.split("#", 1)[0].strip().strip("<>")
    clean = urllib.parse.unquote(clean)
    if clean.startswith("file://"):
        clean = urllib.parse.urlparse(clean).path
    path = Path(clean)
    candidates = (
        [path] if path.is_absolute() else [vault_root / path, md_parent / path]
    )
    for candidate in candidates:
        if candidate.is_file():
            return candidate.resolve()
    return candidates[0].resolve()


def check_images(
    targets: list[str],
    *,
    vault_root: Path,
    md_parent: Path,
) -> tuple[list[Path], list[str]]:
    resolved: list[Path] = []
    missing: list[str] = []
    for target in targets:
        path = resolve_image(
            target, vault_root=vault_root, md_parent=md_parent
        )
        if path is None:
            continue
        if not path.is_file():
            missing.append(f"{target} -> {path}")
        else:
            resolved.append(path)
    return resolved, missing


_DIRECT_BBT_OPENER = urllib.request.build_opener(
    urllib.request.ProxyHandler({})
)


def _open_bbt_url(url: str, *, timeout: float = 12.0):
    """Reach Better BibTeX on loopback without using configured HTTP proxies."""
    return _DIRECT_BBT_OPENER.open(url, timeout=timeout)


def bbt_fetch_chunk(citekeys: list[str]) -> dict[str, Any]:
    request = {
        "jsonrpc": "2.0",
        "method": "item.pandoc_filter",
        "params": {
            "style": "apa",
            "asCSL": True,
            "citekeys": citekeys,
        },
        "id": 1,
    }
    encoded = urllib.parse.quote(
        json.dumps(request, ensure_ascii=False, separators=(",", ":"))
    )
    url = (
        "http://127.0.0.1:23119/better-bibtex/json-rpc?" + encoded
    )
    try:
        with _open_bbt_url(url, timeout=12) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except Exception as exc:
        raise ExportError(
            "\u65E0\u6CD5\u8FDE\u63A5 Zotero Better BibTeX\u3002\u8BF7\u5148\u542F\u52A8 Zotero\uFF0C\u5E76\u786E\u8BA4 "
            "Better BibTeX JSON-RPC \u53EF\u7528\u3002\\n"
            f"\u539F\u59CB\u9519\u8BEF\uFF1A{exc}"
        ) from exc
    if payload.get("error"):
        raise ExportError(
            "Zotero Better BibTeX \u8FD4\u56DE\u9519\u8BEF\uFF1A"
            + str(payload["error"].get("message", payload["error"]))
        )
    return payload.get("result", {})


def check_citekeys(citekeys: list[str]) -> tuple[list[str], list[str]]:
    if not citekeys:
        return [], []
    missing: list[str] = []
    duplicates: list[str] = []
    for start in range(0, len(citekeys), 25):
        chunk = citekeys[start : start + 25]
        result = bbt_fetch_chunk(chunk)
        errors = result.get("errors", {})
        items = result.get("items", {})
        resolved_keys = set(items)
        for item in items.values():
            if not isinstance(item, dict):
                continue
            for field in ("id", "citation-key", "citekey"):
                resolved_key = item.get(field)
                if isinstance(resolved_key, str) and resolved_key:
                    resolved_keys.add(resolved_key)
        for key in chunk:
            if key in errors:
                if errors[key] == 0:
                    missing.append(key)
                else:
                    duplicates.append(key)
            elif key not in resolved_keys:
                missing.append(key)
    return missing, duplicates


def bbt_search(citekey: str) -> list[dict[str, Any]]:
    request = {
        "jsonrpc": "2.0",
        "method": "item.search",
        "params": [citekey],
        "id": 1,
    }
    encoded = urllib.parse.quote(
        json.dumps(request, ensure_ascii=False, separators=(",", ":"))
    )
    url = "http://127.0.0.1:23119/better-bibtex/json-rpc?" + encoded
    try:
        with _open_bbt_url(url, timeout=12) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except Exception as exc:
        raise ExportError(
            f"\u65E0\u6CD5\u8BFB\u53D6\u91CD\u590D citekey @{citekey} \u7684 Zotero \u6761\u76EE\uFF1A{exc}"
        ) from exc
    if payload.get("error"):
        raise ExportError(
            f"\u67E5\u8BE2\u91CD\u590D citekey @{citekey} \u5931\u8D25\uFF1A{payload['error']}"
        )
    result = payload.get("result", [])
    return result if isinstance(result, list) else []


def zotero_numeric_item_id(uri: str) -> int | None:
    item_key = uri.rstrip("/").rsplit("/", 1)[-1]
    database = Path.home() / "Zotero" / "zotero.sqlite"
    if not database.is_file():
        return None
    connection: sqlite3.Connection | None = None
    try:
        database_uri = database.resolve().as_uri() + "?mode=ro&immutable=1"
        connection = sqlite3.connect(database_uri, uri=True)
        row = connection.execute(
            "SELECT itemID FROM items WHERE key = ?", (item_key,)
        ).fetchone()
        return int(row[0]) if row else None
    except Exception:
        return None
    finally:
        if connection is not None:
            connection.close()


def duplicate_record_fingerprint(record: dict[str, Any]) -> tuple[str, ...]:
    doi = str(record.get("DOI", "")).strip().lower()
    title = re.sub(
        r"\\s+",
        " ",
        str(record.get("title", "")).strip().lower(),
    )
    issued = record.get("issued", {})
    date_parts = issued.get("date-parts", []) if isinstance(issued, dict) else []
    year = ""
    if date_parts and date_parts[0]:
        year = str(date_parts[0][0])
    return doi, title, year


def resolve_exact_duplicate_citekeys(
    citekeys: list[str],
) -> dict[str, dict[str, Any]]:
    """Resolve only bibliographically identical duplicate Zotero records.

    The Markdown citekey remains unchanged.  A temporary copy of zotero.lua is
    supplied one chosen record, including its stable Zotero URI, so Word gets a
    normal refreshable field.  Conflicting records remain a hard failure.
    """
    forced: dict[str, dict[str, Any]] = {}
    for citekey in citekeys:
        records = [
            record
            for record in bbt_search(citekey)
            if record.get("citation-key") == citekey
            or record.get("citekey") == citekey
        ]
        if len(records) < 2:
            raise ExportError(
                f"@{citekey} \u88AB\u62A5\u544A\u4E3A\u91CD\u590D\uFF0C\u4F46\u65E0\u6CD5\u53D6\u5F97\u4E24\u4E2A\u5019\u9009\u6761\u76EE"
            )
        fingerprints = {
            duplicate_record_fingerprint(record) for record in records
        }
        dois = {fingerprint[0] for fingerprint in fingerprints if fingerprint[0]}
        same_doi = len(dois) == 1 and all(
            fingerprint[0] for fingerprint in fingerprints
        )
        same_title_year = len(
            {(fingerprint[1], fingerprint[2]) for fingerprint in fingerprints}
        ) == 1
        if not (same_doi or same_title_year):
            raise ExportError(
                f"Zotero citekey @{citekey} \u5BF9\u5E94\u4E0D\u540C\u6587\u732E\uFF0C"
                "\u65E0\u6CD5\u5B89\u5168\u81EA\u52A8\u9009\u62E9\uFF1B\u8BF7\u5148\u5728 Zotero \u4E2D\u4FEE\u6B63"
            )

        selected = copy.deepcopy(records[0])
        uri = str(selected.pop("id", "")).strip()
        if not uri.startswith("http://zotero.org/"):
            raise ExportError(
                f"@{citekey} \u7684\u5019\u9009\u6761\u76EE\u7F3A\u5C11\u7A33\u5B9A Zotero URI"
            )
        numeric_id = zotero_numeric_item_id(uri)
        item_key = uri.rstrip("/").rsplit("/", 1)[-1]
        selected.pop("library", None)
        selected.pop("citekey", None)
        selected["id"] = citekey
        authors = selected.get("author", [])
        first_family = ""
        if authors and isinstance(authors[0], dict):
            first_family = str(authors[0].get("family", ""))
        selected["custom"] = {
            "itemID": numeric_id if numeric_id is not None else item_key,
            "uri": uri,
            "author": (first_family + "\u7B49") if first_family else "",
        }
        forced[citekey] = selected
    return forced


def make_resolved_zotero_filter(
    source: Path,
    target: Path,
    forced_items: dict[str, dict[str, Any]],
) -> Path:
    if not forced_items:
        return source
    lua = source.read_text(encoding="utf-8")
    marker = "  state.fetched = response.result\\n"
    if lua.count(marker) != 1:
        raise ExportError("\u65E0\u6CD5\u4E3A\u5F53\u524D zotero.lua \u6CE8\u5165\u91CD\u590D\u6761\u76EE\u89E3\u6790")
    payload = json.dumps(
        forced_items, ensure_ascii=False, separators=(",", ":")
    )
    if "]==]" in payload:
        raise ExportError("\u91CD\u590D\u6761\u76EE\u6570\u636E\u5305\u542B\u65E0\u6CD5\u5B89\u5168\u5199\u5165 Lua \u7684\u5B9A\u754C\u7B26")
    injection = (
        marker
        + "  local codex_forced = json.decode([==["
        + payload
        + "]==])\\n"
        + "  for citekey, itemData in pairs(codex_forced) do\\n"
        + "    state.fetched.errors[citekey] = nil\\n"
        + "    state.fetched.items[citekey] = itemData\\n"
        + "  end\\n"
    )
    target.write_text(lua.replace(marker, injection), encoding="utf-8")
    return target


_MARKDOWN_ESCAPED_PUNCTUATION = re.compile(
    r"""\\\\([!"#$%&'()*+,\\-./:;<=>?@\\[\\]^_\`{|}~\\\\])"""
)


def script_visible_text(value: str) -> str:
    """Return the text that Pandoc renders inside an HTML sub/sup tag."""
    text = re.sub(r"<[^>]+>", "", value)
    text = _MARKDOWN_ESCAPED_PUNCTUATION.sub(r"\\1", text)
    return html.unescape(text)


def source_script_counts(markdown: str) -> dict[str, int]:
    return {
        "subscript_tags": len(
            re.findall(r"(?is)<\\s*sub(?:\\s+[^>]*)?>", markdown)
        ),
        "superscript_tags": len(
            re.findall(r"(?is)<\\s*sup(?:\\s+[^>]*)?>", markdown)
        ),
        "subscript_chars": sum(
            len(script_visible_text(value))
            for value in re.findall(
                r"(?is)<\\s*sub(?:\\s+[^>]*)?>(.*?)<\\s*/\\s*sub\\s*>",
                markdown,
            )
        ),
        "superscript_chars": sum(
            len(script_visible_text(value))
            for value in re.findall(
                r"(?is)<\\s*sup(?:\\s+[^>]*)?>(.*?)<\\s*/\\s*sup\\s*>",
                markdown,
            )
        ),
    }


def patch_section(
    document_root: etree._Element,
    *,
    format_config: dict[str, Any],
) -> None:
    margins = page_margins_twips(format_config)
    for sect_pr in document_root.xpath(".//w:sectPr", namespaces=NS):
        pg_sz = get_or_add(sect_pr, W("pgSz"))
        pg_sz.attrib.clear()
        pg_sz.set(W("w"), "11906")
        pg_sz.set(W("h"), "16838")
        pg_mar = get_or_add(sect_pr, W("pgMar"))
        pg_mar.attrib.clear()
        for side, margin in margins.items():
            pg_mar.set(W(side), str(margin))
        pg_mar.set(W("header"), "720")
        pg_mar.set(W("footer"), "720")
        pg_mar.set(W("gutter"), "0")
        pg_num = get_or_add(sect_pr, W("pgNumType"))
        pg_num.set(W("start"), "1")
        remove_direct(sect_pr, W("lnNumType"))
        remove_direct(sect_pr, W("titlePg"))


def patch_settings(settings_root: etree._Element) -> None:
    for tag in ("evenAndOddHeaders", "trackRevisions", "updateFields"):
        remove_direct(settings_root, W(tag))


def paragraph_is_latin_only(paragraph: etree._Element) -> bool:
    """True when the paragraph text is dominated by Latin letters.

    GB/T 7714 bilingual styles localize the author connector of English
    entries to Chinese characters ("\u548C"/"\u7B49"), so a lone CJK character
    does not make an entry Chinese: such entries stay well below a small
    CJK share while Chinese entries are dominated by CJK. The share is
    taken over alphabetic characters only, so digits and DOIs do not
    dilute it. The bare Zotero bibliography field still holds its
    \`\`<Bibliography: Do Zotero Refresh>\`\` placeholder; such paragraphs
    are field containers rather than entries, so they keep the default
    two-Chinese-character hanging indent.
    """
    joined = "".join(paragraph.xpath(".//w:t/text()", namespaces=NS))
    if not joined.strip() or "<Bibliography:" in joined:
        return False
    letters = sum(char.isalpha() for char in joined)
    if letters == 0:
        return False
    cjk_letters = sum(
        "\u3400" <= char <= "\u9FFF" or "\uF900" <= char <= "\uFAFF"
        for char in joined
    )
    return cjk_letters / letters < 0.08


def set_bibliography_indent(
    ppr: etree._Element,
    *,
    points: float,
    hanging_chars: int = 200,
) -> None:
    """Word paragraph dialog: left/right 0, hanging indent, justified, and
    Latin text allowed to break in the middle of a word.

    \`\`hanging_chars\`\` is in hundredths of a character unit. Chinese
    entries hang two Chinese characters (200); entries written purely in
    Latin script hang two English characters, which is one character
    unit (100) because one Chinese character is as wide as two Latin
    characters.

    Bibliography entries end in long DOIs/URLs; without wordWrap=0 Word
    cannot break them inside the word, so the justified line either
    overflows the right margin or stretches CJK gaps across the line.
    """
    # OOXML CT_PPr order requires wordWrap before spacing/ind/jc. Existing
    # children may already be out of order; insert before the earliest one.
    word_wrap = direct(ppr, W("wordWrap"))
    if word_wrap is None:
        word_wrap = etree.Element(W("wordWrap"))
        following = [
            node
            for tag in ("spacing", "ind", "contextualSpacing", "jc")
            if (node := direct(ppr, W(tag))) is not None
        ]
        if following:
            min(following, key=ppr.index).addprevious(word_wrap)
        else:
            ppr.append(word_wrap)
    word_wrap.set(W("val"), "0")
    indent = get_or_add(ppr, W("ind"))
    indent.attrib.clear()
    for name in ("left", "right", "leftChars", "rightChars"):
        indent.set(W(name), "0")
    indent.set(W("hangingChars"), str(hanging_chars))
    # Physical fallback for readers that do not implement character indents.
    em_width = hanging_chars / 100
    indent.set(W("hanging"), str(int(round(points * em_width * 20))))


def patch_bibliography_indents(document, styles_root, *, format_config):
    styles = style_id_map(styles_root)
    style_id = get_style_id(styles, "Bibliography")
    points = float(format_config["body_size_pt"])
    for style in styles_root.findall(W("style")):
        if style.get(W("styleId")) == style_id:
            set_bibliography_indent(get_or_add(style, W("pPr")), points=points)
    for paragraph in document.iter(W("p")):
        ppr = paragraph.find(W("pPr"))
        pstyle = ppr.find(W("pStyle")) if ppr is not None else None
        if pstyle is not None and pstyle.get(W("val")) == style_id:
            # \u4E2D\u82F1\u6587\u6761\u76EE\u5206\u5F00\uFF1A\u4E2D\u6587\u6761\u76EE\u60AC\u6302 2 \u4E2A\u4E2D\u6587\u5B57\u7B26\uFF0C\u7EAF\u897F\u6587\u6761\u76EE
            # \u60AC\u6302 2 \u4E2A\u82F1\u6587\u5B57\u7B26\uFF08\u4E00\u4E2A\u4E2D\u6587\u5B57\u7B26\u5BBD\uFF09\u3002
            hanging_chars = (
                100 if paragraph_is_latin_only(paragraph) else 200
            )
            set_bibliography_indent(
                ppr, points=points, hanging_chars=hanging_chars
            )


def insert_bibliography_field(
    document_root: etree._Element,
    *,
    bibliography_style_id: str,
    format_config: dict[str, Any],
) -> bool:
    body = document_root.find(W("body"))
    if body is None:
        raise ExportError("\u8F93\u51FA Word \u7F3A\u5C11\u6B63\u6587 body")
    reference_heading: etree._Element | None = None
    for child in list(body):
        if child.tag == W("p") and is_bibliography_heading(paragraph_text(child)):
            reference_heading = child
            break
    if reference_heading is None:
        raise ExportError("\u8F93\u51FA Word \u4E2D\u672A\u627E\u5230\u201C\u53C2\u8003\u6587\u732E\u201D\u6807\u9898")

    paragraph = etree.Element(W("p"))
    ppr = etree.SubElement(paragraph, W("pPr"))
    etree.SubElement(ppr, W("pStyle")).set(
        W("val"), bibliography_style_id
    )
    set_paragraph_format(
        paragraph,
        alignment="both",
        before=0,
        after=0,
        line=line_twips(float(format_config["body_line_spacing"])),
        first_line=0,
    )

    begin = etree.SubElement(paragraph, W("r"))
    etree.SubElement(begin, W("fldChar")).set(W("fldCharType"), "begin")
    code_run = etree.SubElement(paragraph, W("r"))
    code = etree.SubElement(code_run, W("instrText"))
    code.set(f"{{{XML_NS}}}space", "preserve")
    code.text = (
        ' ADDIN ZOTERO_BIBL {"uncited":[],"omitted":[],"custom":[]} '
        "CSL_BIBLIOGRAPHY "
    )
    separate = etree.SubElement(paragraph, W("r"))
    etree.SubElement(separate, W("fldChar")).set(
        W("fldCharType"), "separate"
    )
    result_run = etree.SubElement(paragraph, W("r"))
    rpr = etree.SubElement(result_run, W("rPr"))
    set_fonts(
        rpr,
        east_asia=str(format_config["east_asia_font"]),
        western=str(format_config["western_font"]),
    )
    set_size(rpr, float(format_config["body_size_pt"]))
    text = etree.SubElement(result_run, W("t"))
    text.text = "<Bibliography: Do Zotero Refresh>"
    end = etree.SubElement(paragraph, W("r"))
    etree.SubElement(end, W("fldChar")).set(W("fldCharType"), "end")
    reference_heading.addnext(paragraph)
    return True


def set_cell_borders(
    cell: etree._Element,
    *,
    first_row: bool,
    last_row: bool,
) -> None:
    tcpr = direct(cell, W("tcPr"))
    if tcpr is None:
        tcpr = etree.Element(W("tcPr"))
        cell.insert(0, tcpr)
    remove_direct(tcpr, W("tcBorders"))
    borders = etree.SubElement(tcpr, W("tcBorders"))
    for side in ("top", "left", "bottom", "right", "insideH", "insideV"):
        border = etree.SubElement(borders, W(side))
        if side == "top" and first_row:
            border.set(W("val"), "single")
            border.set(W("sz"), "12")
            border.set(W("color"), "000000")
        elif side == "bottom" and (first_row or last_row):
            border.set(W("val"), "single")
            border.set(W("sz"), "6" if first_row and not last_row else "12")
            border.set(W("color"), "000000")
        else:
            border.set(W("val"), "nil")
        border.set(W("space"), "0")


def set_cell_no_borders(cell: etree._Element) -> None:
    tcpr = direct(cell, W("tcPr"))
    if tcpr is None:
        tcpr = etree.Element(W("tcPr"))
        cell.insert(0, tcpr)
    remove_direct(tcpr, W("tcBorders"))
    borders = etree.SubElement(tcpr, W("tcBorders"))
    for side in ("top", "left", "bottom", "right", "insideH", "insideV"):
        border = etree.SubElement(borders, W(side))
        border.set(W("val"), "nil")


def set_table_common(
    table: etree._Element,
    *,
    max_width_dxa: int,
    content_width: bool,
) -> None:
    tblpr = direct(table, W("tblPr"))
    if tblpr is None:
        tblpr = etree.Element(W("tblPr"))
        table.insert(0, tblpr)
    get_or_add(tblpr, W("jc")).set(W("val"), "center")
    width = get_or_add(tblpr, W("tblW"))
    width.attrib.clear()
    width.set(W("type"), "auto" if content_width else "dxa")
    width.set(W("w"), "0" if content_width else str(max_width_dxa))
    get_or_add(tblpr, W("tblLayout")).set(W("type"), "autofit")
    indent = get_or_add(tblpr, W("tblInd"))
    indent.set(W("type"), "dxa")
    indent.set(W("w"), "0")
    remove_direct(tblpr, W("tblBorders"))

    grid = direct(table, W("tblGrid"))
    if grid is not None:
        columns = grid.findall(W("gridCol"))
        widths = [
            int(column.get(W("w"), "0") or "0") for column in columns
        ]
        total = sum(widths)
        if total > max_width_dxa and total:
            scale = max_width_dxa / total
            for column, old_width in zip(columns, widths):
                column.set(W("w"), str(max(1, round(old_width * scale))))


def format_formal_table(
    table: etree._Element,
    *,
    compact_style_id: str,
    max_width_dxa: int,
    format_config: dict[str, Any],
) -> None:
    set_table_common(
        table, max_width_dxa=max_width_dxa, content_width=True
    )
    tblpr = direct(table, W("tblPr"))
    cell_margin = get_or_add(tblpr, W("tblCellMar"))
    cell_margin.clear()
    for side, value in (
        ("top", "60"),
        ("bottom", "60"),
        ("left", "100"),
        ("right", "100"),
    ):
        node = etree.SubElement(cell_margin, W(side))
        node.set(W("w"), value)
        node.set(W("type"), "dxa")

    rows = table.findall(W("tr"))
    for row_index, row in enumerate(rows):
        trpr = direct(row, W("trPr"))
        if trpr is None:
            trpr = etree.Element(W("trPr"))
            row.insert(0, trpr)
        set_on_off(trpr, "cantSplit", True)
        set_on_off(trpr, "tblHeader", row_index == 0)
        for cell in row.findall(W("tc")):
            tcpr = direct(cell, W("tcPr"))
            if tcpr is None:
                tcpr = etree.Element(W("tcPr"))
                cell.insert(0, tcpr)
            get_or_add(tcpr, W("vAlign")).set(W("val"), "center")
            set_cell_borders(
                cell,
                first_row=row_index == 0,
                last_row=row_index == len(rows) - 1,
            )
            for paragraph in cell.iter(W("p")):
                set_paragraph_style(paragraph, compact_style_id)
                set_paragraph_format(
                    paragraph,
                    alignment="center",
                    before=0,
                    after=0,
                    line=line_twips(
                        float(format_config["table_line_spacing"])
                    ),
                    first_line=0,
                    keep_lines=True,
                )
                for run in paragraph.iter(W("r")):
                    if run.find(W("t")) is not None:
                        set_run_visual(
                            run,
                            points=float(format_config["table_size_pt"]),
                            east_asia=str(format_config["east_asia_font"]),
                            western=str(format_config["western_font"]),
                        )


def format_equation_table(
    table: etree._Element,
    *,
    max_width_dxa: int,
    format_config: dict[str, Any],
) -> None:
    set_table_common(
        table, max_width_dxa=max_width_dxa, content_width=False
    )
    tblpr = direct(table, W("tblPr"))
    remove_direct(tblpr, W("tblBorders"))
    borders = etree.SubElement(tblpr, W("tblBorders"))
    for side in ("top", "left", "bottom", "right", "insideH", "insideV"):
        etree.SubElement(borders, W(side)).set(W("val"), "nil")
    rows = table.findall(W("tr"))
    for row in rows:
        trpr = direct(row, W("trPr"))
        if trpr is None:
            trpr = etree.Element(W("trPr"))
            row.insert(0, trpr)
        set_on_off(trpr, "cantSplit", True)
        cells = row.findall(W("tc"))
        for index, cell in enumerate(cells):
            set_cell_no_borders(cell)
            tcpr = direct(cell, W("tcPr"))
            get_or_add(tcpr, W("vAlign")).set(W("val"), "center")
            for paragraph in cell.iter(W("p")):
                set_paragraph_format(
                    paragraph,
                    alignment="right" if index == len(cells) - 1 else "center",
                    before=0,
                    after=0,
                    line=line_twips(
                        float(format_config["body_line_spacing"])
                    ),
                    first_line=0,
                    keep_lines=True,
                )
                if index == len(cells) - 1:
                    for run in paragraph.iter(W("r")):
                        if run.find(W("t")) is not None:
                            set_run_visual(
                                run,
                                points=float(format_config["formula_size_pt"]),
                                east_asia=str(
                                    format_config["east_asia_font"]
                                ),
                                western=str(
                                    format_config["western_font"]
                                ),
                            )


def wrap_numbered_display_equations(
    document_root: etree._Element,
    *,
    max_width_dxa: int,
    format_config: dict[str, Any],
    equation_numbers: list[int] | None = None,
) -> int:
    """Put numbered display equations in a borderless 2-cell layout.

    pandoc-crossref appends two EM QUAD characters and an ASCII \`\`(n)\`\` to
    the OMML equation. The first cell contains the centered formula and the
    narrow second cell contains the flush-right number.
    """
    wrapped = 0
    candidates = document_root.xpath(
        ".//w:p[./m:oMathPara]", namespaces=NS
    )
    for paragraph in candidates:
        if any(is_equation_layout_table(table) for table in paragraph.xpath("ancestor::w:tbl", namespaces=NS)):
            continue
        math = paragraph.find("m:oMathPara/m:oMath", namespaces=NS)
        if math is None:
            continue
        children = list(math)
        split_index: int | None = None
        number = ""
        for index in range(len(children)):
            tail = "".join(
                children_part
                for child in children[index:]
                for children_part in child.xpath(
                    ".//m:t/text()", namespaces=NS
                )
            )
            match = re.fullmatch(r"\\s*\\((\\d+)\\)", tail)
            if match:
                split_index = index
                number = match.group(1)
                break
        if split_index is None:
            # Some pandoc-crossref outputs omit the ASCII "(n)" from
            # the OMML equation and leave an eq: bookmark instead.
            # For equations carrying that bookmark but no visible number,
            # rebuild the 1x2 numbering layout from the number sequence
            # derived on the Markdown side (equation_numbers), in document
            # order.
            if equation_numbers is None or wrapped >= len(equation_numbers):
                continue
            if not paragraph.xpath(
                './w:bookmarkStart[starts-with(@w:name, "eq:")]',
                namespaces=NS,
            ):
                continue
            number = str(equation_numbers[wrapped])
        else:
            for child in children[split_index:]:
                math.remove(child)

        table = etree.Element(W("tbl"))
        tblpr = etree.SubElement(table, W("tblPr"))
        width = etree.SubElement(tblpr, W("tblW"))
        width.set(W("w"), str(max_width_dxa))
        width.set(W("type"), "dxa")
        grid = etree.SubElement(table, W("tblGrid"))
        number_width = 1080
        formula_width = max_width_dxa - number_width
        for column_width in (formula_width, number_width):
            etree.SubElement(grid, W("gridCol")).set(
                W("w"), str(column_width)
            )
        row = etree.SubElement(table, W("tr"))

        cells: list[etree._Element] = []
        for column_width in (formula_width, number_width):
            cell = etree.SubElement(row, W("tc"))
            tcpr = etree.SubElement(cell, W("tcPr"))
            tcw = etree.SubElement(tcpr, W("tcW"))
            tcw.set(W("w"), str(column_width))
            tcw.set(W("type"), "dxa")
            cells.append(cell)

        center_paragraph = etree.SubElement(cells[0], W("p"))
        for child in list(paragraph):
            if child.tag != W("pPr"):
                center_paragraph.append(child)
        display_number = (
            equation_numbers[wrapped]
            if equation_numbers is not None
            and wrapped < len(equation_numbers)
            else int(number)
        )
        number_paragraph = etree.SubElement(cells[1], W("p"))
        number_run = etree.SubElement(number_paragraph, W("r"))
        number_rpr = etree.SubElement(number_run, W("rPr"))
        set_fonts(
            number_rpr,
            east_asia=str(format_config["east_asia_font"]),
            western=str(format_config["western_font"]),
        )
        set_size(number_rpr, float(format_config["formula_size_pt"]))
        etree.SubElement(number_run, W("t")).text = f"\uFF08{display_number}\uFF09"

        parent = paragraph.getparent()
        parent.replace(paragraph, table)
        wrapped += 1
    return wrapped


def is_equation_layout_table(table: etree._Element) -> bool:
    """Identify pandoc-crossref's 1-row, 2-cell equation-number layout.

    A scientific data table may legitimately contain inline math, so the mere
    presence of OMML is not sufficient to classify it as an equation table.
    """
    rows = table.findall(W("tr"))
    if len(rows) != 1:
        return False
    cells = rows[0].findall(W("tc"))
    return len(cells) == 2 and bool(
        table.xpath(".//m:oMath", namespaces=NS)
    )


def format_math(
    document_root: etree._Element,
    *,
    compact_style_id: str,
    note_style_id: str,
    format_config: dict[str, Any],
) -> None:
    for math_run in document_root.xpath(".//m:r", namespaces=NS):
        points = float(format_config["formula_size_pt"])
        ancestor_tables = math_run.xpath(
            "ancestor::w:tbl[1]", namespaces=NS
        )
        if ancestor_tables and not is_equation_layout_table(
            ancestor_tables[0]
        ):
            points = float(format_config["table_size_pt"])
        ancestor_paragraphs = math_run.xpath(
            "ancestor::w:p[1]", namespaces=NS
        )
        if ancestor_paragraphs:
            paragraph_style = ancestor_paragraphs[0].xpath(
                "./w:pPr/w:pStyle/@w:val", namespaces=NS
            )
            if paragraph_style and paragraph_style[0] in {
                compact_style_id,
                note_style_id,
            }:
                points = (
                    float(format_config["note_size_pt"])
                    if paragraph_style[0] == note_style_id
                    else float(format_config["table_size_pt"])
                )
        w_rpr = direct(math_run, W("rPr"))
        if w_rpr is None:
            w_rpr = etree.Element(W("rPr"))
            insertion = 1 if direct(math_run, M("rPr")) is not None else 0
            math_run.insert(insertion, w_rpr)
        set_fonts(
            w_rpr,
            east_asia=str(format_config["western_font"]),
            western=str(format_config["western_font"]),
        )
        set_size(w_rpr, points)


def resize_inline_images(
    document_root: etree._Element,
    *,
    max_width_emu: int,
    max_height_emu: int,
) -> dict[str, int]:
    resized = Counter()
    for inline in document_root.xpath(".//wp:inline", namespaces=NS):
        extent = inline.find("wp:extent", namespaces=NS)
        if extent is None:
            continue
        width = int(extent.get("cx", "0"))
        height = int(extent.get("cy", "0"))
        if width <= 0 or height <= 0:
            continue
        width_scale = min(1.0, max_width_emu / width)
        height_scale = min(1.0, max_height_emu / height)
        scale = min(width_scale, height_scale)
        if scale >= 1.0:
            continue
        if width_scale < 1.0:
            resized["width"] += 1
        if height_scale < 1.0:
            resized["height"] += 1
        resized["total"] += 1
        new_width = round(width * scale)
        new_height = round(height * scale)
        extent.set("cx", str(new_width))
        extent.set("cy", str(new_height))
        for aext in inline.xpath(".//a:xfrm/a:ext", namespaces=NS):
            aext.set("cx", str(new_width))
            aext.set("cy", str(new_height))
    return dict(resized)


def paragraph_spacing_value(
    paragraph: etree._Element,
    name: str,
    default: int,
) -> int:
    value = paragraph.xpath(
        f"string(./w:pPr/w:spacing/@w:{name})",
        namespaces=NS,
    )
    try:
        return int(value) if value else default
    except ValueError:
        return default


def paragraph_font_twips(
    paragraph: etree._Element,
    default_points: float,
) -> int:
    values = paragraph.xpath(
        ".//w:rPr/w:sz/@w:val|.//m:r/w:rPr/w:sz/@w:val",
        namespaces=NS,
    )
    sizes: list[int] = []
    for value in values:
        try:
            sizes.append(int(round(float(value) * 10)))
        except (TypeError, ValueError):
            continue
    return max(sizes, default=points_twips(default_points))


def text_em_width(value: str) -> float:
    width = 0.0
    for character in value:
        if character.isspace():
            width += 0.3
        elif ord(character) >= 0x2E80:
            width += 1.0
        elif character.isupper():
            width += 0.65
        elif character.isalnum():
            width += 0.55
        else:
            width += 0.5
    return width


def estimated_paragraph_height_dxa(
    paragraph: etree._Element,
    *,
    max_width_dxa: int,
    format_config: dict[str, Any],
) -> int:
    line = paragraph_spacing_value(
        paragraph,
        "line",
        line_twips(float(format_config["body_line_spacing"])),
    )
    before = paragraph_spacing_value(paragraph, "before", 0)
    after = paragraph_spacing_value(paragraph, "after", 0)
    drawing_heights = [
        round(int(value) / 635)
        for value in paragraph.xpath(
            ".//wp:inline/wp:extent/@cy",
            namespaces=NS,
        )
        if str(value).isdigit()
    ]
    if drawing_heights:
        return before + max(max(drawing_heights), line) + after

    text = "".join(
        paragraph.xpath(".//w:t/text()|.//m:t/text()", namespaces=NS)
    )
    font_twips = paragraph_font_twips(
        paragraph,
        float(format_config["body_size_pt"]),
    )
    capacity = max(1.0, max_width_dxa / max(font_twips, 1))
    lines = max(1, math.ceil(text_em_width(text) / capacity))
    return before + lines * line + after


def estimated_table_height_dxa(
    table: etree._Element,
    *,
    max_width_dxa: int,
    format_config: dict[str, Any],
) -> int:
    height = 0
    for row in table.findall(W("tr")):
        row_height = 0
        for cell in row.findall(W("tc")):
            cell_height = sum(
                estimated_paragraph_height_dxa(
                    paragraph,
                    max_width_dxa=max_width_dxa,
                    format_config=format_config,
                )
                for paragraph in cell.iter(W("p"))
            )
            row_height = max(row_height, cell_height)
        height += max(
            row_height,
            line_twips(float(format_config["table_line_spacing"])),
        )
    return height


def advance_page_position(
    position: int,
    height: int,
    page_height: int,
    *,
    splittable: bool,
) -> int:
    if height <= 0:
        return position
    if position <= 0:
        return height % page_height
    remaining = page_height - position
    if height < remaining:
        return position + height
    if height == remaining:
        return 0
    if splittable:
        return (height - remaining) % page_height
    return height % page_height


def color_fields(document_root: etree._Element) -> dict[str, int]:
    counts = Counter()
    for field in field_inventory(document_root):
        code = field["code"].upper()
        if "ZOTERO_ITEM" in code:
            counts["ZOTERO_ITEM"] += 1
            for text_node in field["result_nodes"]:
                run = text_node.getparent()
                if run.tag == W("r"):
                    set_run_visual(
                        run,
                        points=None,
                        color="0000FF",
                        underline="none",
                    )
        elif "ZOTERO_BIBL" in code:
            counts["ZOTERO_BIBL"] += 1
            for text_node in field["result_nodes"]:
                run = text_node.getparent()
                if run.tag == W("r"):
                    set_run_visual(
                        run,
                        points=None,
                        color="000000",
                        underline="none",
                    )
        else:
            first = field["code"].split(maxsplit=1)[0] if field["code"] else ""
            counts[first or "(empty)"] += 1
    return dict(counts)


def style_missing_citation_placeholders(
    document_root: etree._Element,
    missing_citekeys: list[str],
) -> dict[str, int]:
    """Make unresolved compatibility-mode citekeys impossible to overlook."""
    counts: Counter[str] = Counter()
    for text_node in document_root.xpath(".//w:t", namespaces=NS):
        value = text_node.text or ""
        matched = [
            citekey
            for citekey in missing_citekeys
            if f"@{citekey}" in value
        ]
        if not matched:
            continue
        run = text_node.getparent()
        if run is None or run.tag != W("r"):
            ancestors = text_node.xpath("ancestor::w:r[1]", namespaces=NS)
            run = ancestors[0] if ancestors else None
        if run is None:
            continue
        set_run_visual(
            run,
            points=None,
            color="C00000",
            underline="single",
        )
        rpr = get_or_add(run, W("rPr"))
        get_or_add(rpr, W("highlight")).set(W("val"), "yellow")
        set_on_off(rpr, "b", True)
        for citekey in matched:
            counts[citekey] += value.count(f"@{citekey}")
    return {citekey: counts[citekey] for citekey in missing_citekeys}


def set_exact_run_shading(rpr: etree._Element, color: str) -> None:
    """Apply an exact RGB background fill without Word highlight override."""
    remove_direct(rpr, W("highlight"))
    remove_direct(rpr, W("shd"))
    shading = etree.SubElement(rpr, W("shd"))
    shading.set(W("val"), "clear")
    shading.set(W("color"), "auto")
    shading.set(W("fill"), color.upper())


def run_visible_text_length(run: etree._Element) -> int:
    count = len("".join(run.xpath(".//w:t/text()", namespaces=NS)))
    count += len(run.xpath(".//w:tab | .//w:br", namespaces=NS))
    return count


def prepare_explicit_text_colors(ast: dict[str, Any]) -> None:
    """Map CSS text colors to DOCX character styles in opted-in notes."""
    if ast.get("meta", {}).get("word-export-text-colors") != {"t": "MetaBool", "c": True}:
        return
    for node in walk_ast(ast.get("blocks", [])):
        if node.get("t") != "Span":
            continue
        properties = node["c"][0][2]
        attributes = dict(properties)
        if "custom-style" in attributes:
            continue
        color = None
        for declaration in attributes.get("style", "").split(";"):
            key, _, value = declaration.partition(":")
            if key.strip().lower() == "color":
                color = normalize_css_color(value) or color
        if color:
            properties.append(["custom-style", "MDExportWordInk" + color])


def materialize_text_colors(styles_root: etree._Element, document: etree._Element) -> None:
    """Make marked text red/colored in Word, leaving citation/link colors intact."""
    colors = {}
    for style in styles_root.findall(W("style")):
        if style.get(W("type")) != "character":
            continue
        style_id = style.get(W("styleId"), "")
        match = re.fullmatch(r"MDExportWordInk([0-9A-F]{6})", style_id)
        if match:
            colors[style_id] = match.group(1)
            get_or_add(get_or_add(style, W("rPr")), W("color")).set(W("val"), match.group(1))
    if not colors:
        return
    for style_ref in document.iter(W("rStyle")):
        color = colors.get(style_ref.get(W("val")))
        if color:
            rpr = style_ref.getparent()
            if direct(rpr, W("color")) is None:
                get_or_add(rpr, W("color")).set(W("val"), color)
    # Unstyled words and punctuation between spans belong to the reply. Zotero
    # paints its own field results, and links retain their own character styles.
    for paragraph in document.iter(W("p")):
        runs = paragraph.findall(W("r"))
        first = next((run for run in runs if paragraph_text(run)), None)
        if first is None:
            continue
        text = paragraph_text(first)
        if text != "Response:" and not text.startswith("\uFF08"):
            continue
        style = first.find("w:rPr/w:rStyle", namespaces=NS)
        ink = colors.get(style.get(W("val"))) if style is not None else None
        if not ink:
            continue
        for run in runs:
            if run.find(W("t")) is None or run.find("w:rPr/w:color", namespaces=NS) is not None:
                continue
            get_or_add(get_or_add(run, W("rPr")), W("color")).set(W("val"), ink)


def patch_custom_mark_highlights(
    styles_root: etree._Element,
    document_root: etree._Element,
) -> dict[str, Any]:
    """Materialize custom Markdown mark colors as exact Word run shading."""
    style_colors: dict[str, str] = {}
    for style in styles_root.findall(W("style")):
        style_id = style.get(W("styleId"), "")
        color = custom_mark_color_from_style_id(style_id)
        if color is None:
            name = direct(style, W("name"))
            color = custom_mark_color_from_style_id(
                name.get(W("val"), "") if name is not None else ""
            )
        if color is None:
            continue
        style_colors[style_id] = color
        set_exact_run_shading(get_or_add(style, W("rPr")), color)

    character_counts: Counter[str] = Counter()
    run_counts: Counter[str] = Counter()
    for run in document_root.xpath(".//w:r[w:rPr/w:rStyle]", namespaces=NS):
        rpr = direct(run, W("rPr"))
        if rpr is None:
            continue
        style_node = direct(rpr, W("rStyle"))
        style_id = style_node.get(W("val"), "") if style_node is not None else ""
        color = style_colors.get(style_id)
        if color is None:
            color = custom_mark_color_from_style_id(style_id)
        if color is None:
            continue
        set_exact_run_shading(rpr, color)
        run_counts[color] += 1
        character_counts[color] += run_visible_text_length(run)

    return {
        "styles": dict(sorted(style_colors.items())),
        "runs": dict(sorted(run_counts.items())),
        "characters": dict(sorted(character_counts.items())),
    }


def style_hyperlinks(
    document_root: etree._Element,
    rels_root: etree._Element | None,
) -> dict[str, int]:
    targets: dict[str, tuple[str, str]] = {}
    if rels_root is not None:
        for rel in rels_root:
            targets[rel.get("Id")] = (
                rel.get("Target", ""),
                rel.get("TargetMode", ""),
            )
    counts = Counter()
    for hyperlink in document_root.xpath(".//w:hyperlink", namespaces=NS):
        rel_id = hyperlink.get(R("id"))
        anchor = hyperlink.get(W("anchor"))
        target, mode = targets.get(rel_id, ("", ""))
        internal = bool(anchor) or (
            mode != "External" and not re.match(r"^[a-z]+:", target)
        )
        counts["internal" if internal else "external"] += 1
        if internal:
            text_nodes = hyperlink.xpath(".//w:t", namespaces=NS)
            visible = "".join(node.text or "" for node in text_nodes)
            normalized = re.sub(
                r"^(\u56FE|\u8868)\\s*(\\d+)\\s*([a-z](?:[\u2014\u2013-][a-z])?)?$",
                lambda match: (
                    match.group(1)
                    + match.group(2)
                    + (match.group(3) or "")
                ),
                visible,
                flags=re.IGNORECASE,
            )
            if text_nodes and normalized != visible:
                text_nodes[0].text = normalized
                text_nodes[0].attrib.pop(f"{{{XML_NS}}}space", None)
                for node in text_nodes[1:]:
                    node.text = ""
                    node.attrib.pop(f"{{{XML_NS}}}space", None)
                counts["internal_text_normalized"] += 1
        for run in hyperlink.xpath(".//w:r", namespaces=NS):
            set_run_visual(
                run,
                points=None,
                color="000000" if internal else "0000FF",
                underline="none" if internal else "single",
            )
    return dict(counts)


def role_for_paragraph(
    paragraph: etree._Element,
    *,
    style_names: dict[str, str],
    in_highlights: bool,
) -> str:
    ppr = direct(paragraph, W("pPr"))
    style_id = None
    if ppr is not None:
        pstyle = direct(ppr, W("pStyle"))
        style_id = pstyle.get(W("val")) if pstyle is not None else None
    name = style_names.get(style_id, "")
    text = paragraph_text(paragraph)
    if is_bibliography_heading(text):
        return "reference_heading"
    if name == "Bibliography":
        return "bibliography"
    normalized_name = re.sub(r"\\s+", "", name).lower()
    if normalized_name in {"title", "\u6807\u9898"}:
        return "title"
    if normalized_name in {"heading1", "\u6807\u98981"}:
        return "heading1"
    if normalized_name in {"heading2", "\u6807\u98982"}:
        return "heading2"
    if normalized_name in {"heading3", "\u6807\u98983"}:
        return "heading3"
    if re.fullmatch(r"(?:heading|\u6807\u9898)[4-9]", normalized_name):
        return "heading4"
    # Body references and captions can have identical rendered text. Trust
    # caption styles, including the bilingual Divs, throughout reflow and QA.
    if normalized_name == "imagecaption":
        return "image_caption"
    if normalized_name == "tablecaption":
        return "table_caption"
    if "caption" in normalized_name:
        if valid_caption_text(text, DEFAULT_CAPTION_TITLES["figure"]):
            return "image_caption"
        if valid_caption_text(text, DEFAULT_CAPTION_TITLES["table"]):
            return "table_caption"
    if paragraph.xpath(".//w:drawing|.//w:pict", namespaces=NS):
        return "picture"
    if is_note_paragraph_text(text):
        return "note"
    if text.startswith("\u5173\u952E\u8BCD\uFF1A") or text.startswith("\u5173\u952E\u8BCD:"):
        return "keywords"
    if in_highlights:
        return "highlight_item"
    return "body"


def paragraph_role_for_reflow(
    paragraph: etree._Element,
    id_to_name: dict[str, str],
) -> str:
    return role_for_paragraph(
        paragraph,
        style_names=id_to_name,
        in_highlights=False,
    )


def is_transparent_body_marker(element: etree._Element) -> bool:
    return etree.QName(element).localname in {
        "bookmarkStart",
        "bookmarkEnd",
        "commentRangeStart",
        "commentRangeEnd",
        "permStart",
        "permEnd",
        "proofErr",
    }


def fit_figure_caption_clusters(document_root, *, styles, format_config):
    """Fit tall images with their rendered captions within printable height."""
    body = document_root.find(W("body"))
    if body is None:
        return {}
    children = list(body)
    names = {value: key for key, value in styles.items()}
    report = Counter()
    for index, paragraph in enumerate(children):
        if paragraph.tag != W("p") or not paragraph.xpath(".//wp:inline", namespaces=NS):
            continue
        end = figure_cluster_end(children, index, names)
        captions = [item for item in children[index + 1:end] if item.tag == W("p")]
        if not captions:
            continue
        caption_height = sum(estimated_paragraph_height_dxa(
            item, max_width_dxa=content_width_dxa(format_config),
            format_config=format_config) for item in captions)
        # Allow one extra caption line for Word's font metrics and line wrapping.
        reserve = caption_height + line_twips(float(format_config["caption_line_spacing"]))
        reserve += paragraph_spacing_value(paragraph, "before", 0)
        reserve += paragraph_spacing_value(paragraph, "after", 0)
        maximum = max(1440, content_height_dxa(format_config) - reserve)
        report.update(resize_inline_images(
            paragraph, max_width_emu=content_width_emu(format_config),
            max_height_emu=maximum * 635))
        set_on_off(get_or_add(paragraph, W("pPr")), "keepNext", True)
    return dict(report)


def figure_cluster_start(
    children: list[etree._Element],
    picture_index: int,
) -> int:
    start = picture_index
    while start > 0 and is_transparent_body_marker(children[start - 1]):
        start -= 1
    return start


def figure_cluster_end(
    children: list[etree._Element],
    start: int,
    id_to_name: dict[str, str],
) -> int:
    end = start + 1
    while end < len(children):
        if is_transparent_body_marker(children[end]):
            end += 1
            continue
        if children[end].tag != W("p"):
            break
        if paragraph_role_for_reflow(children[end], id_to_name) != (
            "image_caption"
        ):
            break
        end += 1
    while end < len(children):
        if is_transparent_body_marker(children[end]):
            end += 1
            continue
        if children[end].tag != W("p"):
            break
        if paragraph_role_for_reflow(children[end], id_to_name) != "note":
            break
        end += 1
    while end < len(children) and is_transparent_body_marker(children[end]):
        end += 1
    return end


CAPTION_SIGNATURE_PATTERNS = {
    "figure": re.compile(
        r"^(?P<prefix>\u56FE|fig(?:ure)?\\.?)\\s*"
        r"(?P<number>\\d+(?:[.\\-\u2014\u2013]\\d+)*(?:[A-Za-z])?)",
        flags=re.IGNORECASE,
    ),
    "table": re.compile(
        r"^(?P<prefix>\u8868|table)\\s*"
        r"(?P<number>\\d+(?:[.\\-\u2014\u2013]\\d+)*(?:[A-Za-z])?)",
        flags=re.IGNORECASE,
    ),
}


def caption_signature(
    text: str,
    *,
    caption_kind: str,
) -> tuple[str, str] | None:
    match = CAPTION_SIGNATURE_PATTERNS[caption_kind].match(text.strip())
    if match is None:
        return None
    prefix = match.group("prefix").lower()
    language = "zh" if prefix in {"\u56FE", "\u8868"} else "en"
    number = re.sub(r"[\u2014\u2013]", "-", match.group("number")).lower()
    return number, language


def remove_redundant_generated_image_captions(
    document_root: etree._Element,
    *,
    image_caption_style_id: str,
) -> int:
    """Remove Pandoc's alt-text caption when explicit bilingual captions exist.

    Markdown documents often use a descriptive image alt followed by separate
    Chinese and English figure-title paragraphs. Pandoc turns the alt into an
    additional Image Caption. After the explicit title paragraphs are styled,
    a repeated caption language identifies that first paragraph as redundant.
    """
    body = document_root.find(W("body"))
    if body is None:
        return 0
    removed = 0
    children = list(body)
    index = 0
    while index < len(children):
        picture = children[index]
        if not (
            picture.tag == W("p")
            and picture.xpath(".//w:drawing|.//w:pict", namespaces=NS)
        ):
            index += 1
            continue
        captions: list[etree._Element] = []
        cursor = index + 1
        while cursor < len(children):
            if is_transparent_body_marker(children[cursor]):
                cursor += 1
                continue
            if children[cursor].tag != W("p"):
                break
            paragraph = children[cursor]
            style_values = paragraph.xpath(
                "./w:pPr/w:pStyle/@w:val",
                namespaces=NS,
            )
            if not style_values or style_values[0] != image_caption_style_id:
                break
            captions.append(paragraph)
            cursor += 1
        signatures = [
            caption_signature(
                paragraph_text(paragraph),
                caption_kind="figure",
            )
            for paragraph in captions
        ]
        if len(captions) >= 2 and signatures[0] is not None:
            first_number, first_language = signatures[0]
            repeated_language = any(
                signature is not None
                and signature[0] == first_number
                and signature[1] == first_language
                for signature in signatures[1:]
            )
            if repeated_language:
                body.remove(captions[0])
                removed += 1
                children = list(body)
                continue
        index = cursor
    return removed


def eligible_reflow_paragraph(
    element: etree._Element,
    id_to_name: dict[str, str],
) -> bool:
    if element.tag != W("p"):
        return False
    if element.xpath(".//w:drawing|.//w:pict", namespaces=NS):
        return False
    if element.xpath(
        "./w:pPr/w:pageBreakBefore|.//w:br[@w:type='page']",
        namespaces=NS,
    ):
        return False
    if paragraph_role_for_reflow(element, id_to_name) != "body":
        return False
    return bool(
        "".join(
            element.xpath(
                ".//w:t/text()|.//m:t/text()",
                namespaces=NS,
            )
        ).strip()
    )


def reflow_large_figures(
    document_root: etree._Element,
    *,
    styles: dict[str, str],
    format_config: dict[str, Any],
) -> dict[str, Any]:
    """Fill pre-figure gaps with following prose from the same section.

    Only whole top-level body paragraphs move. The first heading, table,
    equation, note, caption, or another picture is a hard boundary.
    """
    if not bool(format_config.get("figure_reflow", False)):
        return {
            "enabled": False,
            "figures_reflowed": 0,
            "paragraphs_moved": 0,
            "estimated_blank_lines_filled": 0,
        }
    body = document_root.find(W("body"))
    if body is None:
        raise ExportError("\u8F93\u51FA Word \u7F3A\u5C11\u6B63\u6587 body")

    id_to_name = {value: key for key, value in styles.items()}
    max_width = content_width_dxa(format_config)
    page_height = content_height_dxa(format_config)
    body_line = line_twips(float(format_config["body_line_spacing"]))
    minimum_gap = max(3 * body_line, 720)
    moved_paragraphs = 0
    filled_height = 0
    reflowed_figures: set[int] = set()
    max_moves = 512

    while moved_paragraphs < max_moves:
        children = list(body)
        position = 0
        changed = False
        index = 0
        while index < len(children):
            element = children[index]
            is_picture = (
                element.tag == W("p")
                and bool(
                    element.xpath(
                        ".//w:drawing|.//w:pict",
                        namespaces=NS,
                    )
                )
            )
            if is_picture:
                cluster_start = figure_cluster_start(children, index)
                cluster_end = figure_cluster_end(
                    children,
                    index,
                    id_to_name,
                )
                cluster_height = sum(
                    estimated_paragraph_height_dxa(
                        item,
                        max_width_dxa=max_width,
                        format_config=format_config,
                    )
                    if item.tag == W("p")
                    else estimated_table_height_dxa(
                        item,
                        max_width_dxa=max_width,
                        format_config=format_config,
                    )
                    for item in children[index:cluster_end]
                )
                remaining = page_height - position if position else page_height
                needs_new_page = (
                    position > 0 and cluster_height > remaining
                )
                candidate = (
                    children[cluster_end]
                    if cluster_end < len(children)
                    else None
                )
                if (
                    needs_new_page
                    and remaining >= minimum_gap
                    and candidate is not None
                    and eligible_reflow_paragraph(candidate, id_to_name)
                ):
                    candidate_height = estimated_paragraph_height_dxa(
                        candidate,
                        max_width_dxa=max_width,
                        format_config=format_config,
                    )
                    body.remove(candidate)
                    body.insert(cluster_start, candidate)
                    moved_paragraphs += 1
                    filled_height += min(remaining, candidate_height)
                    reflowed_figures.add(id(element))
                    changed = True
                    break
                position = advance_page_position(
                    position,
                    cluster_height,
                    page_height,
                    splittable=False,
                )
                index = cluster_end
                continue

            if element.tag == W("p"):
                height = estimated_paragraph_height_dxa(
                    element,
                    max_width_dxa=max_width,
                    format_config=format_config,
                )
                role = paragraph_role_for_reflow(element, id_to_name)
                splittable = role in {
                    "body",
                    "keywords",
                    "highlight_item",
                    "note",
                }
            elif element.tag == W("tbl"):
                height = estimated_table_height_dxa(
                    element,
                    max_width_dxa=max_width,
                    format_config=format_config,
                )
                splittable = True
            else:
                height = 0
                splittable = True
            position = advance_page_position(
                position,
                height,
                page_height,
                splittable=splittable,
            )
            index += 1
        if not changed:
            break

    return {
        "enabled": True,
        "figures_reflowed": len(reflowed_figures),
        "paragraphs_moved": moved_paragraphs,
        "estimated_blank_lines_filled": round(
            filled_height / max(body_line, 1),
            1,
        ),
        "move_limit_reached": moved_paragraphs >= max_moves,
    }


def format_body_paragraphs(
    document_root: etree._Element,
    *,
    styles: dict[str, str],
    format_config: dict[str, Any],
    document_title: str | None = None,
) -> dict[str, int]:
    id_to_name = {value: key for key, value in styles.items()}
    ids = {
        "normal": get_style_id(styles, "Normal"),
        "body": get_style_id(styles, "Body Text"),
        "first": get_style_id(styles, "First Paragraph"),
        "title": get_style_id(styles, "Title", "\u6807\u9898"),
        "heading1": get_style_id(
            styles, "heading 1", "Heading 1", "\u6807\u9898 1", "\u6807\u98981"
        ),
        "heading2": get_style_id(
            styles, "heading 2", "Heading 2", "\u6807\u9898 2", "\u6807\u98982"
        ),
        "heading3": get_style_id(
            styles, "heading 3", "Heading 3", "\u6807\u9898 3", "\u6807\u98983"
        ),
        "heading4": get_style_id(
            styles, "heading 4", "Heading 4", "\u6807\u9898 4", "\u6807\u98984"
        ),
        "picture": get_style_id(styles, "\u56FE\u7247", "Body Text", "Normal"),
        "image_caption": get_style_id(styles, "Image Caption"),
        "table_caption": get_style_id(styles, "Table Caption"),
        "note": get_style_id(
            styles,
            "Figure Table Note",
            "Body Text",
            "Normal",
            "Compact",
        ),
        "bibliography": get_style_id(styles, "Bibliography"),
    }
    counts = Counter()
    in_highlights = False
    body = document_root.find(W("body"))
    if body is None:
        raise ExportError("\u8F93\u51FA Word \u7F3A\u5C11 body")

    # Pandoc puts bookmark markers before headings, including the first body block.
    flow_tags = {W("p"), W("tbl"), W("sdt")}
    first_body_block = next((child for child in body if child.tag in flow_tags), None)
    for paragraph in body.iter(W("p")):
        if paragraph.xpath("ancestor::w:tbl", namespaces=NS):
            continue
        text = paragraph_text(paragraph)
        ppr = direct(paragraph, W("pPr"))
        style_id = None
        if ppr is not None:
            pstyle = direct(ppr, W("pStyle"))
            style_id = pstyle.get(W("val")) if pstyle is not None else None
        style_name = id_to_name.get(style_id, "")
        if re.sub(r"\\s+", "", style_name).lower() in {
            "heading2",
            "\u6807\u98982",
        }:
            in_highlights = text == "Highlights"
        role = role_for_paragraph(
            paragraph,
            style_names=id_to_name,
            in_highlights=in_highlights
            and re.sub(r"\\s+", "", style_name).lower()
            not in {"heading2", "\u6807\u98982"},
        )
        counts[role] += 1

        if role == "title":
            set_paragraph_style(paragraph, ids["title"])
            set_paragraph_format(
                paragraph,
                alignment="center",
                before=0,
                after=240,
                line=line_twips(float(format_config["title_line_spacing"])),
                first_line=0,
                keep_next=True,
                keep_lines=True,
            )
            size = float(format_config["title_size_pt"])
        elif role in ("heading1", "heading2", "reference_heading"):
            set_paragraph_style(paragraph, ids["heading1" if role == "reference_heading" else role])
            chapter_break = (
                format_config.get("thesis_chapter_page_breaks") is True
                and role == "heading1"
                and paragraph.getparent() is body
                and paragraph is not first_body_block
                and not is_chinese_abstract_heading(text)
            )
            set_paragraph_format(
                paragraph,
                alignment="left",
                before=240,
                after=120,
                line=line_twips(float(format_config["heading_line_spacing"])),
                first_line=0,
                keep_next=True,
                keep_lines=True,
                page_break_before=role == "reference_heading" or chapter_break,
            )
            size = float(format_config["heading1_size_pt" if role in {"heading1", "reference_heading"} else "heading2_size_pt"])
        elif role == "heading3":
            set_paragraph_style(paragraph, ids["heading3"])
            set_paragraph_format(
                paragraph,
                alignment="left",
                before=120,
                after=60,
                line=line_twips(float(format_config["heading_line_spacing"])),
                first_line=0,
                keep_next=True,
                keep_lines=True,
            )
            size = float(format_config["heading3_size_pt"])
        elif role == "heading4":
            set_paragraph_style(paragraph, style_id if re.fullmatch(
                r"(?:heading|\u6807\u9898)[5-9]", re.sub(r"\\s+", "", style_name).lower()) else ids["heading4"])
            set_paragraph_format(
                paragraph,
                alignment="left",
                before=80,
                after=40,
                line=line_twips(float(format_config["heading_line_spacing"])),
                first_line=0,
                keep_next=True,
                keep_lines=True,
            )
            size = float(format_config["heading4_size_pt"])
        elif role == "picture":
            set_paragraph_style(paragraph, ids["picture"])
            set_paragraph_format(
                paragraph,
                alignment="center",
                before=0,
                after=0,
                line=240,
                first_line=0,
                keep_next=True,
                keep_lines=True,
            )
            size = float(format_config["body_size_pt"])
        elif role == "image_caption":
            set_paragraph_style(paragraph, ids["image_caption"])
            set_paragraph_format(
                paragraph,
                alignment="center",
                before=0,
                after=0,
                line=line_twips(float(format_config["caption_line_spacing"])),
                first_line=0,
                keep_lines=True,
            )
            size = float(format_config["caption_size_pt"])
        elif role == "table_caption":
            set_paragraph_style(paragraph, ids["table_caption"])
            set_paragraph_format(
                paragraph,
                alignment="center",
                before=0,
                after=0,
                line=line_twips(float(format_config["caption_line_spacing"])),
                first_line=0,
                keep_next=True,
                keep_lines=True,
            )
            size = float(format_config["caption_size_pt"])
        elif role == "note":
            set_paragraph_style(paragraph, ids["note"])
            set_paragraph_format(
                paragraph,
                alignment="center",
                before=0,
                after=0,
                line=line_twips(float(format_config["note_line_spacing"])),
                first_line=0,
                keep_lines=True,
            )
            size = float(format_config["note_size_pt"])
        elif role in ("keywords", "highlight_item", "bibliography"):
            set_paragraph_style(paragraph, ids["bibliography" if role == "bibliography" else "body"])
            set_paragraph_format(
                paragraph,
                alignment="both",
                before=0,
                after=0,
                line=line_twips(float(format_config["body_line_spacing"])),
                first_line=0,
            )
            size = float(format_config["body_size_pt"])
        else:
            if style_name not in ("Body Text", "First Paragraph", "Normal"):
                set_paragraph_style(paragraph, ids["body"])
            set_paragraph_format(
                paragraph,
                alignment="both",
                before=0,
                after=0,
                line=line_twips(float(format_config["body_line_spacing"])),
                first_line=body_first_line_indent_twips(format_config),
                first_line_chars=float(
                    format_config["body_first_line_chars"]
                ),
                use_character_indent=not is_english_document_language(
                    format_config.get("document_language")
                ),
            )
            size = float(format_config["body_size_pt"])

        if role in {"title", "heading1", "heading2", "heading3", "heading4", "reference_heading"}:
            outline = get_or_add(get_or_add(paragraph, W("pPr")), W("outlineLvl"))
            outline_level = {"title": 9, "heading1": 0, "heading2": 1, "heading3": 2, "heading4": 3, "reference_heading": 0}[role]
            deeper = re.fullmatch(r"(?:heading|\u6807\u9898)([5-9])", re.sub(r"\\s+", "", style_name).lower())
            if role == "heading4" and deeper:
                outline_level = int(deeper.group(1)) - 1
            outline.set(W("val"), str(outline_level))
            indent = get_or_add(get_or_add(paragraph, W("pPr")), W("ind"))
            for attribute in ("left", "right", "leftChars", "rightChars"):
                indent.set(W(attribute), "0")

        # OMML content uses m:t rather than w:t, so ordinary prose around an
        # inline formula can be normalized without touching the formula.
        skip_cleanup = role in {"reference_heading"}
        counts["text_changes"] += normalize_paragraph_text(
            paragraph, role=role, skip=skip_cleanup
        )
        for run in paragraph.iter(W("r")):
            if run.find(W("t")) is not None:
                set_run_visual(
                    run,
                    points=size,
                    east_asia=str(format_config["east_asia_font"]),
                    western=str(format_config["western_font"]),
                )
    return dict(counts)


def patch_crossref_number_spacing(document, document_language):
    """Normalize spacing around generated figure/table references.

    \u4E2D\u6587\u6392\u7248\uFF1A\u524D\u7F00\uFF08\u56FE/\u8868/\u5F0F\uFF09\u4E0E\u7F16\u53F7\u4E4B\u95F4\u4E0D\u7559\u7A7A\u683C\uFF08"\u56FE1"\uFF09\uFF1B
    \u82F1\u6587\u524D\u7F00\uFF08Fig./Figure/Table/Equation\uFF09\u4FDD\u7559\u534A\u89D2\u7A7A\u683C\uFF08"Fig. 1"\uFF09\u3002
    \u6B63\u5219\u4ECD\u4F1A\u541E\u6389\u524D\u7F00\u540E\u5DF2\u6709\u7A7A\u767D\uFF0C\u518D\u6309\u524D\u7F00\u8BED\u8A00\u56DE\u586B\u3002
    """

    def _separator_for(prefix: str) -> str:
        return "" if prefix[0] in "\u56FE\u8868\u5F0F\u7AE0" else " "
    for link in document.xpath(".//w:hyperlink[@w:anchor]", namespaces=NS):
        anchor = link.get(W("anchor"), "")
        if not re.match(r"^(?:fig|tbl|eq):", anchor):
            continue
        previous = link.getprevious()
        whitespace_nodes = []
        while previous is not None:
            nodes = []
            for node in reversed(previous.xpath(".//w:t", namespaces=NS)):
                if not node.text:
                    continue
                if node.text.isspace():
                    whitespace_nodes.append(node)
                else:
                    nodes.append(node)
                    break
            if nodes:
                node = nodes[-1]
                pattern = r"((?:\u56FE|\u8868|\u5F0F|Fig\\.?|Figure|Table|Equation)s?)[\\s\\u3000]*$"
                if re.search(pattern, node.text):
                    def _repl(match: "re.Match[str]") -> str:
                        return match.group(1) + _separator_for(match.group(1))

                    node.text = re.sub(pattern, _repl, node.text)
                    node.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
                    for whitespace in whitespace_nodes:
                        whitespace.text = ""
                break
            previous = previous.getprevious()
    for paragraph in document.xpath(".//w:body/w:p", namespaces=NS):
        nodes = [node for node in paragraph.xpath("./w:r/w:t", namespaces=NS) if node.text]
        if nodes:
            nodes[0].text = re.sub(r"^(\u56FE|\u8868)[\\s\\u3000]*(?=\\d)",
                                   lambda match: match.group(1), nodes[0].text)


def render_csl_multilingual(pandoc, csl_path, language, references, clusters):
    """Use citeproc-js for CSL-M layouts without changing the user's style."""
    runner = Path(__file__).with_name("render_csl.cjs")
    node = os.environ.get("MD_EXPORT_WORD_NODE") or shutil.which("node")
    if not node or not runner.is_file():
        raise ExportError("\u53CC\u8BED\u5F15\u7528\u5904\u7406\u5668\u672A\u5B89\u88C5\u5B8C\u6574\uFF0C\u8BF7\u66F4\u65B0 MD Export Word \u8FD0\u884C\u65F6")
    payload = {"style":Path(csl_path).read_text(encoding="utf-8-sig"),
               "language":language,"references":list(references.values()),"clusters":clusters}
    environment = dict(os.environ, ELECTRON_RUN_AS_NODE="1")
    rendered = subprocess.run([node,str(runner)],input=json.dumps(payload,ensure_ascii=False),
        text=True,encoding="utf-8",capture_output=True,env=environment,timeout=90)
    if rendered.returncode:
        raise ExportError("\u53CC\u8BED\u5F15\u7528\u5904\u7406\u5931\u8D25\uFF1A" + rendered.stderr[-1500:])
    result = json.loads(rendered.stdout)
    html = "".join(f'<div id="md-csl-citation-{i}"><p>{entry}</p></div>'
        for i,entry in enumerate(result["citations"]))
    html += "".join(f'<div id="md-csl-bibliography-{i}">{entry}</div>'
        for i,entry in enumerate(result["bibliography"]))
    parsed = subprocess.run([str(pandoc),"--from=html","--to=json"],input=html,
        text=True,encoding="utf-8",capture_output=True)
    if parsed.returncode:
        raise ExportError("\u65E0\u6CD5\u89E3\u6790\u53CC\u8BED\u5F15\u7528\u683C\u5F0F\uFF1A" + parsed.stderr)
    entries = {}
    for block in walk_ast(json.loads(parsed.stdout).get("blocks", [])):
        if block.get("t") == "Div" and block["c"][0][0].startswith("md-csl-"):
            entries[block["c"][0][0]] = [inline for paragraph in walk_ast(block["c"][1])
                if paragraph.get("t") in {"Para","Plain"} for inline in paragraph["c"]]
    citations = [entries.get(f"md-csl-citation-{i}",[]) for i in range(len(clusters))]
    ids = [str(value) for value in (result.get("bibliographyIds") or [])]
    bibliography = []
    for i, _ in enumerate(result["bibliography"]):
        key = ids[i] if i < len(ids) else None
        bibliography.append((key, entries.get(f"md-csl-bibliography-{i}",[])))
    if any(not entry for entry in citations) or any(not inlines for _, inlines in bibliography):
        raise ExportError("\u53CC\u8BED\u5F15\u7528\u6216\u53C2\u8003\u6587\u732E\u7ED3\u679C\u4E0D\u5B8C\u6574")
    return {"citations":citations,"bibliography":bibliography,"delimiter":citation_delimiter(csl_path)}


_CJK_PATTERN = re.compile(r"[\u3400-\u4DBF\u4E00-\u9FFF]")


def looks_western_reference(reference: dict) -> bool:
    """Heuristic: an entry whose title and creators contain no CJK is western.

    GB/T 7714 renders Latin entries with English terms ("et al.") and CJK
    entries with Chinese ones ("\u7B49"). Zotero items often lack a language
    field, which citeproc needs to pick the right terms, so the exporter
    infers it from the entry's own text. Entries that already declare a
    language are never overridden.
    """
    for field in ("title", "container-title", "shortTitle", "volume-title"):
        value = reference.get(field)
        if isinstance(value, str) and _CJK_PATTERN.search(value):
            return False
    for creator in reference.get("author", []) or []:
        name = " ".join(
            str(part) for part in creator.values() if isinstance(part, str)
        )
        if _CJK_PATTERN.search(name):
            return False
    title = reference.get("title")
    return isinstance(title, str) and bool(title.strip())


def render_zotero_results(raw_docx, pandoc, csl_path, language, temp_dir, *, require_bibliography=True):
    """Render initial field results from the embedded Zotero CSL records."""
    with ZipFile(raw_docx) as archive:
        document = etree.fromstring(archive.read("word/document.xml"))
    fields = [field for field in field_inventory(document) if "ZOTERO_ITEM" in field["code"]]
    if not fields:
        return {"citations": [], "bibliography": []}
    references, blocks, clusters = {}, [], []
    for field in fields:
        marker = re.search(r"CSL_CITATION\\s+", field["code"])
        data, _ = json.JSONDecoder().raw_decode(field["code"][marker.end():].lstrip())
        citations, cluster = [], []
        for item in data["citationItems"]:
            key = "zotero-" + str(item["id"])
            reference = copy.deepcopy(item["itemData"])
            reference["id"] = key
            if not reference.get("language") and looks_western_reference(reference):
                reference["language"] = "en"
            references[key] = reference
            cluster.append({**{name:item[name] for name in ("prefix","suffix","locator","label","suppress-author") if name in item},"id":key})
            suffix = item.get("suffix", "")
            if item.get("locator"):
                label = {"page": "p.", "chapter": "chap.", "section": "sec."}.get(item.get("label", "page"), item.get("label", "p."))
                suffix = label + " " + str(item["locator"]) + (" " + suffix if suffix else "")
            citations.append({"citationId": key,
                "citationPrefix": [{"t": "Str", "c": item["prefix"]}] if item.get("prefix") else [],
                "citationSuffix": [{"t": "Str", "c": suffix}] if suffix else [],
                "citationMode": {"t": "SuppressAuthor" if item.get("suppress-author") else "NormalCitation"},
                "citationNoteNum": 0, "citationHash": 0})
        blocks.append({"t": "Para", "c": [{"t": "Cite", "c": [citations, []]}]})
        clusters.append(cluster)
    api = json.loads(subprocess.check_output([str(pandoc), "--from=markdown", "--to=json"], input="", text=True, encoding="utf-8"))["pandoc-api-version"]
    refs_path = temp_dir / "citation-records.json"
    refs_path.write_text(json.dumps(list(references.values()), ensure_ascii=False), encoding="utf-8")
    command = [str(pandoc), "--from=json", "--to=json", "--citeproc", "--bibliography=" + str(refs_path), "--metadata=lang:" + language]
    if csl_path:
        command.append("--csl=" + str(csl_path))
    result = subprocess.run(command, input=json.dumps({"pandoc-api-version": api, "meta": {}, "blocks": blocks}),
                            text=True, encoding="utf-8", capture_output=True)
    if result.returncode:
        if csl_path and "Multiple layout elements" in result.stderr:
            return render_csl_multilingual(pandoc,csl_path,language,references,clusters)
        raise ExportError("\u65E0\u6CD5\u751F\u6210\u4F5C\u8005\u2014\u5E74\u4EFD\u53CA\u53C2\u8003\u6587\u732E\u9884\u89C8\uFF1A" + result.stderr)
    rendered = json.loads(result.stdout)
    citations = [node["c"][1] for node in walk_ast(rendered.get("blocks", [])) if node.get("t") == "Cite"]
    bibliography = []
    for block in rendered.get("blocks", []):
        if block.get("t") == "Div" and block["c"][0][0] == "refs":
            for entry in block["c"][1]:
                if entry.get("t") == "Div":
                    paragraphs = [n["c"] for n in entry["c"][1] if n.get("t") in {"Para", "Plain"}]
                    if paragraphs:
                        entry_id = str(entry["c"][0][0])
                        key = entry_id[4:] if entry_id.startswith("ref-") else entry_id
                        bibliography.append((key, sum(paragraphs, [])))
    if len(citations) != len(fields) or (require_bibliography and not bibliography):
        raise ExportError("\u4F5C\u8005\u2014\u5E74\u4EFD\u6216\u53C2\u8003\u6587\u732E\u6E32\u67D3\u4E0D\u5B8C\u6574\uFF0C\u5DF2\u505C\u6B62\u5BFC\u51FA")
    return {
        "citations": citations,
        "bibliography": bibliography,
        "delimiter": citation_delimiter(csl_path),
    }


def citation_delimiter(csl_path) -> str:
    """Read the in-cluster citation delimiter from the CSL layout.

    Author-date clusters join multiple citations with this delimiter, so it
    is also the boundary used to link each citation to its bibliography
    entry. Falls back to Pandoc's default "; " when the style has none.
    """
    if not csl_path:
        return "; "
    try:
        root = etree.parse(str(csl_path)).getroot()
    except Exception:
        return "; "
    namespace = root.nsmap.get(None)
    paths = (
        ".//c:citation/c:layout",
        ".//citation/layout",
    )
    for expression in paths:
        try:
            for layout in root.xpath(
                expression, namespaces={"c": namespace} if namespace else None
            ):
                delimiter = layout.get("delimiter")
                if delimiter:
                    return delimiter
        except Exception:
            continue
    return "; "


def citation_bookmark_name(citekey) -> str:
    """Word bookmark names: letter-first, word characters only, <=40 chars."""
    safe = re.sub(r"[^A-Za-z0-9_]", "_", str(citekey))
    return ("Ref_" + safe)[:40]


def _split_run_nodes(run_nodes, delimiter: str, group_count: int):
    """Split rendered citation runs into groups per cluster citation item.

    The rendered cluster text must contain exactly group_count-1 delimiter
    occurrences; otherwise None is returned so callers can fall back to
    linking the whole cluster to its first bibliography entry. Runs that
    straddle a delimiter are duplicated and sliced by text.
    """
    if group_count <= 0:
        return None
    if group_count == 1:
        return [list(run_nodes)]

    texts, offsets = [], []
    cursor = 0
    for run in run_nodes:
        node = run.find(W("t"))
        text = node.text or "" if node is not None else ""
        offsets.append(cursor)
        texts.append(text)
        cursor += len(text)
    full = "".join(texts)
    if full.count(delimiter) != group_count - 1:
        return None
    cuts = []
    position = full.find(delimiter)
    while position >= 0:
        cuts.append(position)
        position = full.find(delimiter, position + len(delimiter))
    boundaries = set()
    for cut in cuts:
        boundaries.add(cut)
        boundaries.add(cut + len(delimiter))

    pieces = []  # (run_index, global_start, global_end)
    for index, text in enumerate(texts):
        if not text:
            continue
        start = offsets[index]
        end = start + len(text)
        points = sorted(point for point in boundaries if start < point < end)
        previous = start
        for point in points + [end]:
            if point > previous:
                pieces.append((index, previous, point))
            previous = point

    groups = [[] for _ in range(group_count)]
    for index, piece_start, piece_end in pieces:
        group_index = sum(1 for cut in cuts if cut < piece_start)
        groups[group_index].append((index, piece_start, piece_end))

    materialized = []
    for group in groups:
        nodes = []
        segments_by_run: dict[int, list] = {}
        for index, piece_start, piece_end in group:
            segments_by_run.setdefault(index, []).append((piece_start, piece_end))
        for index in sorted(segments_by_run):
            source = run_nodes[index]
            run_start = offsets[index]
            text = texts[index]
            segments = segments_by_run[index]
            # Merge adjacent segments separated only by delimiter characters.
            merged = [list(segments[0])]
            for piece_start, piece_end in segments[1:]:
                if piece_start == merged[-1][1]:
                    merged[-1][1] = piece_end
                else:
                    merged.append([piece_start, piece_end])
            for piece_start, piece_end in merged:
                if piece_start - run_start == 0 and piece_end - run_start == len(text):
                    nodes.append(source)
                else:
                    clone = copy.deepcopy(source)
                    node = clone.find(W("t"))
                    node.text = text[piece_start - run_start:piece_end - run_start]
                    nodes.append(clone)
        materialized.append(nodes)
    return materialized


def _next_bookmark_id(document) -> int:
    highest = 0
    for node in document.iter(W("bookmarkStart")):
        try:
            highest = max(highest, int(node.get(W("id"), "0")))
        except ValueError:
            continue
    return highest + 1


def linked_citation_nodes(run_nodes, item_keys, delimiter: str, anchor_for):
    """Wrap citation runs in internal hyperlinks to bibliography bookmarks.

    Single-citation clusters link directly. Multi-citation clusters link
    each rendered citation to its own entry when the delimiter splits the
    text cleanly; otherwise the whole cluster links to the first entry.
    Runs whose target entry has no bookmark stay outside any link.
    """
    keys = [key for key in item_keys if key in anchor_for]
    if not keys:
        return list(run_nodes)
    groups = _split_run_nodes(run_nodes, delimiter, len(keys))
    if groups is None:
        keys = keys[:1]
        groups = [list(run_nodes)]
    output = []
    for key, group in zip(keys, groups):
        anchor = anchor_for.get(key)
        if not anchor or not group:
            output.extend(group)
            continue
        link = etree.Element(W("hyperlink"))
        link.set(W("anchor"), anchor)
        for run in group:
            link.append(run)
        output.append(link)
    return output


def normalize_zotero_run_fonts_english(document, western_font):
    """\u82F1\u6587\u6587\u6863\uFF1AZotero \u57DF\u5185 run \u7684 rFonts \u56DB\u69FD\u4F4D\u7EDF\u4E00\u4E3A\u897F\u6587\u5B57\u4F53\u3002

    strict \u6821\u9A8C\u8981\u6C42\u82F1\u6587\u6587\u6863\u5F15\u7528\u62EC\u53F7 run \u7684 ascii/hAnsi/cs/eastAsia
    \u5168\u90E8\u7B49\u4E8E\u897F\u6587\u5B57\u4F53\u4E14\u65E0 eastAsia hint\uFF1Bapply_zotero_results \u590D\u5236\u7684
    \u539F\u59CB rPr \u53EF\u80FD\u5E26\u4E2D\u6587\u5B57\u4F53\uFF08eastAsia=\u5B8B\u4F53\uFF09\uFF0C\u6B64\u5904\u7EDF\u4E00\u4FEE\u6B63\u3002
    """
    for field in field_inventory(document):
        if "ZOTERO_ITEM" not in field["code"]:
            continue
        nodes = list(field["result_nodes"])
        for node in nodes:
            for run in node.xpath("ancestor-or-self::w:r", namespaces=NS):
                rpr = run.find(W("rPr"))
                if rpr is None:
                    rpr = etree.Element(W("rPr"))
                    run.insert(0, rpr)
                fonts = rpr.find(W("rFonts"))
                if fonts is None:
                    fonts = etree.SubElement(rpr, W("rFonts"))
                for slot in ("ascii", "hAnsi", "cs", "eastAsia"):
                    fonts.set(W(slot), western_font)
                fonts.attrib.pop(W("hint"), None)


def apply_zotero_results(document, results, format_config):
    """Populate live Zotero fields without changing their IDs or citation items.

    Rendered citations are additionally wrapped in internal hyperlinks that
    jump to a bookmark on the matching bibliography entry (Ctrl+Click in
    Word). Zotero refresh in Word rewrites the field results and drops the
    links; re-exporting restores them.
    """
    if not results:
        return
    def runs(inlines, inherited=None, base_rpr=None):
        output = []
        for inline in inlines:
            kind, content = inline.get("t"), inline.get("c")
            properties = dict(inherited or {})
            if kind in {"Emph", "Strong", "Superscript", "Subscript", "SmallCaps"}:
                properties[kind] = True
                output.extend(runs(content, properties, base_rpr)); continue
            if kind == "Span":
                output.extend(runs(content[1], properties, base_rpr)); continue
            if kind == "Link":
                output.extend(runs(content[1], properties, base_rpr)); continue
            text = str(content) if kind == "Str" else " " if kind in {"Space", "SoftBreak", "LineBreak"} else ""
            if not text:
                continue
            run = etree.Element(W("r"))
            rpr = copy.deepcopy(base_rpr) if base_rpr is not None else etree.Element(W("rPr"))
            run.append(rpr)
            if base_rpr is None:
                set_fonts(rpr, east_asia=str(format_config["east_asia_font"]), western=str(format_config["western_font"]))
                set_size(rpr, float(format_config["body_size_pt"]))
            for key, tag in [("Emph", "i"), ("Strong", "b"), ("SmallCaps", "smallCaps")]:
                if properties.get(key): etree.SubElement(rpr, W(tag))
            for key, value in [("Superscript", "superscript"), ("Subscript", "subscript")]:
                if properties.get(key): etree.SubElement(rpr, W("vertAlign")).set(W("val"), value)
            node = etree.SubElement(run, W("t")); node.text = text; node.set("{" + XML_NS + "}space", "preserve")
            output.append(run)
        return output
    fields = [field for field in field_inventory(document) if "ZOTERO_ITEM" in field["code"]]
    if len(fields) != len(results["citations"]):
        raise ExportError("Zotero \u5F15\u6587\u57DF\u5728\u683C\u5F0F\u5904\u7406\u540E\u53D1\u751F\u53D8\u5316")
    delimiter = str(results.get("delimiter") or "; ")
    bib = next((f for f in field_inventory(document) if "ZOTERO_BIBL" in f["code"]), None)
    anchor_for = {
        key: citation_bookmark_name(key)
        for key, _ in results.get("bibliography", [])
        if key and bib
    }
    bookmark_id = _next_bookmark_id(document)
    for field, inlines in zip(fields, results["citations"]):
        old = field["result_nodes"]
        if not old:
            raise ExportError("Zotero \u5F15\u6587\u57DF\u7F3A\u5C11\u663E\u793A\u7ED3\u679C")
        first_run = old[0].getparent(); parent = first_run.getparent(); index = parent.index(first_run)
        marker = re.search(r"CSL_CITATION\\s+", field["code"])
        data, _ = json.JSONDecoder().raw_decode(field["code"][marker.end():].lstrip())
        item_keys = ["zotero-" + str(item.get("id")) for item in data.get("citationItems", [])]
        rendered_runs = runs(inlines, base_rpr=first_run.find(W("rPr")))
        for node in linked_citation_nodes(rendered_runs, item_keys, delimiter, anchor_for):
            parent.insert(index, node); index += 1
        for node in old: node.text = ""
        data["properties"]["formattedCitation"] = stringify_inlines(inlines)
        data["properties"]["plainCitation"] = stringify_inlines(inlines)
        field["code_nodes"][0].text = " ADDIN ZOTERO_ITEM CSL_CITATION " + json.dumps(data, ensure_ascii=False)
        for node in field["code_nodes"][1:]: node.text = ""
    if bib and results["bibliography"]:
        original = bib["result_nodes"][0].getparent().getparent()
        body = original.getparent(); index = body.index(original)
        before, after, separated = [], [], False
        for child in original:
            if child.tag == W("pPr"): continue
            if not separated:
                before.append(copy.deepcopy(child))
                if child.xpath("./w:fldChar[@w:fldCharType='separate']", namespaces=NS): separated = True
            elif child.xpath("./w:fldChar[@w:fldCharType='end']", namespaces=NS): after.append(copy.deepcopy(child))
        for i, (bib_key, inlines) in enumerate(results["bibliography"]):
            paragraph = etree.Element(W("p")); paragraph.append(copy.deepcopy(original.find(W("pPr"))))
            if i == 0:
                for child in before: paragraph.append(child)
            anchor = anchor_for.get(bib_key)
            if anchor:
                start = etree.SubElement(paragraph, W("bookmarkStart"))
                start.set(W("id"), str(bookmark_id)); start.set(W("name"), anchor)
            for run in runs(inlines): paragraph.append(run)
            if anchor:
                end = etree.SubElement(paragraph, W("bookmarkEnd"))
                end.set(W("id"), str(bookmark_id))
                bookmark_id += 1
            if i == len(results["bibliography"]) - 1:
                for child in after: paragraph.append(child)
            body.insert(index+i, paragraph)
        body.remove(original)
def reorder_bilingual_table_captions(document, *, styles):
    """Keep existing EN table captions above their table; retain notes below.

    Move complete XML paragraphs so cross-reference fields and formatting survive.
    Only an adjacent EN caption with the same number as the preceding CN caption
    belongs to this table; do not consume a later table's heading.
    """
    names = {value: key for key, value in styles.items()}
    moved = 0
    for table in list(document.iter(W("tbl"))):
        previous = table.getprevious()
        while previous is not None and previous.tag == W("p") and not paragraph_text(previous) and not previous.xpath('.//w:drawing|.//w:fldChar', namespaces=NS):
            previous = previous.getprevious()
        if previous is None or previous.tag != W("p"):
            continue
        cn = re.match(r"^(?:\u8868\\s*|Table\\s+)([0-9]+(?:[.\uFF0E-][0-9]+)*)", paragraph_text(previous), re.I)
        if not cn:
            continue
        node = table.getnext()
        while node is not None:
            following = node.getnext()
            # pandoc-crossref wraps each table in bookmarkStart/bookmarkEnd.
            # Move only the caption, leaving cross-reference anchors intact.
            if node.tag in {W("bookmarkStart"), W("bookmarkEnd"), W("proofErr")}:
                node = following
                continue
            if node.tag != W("p"):
                break
            text = paragraph_text(node)
            if not text and not node.xpath('.//w:drawing|.//w:fldChar', namespaces=NS):
                node = following
                continue
            if is_note_paragraph_text(text):
                node = following
                continue
            style = node.find('w:pPr/w:pStyle', NS)
            name = names.get(style.get(W("val")), "") if style is not None else ""
            en = re.match(r"^Table\\s+([0-9]+(?:[.\uFF0E-][0-9]+)*)", text, re.I)
            if name.casefold() == "table caption en" and en and en[1] == cn[1]:
                table.addprevious(node)
                moved += 1
            break
    return moved


def patch_docx(
    raw_docx: Path,
    output_docx: Path,
    *,
    source_inventory: dict[str, Any],
    source_scripts: dict[str, int],
    format_config: dict[str, Any],
) -> dict[str, Any]:
    parser = etree.XMLParser(remove_blank_text=False, resolve_entities=False)
    replacements: dict[str, bytes] = {}

    with ZipFile(raw_docx) as source:
        bad = source.testzip()
        if bad:
            raise ExportError(f"Pandoc \u8F93\u51FA DOCX \u635F\u574F\uFF1A{bad}")

        document = etree.fromstring(source.read("word/document.xml"), parser)
        styles_root = etree.fromstring(source.read("word/styles.xml"), parser)
        settings = etree.fromstring(source.read("word/settings.xml"), parser)
        custom_properties = None
        if "docProps/custom.xml" in source.namelist():
            custom_properties = etree.fromstring(
                source.read("docProps/custom.xml"), parser
            )
        raw_script_baseline = script_run_counts(document)
        rels = None
        if "word/_rels/document.xml.rels" in source.namelist():
            rels = etree.fromstring(
                source.read("word/_rels/document.xml.rels"), parser
            )

        inherited_font_report = patch_inherited_font_defaults(
            styles_root,
            document_language=source_inventory.get("document_language", ""),
            format_config=format_config,
        )
        patch_english_body_style_indents(styles_root, format_config)
        styles = style_id_map(styles_root)
        reorder_bilingual_table_captions(document, styles=styles)
        body_report = format_body_paragraphs(
            document,
            styles=styles,
            format_config=format_config,
            document_title=source_inventory.get("document_title"),
        )
        zotero_parenthesis_report = (
            patch_english_zotero_citation_parentheses(
                document,
                document_language=source_inventory.get(
                    "document_language", ""
                ),
                western_font=str(format_config["western_font"]),
            )
        )
        zotero_preferences_report = patch_zotero_document_preferences(
            custom_properties,
            document_language=source_inventory.get("document_language", ""),
            style_id=source_inventory.get("zotero_csl_style", "apa"),
            force=source_inventory.get("citation_style_selected", False),
        )
        duplicate_image_captions_removed = (
            remove_redundant_generated_image_captions(
                document,
                image_caption_style_id=get_style_id(
                    styles,
                    "Image Caption",
                ),
            )
        )
        inserted_bibliography = source_inventory.get("generate_bibliography", True) and insert_bibliography_field(
            document,
            bibliography_style_id=get_style_id(styles, "Bibliography"),
            format_config=format_config,
        )
        max_width_dxa = content_width_dxa(format_config)
        wrapped_equations = wrap_numbered_display_equations(
            document,
            max_width_dxa=max_width_dxa,
            format_config=format_config,
            equation_numbers=source_inventory.get("equation_numbers", []),
        )

        formal_tables = 0
        equation_tables = 0
        compact_id = get_style_id(styles, "Compact")
        for table in document.xpath(".//w:tbl", namespaces=NS):
            if is_equation_layout_table(table):
                equation_tables += 1
                format_equation_table(
                    table,
                    max_width_dxa=max_width_dxa,
                    format_config=format_config,
                )
            else:
                formal_tables += 1
                format_formal_table(
                    table,
                    compact_style_id=compact_id,
                    max_width_dxa=max_width_dxa,
                    format_config=format_config,
                )

        format_math(
            document,
            compact_style_id=compact_id,
            note_style_id=get_style_id(
                styles,
                "Figure Table Note",
                "Body Text",
                "Normal",
                "Compact",
            ),
            format_config=format_config,
        )
        image_resize_report = resize_inline_images(
            document,
            max_width_emu=content_width_emu(format_config),
            max_height_emu=(
                figure_image_max_height_dxa(format_config) * 635
            ),
        )
        quote_splits = split_quote_runs(
            document,
            format_config=format_config,
        )
        field_counts = color_fields(document)
        hyperlink_counts = style_hyperlinks(document, rels)
        missing_placeholders = style_missing_citation_placeholders(
            document,
            source_inventory.get("missing_citekeys", []),
        )
        materialize_text_colors(styles_root, document)
        custom_highlight_report = patch_custom_mark_highlights(
            styles_root,
            document,
        )
        scripts_before_results = script_run_counts(document)
        apply_zotero_results(document, source_inventory.get("citation_results"), format_config)
        if is_english_document_language(
            source_inventory.get("document_language", "")
        ):
            normalize_zotero_run_fonts_english(
                document, str(format_config["western_font"])
            )
        cluster_resize = fit_figure_caption_clusters(
            document, styles=styles, format_config=format_config)
        for key, value in cluster_resize.items():
            image_resize_report[key] = image_resize_report.get(key, 0) + value
        figure_reflow_report = reflow_large_figures(
            document, styles=styles, format_config=format_config)
        scripts_after_results = script_run_counts(document)
        for key in raw_script_baseline:
            raw_script_baseline[key] += scripts_after_results.get(key, 0) - scripts_before_results.get(key, 0)
        patch_crossref_number_spacing(document, format_config.get("document_language", ""))
        patch_section(document, format_config=format_config)
        patch_settings(settings)
        patch_bibliography_indents(
            document, styles_root, format_config=format_config
        )

        replacements["word/document.xml"] = etree.tostring(
            document,
            xml_declaration=True,
            encoding="UTF-8",
            standalone=True,
        )
        replacements["word/styles.xml"] = etree.tostring(
            styles_root,
            xml_declaration=True,
            encoding="UTF-8",
            standalone=True,
        )
        replacements["word/settings.xml"] = etree.tostring(
            settings,
            xml_declaration=True,
            encoding="UTF-8",
            standalone=True,
        )
        if custom_properties is not None:
            replacements["docProps/custom.xml"] = etree.tostring(
                custom_properties,
                xml_declaration=True,
                encoding="UTF-8",
                standalone=True,
            )

        output_docx.parent.mkdir(parents=True, exist_ok=True)
        handle = tempfile.NamedTemporaryFile(
            prefix=output_docx.stem + "-",
            suffix=".tmp",
            dir=output_docx.parent,
            delete=False,
        )
        temp_path = Path(handle.name)
        handle.close()
        try:
            with ZipFile(
                temp_path, "w", compression=ZIP_DEFLATED
            ) as target:
                for info in source.infolist():
                    data = replacements.get(info.filename)
                    if data is None:
                        data = source.read(info.filename)
                    target.writestr(info, data)
            os.replace(temp_path, output_docx)
        except Exception:
            temp_path.unlink(missing_ok=True)
            raise

    validation = validate_docx(
        output_docx,
        source_inventory=source_inventory,
        source_scripts=raw_script_baseline,
        format_config=format_config,
    )
    return {
        "body": body_report,
        "formal_tables": formal_tables,
        "equation_tables": equation_tables,
        "numbered_equations_wrapped": wrapped_equations,
        "resized_images": image_resize_report.get("total", 0),
        "image_resize": image_resize_report,
        "duplicate_image_captions_removed": (
            duplicate_image_captions_removed
        ),
        "figure_reflow": figure_reflow_report,
        "quote_run_splits": quote_splits,
        "raw_script_baseline": raw_script_baseline,
        "fields": field_counts,
        "hyperlinks": hyperlink_counts,
        "missing_citation_placeholders": missing_placeholders,
        "bibliography_inserted": inserted_bibliography,
        "inherited_fonts": inherited_font_report,
        "zotero_parentheses": zotero_parenthesis_report,
        "zotero_preferences": zotero_preferences_report,
        "custom_highlights": custom_highlight_report,
        "format_config": format_config,
        "validation": validation,
    }


def field_code_counts(document: etree._Element) -> Counter:
    counts = Counter()
    for field in field_inventory(document):
        code = field["code"].upper()
        if "ZOTERO_ITEM" in code:
            counts["ZOTERO_ITEM"] += 1
        elif "ZOTERO_BIBL" in code:
            counts["ZOTERO_BIBL"] += 1
        else:
            key = field["code"].split(maxsplit=1)[0] if field["code"] else ""
            counts[key or "(empty)"] += 1
    return counts


def zotero_author_prefix_field_count(document: etree._Element) -> int:
    count = 0
    decoder = json.JSONDecoder()
    for field in field_inventory(document):
        code = field["code"]
        if "ZOTERO_ITEM" not in code.upper():
            continue
        if not any("<Do Zotero Refresh" in (node.text or "") for node in field["result_nodes"]):
            continue
        marker = re.search(r"CSL_CITATION\\s+", code, flags=re.IGNORECASE)
        if marker is None:
            continue
        try:
            citation, _ = decoder.raw_decode(code[marker.end():].lstrip())
        except json.JSONDecodeError:
            continue
        if any(
            item.get("suppress-author") is True
            for item in citation.get("citationItems", [])
            if isinstance(item, dict)
        ):
            count += 1
    return count


def script_run_counts(document: etree._Element) -> dict[str, int]:
    runs = Counter()
    chars = Counter()
    for run in document.xpath(".//w:r", namespaces=NS):
        vert = run.find("w:rPr/w:vertAlign", namespaces=NS)
        if vert is None:
            continue
        kind = vert.get(W("val"))
        value = "".join(run.xpath(".//w:t/text()", namespaces=NS))
        runs[kind] += 1
        chars[kind] += len(value)
    return {
        "subscript_runs": runs["subscript"],
        "superscript_runs": runs["superscript"],
        "subscript_chars": chars["subscript"],
        "superscript_chars": chars["superscript"],
    }


def validate_table_borders(table: etree._Element) -> list[str]:
    issues: list[str] = []
    rows = table.findall(W("tr"))
    for row_index, row in enumerate(rows):
        for cell in row.findall(W("tc")):
            borders = cell.find("w:tcPr/w:tcBorders", namespaces=NS)
            if borders is None:
                issues.append("\u5355\u5143\u683C\u7F3A\u5C11\u663E\u5F0F\u8FB9\u6846\u5B9A\u4E49")
                continue
            values = {
                child.tag.split("}")[-1]: child.get(W("val"))
                for child in borders
            }
            if any(
                values.get(side) not in ("nil", "none")
                for side in ("left", "right", "insideH", "insideV")
            ):
                issues.append("\u5B58\u5728\u7AD6\u7EBF\u6216\u5185\u90E8\u6A2A\u7EBF")
            if row_index not in (0, len(rows) - 1):
                if values.get("top") not in ("nil", "none") or values.get(
                    "bottom"
                ) not in ("nil", "none"):
                    issues.append("\u8868\u4F53\u4E2D\u95F4\u884C\u5B58\u5728\u6A2A\u7EBF")
    return issues


def inherited_font_issues(
    styles_root: etree._Element,
    *,
    document_language: str | None,
    format_config: dict[str, Any],
) -> list[str]:
    issues: list[str] = []
    expected = {
        "ascii": str(format_config["western_font"]),
        "hAnsi": str(format_config["western_font"]),
        "cs": str(format_config["western_font"]),
        "eastAsia": str(format_config["east_asia_font"]),
    }

    def check_rpr(label: str, rpr: etree._Element | None) -> None:
        fonts = direct(rpr, W("rFonts")) if rpr is not None else None
        if fonts is None:
            issues.append(f"{label} is missing inherited rFonts")
            return
        actual = {slot: fonts.get(W(slot)) for slot in expected}
        if actual != expected:
            issues.append(
                f"{label} inherited fonts are {actual}, expected {expected}"
            )
        if is_english_document_language(document_language):
            language = normalize_document_language(document_language)
            lang = direct(rpr, W("lang"))
            if lang is None or (
                lang.get(W("val")) != language
                or lang.get(W("eastAsia")) != language
            ):
                issues.append(
                    f"{label} language inheritance is not {language}"
                )

    default_rpr = styles_root.find(
        "w:docDefaults/w:rPrDefault/w:rPr",
        namespaces=NS,
    )
    check_rpr("docDefaults", default_rpr)

    found_styles: set[str] = set()
    for style in styles_root.findall(W("style")):
        name_node = direct(style, W("name"))
        style_name = name_node.get(W("val"), "") if name_node is not None else ""
        if style_name not in INHERITED_FONT_STYLE_NAMES:
            continue
        found_styles.add(style_name)
        check_rpr(f"style {style_name}", direct(style, W("rPr")))
    missing_styles = INHERITED_FONT_STYLE_NAMES - found_styles
    if missing_styles:
        issues.append(
            "Missing inherited-font styles: " + ", ".join(sorted(missing_styles))
        )
    return issues


def zotero_document_preference_issues(
    custom_root: etree._Element | None,
    *,
    document_language: str | None,
    style_id: str | None,
    force: bool = False,
) -> list[str]:
    if not force and not is_english_document_language(document_language):
        return []
    expected_style = normalize_zotero_style_id(style_id)
    if custom_root is None:
        return ["English export is missing docProps/custom.xml"]
    raw = zotero_preference_text(custom_root)
    if not raw:
        return ["English export is missing Zotero document preferences"]
    try:
        preferences = etree.fromstring(raw.encode("utf-8"))
    except etree.XMLSyntaxError:
        return ["English Zotero document preferences are malformed"]
    style = preferences.find("style")
    expected_uri = zotero_style_uri(expected_style)
    issues: list[str] = []
    if style is None or style.get("id") != expected_uri:
        actual = style.get("id") if style is not None else "missing"
        issues.append(
            f"English Zotero style is {actual}, expected {expected_uri}"
        )
    locale = "en-US" if is_english_document_language(document_language) else "zh-CN"
    if style is None or style.get("locale") != locale:
        issues.append(f"Zotero style locale is not {locale}")
    field_types = [
        node.get("value")
        for node in preferences.xpath("./prefs/pref[@name='fieldType']")
    ]
    if field_types != ["Field"]:
        issues.append(
            f"English Zotero fieldType is {field_types or 'missing'}"
        )
    return issues


def english_zotero_parenthesis_issues(
    document: etree._Element,
    *,
    document_language: str | None,
    western_font: str,
) -> list[str]:
    if not is_english_document_language(document_language):
        return []
    issues: list[str] = []
    for index, field in enumerate(field_inventory(document), start=1):
        if "ZOTERO_ITEM" not in field["code"].upper():
            continue
        _, replacements = normalize_zotero_formatted_citation(field["code"])
        if replacements:
            issues.append(
                f"Zotero citation field {index} retains full-width parentheses"
            )
        for text_node in field["result_nodes"]:
            value = text_node.text or ""
            if "\uFF08" in value or "\uFF09" in value:
                issues.append(
                    f"Zotero citation result {index} retains full-width parentheses"
                )
                break
            if "(" not in value and ")" not in value:
                continue
            runs = text_node.xpath("ancestor::w:r[1]", namespaces=NS)
            fonts = (
                runs[0].find("w:rPr/w:rFonts", namespaces=NS)
                if runs
                else None
            )
            if fonts is None:
                issues.append(
                    f"Zotero citation parentheses {index} lack direct fonts"
                )
                break
            actual = {
                slot: fonts.get(W(slot))
                for slot in ("ascii", "hAnsi", "cs", "eastAsia")
            }
            if any(value != western_font for value in actual.values()):
                issues.append(
                    f"Zotero citation parentheses {index} use {actual}"
                )
                break
            if fonts.get(W("hint")) == "eastAsia":
                issues.append(
                    f"Zotero citation parentheses {index} retain eastAsia hint"
                )
                break
    return issues


def highlighted_character_count(document: etree._Element) -> int:
    count = 0
    for run in document.xpath(
        ".//w:r[w:rPr/w:highlight[not(@w:val='none')]]",
        namespaces=NS,
    ):
        text = "".join(run.xpath(".//w:t/text()", namespaces=NS))
        count += sum(not character.isspace() for character in text)
    return count


def shaded_character_counts(document: etree._Element) -> dict[str, int]:
    counts: Counter[str] = Counter()
    for run in document.xpath(".//w:r[w:rPr/w:shd]", namespaces=NS):
        fill = run.xpath("string(./w:rPr/w:shd/@w:fill)", namespaces=NS)
        if re.fullmatch(r"[0-9A-Fa-f]{6}", fill or ""):
            text = "".join(run.xpath(".//w:t/text()", namespaces=NS))
            counts[fill.upper()] += sum(
                not character.isspace() for character in text
            )
    return dict(sorted(counts.items()))


def validate_docx(
    path: Path,
    *,
    source_inventory: dict[str, Any],
    source_scripts: dict[str, int],
    format_config: dict[str, Any],
) -> dict[str, Any]:
    validation_result: dict[str, Any] | None = None
    validation_errors: list[str] = []
    with ZipFile(path) as archive:
        bad = archive.testzip()
        if bad:
            raise ExportError(f"\u6700\u7EC8 DOCX ZIP \u6821\u9A8C\u5931\u8D25\uFF1A{bad}")
        document = etree.fromstring(archive.read("word/document.xml"))
        settings = etree.fromstring(archive.read("word/settings.xml"))
        styles_root = etree.fromstring(archive.read("word/styles.xml"))
        custom_properties = (
            etree.fromstring(archive.read("docProps/custom.xml"))
            if "docProps/custom.xml" in archive.namelist()
            else None
        )
        styles = style_id_map(styles_root)
        fields = field_code_counts(document)
        scripts = script_run_counts(document)
        inline_images = len(
            document.xpath(".//wp:inline", namespaces=NS)
        )
        floating_images = len(
            document.xpath(".//wp:anchor", namespaces=NS)
        )
        math_count = len(document.xpath(".//m:oMath", namespaces=NS))
        tables = document.xpath(".//w:tbl", namespaces=NS)
        equation_tables = [
            table
            for table in tables
            if is_equation_layout_table(table)
        ]
        formal_tables = [table for table in tables if table not in equation_tables]
        sections = document.xpath(".//w:sectPr", namespaces=NS)
        if len(sections) != 1:
            raise ExportError(f"\u8282\u6570\u91CF\u5F02\u5E38\uFF1A{len(sections)}")
        sect = sections[0]
        pg_sz = sect.find(W("pgSz"))
        pg_mar = sect.find(W("pgMar"))
        caption_half_points = str(
            int(round(float(format_config["caption_size_pt"]) * 2))
        )
        note_half_points = str(
            int(round(float(format_config["note_size_pt"]) * 2))
        )
        table_half_points = str(
            int(round(float(format_config["table_size_pt"]) * 2))
        )
        expected_margins = page_margins_twips(format_config)

        errors: list[str] = []
        errors.extend(english_body_style_indent_issues(styles_root, format_config))
        errors.extend(
            inherited_font_issues(
                styles_root,
                document_language=source_inventory.get(
                    "document_language", ""
                ),
                format_config=format_config,
            )
        )
        errors.extend(
            zotero_document_preference_issues(
                custom_properties,
                document_language=source_inventory.get(
                    "document_language", ""
                ),
                style_id=source_inventory.get("zotero_csl_style", "apa"),
                force=source_inventory.get("citation_style_selected", False),
            )
        )
        errors.extend(
            english_zotero_parenthesis_issues(
                document,
                document_language=source_inventory.get(
                    "document_language", ""
                ),
                western_font=str(format_config["western_font"]),
            )
        )
        expected_highlight_chars = int(
            source_inventory.get("highlight_chars", 0)
        )
        actual_highlight_chars = highlighted_character_count(document)
        if actual_highlight_chars < expected_highlight_chars:
            errors.append(
                "Markdown highlighter count is incomplete: "
                f"expected at least {expected_highlight_chars} highlighted "
                f"characters, found {actual_highlight_chars}"
            )
        if expected_highlight_chars and any(
            "==" in (node.text or "")
            for node in document.xpath(".//w:t", namespaces=NS)
        ):
            errors.append("Literal == highlight markers remain in Word text")
        expected_custom_highlights = {
            str(color).upper(): int(count)
            for color, count in source_inventory.get(
                "custom_highlight_chars", {}
            ).items()
        }
        actual_custom_highlights = shaded_character_counts(document)
        for color, expected_count in expected_custom_highlights.items():
            actual_count = actual_custom_highlights.get(color, 0)
            if actual_count < expected_count:
                errors.append(
                    "Custom Markdown highlight count is incomplete for "
                    f"#{color}: expected at least {expected_count} "
                    f"characters, found {actual_count}"
                )
        if expected_custom_highlights and any(
            "<mark" in (node.text or "").lower()
            for node in document.xpath(".//w:t", namespaces=NS)
        ):
            errors.append("Literal HTML mark tags remain in Word text")
        expected_zotero_fields = int(
            source_inventory.get(
                "expected_zotero_fields",
                source_inventory["citation_clusters"],
            )
        )
        if fields["ZOTERO_ITEM"] != expected_zotero_fields:
            errors.append(
                "Zotero \u5F15\u6587\u57DF\u6570\u91CF\u4E0D\u4E00\u81F4\uFF1A"
                f"\u671F\u671B {expected_zotero_fields}\uFF0C"
                f"\u5B9E\u9645 {fields['ZOTERO_ITEM']}"
            )
        expected_bibliography = int(source_inventory.get("generate_bibliography", True))
        if fields["ZOTERO_BIBL"] != expected_bibliography:
            errors.append(
                f"Zotero Bibliography \u57DF\u5E94\u4E3A {expected_bibliography}\uFF0C\u5B9E\u9645 {fields['ZOTERO_BIBL']}"
            )
        missing_citekeys = list(
            source_inventory.get("missing_citekeys", [])
        )
        for citekey in missing_citekeys:
            text_nodes = document.xpath(
                ".//w:t[contains(., $needle)]",
                namespaces=NS,
                needle=f"@{citekey}",
            )
            if not text_nodes:
                errors.append(f"\u7F3A\u5931\u5F15\u7528\u5360\u4F4D\u7B26 @{citekey} \u672A\u4FDD\u7559")
                continue
            for text_node in text_nodes:
                runs = text_node.xpath("ancestor::w:r[1]", namespaces=NS)
                if not runs:
                    errors.append(f"\u7F3A\u5931\u5F15\u7528\u5360\u4F4D\u7B26 @{citekey} \u7F3A\u5C11\u6587\u5B57\u8FD0\u884C")
                    break
                run = runs[0]
                color = run.xpath(
                    "string(./w:rPr/w:color/@w:val)", namespaces=NS
                )
                highlight = run.xpath(
                    "string(./w:rPr/w:highlight/@w:val)", namespaces=NS
                )
                underline = run.xpath(
                    "string(./w:rPr/w:u/@w:val)", namespaces=NS
                )
                bold = run.find("w:rPr/w:b", namespaces=NS)
                if (
                    color != "C00000"
                    or highlight != "yellow"
                    or underline != "single"
                    or bold is None
                ):
                    errors.append(
                        f"\u7F3A\u5931\u5F15\u7528\u5360\u4F4D\u7B26 @{citekey} \u672A\u6309\u7EA2\u5B57\u9EC4\u5E95\u52A0\u7C97\u4E0B\u5212\u7EBF\u6807\u8BB0"
                    )
                    break
        if inline_images != len(source_inventory["image_targets"]):
            errors.append(
                "\u56FE\u7247\u6570\u91CF\u4E0D\u4E00\u81F4\uFF1A"
                f"\u671F\u671B {len(source_inventory['image_targets'])}\uFF0C"
                f"\u5B9E\u9645 {inline_images}"
            )
        if floating_images:
            errors.append(f"\u5B58\u5728 {floating_images} \u4E2A\u6D6E\u52A8\u56FE\u7247")
        if len(formal_tables) != source_inventory["table_count"]:
            errors.append(
                "\u6B63\u5F0F\u8868\u683C\u6570\u91CF\u4E0D\u4E00\u81F4\uFF1A"
                f"\u671F\u671B {source_inventory['table_count']}\uFF0C"
                f"\u5B9E\u9645 {len(formal_tables)}"
            )
        expected_equation_tables = len(
            source_inventory.get("equation_numbers", [])
        )
        if len(equation_tables) != expected_equation_tables:
            errors.append(
                "\u516C\u5F0F\u7F16\u53F7\u5E03\u5C40\u6570\u91CF\u4E0D\u4E00\u81F4\uFF1A"
                f"\u671F\u671B {expected_equation_tables}\uFF0C"
                f"\u5B9E\u9645 {len(equation_tables)}"
            )
        if math_count != source_inventory["math_count"]:
            errors.append(
                "\u516C\u5F0F\u6570\u91CF\u4E0D\u4E00\u81F4\uFF1A"
                f"\u671F\u671B {source_inventory['math_count']}\uFF0C\u5B9E\u9645 {math_count}"
            )
        if source_scripts["subscript_chars"] and (
            scripts["subscript_chars"] != source_scripts["subscript_chars"]
        ):
            errors.append(
                "\u4E0B\u6807\u5B57\u7B26\u6570\u91CF\u4E0D\u4E00\u81F4\uFF1A"
                f"\u671F\u671B {source_scripts['subscript_chars']}\uFF0C"
                f"\u5B9E\u9645 {scripts['subscript_chars']}"
            )
        if source_scripts["superscript_chars"] and (
            scripts["superscript_chars"] != source_scripts["superscript_chars"]
        ):
            errors.append(
                "\u4E0A\u6807\u5B57\u7B26\u6570\u91CF\u4E0D\u4E00\u81F4\uFF1A"
                f"\u671F\u671B {source_scripts['superscript_chars']}\uFF0C"
                f"\u5B9E\u9645 {scripts['superscript_chars']}"
            )

        image_caption_id = get_style_id(styles, "Image Caption")
        table_caption_id = get_style_id(styles, "Table Caption")
        note_style_id = get_style_id(
            styles,
            "Figure Table Note",
            "Body Text",
            "Normal",
            "Compact",
        )
        title_style_id = get_style_id(
            styles, "Title", "\u6807\u9898"
        )
        body_paragraphs = document.xpath(
            ".//w:body//w:p[not(ancestor::w:tbl)]", namespaces=NS
        )
        id_to_name = {value: key for key, value in styles.items()}
        role_specs: dict[str, tuple[float, int]] = {
            "title": (
                float(format_config["title_size_pt"]),
                line_twips(float(format_config["title_line_spacing"])),
            ),
            "heading1": (
                float(format_config["heading1_size_pt"]),
                line_twips(float(format_config["heading_line_spacing"])),
            ),
            "heading2": (
                float(format_config["heading2_size_pt"]),
                line_twips(float(format_config["heading_line_spacing"])),
            ),
            "reference_heading": (
                float(format_config["heading1_size_pt"]),
                line_twips(float(format_config["heading_line_spacing"])),
            ),
            "heading3": (
                float(format_config["heading3_size_pt"]),
                line_twips(float(format_config["heading_line_spacing"])),
            ),
            "heading4": (
                float(format_config["heading4_size_pt"]),
                line_twips(float(format_config["heading_line_spacing"])),
            ),
            "image_caption": (
                float(format_config["caption_size_pt"]),
                line_twips(float(format_config["caption_line_spacing"])),
            ),
            "table_caption": (
                float(format_config["caption_size_pt"]),
                line_twips(float(format_config["caption_line_spacing"])),
            ),
            "note": (
                float(format_config["note_size_pt"]),
                line_twips(float(format_config["note_line_spacing"])),
            ),
            "keywords": (
                float(format_config["body_size_pt"]),
                line_twips(float(format_config["body_line_spacing"])),
            ),
            "highlight_item": (
                float(format_config["body_size_pt"]),
                line_twips(float(format_config["body_line_spacing"])),
            ),
            "bibliography": (
                float(format_config["body_size_pt"]),
                line_twips(float(format_config["body_line_spacing"])),
            ),
            "body": (
                float(format_config["body_size_pt"]),
                line_twips(float(format_config["body_line_spacing"])),
            ),
        }
        in_highlights = False
        for paragraph_index, paragraph in enumerate(body_paragraphs, 1):
            pstyle = paragraph.xpath(
                "string(./w:pPr/w:pStyle/@w:val)", namespaces=NS
            )
            style_name = id_to_name.get(pstyle, "")
            text_value = paragraph_text(paragraph)
            if re.sub(r"\\s+", "", style_name).lower() in {
                "heading2",
                "\u6807\u98982",
            }:
                in_highlights = text_value == "Highlights"
            role = role_for_paragraph(
                paragraph,
                style_names=id_to_name,
                in_highlights=(
                    in_highlights
                    and re.sub(r"\\s+", "", style_name).lower()
                    not in {"heading2", "\u6807\u98982"}
                ),
            )
            if role == "picture" or not text_value:
                continue
            if role in {"heading1", "heading2", "heading3", "heading4", "reference_heading"}:
                if paragraph.xpath("string(w:pPr/w:jc/@w:val)", namespaces=NS) != "left":
                    errors.append(f"\u7AE0\u8282\u6807\u9898\u672A\u5DE6\u5BF9\u9F50\uFF1A{text_value}")
                if paragraph.xpath("string(w:pPr/w:ind/@w:left)", namespaces=NS) != "0":
                    errors.append(f"\u7AE0\u8282\u6807\u9898\u4ECD\u6709\u5DE6\u7F29\u8FDB\uFF1A{text_value}")
            if role == "title" and text_value != source_inventory.get("document_title", ""):
                errors.append(f"\u7AE0\u8282\u6807\u9898\u88AB\u8BEF\u8BC6\u522B\u4E3A\u6587\u7AE0\u603B\u6807\u9898\uFF1A{text_value}")
            expected_size, expected_line = role_specs[role]
            expected_half_points = str(int(round(expected_size * 2)))
            run_nodes = paragraph.xpath(".//w:r[w:t]", namespaces=NS)
            for run in run_nodes:
                size = run.xpath(
                    "string(./w:rPr/w:sz/@w:val)", namespaces=NS
                )
                fonts = run.find("w:rPr/w:rFonts", namespaces=NS)
                run_text = "".join(
                    run.xpath(".//w:t/text()", namespaces=NS)
                )
                (
                    expected_east_asia_font,
                    expected_western_font,
                ) = expected_run_fonts(
                    run,
                    run_text,
                    format_config=format_config,
                )
                if size != expected_half_points:
                    errors.append(
                        f"\u6BB5\u843D {paragraph_index}\uFF08{role}\uFF09\u5B57\u53F7\u4E0D\u662F\u8BBE\u7F6E\u503C "
                        f"{expected_size} pt"
                    )
                    break
                if fonts is None or (
                    fonts.get(W("eastAsia"))
                    != expected_east_asia_font
                    or fonts.get(W("ascii"))
                    != expected_western_font
                    or fonts.get(W("hAnsi"))
                    != expected_western_font
                ):
                    errors.append(
                        f"\u6BB5\u843D {paragraph_index}\uFF08{role}\uFF09\u5B57\u4F53\u4E0D\u662F\u8BBE\u7F6E\u503C"
                    )
                    break
            actual_line = paragraph.xpath(
                "string(./w:pPr/w:spacing/@w:line)", namespaces=NS
            )
            if actual_line != str(expected_line):
                errors.append(
                    f"\u6BB5\u843D {paragraph_index}\uFF08{role}\uFF09\u884C\u8DDD\u4E0D\u662F\u8BBE\u7F6E\u503C"
                )
            if role == "bibliography":
                expected_indent = "100" if paragraph_is_latin_only(paragraph) else "200"
                if paragraph.xpath("string(w:pPr/w:ind/@w:hangingChars)", namespaces=NS) != expected_indent:
                    errors.append(f"\u6BB5\u843D {paragraph_index} \u53C2\u8003\u6587\u732E\u60AC\u6302\u7F29\u8FDB\u4E0D\u662F\u8BBE\u7F6E\u503C")
            if role == "body":
                english_document = is_english_document_language(
                    format_config.get("document_language")
                )
                expected_first_line = str(
                    body_first_line_indent_twips(format_config)
                )
                actual_first_line = paragraph.xpath(
                    "string(./w:pPr/w:ind/@w:firstLine)",
                    namespaces=NS,
                )
                actual_chars = paragraph.xpath(
                    "string(./w:pPr/w:ind/@w:firstLineChars)",
                    namespaces=NS,
                )
                if actual_first_line != expected_first_line:
                    errors.append(
                        f"\u6BB5\u843D {paragraph_index} \u6B63\u6587\u9996\u884C\u7F29\u8FDB\u4E0D\u662F\u8BBE\u7F6E\u503C"
                    )
                if english_document:
                    if actual_chars:
                        errors.append(
                            f"\u6BB5\u843D {paragraph_index} \u82F1\u6587\u6B63\u6587\u8BEF\u7528\u4E86\u5168\u89D2\u5B57\u7B26\u7F29\u8FDB"
                        )
                else:
                    expected_chars = str(
                        int(
                            round(
                                float(
                                    format_config["body_first_line_chars"]
                                )
                                * 100
                            )
                        )
                    )
                    if actual_chars != expected_chars:
                        errors.append(
                            f"\u6BB5\u843D {paragraph_index} \u6B63\u6587\u9996\u884C\u7F29\u8FDB\u4E0D\u662F\u8BBE\u7F6E\u503C"
                        )
        expected_title = str(source_inventory.get("document_title", ""))
        title_paragraphs = [
            paragraph
            for paragraph in body_paragraphs
            if expected_title and paragraph_text(paragraph) == expected_title
        ]
        if expected_title and len(title_paragraphs) != 1:
            errors.append(
                "\u6B63\u6587\u9898\u76EE\u6570\u91CF\u4E0D\u4E00\u81F4\uFF1A"
                f"\u671F\u671B 1\uFF0C\u5B9E\u9645 {len(title_paragraphs)}"
            )
        elif title_paragraphs:
            title_paragraph = title_paragraphs[0]
            title_style = title_paragraph.xpath(
                "string(./w:pPr/w:pStyle/@w:val)", namespaces=NS
            )
            title_alignment = title_paragraph.xpath(
                "string(./w:pPr/w:jc/@w:val)", namespaces=NS
            )
            title_first_line = title_paragraph.xpath(
                "string(./w:pPr/w:ind/@w:firstLine)", namespaces=NS
            )
            if title_style != title_style_id:
                errors.append("\u6B63\u6587\u9898\u76EE\u672A\u4F7F\u7528\u72EC\u7ACB\u7684 Title \u6837\u5F0F")
            if title_alignment != "center":
                errors.append("\u6B63\u6587\u9898\u76EE\u672A\u5C45\u4E2D")
            if title_first_line not in ("", "0"):
                errors.append("\u6B63\u6587\u9898\u76EE\u5B58\u5728\u9996\u884C\u7F29\u8FDB")

        caption_paragraphs = document.xpath(
            ".//w:p[w:pPr/w:pStyle[@w:val=$image or @w:val=$table]]",
            namespaces=NS,
            image=image_caption_id,
            table=table_caption_id,
        )
        for index, paragraph in enumerate(caption_paragraphs, 1):
            caption_text = paragraph_text(paragraph)
            caption_style = paragraph.xpath(
                "string(./w:pPr/w:pStyle/@w:val)", namespaces=NS
            )
            caption_kind = (
                "figure"
                if caption_style == image_caption_id
                else "table"
            )
            accepted_titles = caption_title_candidates(
                source_inventory,
                caption_kind,
            )
            if not valid_caption_text(caption_text, accepted_titles):
                errors.append(
                    f"\u56FE\u8868\u9898 {index} \u7684\u7F16\u53F7\u6216\u9898\u540D\u683C\u5F0F\u4E0D\u6B63\u786E\uFF1A"
                    f"{caption_text!r}\uFF1B\u5141\u8BB8\u7684\u9898\u540D\u524D\u7F00\u4E3A "
                    + " / ".join(accepted_titles)
                )
            caption_sizes = paragraph.xpath(
                ".//w:r[w:t]/w:rPr/w:sz/@w:val", namespaces=NS
            )
            if not caption_sizes or any(
                value != caption_half_points for value in caption_sizes
            ):
                errors.append(
                    f"\u56FE\u8868\u9898 {index} \u5B57\u53F7\u4E0D\u662F\u8BBE\u7F6E\u503C "
                    f"{format_config['caption_size_pt']} pt"
                )

        note_paragraphs = [
            paragraph
            for paragraph in body_paragraphs
            if is_note_paragraph_text(paragraph_text(paragraph))
        ]
        expected_note_count = int(source_inventory.get("note_paragraphs", 0))
        if len(note_paragraphs) != expected_note_count:
            errors.append(
                "\u6CE8\u91CA\u6BB5\u843D\u6570\u91CF\u4E0D\u4E00\u81F4\uFF1A"
                f"\u671F\u671B {expected_note_count}\uFF0C\u5B9E\u9645 {len(note_paragraphs)}"
            )
        for index, paragraph in enumerate(note_paragraphs, 1):
            note_style = paragraph.xpath(
                "string(./w:pPr/w:pStyle/@w:val)", namespaces=NS
            )
            note_alignment = paragraph.xpath(
                "string(./w:pPr/w:jc/@w:val)", namespaces=NS
            )
            note_first_line = paragraph.xpath(
                "string(./w:pPr/w:ind/@w:firstLine)", namespaces=NS
            )
            note_hanging = paragraph.xpath(
                "string(./w:pPr/w:ind/@w:hanging)", namespaces=NS
            )
            if note_style != note_style_id:
                errors.append(f"\u56FE\u8868\u6CE8 {index} \u672A\u4F7F\u7528\u6CE8\u91CA\u6837\u5F0F")
            if note_alignment != "center":
                errors.append(f"\u56FE\u8868\u6CE8 {index} \u672A\u5C45\u4E2D")
            if note_first_line not in ("", "0") or note_hanging not in (
                "",
                "0",
            ):
                errors.append(f"\u56FE\u8868\u6CE8 {index} \u672A\u9876\u683C")
            note_sizes = paragraph.xpath(
                ".//w:r[w:t]/w:rPr/w:sz/@w:val", namespaces=NS
            )
            note_math_sizes = paragraph.xpath(
                ".//m:r/w:rPr/w:sz/@w:val", namespaces=NS
            )
            if note_sizes and any(
                value != note_half_points for value in note_sizes
            ):
                errors.append(
                    f"\u56FE\u8868\u6CE8 {index} \u666E\u901A\u6587\u5B57\u5B57\u53F7\u4E0D\u662F\u8BBE\u7F6E\u503C "
                    f"{format_config['note_size_pt']} pt"
                )
            if note_math_sizes and any(
                value != note_half_points for value in note_math_sizes
            ):
                errors.append(
                    f"\u56FE\u8868\u6CE8 {index} \u516C\u5F0F\u5B57\u53F7\u4E0D\u662F\u8BBE\u7F6E\u503C "
                    f"{format_config['note_size_pt']} pt"
                )

        for index, table in enumerate(formal_tables, 1):
            for paragraph in table.xpath(".//w:p", namespaces=NS):
                line = paragraph.xpath(
                    "string(./w:pPr/w:spacing/@w:line)", namespaces=NS
                )
                if line != str(
                    line_twips(float(format_config["table_line_spacing"]))
                ):
                    errors.append(
                        f"\u6B63\u5F0F\u8868\u683C {index} \u7684\u6587\u5B57\u884C\u8DDD\u4E0D\u662F\u8BBE\u7F6E\u503C"
                    )
                    break
                for run in paragraph.xpath(".//w:r[w:t]", namespaces=NS):
                    size = run.xpath(
                        "string(./w:rPr/w:sz/@w:val)", namespaces=NS
                    )
                    fonts = run.find("w:rPr/w:rFonts", namespaces=NS)
                    run_text = "".join(
                        run.xpath(".//w:t/text()", namespaces=NS)
                    )
                    (
                        expected_east_asia_font,
                        expected_western_font,
                    ) = expected_run_fonts(
                        run,
                        run_text,
                        format_config=format_config,
                    )
                    if size != table_half_points:
                        errors.append(
                            f"\u6B63\u5F0F\u8868\u683C {index} \u7684\u6587\u5B57\u5B57\u53F7\u4E0D\u662F\u8BBE\u7F6E\u503C "
                            f"{format_config['table_size_pt']} pt"
                        )
                        break
                    if fonts is None or (
                        fonts.get(W("eastAsia"))
                        != expected_east_asia_font
                        or fonts.get(W("ascii"))
                        != expected_western_font
                        or fonts.get(W("hAnsi"))
                        != expected_western_font
                    ):
                        errors.append(
                            f"\u6B63\u5F0F\u8868\u683C {index} \u7684\u6587\u5B57\u5B57\u4F53\u4E0D\u662F\u8BBE\u7F6E\u503C"
                        )
                        break
            table_math_sizes = table.xpath(
                ".//m:r/w:rPr/w:sz/@w:val", namespaces=NS
            )
            if table_math_sizes and any(
                value != table_half_points for value in table_math_sizes
            ):
                errors.append(
                    f"\u6B63\u5F0F\u8868\u683C {index} \u7684\u516C\u5F0F\u5B57\u53F7\u4E0D\u662F\u8BBE\u7F6E\u503C "
                    f"{format_config['table_size_pt']} pt"
                )

        # A space before a manual-refresh field is also legitimate in English
        # prose and bilingual captions; it does not identify an author prefix.
        # Citation field counts and payload checks below validate completeness.
        for paragraph in document.xpath(".//w:p", namespaces=NS):
            visible_text = paragraph_text(paragraph)
            # Only a leftover space after a Zotero manual-refresh
            # placeholder (which always ends with "]>") is an error. A
            # bare ">" followed by CJK is legitimate comparison prose
            # (e.g. \u6709\u673A\u8D28 > \u4EB2\u6CB9\u6539\u6027\u77F3\u82F1).
            if re.search(
                r"\\]>\\s+[\\u3400-\\u9fff\uFF0C\u3002\uFF1B\uFF1A\uFF1F\uFF01\u3001]", visible_text
            ):
                errors.append("\u5B58\u5728 Zotero \u5F15\u6587\u540E\u666E\u901A\u7A7A\u683C")
                break
        if pg_sz is None or (
            pg_sz.get(W("w")) != "11906" or pg_sz.get(W("h")) != "16838"
        ):
            errors.append("\u9875\u9762\u5C3A\u5BF8\u4E0D\u662F A4 \u7EB5\u5411")
        if pg_mar is None or any(
            pg_mar.get(W(side)) != str(margin)
            for side, margin in expected_margins.items()
        ):
            errors.append(f"\u9875\u8FB9\u8DDD\u4E0E\u8BBE\u7F6E\u4E0D\u7B26\uFF1A{page_margins_cm(format_config)} cm")
        if settings.find(W("trackRevisions")) is not None:
            errors.append("\u8F93\u51FA\u610F\u5916\u542F\u7528\u4E86\u4FEE\u8BA2\u6A21\u5F0F")
        update_fields = settings.find(W("updateFields"))
        if update_fields is not None and update_fields.get(W("val")) not in (
            None,
            "0",
            "false",
            "off",
        ):
            errors.append("\u8F93\u51FA\u610F\u5916\u542F\u7528\u4E86\u6253\u5F00\u6587\u6863\u65F6\u81EA\u52A8\u66F4\u65B0\u5168\u90E8\u57DF")
        if sect.find(W("lnNumType")) is not None:
            errors.append("\u8F93\u51FA\u610F\u5916\u542F\u7528\u4E86\u884C\u53F7")

        for index, table in enumerate(formal_tables, 1):
            issues = validate_table_borders(table)
            if issues:
                errors.append(
                    f"\u6B63\u5F0F\u8868\u683C {index} \u4E09\u7EBF\u8868\u6821\u9A8C\u5931\u8D25\uFF1A{sorted(set(issues))}"
                )
        actual_equation_numbers: list[int] = []
        for index, table in enumerate(equation_tables, 1):
            for border in table.xpath(
                ".//w:tcBorders/*|./w:tblPr/w:tblBorders/*",
                namespaces=NS,
            ):
                if border.get(W("val")) not in ("nil", "none"):
                    errors.append(f"\u516C\u5F0F\u5E03\u5C40\u8868 {index} \u5B58\u5728\u53EF\u89C1\u8FB9\u6846")
                    break
            cells = table.xpath("./w:tr/w:tc", namespaces=NS)
            number_text = (
                "".join(cells[-1].xpath(".//w:t/text()", namespaces=NS))
                if cells
                else ""
            )
            if not re.fullmatch(r"\uFF08\\d+\uFF09", number_text):
                errors.append(
                    f"\u516C\u5F0F\u5E03\u5C40\u8868 {index} \u7684\u7F16\u53F7\u4E0D\u662F\u5168\u89D2\u62EC\u53F7\u683C\u5F0F"
                )
            else:
                actual_equation_numbers.append(
                    int(number_text.removeprefix("\uFF08").removesuffix("\uFF09"))
                )
        expected_equation_numbers = [
            int(value)
            for value in source_inventory.get("equation_numbers", [])
        ]
        if actual_equation_numbers != expected_equation_numbers:
            errors.append(
                "\u516C\u5F0F\u5B9E\u9645\u7F16\u53F7\u4E0E Markdown \u4E0D\u4E00\u81F4\uFF1A"
                f"\u671F\u671B {expected_equation_numbers}\uFF0C"
                f"\u5B9E\u9645 {actual_equation_numbers}"
            )

        max_width_emu = content_width_emu(format_config)
        for extent in document.xpath(".//wp:inline/wp:extent", namespaces=NS):
            if int(extent.get("cx", "0")) > max_width_emu:
                errors.append("\u5B58\u5728\u8D85\u8FC7\u5F53\u524D\u7248\u5FC3\u5BBD\u5EA6\u7684\u56FE\u7247")
                break
        max_height_emu = figure_image_max_height_dxa(format_config) * 635
        for extent in document.xpath(".//wp:inline/wp:extent", namespaces=NS):
            if int(extent.get("cy", "0")) > max_height_emu:
                errors.append("\u5B58\u5728\u8D85\u8FC7\u5F53\u524D\u7248\u5FC3\u5EFA\u8BAE\u9AD8\u5EA6\u7684\u56FE\u7247")
                break

        if errors:
            validation_errors = errors
        else:
            validation_result = {
                "fields": dict(fields),
                "export_mode": source_inventory.get("export_mode", "strict"),
                "missing_citekeys": missing_citekeys,
                "unresolved_citation_clusters": int(
                    source_inventory.get(
                        "unresolved_citation_clusters",
                        0,
                    )
                ),
                "scripts": scripts,
                "inline_images": inline_images,
                "floating_images": floating_images,
                "math_count": math_count,
                "formal_tables": len(formal_tables),
                "equation_tables": len(equation_tables),
                "equation_numbers": actual_equation_numbers,
                "title": {
                    "text": expected_title,
                    "occurrences": len(title_paragraphs),
                },
                "notes": {
                    "expected": expected_note_count,
                    "actual": len(note_paragraphs),
                    "alignment": "center",
                    "first_line_indent": 0,
                    "font_pt": format_config["note_size_pt"],
                },
                "sections": len(sections),
                "page": "A4",
                "margins_cm": page_margins_cm(format_config),
                "format_config": format_config,
                "automatic_self_check": "PASS",
            }

    if validation_errors:
        path.unlink(missing_ok=True)
        raise ExportError(
            "\u4E25\u683C\u6821\u9A8C\u5931\u8D25\uFF0C\u5DF2\u5220\u9664\u4E0D\u5408\u683C\u8F93\u51FA\uFF1A\\n- "
            + "\\n- ".join(validation_errors)
        )
    if validation_result is None:
        raise ExportError("\u4E25\u683C\u6821\u9A8C\u672A\u4EA7\u751F\u7ED3\u679C")
    return validation_result


def safe_output_stem(value: str, fallback: str) -> str:
    stem = re.sub(r'[<>:"/\\\\|?*\\x00-\\x1f]', "-", value.strip())
    stem = re.sub(r"[. ]+$", "", stem).strip()
    if not stem:
        stem = fallback.strip()
    if re.fullmatch(
        r"(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])",
        stem,
        flags=re.IGNORECASE,
    ):
        stem += "-\u6587\u6863"
    return stem or "\u5BFC\u51FA\u6587\u6863"


def unique_output_path(requested_path: Path) -> Path:
    if not requested_path.exists():
        return requested_path
    stamp = dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    stamped_stem = f"{requested_path.stem}-{stamp}"
    candidate = requested_path.with_name(
        stamped_stem + requested_path.suffix
    )
    sequence = 2
    while candidate.exists():
        candidate = requested_path.with_name(
            f"{stamped_stem}-{sequence}{requested_path.suffix}"
        )
        sequence += 1
    return candidate


def print_preflight(
    *,
    md_path: Path,
    output_path: Path,
    template: Path,
    format_config: dict[str, Any],
    inventory: dict[str, Any],
    scripts: dict[str, int],
    equation_numbers: list[int],
    image_paths: list[Path],
) -> None:
    print("\\n\u3010\u9884\u68C0\u6458\u8981\u3011")
    print(f"Markdown\uFF1A{md_path}")
    print(f"Word \u8F93\u51FA\uFF1A{output_path}")
    mode_label = (
        "\u4E25\u683C\u6A21\u5F0F"
        if inventory.get("export_mode") == "strict"
        else "\u517C\u5BB9\u6A21\u5F0F"
    )
    print(f"\u5BFC\u51FA\u6A21\u5F0F\uFF1A{mode_label}")
    print(f"\u53C2\u8003\u6A21\u677F\uFF1A{template.name}")
    print(f"\u683C\u5F0F\u65B9\u6848\uFF1A{format_config_summary(format_config)}")
    print(f"\u56FE\u7247\uFF1A{len(image_paths)}")
    print(f"\u6B63\u5F0F\u8868\u683C\uFF1A{inventory['table_count']}")
    if inventory.get("document_title"):
        print(f"\u6B63\u6587\u9898\u76EE\uFF1A{inventory['document_title']}\uFF08\u4EC5\u5BFC\u51FA 1 \u6B21\uFF09")
    print(f"\u6CE8\u91CA\u6BB5\u843D\uFF1A{inventory.get('note_paragraphs', 0)}")
    print(
        "\u516C\u5F0F\uFF1A"
        f"{inventory['math_count']}\uFF08\u884C\u95F4 {inventory['display_math_count']}\uFF09"
    )
    print(f"\u516C\u5F0F\u7F16\u53F7\uFF1A{equation_numbers or '\u65E0'}")
    print(f"Zotero \u5F15\u6587\u57DF\uFF1A{inventory['citation_clusters']}")
    if inventory.get("citekey_aliases"):
        print(
            "\u5BFC\u51FA\u671F citekey \u6620\u5C04\uFF1A"
            + "\uFF1B".join(
                f"@{source} \u2192 @{target}"
                for source, target in inventory["citekey_aliases"].items()
            )
        )
    if inventory.get("missing_citekeys"):
        print(
            "\u7F3A\u5931 citekey \u5360\u4F4D\u7B26\uFF1A"
            + "\u3001".join(f"@{key}" for key in inventory["missing_citekeys"])
        )
    print(f"\u552F\u4E00 citekey\uFF1A{len(inventory['citekeys'])}")
    print(
        "\u4E0A\u4E0B\u6807\u6807\u8BB0\uFF1A"
        f"\u4E0B\u6807 {scripts['subscript_tags']}\uFF0C"
        f"\u4E0A\u6807 {scripts['superscript_tags']}"
    )


def run_pandoc(
    *,
    pandoc: Path,
    crossref: Path,
    true_scripts: Path,
    cjk_xref_squeeze: Path,
    zotero_filter: Path,
    template: Path,
    input_path: Path,
    input_format: str,
    raw_docx: Path,
    vault_root: Path,
    md_parent: Path,
) -> str:
    resource_path = os.pathsep.join(
        [str(vault_root), str(md_parent)]
    )
    command = [
        str(pandoc),
        str(input_path),
        "--from",
        input_format,
        "--standalone",
        "--lua-filter",
        str(true_scripts),
        "--filter",
        str(crossref),
        # \u5FC5\u987B\u7D27\u8DDF pandoc-crossref \u4E4B\u540E\uFF1A\u538B\u7F29\u4E2D\u6587\u4EA4\u53C9\u5F15\u7528\u524D\u7F00\u4E0E\u7F16\u53F7\u95F4\u7684\u7A7A\u683C
        "--lua-filter",
        str(cjk_xref_squeeze),
        "--lua-filter",
        str(zotero_filter),
        "--reference-doc",
        str(template),
        "--resource-path",
        resource_path,
        "-o",
        str(raw_docx),
    ]
    env = os.environ.copy()
    env["PYTHONUTF8"] = "1"
    env["PATH"] = str(crossref.parent) + os.pathsep + env.get("PATH", "")
    # The Zotero Lua filter calls Better BibTeX at 127.0.0.1.  This Pandoc
    # build's mediabag client does not honor NO_PROXY, so remove HTTP proxy
    # variables for its loopback RPC while preserving HTTPS proxy settings.
    for proxy_key in ("HTTP_PROXY", "http_proxy", "ALL_PROXY", "all_proxy"):
        env.pop(proxy_key, None)
    # Avoid inherited locale overrides that can interfere with non-ASCII
    # citekeys in Pandoc/Lua on macOS (reported in PR #12). Only the child
    # environment changes; keep the application's locale settings intact.
    for locale_key in ("LC_ALL", "LC_CTYPE"):
        env.pop(locale_key, None)
    result = subprocess.run(
        command,
        cwd=vault_root,
        text=True,
        encoding="utf-8",
        errors="replace",
        capture_output=True,
        env=env,
    )
    combined = "\\n".join(
        part.strip()
        for part in (result.stdout, result.stderr)
        if part.strip()
    )
    if result.returncode:
        raise ExportError("Pandoc \u5BFC\u51FA\u5931\u8D25\uFF1A\\n" + combined)
    if not raw_docx.is_file():
        raise ExportError("Pandoc \u672A\u751F\u6210 Word \u6587\u4EF6")
    return combined


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="\u4ECE Obsidian Markdown \u751F\u6210\u683C\u5F0F\u5316 Word \u6587\u6863"
    )
    parser.add_argument("markdown", type=Path)
    parser.add_argument("--yes", action="store_true", help="\u8DF3\u8FC7\u786E\u8BA4")
    parser.add_argument("--no-open", action="store_true", help="\u4E0D\u81EA\u52A8\u6253\u5F00 Word")
    parser.add_argument("--preflight-only", action="store_true")
    parser.add_argument("--output", type=Path)
    parser.add_argument(
        "--template",
        type=Path,
        help="\u53C2\u8003 Word \u6A21\u677F\uFF1B\u4E5F\u53EF\u901A\u8FC7 MD_EXPORT_WORD_TEMPLATE \u8BBE\u7F6E",
    )
    parser.add_argument(
        "--format-json",
        help="Word \u683C\u5F0F\u8BBE\u7F6E JSON\uFF1B\u4E5F\u53EF\u901A\u8FC7 MD_EXPORT_WORD_FORMAT_JSON \u8BBE\u7F6E",
    )
    parser.add_argument(
        "--mode",
        choices=("strict", "compatible"),
        help="strict=\u4E25\u683C\u6A21\u5F0F\uFF0Ccompatible=\u517C\u5BB9\u6A21\u5F0F\uFF1B\u7701\u7565\u65F6\u5F39\u7A97\u9009\u62E9",
    )
    return parser.parse_args()


def open_output_document(output_path: Path) -> None:
    if sys.platform == "win32":
        os.startfile(output_path)  # type: ignore[attr-defined]
        return
    if sys.platform == "darwin":
        subprocess.Popen(
            ["/usr/bin/open", str(output_path)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
        return
    raise ExportError(f"\u5F53\u524D\u7CFB\u7EDF\u4E0D\u652F\u6301\u81EA\u52A8\u6253\u5F00 Word\uFF1A{sys.platform}")


def main() -> int:
    configure_console()
    emit_progress(
        2,
        "\u521D\u59CB\u5316\u5BFC\u51FA\u73AF\u5883",
        stage_key="progress.export.init",
    )
    args = parse_args()
    script_dir = Path(__file__).resolve().parent
    pandoc_root = script_dir.parent
    pandoc_bin_dir = pandoc_root / "Pandoc&pandoc-crossref"
    executable_suffix = ".exe" if os.name == "nt" else ""
    pandoc = Path(
        os.environ.get(
            "MD_EXPORT_WORD_PANDOC",
            str(pandoc_bin_dir / f"pandoc{executable_suffix}"),
        )
    )
    crossref = Path(
        os.environ.get(
            "MD_EXPORT_WORD_CROSSREF",
            str(
                pandoc_bin_dir
                / f"pandoc-crossref{executable_suffix}"
            ),
        )
    )
    true_scripts = script_dir / "true_scripts.lua"
    # \u4E2D\u6587\u4EA4\u53C9\u5F15\u7528\u7A7A\u683C\u538B\u7F29\uFF1A\u628A pandoc-crossref \u751F\u6210\u7684 "\u56FE 1"\uFF08\u542B U+00A0\uFF09\u6539\u4E3A "\u56FE1"
    cjk_xref_squeeze = script_dir / "cjk-xref-squeeze.lua"
    zotero_filter = pandoc_root / "zotero.lua"
    template_value = args.template or os.environ.get("MD_EXPORT_WORD_TEMPLATE")
    if template_value:
        template = Path(template_value).expanduser()
        if not template.is_absolute():
            template = pandoc_root / "Word-Template" / template
        template = template.resolve()
    else:
        template = (
            pandoc_root / "Word-Template" / "\u5BFC\u51FA\u683C\u5F0F\u6A21\u677F.docx"
        ).resolve()
    format_config = load_format_config(
        args.format_json or os.environ.get("MD_EXPORT_WORD_FORMAT_JSON")
    )

    for required in (
        pandoc,
        crossref,
        true_scripts,
        cjk_xref_squeeze,
        zotero_filter,
        template,
    ):
        if not required.is_file():
            raise ExportError(f"\u7F3A\u5C11\u5FC5\u8981\u6587\u4EF6\uFF1A{required}")

    md_path = args.markdown.expanduser().resolve()
    if not md_path.is_file():
        raise ExportError(f"Markdown \u4E0D\u5B58\u5728\uFF1A{md_path}")
    if md_path.suffix.lower() not in (".md", ".markdown"):
        raise ExportError(f"\u8F93\u5165\u5FC5\u987B\u662F Markdown\uFF1A{md_path}")

    emit_progress(
        8,
        "\u8BFB\u53D6 Markdown",
        md_path.name,
        stage_key="progress.export.readMarkdown",
    )
    mode_was_prompted = args.mode is None
    export_mode = args.mode or select_export_mode_gui()
    if export_mode is None:
        print("\u5DF2\u53D6\u6D88\u5BFC\u51FA\u3002")
        return 0
    if mode_was_prompted:
        args.yes = True

    vault_root = find_vault_root(md_path.parent)
    source_hash_before = sha256_file(md_path)
    source = md_path.read_text(encoding="utf-8")
    prepared, prepare_report = prepare_markdown(source, vault_root=vault_root, md_parent=md_path.parent)
    scripts = source_script_counts(prepared)
    emit_progress(
        18,
        "\u89C4\u8303\u5316 Markdown",
        "\u6807\u9898\u3001\u56FE\u7247\u3001\u5F15\u7528\u95F4\u8DDD\u4E0E\u516C\u5F0F\u6807\u7B7E",
        stage_key="progress.export.normalizeMarkdown",
        detail_key="progress.export.normalizeMarkdownDetail",
    )
    output_value = args.output or os.environ.get("MD_EXPORT_WORD_OUTPUT")
    requested_output_path = (
        Path(output_value).expanduser().resolve()
        if output_value
        else md_path.with_name(
            safe_output_stem(
                str(prepare_report.get("document_title", "")),
                md_path.stem,
            )
            + ".docx"
        )
    )
    if requested_output_path.resolve() == md_path.resolve():
        raise ExportError("\u8F93\u51FA\u4E0D\u80FD\u8986\u76D6 Markdown")
    output_path = unique_output_path(requested_output_path)

    with tempfile.TemporaryDirectory(prefix="md_word_review_") as temp_name:
        temp_dir = Path(temp_name)
        prepared_md = temp_dir / "prepared.md"
        prepared_md.write_text(prepared, encoding="utf-8")
        resource_path = os.pathsep.join(
            [str(vault_root), str(md_path.parent)]
        )
        emit_progress(
            26,
            "\u89E3\u6790\u6587\u6863\u7ED3\u6784",
            "\u626B\u63CF\u56FE\u7247\u3001\u8868\u683C\u3001\u516C\u5F0F\u548C\u5F15\u7528",
            stage_key="progress.export.parseDocument",
            detail_key="progress.export.parseDocumentDetail",
        )
        ast = pandoc_ast(
            pandoc,
            prepared_md,
            cwd=vault_root,
            resource_path=resource_path,
        )
        selected_csl = os.environ.get("MD_EXPORT_WORD_CSL", "").strip()
        selected_style_id = ""
        if selected_csl:
            selected_path, selected_style_id = selected_csl_metadata(selected_csl, vault_root)
            # \u8BED\u8A00\u5339\u914D\u4FDD\u62A4\uFF1A\u82F1\u6587\u7A3F\u4EF6 + \u4E2D\u6587\u6837\u5F0F\u65F6\uFF0C\u5F15\u7528\u4F1A\u88AB\u6E32\u67D3\u6210\u5168\u89D2\u62EC\u53F7\uFF0C
            # \u4E0E\u82F1\u6587\u6587\u6863\u6821\u9A8C\u51B2\u7A81\uFF1B\u82E5\u7A3F\u4EF6 frontmatter \u914D\u7F6E\u4E86\u81EA\u5DF1\u7684 csl\uFF0C\u5219\u81EA\u52A8\u6CBF\u7528\u3002
            doc_lang = normalize_document_language(
                stringify_metadata(ast.get("meta", {}).get("lang")) or ""
            )
            use_selected = True
            if (
                is_english_document_language(doc_lang)
                and csl_file_language(Path(selected_path)) == "zh"
            ):
                manuscript_csl = stringify_metadata(
                    ast.get("meta", {}).get("csl")
                )
                if manuscript_csl and str(Path(manuscript_csl).resolve()) != str(selected_path):
                    use_selected = False
                    print(
                        "\u63D0\u793A\uFF1A\u6240\u9009\u5F15\u7528\u6837\u5F0F\uFF08" + selected_style_id + "\uFF09\u4E3A\u4E2D\u6587\u6837\u5F0F\uFF0C"
                        "\u4E0E\u82F1\u6587\u7A3F\u4EF6\u4E0D\u5339\u914D\uFF1B\u5DF2\u81EA\u52A8\u6CBF\u7528\u7A3F\u4EF6\u8BBE\u7F6E\u7684\u5F15\u7528\u6837\u5F0F\uFF1A" + manuscript_csl
                    )
            if use_selected:
                ast.setdefault("meta", {})["csl"] = {"t":"MetaString", "c":str(selected_path)}
                ast["meta"]["zotero-csl-style"] = {"t":"MetaString", "c":selected_style_id}
            else:
                doc_style_id = ""
                try:
                    _, doc_style_id = selected_csl_metadata(manuscript_csl, vault_root)
                except ExportError:
                    pass
                if doc_style_id:
                    ast["meta"]["zotero-csl-style"] = {"t":"MetaString", "c":doc_style_id}
        else:
            manuscript_csl = stringify_metadata(ast.get("meta", {}).get("csl"))
            # Follow the manuscript's real CSL ID, not the injected APA fallback.
            frontmatter = re.match(r"\\A\\ufeff?---\\r?\\n(.*?)\\r?\\n---", source, re.S)
            explicit_style = bool(frontmatter and re.search(
                r"^zotero[-_]csl[-_]style\\s*:", frontmatter.group(1), re.M))
            if manuscript_csl and not explicit_style and not re.match(r"^https?://", manuscript_csl):
                _, selected_style_id = selected_csl_metadata(manuscript_csl, vault_root)
                ast.setdefault("meta", {})["zotero-csl-style"] = {"t":"MetaString", "c":selected_style_id}
        format_config = language_aware_format_config(
            format_config, stringify_metadata(ast.get("meta", {}).get("lang"))
        )
        generate_bibliography = prepare_bibliography(ast, format_config)
        prepare_explicit_text_colors(ast)
        omit_export_horizontal_rules(ast)
        apply_caption_language_defaults(ast, format_config)
        omitted_english_captions = filter_english_caption_blocks(ast, format_config)
        mark_manual_captions(ast["blocks"])
        inventory = ast_inventory(ast)
        inventory["omitted_english_captions"] = omitted_english_captions
        citekey_aliases = load_citekey_aliases(ast)
        used_citekey_aliases = apply_citekey_aliases(ast, citekey_aliases)
        if used_citekey_aliases:
            inventory = ast_inventory(ast)
            inventory["citekey_aliases"] = used_citekey_aliases
        inventory["citation_style_selected"] = bool(selected_style_id)
        inventory["generate_bibliography"] = generate_bibliography
        inventory["note_paragraphs"] = count_ast_note_paragraphs(ast)
        format_config = language_aware_format_config(
            format_config,
            inventory.get("document_language", ""),
        )
        inventory["equation_numbers"] = prepare_report["equation_numbers"]
        inventory["document_title"] = prepare_report["document_title"]
        inventory["export_mode"] = export_mode
        image_paths, missing_images = check_images(
            inventory["image_targets"],
            vault_root=vault_root,
            md_parent=md_path.parent,
        )
        if missing_images:
            raise ExportError(
                "\u53D1\u73B0\u7F3A\u5931\u56FE\u7247\uFF0C\u5DF2\u505C\u6B62\u5BFC\u51FA\uFF1A\\n- "
                + "\\n- ".join(missing_images)
            )
        emit_progress(
            36,
            "\u68C0\u67E5\u6587\u6863\u8D44\u6E90",
            f"\u56FE\u7247 {len(image_paths)}\uFF1B\u8868\u683C {inventory['table_count']}\uFF1B"
            f"\u516C\u5F0F {inventory['math_count']}",
            stage_key="progress.export.checkResources",
            detail_key="progress.export.checkResourcesDetail",
            params={
                "images": len(image_paths),
                "tables": inventory["table_count"],
                "equations": inventory["math_count"],
            },
        )
        emit_progress(
            42,
            "\u68C0\u67E5 Zotero \u5F15\u7528",
            f"citekey {len(inventory['citekeys'])}",
            stage_key="progress.export.checkCitations",
            detail_key="progress.export.checkCitationsDetail",
            params={"count": len(inventory["citekeys"])},
        )
        missing_keys, duplicate_keys = check_citekeys(
            inventory["citekeys"]
        )
        if missing_keys and export_mode == "strict":
            raise ExportError(
                "\u4E25\u683C\u6A21\u5F0F\uFF1AZotero \u672A\u627E\u5230\u4EE5\u4E0B citekey\uFF0C\u5DF2\u505C\u6B62\u5BFC\u51FA\uFF1A\\n- "
                + "\\n- ".join(missing_keys)
            )
        unresolved_clusters = unresolved_citation_cluster_count(
            ast,
            missing_keys,
        )
        inventory["missing_citekeys"] = missing_keys
        inventory["unresolved_citation_clusters"] = unresolved_clusters
        # Always export the processed AST, including language and CSL defaults.
        pandoc_input = temp_dir / "prepared-export.json"
        pandoc_input.write_text(
            json.dumps(ast, ensure_ascii=False),
            encoding="utf-8",
        )
        pandoc_input_format = "json"
        inventory["expected_zotero_fields"] = inventory["citation_clusters"]
        if missing_keys:
            compatible_ast = split_missing_citations_in_ast(
                ast,
                missing_keys,
            )
            pandoc_input = temp_dir / "prepared-compatible.json"
            pandoc_input.write_text(
                json.dumps(compatible_ast, ensure_ascii=False),
                encoding="utf-8",
            )
            pandoc_input_format = "json"
            inventory["expected_zotero_fields"] = ast_inventory(
                compatible_ast
            )["citation_clusters"]
            print(
                "\\n\u517C\u5BB9\u6A21\u5F0F\u8B66\u544A\uFF1A\u4EE5\u4E0B citekey \u4E0D\u5728\u5F53\u524D Zotero \u5E93\u4E2D\uFF1B"
                "\u672C\u6B21\u5C06\u4FDD\u7559\u4E3A\u7EA2\u5B57\u3001\u9EC4\u5E95\u3001\u52A0\u7C97\u4E0B\u5212\u7EBF\u5360\u4F4D\u7B26\uFF0C"
                "\u5E76\u5199\u5165\u5BFC\u51FA\u65E5\u5FD7\uFF1A\\n- "
                + "\\n- ".join(missing_keys)
            )
        forced_zotero_items: dict[str, dict[str, Any]] = {}
        effective_zotero_filter = zotero_filter
        if duplicate_keys:
            forced_zotero_items = resolve_exact_duplicate_citekeys(
                duplicate_keys
            )
            effective_zotero_filter = make_resolved_zotero_filter(
                zotero_filter,
                temp_dir / "zotero-resolved.lua",
                forced_zotero_items,
            )
            print(
                "\\n\u8B66\u544A\uFF1A\u4EE5\u4E0B citekey \u5728 Zotero \u4E2D\u5B58\u5728\u5185\u5BB9\u76F8\u540C\u7684\u91CD\u590D\u6761\u76EE\uFF1B"
                "\u672C\u6B21\u5DF2\u6309\u7A33\u5B9A Zotero URI \u751F\u6210\u53EF\u5237\u65B0\u57DF\uFF0C\u672A\u4FEE\u6539 Markdown "
                "\u6216 Zotero\u3002\u5EFA\u8BAE\u540E\u7EED\u5408\u5E76\u91CD\u590D\u6761\u76EE\uFF1A\\n- "
                + "\\n- ".join(duplicate_keys)
            )

        emit_progress(
            52,
            "\u9884\u68C0\u5B8C\u6210",
            f"\u6A21\u5F0F {export_mode}\uFF1B\u7F3A\u5931 citekey {len(missing_keys)}",
            stage_key="progress.export.preflight",
            detail_key="progress.export.preflightDetail",
            params={
                "mode": export_mode,
                "missing": len(missing_keys),
            },
        )
        print_preflight(
            md_path=md_path,
            output_path=output_path,
            template=template,
            format_config=format_config,
            inventory=inventory,
            scripts=scripts,
            equation_numbers=prepare_report["equation_numbers"],
            image_paths=image_paths,
        )
        if args.preflight_only:
            print("\\n\u9884\u68C0\u901A\u8FC7\uFF0C\u672A\u751F\u6210 Word\u3002")
            return 0
        if not args.yes:
            answer = input("\\n\u786E\u8BA4\u751F\u6210 Word\uFF1F\u8F93\u5165 Y \u7EE7\u7EED\uFF1A").strip().lower()
            if answer not in ("y", "yes"):
                print("\u5DF2\u53D6\u6D88\u3002")
                return 0

        raw_docx = temp_dir / "pandoc-raw.docx"
        emit_progress(
            60,
            "\u751F\u6210 Word \u521D\u7A3F",
            "\u8FD0\u884C Pandoc \u4E0E pandoc-crossref",
            stage_key="progress.export.generateDraft",
            detail_key="progress.export.generateDraftDetail",
        )
        pandoc_output = run_pandoc(
            pandoc=pandoc,
            crossref=crossref,
            true_scripts=true_scripts,
            cjk_xref_squeeze=cjk_xref_squeeze,
            zotero_filter=effective_zotero_filter,
            template=template,
            input_path=pandoc_input,
            input_format=pandoc_input_format,
            raw_docx=raw_docx,
            vault_root=vault_root,
            md_parent=md_path.parent,
        )
        emit_progress(
            74,
            "Word \u521D\u7A3F\u5DF2\u751F\u6210",
            raw_docx.name,
            stage_key="progress.export.draftReady",
        )
        emit_progress(
            78,
            "\u5904\u7406 Word \u683C\u5F0F",
            "\u5B57\u4F53\u3001\u4E0A\u4E0B\u6807\u3001\u516C\u5F0F\u3001\u56FE\u8868\u548C Zotero \u57DF",
            stage_key="progress.export.formatDocument",
            detail_key="progress.export.formatDocumentDetail",
        )
        csl_value = stringify_metadata(ast.get("meta", {}).get("csl"))
        csl_path = (vault_root / csl_value).resolve() if csl_value and not re.match(r"^https?://", csl_value) else csl_value
        display_mode = os.environ.get("MD_EXPORT_WORD_CITATION_DISPLAY", "rendered")
        if display_mode not in {"manual", "rendered"}:
            raise ExportError(f"\u65E0\u6548\u5F15\u7528\u663E\u793A\u65B9\u5F0F\uFF1A{display_mode}")
        if display_mode == "rendered":
            render_override = os.environ.get("MD_EXPORT_WORD_CSL_RENDER", "").strip()
            if render_override:
                override_path, _ = selected_csl_metadata(render_override, vault_root)
                # \u8BED\u8A00\u5339\u914D\u4FDD\u62A4\uFF08\u4E0E selected_csl \u5206\u652F\u4E00\u81F4\uFF09\uFF1A\u82F1\u6587\u7A3F\u4EF6 +
                # \u4E2D\u6587\u6E32\u67D3\u6837\u5F0F\u4F1A\u628A\u5F15\u7528\u57DF\u6E32\u67D3\u6210\u5168\u89D2\u62EC\u53F7\uFF0C\u5FFD\u7565\u8BE5\u8986\u76D6\u3002
                if (
                    is_english_document_language(
                        inventory.get("document_language", "")
                    )
                    and csl_file_language(Path(override_path)) == "zh"
                    and str(override_path) != str(csl_path)
                ):
                    print(
                        "\u63D0\u793A\uFF1A\u6E32\u67D3\u6837\u5F0F\u8986\u76D6\u4E3A\u4E2D\u6587\u6837\u5F0F\uFF0C\u4E0E\u82F1\u6587\u7A3F\u4EF6\u4E0D\u5339\u914D\uFF1B"
                        "\u5DF2\u5FFD\u7565\uFF0C\u6539\u7528\u7A3F\u4EF6\u5F15\u7528\u6837\u5F0F\u6E32\u67D3\u5F15\u7528\u57DF\u3002"
                    )
                else:
                    csl_path = override_path
            try:
                inventory["citation_results"] = render_zotero_results(
                    raw_docx, pandoc, csl_path, str(format_config.get("document_language", "zh-CN")), temp_dir,
                    require_bibliography=generate_bibliography,
                )
            except ExportError as error:
                # Zotero's multilingual CSL extensions are not all supported
                # by Pandoc citeproc. Keep intact live fields for Word Refresh.
                emit_progress(78, "\u5F15\u7528\u6539\u7531 Word \u4E2D\u7684 Zotero \u5237\u65B0",
                    str(error), level="warning", stage_key="progress.export.citationFallback")
        format_report = patch_docx(
            raw_docx,
            output_path,
            source_inventory=inventory,
            source_scripts=scripts,
            format_config=format_config,
        )
        format_report["duplicate_citekeys_resolved"] = duplicate_keys
        reflow_report = format_report["figure_reflow"]
        emit_progress(
            92,
            "\u81EA\u52A8\u68C0\u67E5 Word",
            "\u56FE\u7247\u5206\u9875\u56DE\u586B "
            f"{reflow_report['figures_reflowed']} \u5904\uFF1B"
            "\u7ED3\u6784\u3001\u7F16\u53F7\u3001\u5F15\u7528\u57DF\u4E0E\u683C\u5F0F\u5747\u5DF2\u68C0\u67E5",
            stage_key="progress.export.validateDocument",
            detail_key="progress.export.validateDocumentDetail",
            params={
                "reflowed": reflow_report["figures_reflowed"],
            },
        )

    emit_progress(
        96,
        "\u786E\u8BA4\u6E90\u6587\u4EF6",
        "\u68C0\u67E5\u5BFC\u51FA\u671F\u95F4 Markdown \u662F\u5426\u53D1\u751F\u53D8\u5316",
        stage_key="progress.export.verifySource",
        detail_key="progress.export.verifySourceDetail",
    )
    if sha256_file(md_path) != source_hash_before:
        output_path.unlink(missing_ok=True)
        raise ExportError("\u6E90 Markdown \u5728\u5BFC\u51FA\u8FC7\u7A0B\u4E2D\u53D1\u751F\u53D8\u5316\uFF0C\u5DF2\u5220\u9664\u8F93\u51FA")

    print("\\n\u5BFC\u51FA\u6210\u529F\u3002")
    validation = format_report["validation"]
    print(
        "\u81EA\u52A8\u81EA\u68C0\uFF1APASS\uFF08"
        f"\u6A21\u5F0F {validation['export_mode']}\uFF1B"
        f"\u6B63\u6587\u9898\u76EE {validation['title']['occurrences']} \u4E2A\uFF1B"
        f"\u6CE8\u91CA {validation['notes']['actual']} \u6BB5\uFF1B"
        f"\u516C\u5F0F\u7F16\u53F7 {validation['equation_numbers']}\uFF1B"
        f"Zotero \u5F15\u6587\u57DF {validation['fields'].get('ZOTERO_ITEM', 0)} \u4E2A\uFF1B"
        f"\u7F3A\u5931 citekey \u5360\u4F4D\u7B26 {len(validation['missing_citekeys'])} \u4E2A"
        "\uFF09"
    )
    reflow_report = format_report["figure_reflow"]
    resize_report = format_report["image_resize"]
    print(
        "\u56FE\u7247\u5206\u9875\uFF1A"
        f"\u7EB5\u5411\u7F29\u653E {resize_report.get('height', 0)} \u5F20\uFF1B"
        f"\u56DE\u586B {reflow_report['figures_reflowed']} \u5904\uFF1B"
        f"\u63D0\u524D\u6B63\u6587 {reflow_report['paragraphs_moved']} \u6BB5\uFF1B"
        "\u6E05\u7406\u91CD\u590D\u56FE\u540D "
        f"{format_report['duplicate_image_captions_removed']} \u4E2A\uFF1B"
        "\u539F\u59CB Markdown \u672A\u4FEE\u6539\u3002"
    )
    print(f"Word\uFF1A{output_path}")
    print("\u65E5\u5FD7\uFF1A\u6210\u529F\u65F6\u4E0D\u751F\u6210\uFF1B\u4EC5\u5728\u5931\u8D25\u65F6\u5199\u5165\u5BFC\u51FA\u5931\u8D25.log.txt\u3002")
    print("\u8BF4\u660E\uFF1A\u9996\u6B21\u6253\u5F00\u540E\u53EF\u5728 Zotero \u4E2D\u6267\u884C Refresh\u3002")
    if not args.no_open:
        emit_progress(
            99,
            "\u6B63\u5728\u6253\u5F00 Word",
            output_path.name,
            stage_key="progress.export.openWord",
        )
        try:
            open_output_document(output_path)
        except Exception as exc:
            print(f"\u65E0\u6CD5\u81EA\u52A8\u6253\u5F00 Word\uFF1A{exc}")
    emit_progress(
        100,
        "\u5BFC\u51FA\u5B8C\u6210",
        output_path.name,
        level="success",
        stage_key="progress.export.complete",
    )
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except ExportError as exc:
        emit_progress(
            100,
            "\u5BFC\u51FA\u5931\u8D25",
            str(exc),
            level="error",
            stage_key="progress.export.failed",
        )
        error_log = write_failure_log(exc)
        print(f"\\n\u9519\u8BEF\uFF1A{exc}", file=sys.stderr, flush=True)
        if error_log:
            print(f"\u9519\u8BEF\u65E5\u5FD7\uFF1A{error_log}", file=sys.stderr, flush=True)
        raise SystemExit(1)
    except KeyboardInterrupt:
        emit_progress(
            100,
            "\u5DF2\u53D6\u6D88",
            "\u7528\u6237\u4E2D\u6B62\u5BFC\u51FA",
            level="warning",
            stage_key="progress.export.cancelled",
            detail_key="progress.export.cancelledDetail",
        )
        print("\\n\u5DF2\u53D6\u6D88\u3002", file=sys.stderr, flush=True)
        raise SystemExit(130)
    except Exception as exc:
        traceback_text = traceback.format_exc()
        emit_progress(
            100,
            "\u5BFC\u51FA\u5931\u8D25",
            str(exc),
            level="error",
            stage_key="progress.export.failed",
        )
        error_log = write_failure_log(exc, traceback_text)
        print(f"\\n\u672A\u9884\u671F\u9519\u8BEF\uFF1A{exc}", file=sys.stderr, flush=True)
        if error_log:
            print(f"\u9519\u8BEF\u65E5\u5FD7\uFF1A{error_log}", file=sys.stderr, flush=True)
        raise SystemExit(1)
`;

// src/main.ts
var PLUGIN_VERSION = "1.8.1";
var RUNTIME_MANIFEST = "runtime-manifest.json";
var PROGRESS_PREFIX = "@@MD_EXPORT_PROGRESS@@";
var RUNTIME_DOWNLOAD_MAX_ATTEMPTS = 3;
var RUNTIME_INSTALL_REGISTRY_KEY = Symbol.for(
  "md-export-word.runtime-install-registry"
);
var LOCALIZED_COMMAND_IDS = Object.freeze([
  "export-current-markdown-to-word",
  "export-current-markdown-to-word-with-figure-reflow",
  "export-preview",
  "export-companion-bibliography",
  "reapply-blue-zotero-citations",
  "install-or-repair-runtime",
  "check-runtime"
]);
var RUNTIME_TARGETS = Object.freeze({
  "windows-x64": {
    id: "windows-x64",
    label: "Windows x64",
    nodePlatform: "win32",
    nodeArch: "x64",
    asset: "md-export-word-runtime-windows-x64.zip",
    sizeHint: "64 MB",
    pandocFile: "pandoc.exe",
    crossrefFile: "pandoc-crossref.exe",
    pythonParts: [".venv", "Scripts", "python.exe"]
  },
  "macos-arm64": {
    id: "macos-arm64",
    label: "macOS Apple Silicon",
    nodePlatform: "darwin",
    nodeArch: "arm64",
    asset: "md-export-word-runtime-macos-arm64.zip",
    sizeHint: "73 MB",
    pandocFile: "pandoc",
    crossrefFile: "pandoc-crossref",
    pythonParts: [".venv", "bin", "python"]
  },
  "macos-x64": {
    id: "macos-x64",
    label: "macOS Intel",
    nodePlatform: "darwin",
    nodeArch: "x64",
    asset: "md-export-word-runtime-macos-x64.zip",
    sizeHint: "34 MB",
    pandocFile: "pandoc",
    crossrefFile: "pandoc-crossref",
    pythonParts: [".venv", "bin", "python"]
  }
});
var DEFAULT_TEMPLATE_FILE = "\u5BFC\u51FA\u683C\u5F0F\u6A21\u677F.docx";
var DEFAULT_FORMAT = Object.freeze({
  preset_name: "\u5F53\u524D\u671F\u520A\u6A21\u677F",
  document_language: "zh-CN",
  include_bibliography: true,
  include_english_captions: true,
  east_asia_font: DEFAULT_EAST_ASIA_FONT,
  western_font: DEFAULT_WESTERN_FONT,
  use_east_asia_font_in_english: false,
  body_size_pt: 12,
  body_line_spacing: 1.5,
  body_first_line_chars: 2,
  title_size_pt: 16,
  title_line_spacing: 1.5,
  heading1_size_pt: 16,
  heading2_size_pt: 14,
  heading3_size_pt: 12,
  heading4_size_pt: 12,
  heading_line_spacing: 1.5,
  table_size_pt: 7.5,
  table_line_spacing: 1,
  caption_size_pt: 10.5,
  caption_line_spacing: 1,
  note_size_pt: 7.5,
  note_line_spacing: 1,
  formula_size_pt: 12,
  margin_top_cm: DEFAULT_MARGIN_CM,
  margin_right_cm: DEFAULT_MARGIN_CM,
  margin_bottom_cm: DEFAULT_MARGIN_CM,
  margin_left_cm: DEFAULT_MARGIN_CM,
  thesis_chapter_page_breaks: false,
  figure_reflow: false
});
var DEFAULT_TRANSLATOR = createTranslator("zh-CN");
function localizedFormatOptions(t) {
  return {
    sizes: {
      "7.5": t("format.option.size.7_5"),
      "9": t("format.option.size.9"),
      "10.5": t("format.option.size.10_5"),
      "12": t("format.option.size.12"),
      "14": t("format.option.size.14"),
      "15": t("format.option.size.15"),
      "16": t("format.option.size.16"),
      "18": t("format.option.size.18"),
      "22": t("format.option.size.22")
    },
    lines: {
      "1": t("format.option.line.1"),
      "1.25": t("format.option.line.1_25"),
      "1.5": t("format.option.line.1_5"),
      "1.75": t("format.option.line.1_75"),
      "2": t("format.option.line.2")
    },
    indents: {
      "0": t("format.option.indent.0"),
      "1": t("format.option.indent.1"),
      "2": t("format.option.indent.2")
    }
  };
}
function addLanguageSetting(container, plugin, onChanged = null) {
  const t = plugin.t.bind(plugin);
  new import_obsidian3.Setting(container).setName(t("settings.language.name")).setDesc(t("settings.language.desc")).addDropdown((dropdown) => {
    dropdown.addOption("system", t("settings.language.system")).addOption("zh-CN", t("settings.language.zhCN")).addOption("en", t("settings.language.en")).setValue(plugin.getLocaleMode()).onChange(async (value) => {
      await plugin.setLocaleMode(value);
      onChanged?.();
    });
  });
}
function errorMessage2(error) {
  return error instanceof Error ? error.message : String(error);
}
function formatDurationSeconds(seconds, t, roundUp = true) {
  const normalized = Math.max(
    0,
    roundUp ? Math.ceil(Number(seconds) || 0) : Math.floor(Number(seconds) || 0)
  );
  const minutes = Math.floor(normalized / 60);
  const remainingSeconds = normalized % 60;
  return minutes > 0 ? t("duration.minutesSeconds", {
    minutes,
    seconds: remainingSeconds
  }) : t("duration.seconds", { seconds: remainingSeconds });
}
function formatBytes(bytes) {
  const value = Math.max(0, Number(bytes) || 0);
  if (value < 1024) {
    return `${Math.round(value)} B`;
  }
  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }
  if (value < 1024 * 1024 * 1024) {
    return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
function localizedProgressParams(plugin, params = {}) {
  const localized = { ...params };
  if (localized.mode === "strict" || localized.mode === "compatible") {
    localized.mode = plugin.t(`export.mode.${localized.mode}`);
  }
  return localized;
}
function localizedRuntimeDownloadError(plugin, error, version, asset) {
  const t = plugin.t.bind(plugin);
  if (!(error instanceof RuntimeDownloadError)) {
    return errorMessage2(error) || t("runtimeDownload.unknownError");
  }
  switch (error.code) {
    case "ABORTED":
      return t("runtimeDownload.cancelled");
    case "IDLE_TIMEOUT":
      return t("runtime.install.timeout", {
        seconds: Math.max(
          1,
          Math.round(Number(error.details?.idleTimeoutMs || 9e4) / 1e3)
        )
      });
    case "HTTP_STATUS":
      return t("runtime.install.httpError", {
        status: error.details?.statusCode || t("common.unknown"),
        version,
        asset
      });
    case "CHECKSUM_MISMATCH":
      return t("runtimeDownload.shaMismatch");
    case "CHECKSUM_FORMAT_INVALID":
    case "CHECKSUM_ENTRY_MISSING":
    case "CHECKSUM_ENTRY_CONFLICT":
    case "CHECKSUM_TOO_LARGE":
      return t("runtimeDownload.checksumError");
    case "PART_FILE_EXISTS":
      return t("runtimeDownload.partExists");
    case "FILE_WRITE_ERROR":
    case "PART_CLEANUP_FAILED":
      return t("runtimeDownload.fileError");
    case "CONTENT_LENGTH_MISMATCH":
      return t("runtimeDownload.responseIncomplete");
    case "NETWORK_ERROR":
    case "TOO_MANY_REDIRECTS":
    case "REDIRECT_LOCATION_MISSING":
    case "UNSUPPORTED_PROTOCOL":
      return t("runtimeDownload.networkError");
    default:
      return t("runtimeDownload.unknownError");
  }
}
function finalizeDownloadedArchive(workspace, expectedSize, t) {
  let descriptor = null;
  try {
    const partialSize = fs8.statSync(workspace.partialZipPath).size;
    if (partialSize !== expectedSize) {
      throw new Error(t("runtime.install.archiveMissing"));
    }
    descriptor = fs8.openSync(workspace.partialZipPath, "r");
    const header = Buffer.alloc(4);
    const bytesRead = fs8.readSync(descriptor, header, 0, header.length, 0);
    if (bytesRead < 4) {
      throw new Error(t("runtime.install.archiveEmpty"));
    }
    const signature = header.readUInt32LE(0);
    if (![67324752, 101010256, 134695760].includes(signature)) {
      throw new Error(t("runtime.install.archiveNotZip"));
    }
  } finally {
    if (descriptor !== null) {
      fs8.closeSync(descriptor);
    }
  }
  fs8.renameSync(workspace.partialZipPath, workspace.zipPath);
  if (fs8.statSync(workspace.zipPath).size !== expectedSize) {
    throw new Error(t("runtime.install.archiveMissing"));
  }
  return expectedSize;
}
function runtimeInstallRegistry() {
  if (!globalThis[RUNTIME_INSTALL_REGISTRY_KEY]) {
    globalThis[RUNTIME_INSTALL_REGISTRY_KEY] = /* @__PURE__ */ Object.create(null);
  }
  return globalThis[RUNTIME_INSTALL_REGISTRY_KEY];
}
function detectedRuntimeTargetId() {
  const exact = Object.values(RUNTIME_TARGETS).find(
    (target) => target.nodePlatform === process.platform && target.nodeArch === process.arch
  );
  return exact?.id || null;
}
function cloneFormat(config = DEFAULT_FORMAT) {
  const resolved = { ...DEFAULT_FORMAT, ...config };
  for (const key of ["east_asia_font", "western_font"]) {
    const font = resolved[key];
    resolved[key] = (typeof font === "string" ? font.trim() : "") || DEFAULT_FORMAT[key];
  }
  resolved.use_east_asia_font_in_english = resolved.use_east_asia_font_in_english === true;
  const margins = pageMarginsCm(config || {});
  delete resolved.margin_cm;
  for (const side of PAGE_MARGIN_SIDES) resolved[pageMarginKey(side)] = margins[side];
  return resolved;
}
function formatSummary(config, t = DEFAULT_TRANSLATOR) {
  return t("format.summary", {
    documentLanguage: config.document_language === "en-US" ? "English" : "\u4E2D\u6587",
    eastAsiaFont: effectiveEastAsiaFont(config, config.document_language === "en-US"),
    westernFont: config.western_font,
    bodySize: config.body_size_pt,
    bodyLineSpacing: config.body_line_spacing,
    bodyIndent: config.body_first_line_chars,
    tableSize: config.table_size_pt,
    tableLineSpacing: config.table_line_spacing,
    captionSize: config.caption_size_pt,
    noteSize: config.note_size_pt,
    margins: t("format.margin.summary", pageMarginsCm(config)),
    figureReflow: config.figure_reflow ? t("common.enabled") : t("common.disabled")
  });
}
function visibleMarkdownHeading(text) {
  return String(text || "").trim().replace(/\s+#+\s*$/, "").replace(/<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^<>]*)?\/?>/g, "").replace(/[*_`~]/g, "").trim();
}
function markdownArticleTitle(source, fallback, structuredTitle = "") {
  const lines = String(source || "").split(/\r?\n/);
  let bodyStart = 0;
  let metadataTitle = typeof structuredTitle === "string" ? visibleMarkdownHeading(structuredTitle) : "";
  if (lines[0]?.trim() === "---") {
    const frontmatterEnd = lines.slice(1).findIndex((line) => line.trim() === "---");
    if (frontmatterEnd >= 0) {
      bodyStart = frontmatterEnd + 2;
      for (const line of lines.slice(1, bodyStart - 1)) {
        const match = line.match(/^\s*title\s*:\s*(.*?)\s*$/i);
        if (match && !["", "|", ">", "|-", ">-"].includes(match[1].trim())) {
          metadataTitle ||= match[1].trim().replace(/^["']|["']$/g, "");
          break;
        }
      }
    }
  }
  let fence = "", fenceLength = 0, inComment = "", inMath = false;
  for (const line of lines.slice(bodyStart)) {
    const delimiter = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) {
      if (delimiter && delimiter[1][0] === fence && delimiter[1].length >= fenceLength && !delimiter[2].trim()) fence = "";
      continue;
    }
    if (inMath) {
      if (line.trim() === "$$") inMath = false;
      continue;
    }
    if (inComment || line.includes("<!--") || line.includes("%%")) {
      if (inComment) {
        if (line.includes(inComment)) inComment = "";
      } else if (line.includes("<!--")) inComment = line.split("<!--")[1].includes("-->") ? "" : "-->";
      else if ((line.match(/%%/g) || []).length % 2) inComment = "%%";
      continue;
    }
    if (delimiter) {
      fence = delimiter[1][0];
      fenceLength = delimiter[1].length;
      continue;
    }
    if (line.trim() === "$$") {
      inMath = true;
      continue;
    }
    const match = line.match(/^ {0,3}#\s+(.+?)\s*$/);
    if (match) {
      const title = visibleMarkdownHeading(match[1]);
      if (title) {
        if (isArticleSectionHeading(title)) return metadataTitle || fallback;
        return title;
      }
    }
  }
  return metadataTitle || String(fallback || "").trim();
}
function isInvalidWindowsFileNameCharacter(character) {
  return character.charCodeAt(0) < 32 || '<>:"/\\|?*'.includes(character);
}
function normalizeOutputBaseName(value, t = DEFAULT_TRANSLATOR) {
  const outputName = String(value || "").trim().replace(/\.docx$/i, "").trim();
  if (!outputName) {
    return { error: t("format.outputName.empty") };
  }
  if ([...outputName].some(isInvalidWindowsFileNameCharacter)) {
    return {
      error: t("format.outputName.invalidCharacters")
    };
  }
  if (/[. ]$/.test(outputName)) {
    return { error: t("format.outputName.trailingCharacter") };
  }
  if (/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(outputName)) {
    return {
      error: t("format.outputName.reserved", { name: outputName })
    };
  }
  return { value: outputName };
}
function safeDefaultOutputBaseName(value, fallback, t = DEFAULT_TRANSLATOR) {
  const clean = String(value || "").trim().replace(/\.docx$/i, "").split("").map(
    (character) => isInvalidWindowsFileNameCharacter(character) ? "-" : character
  ).join("").replace(/[. ]+$/g, "").trim();
  const result = normalizeOutputBaseName(clean, t);
  if (result.value) {
    return result.value;
  }
  const fallbackResult = normalizeOutputBaseName(fallback, t);
  return fallbackResult.value || t("format.defaultOutputName");
}
var ExportModeModal = class extends import_obsidian3.Modal {
  constructor(plugin, resolve2) {
    super(plugin.app);
    this.plugin = plugin;
    this.resolve = resolve2;
    this.resolved = false;
  }
  choose(mode) {
    this.resolved = true;
    this.close();
    this.resolve(mode);
  }
  render() {
    const { contentEl } = this;
    const t = this.plugin.t.bind(this.plugin);
    contentEl.empty();
    contentEl.createEl("h2", { text: t("exportMode.title") });
    addLanguageSetting(contentEl, this.plugin);
    contentEl.createEl("p", {
      text: t("exportMode.desc")
    });
    new import_obsidian3.Setting(contentEl).setName(t("exportMode.strict.name")).setDesc(t("exportMode.strict.desc")).addButton(
      (button) => button.setButtonText(t("exportMode.strict.action")).setCta().onClick(() => this.choose("strict"))
    );
    new import_obsidian3.Setting(contentEl).setName(t("exportMode.compatible.name")).setDesc(t("exportMode.compatible.desc")).addButton(
      (button) => button.setButtonText(t("exportMode.compatible.action")).onClick(() => this.choose("compatible"))
    );
    new import_obsidian3.Setting(contentEl).setName(t("exportMode.preview.name")).setDesc(t("exportMode.preview.desc")).addButton(
      (button) => button.setButtonText(t("exportMode.preview.action")).onClick(() => this.choose("preview"))
    );
    new import_obsidian3.Setting(contentEl).addButton(
      (button) => button.setButtonText(t("common.cancel")).onClick(() => this.close())
    );
  }
  onOpen() {
    this.removeLanguageListener = this.plugin.onLanguageChange(
      () => this.render()
    );
    this.render();
  }
  onClose() {
    this.removeLanguageListener?.();
    this.removeLanguageListener = null;
    this.contentEl.empty();
    if (!this.resolved) {
      this.resolved = true;
      this.resolve(null);
    }
  }
};
var WordFileSelectModal = class extends import_obsidian3.Modal {
  constructor(plugin, files, resolve2) {
    super(plugin.app);
    this.plugin = plugin;
    this.files = files;
    this.resolve = resolve2;
    this.resolved = false;
    this.selectedPath = files[0]?.path || "";
  }
  finish(value) {
    if (this.resolved) {
      return;
    }
    this.resolved = true;
    this.resolve(value);
    this.close();
  }
  render() {
    const { contentEl } = this;
    const t = this.plugin.t.bind(this.plugin);
    contentEl.empty();
    contentEl.createEl("h2", { text: t("wordSelect.title") });
    addLanguageSetting(contentEl, this.plugin);
    contentEl.createEl("p", {
      text: t("wordSelect.desc")
    });
    new import_obsidian3.Setting(contentEl).setName(t("wordSelect.file.name")).setDesc(t("wordSelect.file.desc")).addDropdown((dropdown) => {
      for (const file of this.files) {
        dropdown.addOption(file.path, file.label);
      }
      dropdown.setValue(this.selectedPath).onChange((value) => {
        this.selectedPath = value;
      });
    });
    new import_obsidian3.Setting(contentEl).addButton(
      (button) => button.setButtonText(t("wordSelect.action")).setCta().onClick(() => this.finish(this.selectedPath))
    ).addButton(
      (button) => button.setButtonText(t("common.cancel")).onClick(() => this.finish(null))
    );
  }
  onOpen() {
    this.removeLanguageListener = this.plugin.onLanguageChange(
      () => this.render()
    );
    this.render();
  }
  onClose() {
    this.removeLanguageListener?.();
    this.removeLanguageListener = null;
    this.contentEl.empty();
    if (!this.resolved) {
      this.resolved = true;
      this.resolve(null);
    }
  }
};
var FormatSettingsModal = class extends import_obsidian3.Modal {
  constructor(plugin, options, resolve2) {
    super(plugin.app);
    this.plugin = plugin;
    this.resolve = resolve2;
    this.resolved = false;
    this.presets = options.presets || {};
    this.previewOnly = options.previewOnly === true;
    this.templateFiles = options.templateFiles.length ? options.templateFiles : [DEFAULT_TEMPLATE_FILE];
    this.figureReflowDefault = options.figureReflowDefault === true;
    this.documentLanguage = /^en(?:[-_]|$)/i.test(String(options.documentLanguage || "")) ? "en-US" : "zh-CN";
    this.citationReport = options.citationReport || {};
    this.zoteroStyles = options.zoteroStyles || { styles: [], directories: [] };
    this.defaultCitationStyleId = plugin.exportSettings?.defaultCitationStyleId || "";
    const initialCitationStyleId = options.initialCitationStyleId ?? this.defaultCitationStyleId;
    this.citationStyleId = this.zoteroStyles.styles.some((style) => style.id === initialCitationStyleId) ? initialCitationStyleId : "";
    this.citationDisplay = "rendered";
    this.selectedPreset = Object.prototype.hasOwnProperty.call(this.presets, options.initialPreset) ? options.initialPreset : "__default__";
    this.config = options.initialConfig ? cloneFormat(options.initialConfig) : this.defaultCommandFormat();
    this.templateFile = this.templateFiles.includes(DEFAULT_TEMPLATE_FILE) ? DEFAULT_TEMPLATE_FILE : this.templateFiles[0];
    this.presetName = "";
    this.outputName = options.outputName || plugin.t("format.defaultOutputName");
  }
  defaultCommandFormat() {
    return cloneFormat({
      document_language: this.documentLanguage,
      figure_reflow: this.figureReflowDefault
    });
  }
  usePreset(value) {
    this.selectedPreset = value;
    if (value === "__default__") {
      this.config = this.defaultCommandFormat();
      this.templateFile = this.templateFiles.includes(DEFAULT_TEMPLATE_FILE) ? DEFAULT_TEMPLATE_FILE : this.templateFiles[0];
      this.presetName = "";
    } else {
      const preset = this.presets[value];
      this.config = cloneFormat(preset?.config);
      this.config.preset_name = preset?.name || value;
      this.templateFile = preset?.templateFile && this.templateFiles.includes(preset.templateFile) ? preset.templateFile : this.templateFile;
      this.presetName = preset?.name || value;
    }
    this.render();
  }
  finish({ useDefault = false, savePreset = false, preview = this.previewOnly } = {}) {
    const t = this.plugin.t.bind(this.plugin);
    const chosenStyle = this.zoteroStyles.styles.find((style) => style.id === this.citationStyleId) || null;
    if ((preview || this.citationDisplay === "rendered") && chosenStyle && !chosenStyle.renderPath) {
      new import_obsidian3.Notice(t(preview ? "preview.citationStyleParentMissing" : "format.citationStyle.parentMissing"));
      return;
    }
    if (!useDefault && PAGE_MARGIN_SIDES.some((side) => !validMarginCm(this.config[pageMarginKey(side)]))) {
      new import_obsidian3.Notice(t("format.margin.invalid", { min: MIN_MARGIN_CM, max: MAX_MARGIN_CM }));
      return;
    }
    const config = useDefault ? this.defaultCommandFormat() : cloneFormat(this.config);
    if (preview) {
      const filename = this.previewOnly ? normalizeOutputBaseName(this.outputName.trim().replace(/\.pdf$/i, ""), t) : { value: safeDefaultOutputBaseName(this.outputName, "", t) };
      if (!filename.value) {
        new import_obsidian3.Notice(filename.error);
        return;
      }
      this.complete({ config, preview: true, citationStyle: chosenStyle, preset: this.selectedPreset, pdfName: filename.value });
      return;
    }
    const normalizedOutput = normalizeOutputBaseName(this.outputName, t);
    if (!normalizedOutput.value) {
      new import_obsidian3.Notice(normalizedOutput.error);
      return;
    }
    const templateFile = useDefault ? this.templateFiles.includes(DEFAULT_TEMPLATE_FILE) ? DEFAULT_TEMPLATE_FILE : this.templateFiles[0] : this.templateFile;
    const requestedName = this.presetName.trim();
    if (savePreset && !requestedName) {
      new import_obsidian3.Notice(t("format.saveName.required"));
      return;
    }
    const differsFromDefault = Object.keys(DEFAULT_FORMAT).some(
      (key) => key !== "preset_name" && config[key] !== DEFAULT_FORMAT[key]
    ) || templateFile !== DEFAULT_TEMPLATE_FILE;
    const displayName = savePreset ? requestedName : useDefault ? t("format.preset.defaultName") : this.selectedPreset !== "__default__" ? config.preset_name : differsFromDefault ? t("format.preset.customName") : t("format.preset.defaultName");
    config.preset_name = displayName;
    this.plugin.exportSettings.lastUsedFormat = cloneFormat(config);
    void this.plugin.saveData(this.plugin.exportSettings).catch((error) => {
      console.error("[md-export-word] Could not save export settings", error);
    });
    this.complete({
      config,
      templateFile,
      savePreset,
      presetName: requestedName,
      displayName,
      outputName: normalizedOutput.value,
      citationStyle: chosenStyle,
      citationDisplay: this.citationDisplay
    });
  }
  complete(result) {
    this.resolved = true;
    this.close();
    this.resolve(result);
  }
  addDropdown(container, name, desc, key, options) {
    const t = this.plugin.t.bind(this.plugin);
    const current = String(this.config[key]);
    new import_obsidian3.Setting(container).setName(name).setDesc(desc).addDropdown((dropdown) => {
      for (const [value, label] of Object.entries(options)) {
        dropdown.addOption(value, label);
      }
      if (!Object.prototype.hasOwnProperty.call(options, current)) {
        dropdown.addOption(
          current,
          t("common.savedValue", { value: current })
        );
      }
      dropdown.setValue(current).onChange((value) => {
        this.config[key] = Number(value);
      });
    });
  }
  addFontDropdown(container, name, key, choices, updateSummary) {
    const t = this.plugin.t.bind(this.plugin);
    const label = t(`format.${name}.name`);
    const allowWestern = key === "east_asia_font" && this.config.document_language === "en-US";
    const followsWestern = allowWestern && this.config.use_east_asia_font_in_english !== true;
    const familyOption = (font) => `font:${font}`;
    const current = this.config[key];
    new import_obsidian3.Setting(container).setName(label).setDesc(allowWestern ? t("format.font.followWesternDefault") : t(`format.${name}.default`, { font: DEFAULT_FORMAT[key] })).addDropdown((dropdown) => {
      const families = /* @__PURE__ */ new Set([...choices, current]);
      for (const font of families) dropdown.addOption(familyOption(font), font);
      if (allowWestern) dropdown.addOption("western", t("format.font.followWestern"));
      dropdown.addOption("custom", t("format.font.custom"));
      dropdown.selectEl.setAttribute("aria-label", label);
      dropdown.selectEl.style.maxWidth = "min(240px, 42vw)";
      dropdown.setValue(followsWestern ? "western" : familyOption(current));
      dropdown.onChange((value) => {
        if (value === "custom") {
          dropdown.setValue(allowWestern && this.config.use_east_asia_font_in_english !== true ? "western" : familyOption(this.config[key]));
          this.openCustomFont(label, this.config[key], (font) => {
            if (!dropdown.selectEl.isConnected) return;
            if (!families.has(font)) {
              families.add(font);
              dropdown.addOption(familyOption(font), font);
              dropdown.selectEl.append(dropdown.selectEl.querySelector('option[value="custom"]'));
            }
            dropdown.setValue(familyOption(font));
            this.config[key] = font;
            if (allowWestern) this.config.use_east_asia_font_in_english = true;
            updateSummary();
          });
          return;
        }
        if (allowWestern) this.config.use_east_asia_font_in_english = value !== "western";
        if (value.startsWith("font:")) this.config[key] = value.slice("font:".length);
      });
    });
  }
  openCustomFont(label, current, apply) {
    const t = this.plugin.t.bind(this.plugin);
    const modal = new import_obsidian3.Modal(this.plugin.app).setTitle(t("format.font.custom"));
    const form = modal.contentEl.createEl("form");
    let input;
    new import_obsidian3.Setting(form).setName(label).setDesc(t("format.font.customDesc")).addText((text) => {
      text.setValue(current);
      input = text.inputEl;
      input.required = true;
      input.setAttribute("aria-label", label);
    });
    new import_obsidian3.Setting(form).addButton((button) => {
      button.setButtonText(t("common.continue")).setCta();
      button.buttonEl.type = "submit";
    }).addButton((button) => button.setButtonText(t("common.cancel")).onClick(() => modal.close()));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const font = input.value.trim();
      if (!font) return;
      modal.close();
      apply(font);
    });
    modal.open();
    input.focus();
    input.select();
  }
  render() {
    const { contentEl } = this;
    const t = this.plugin.t.bind(this.plugin);
    const formatOptions = localizedFormatOptions(t);
    contentEl.empty();
    this.modalEl.style.width = "min(760px, 92vw)";
    contentEl.style.maxHeight = "80vh";
    contentEl.style.overflowY = "auto";
    contentEl.createEl("h2", { text: t(this.previewOnly ? "preview.formatTitle" : "format.title") });
    if (this.previewOnly) contentEl.createEl("p", { text: t("preview.formatDescription") });
    new import_obsidian3.Setting(contentEl).setClass("md-export-output-name").setName(t(this.previewOnly ? "preview.pdfName" : "format.outputName.name")).setDesc(t(this.previewOnly ? "preview.pdfNameDescription" : "format.outputName.desc")).addText((text) => text.setPlaceholder(t(this.previewOnly ? "preview.pdfName" : "format.outputName.placeholder")).setValue(this.outputName).onChange((value) => {
      this.outputName = value;
    }));
    const summary = contentEl.createDiv({ cls: "md-export-format-summary" });
    summary.style.cssText = "position:sticky;top:0;z-index:2;padding:12px;background:var(--background-secondary);border:1px solid var(--background-modifier-border);border-radius:8px;white-space:pre-wrap;";
    const updateSummary = () => {
      const selectedStyle = this.zoteroStyles.styles.find((style) => style.id === this.citationStyleId);
      const styleLabel = selectedStyle?.title || this.citationReport.style;
      const english = this.config.document_language === "en-US", uiEnglish = this.plugin.getLanguage() === "en";
      const indent = Number(this.config.body_first_line_chars) * (english ? 0.5 : 1);
      const fonts = english && this.config.use_east_asia_font_in_english !== true ? this.config.western_font : `${this.config.east_asia_font} / ${this.config.western_font}`;
      const lines = uiEnglish ? ["Current export format", `Manuscript: ${english ? "English" : "Chinese"}`, `Font: ${fonts}`, `Body: ${this.config.body_size_pt} pt; line spacing ${this.config.body_line_spacing}`, `First-line indent: ${indent} em; alignment: justified`, `CSL: ${this.citationReport.style || "Global/default citation style"}`] : ["\u672C\u6B21\u5B9E\u9645\u5BFC\u51FA\u683C\u5F0F", `\u7A3F\u4EF6\uFF1A${english ? "\u82F1\u6587" : "\u4E2D\u6587"}`, `\u5B57\u4F53\uFF1A${fonts}`, `\u6B63\u6587\uFF1A${this.config.body_size_pt} pt\uFF1B\u884C\u8DDD ${this.config.body_line_spacing} \u500D`, `\u9996\u884C\u7F29\u8FDB\uFF1A${indent} em\uFF1B\u6B63\u6587\u4E24\u7AEF\u5BF9\u9F50`, `\u5F15\u7528\u6837\u5F0F\uFF1A${this.citationReport.style || "\u5168\u5C40\uFF0F\u9ED8\u8BA4 CSL"}`];
      lines[lines.length - 1] = (uiEnglish ? "Citation style: " : "\u5F15\u7528\u6837\u5F0F\uFF1A") + (styleLabel || t("format.citationStyle.follow"));
      if (!selectedStyle && this.citationReport.issues?.length) lines.push((uiEnglish ? "Check: " : "\u9700\u6838\u5B9E\uFF1A") + this.citationReport.issues.join("\n"));
      if (this.previewOnly) lines[0] = t("preview.formatSummary");
      summary.setText(lines.join("\n"));
    };
    updateSummary();
    contentEl.oninput = () => queueMicrotask(updateSummary);
    contentEl.onchange = () => queueMicrotask(updateSummary);
    new import_obsidian3.Setting(contentEl).setClass("md-export-include-bibliography").setName(t("format.includeBibliography.name")).setDesc(t("format.includeBibliography.desc")).addToggle((toggle) => toggle.setValue(this.config.include_bibliography !== false).onChange((value) => {
      this.config.include_bibliography = value;
    }));
    addLanguageSetting(contentEl, this.plugin);
    new import_obsidian3.Setting(contentEl).setName(t("format.citationStyle.name")).setDesc(t(this.zoteroStyles.styles.length ? this.previewOnly ? "preview.citationStyleDescription" : "format.citationStyle.desc" : "format.citationStyle.empty")).addDropdown((dropdown) => {
      dropdown.addOption("", t("format.citationStyle.follow"));
      for (const style of this.zoteroStyles.styles) dropdown.addOption(style.id, style.title);
      dropdown.setValue(this.citationStyleId).onChange((value) => {
        this.citationStyleId = value;
        updateSummary();
      });
      dropdown.selectEl.style.maxWidth = "360px";
    }).addButton((button) => button.setButtonText(t("format.citationStyle.refresh")).onClick(async () => {
      button.setDisabled(true);
      try {
        this.zoteroStyles = await discoverZoteroStyles();
        if (!this.zoteroStyles.styles.some((style) => style.id === this.citationStyleId)) this.citationStyleId = "";
        this.render();
      } finally {
        button.setDisabled(false);
      }
    }));
    if (!this.previewOnly) {
      new import_obsidian3.Setting(contentEl).setName(t("format.citationDisplay.name")).setDesc(t("format.citationDisplay.desc")).addDropdown((dropdown) => dropdown.addOption("manual", t("format.citationDisplay.manual")).addOption("rendered", t("format.citationDisplay.rendered")).setValue(this.citationDisplay).onChange((value) => {
        this.citationDisplay = value;
      }));
    }
    new import_obsidian3.Setting(contentEl).setName(t("format.documentLanguage.name")).setDesc(t("format.documentLanguage.desc")).addButton((button) => {
      button.setButtonText(t("format.documentLanguage.zhCN")).onClick(() => {
        this.config.document_language = "zh-CN";
        this.config.body_first_line_chars = 2;
        this.render();
      });
      if (this.config.document_language !== "en-US") button.setCta();
    }).addButton((button) => {
      button.setButtonText(t("format.documentLanguage.en")).onClick(() => {
        this.config.document_language = "en-US";
        this.config.body_first_line_chars = 2;
        this.render();
      });
      if (this.config.document_language === "en-US") button.setCta();
    });
    if (this.config.document_language !== "en-US") new import_obsidian3.Setting(contentEl).setName(t("format.englishCaptions.name")).setDesc(t("format.englishCaptions.desc")).addToggle((toggle) => toggle.setValue(this.config.include_english_captions !== false).onChange((value) => {
      this.config.include_english_captions = value;
    }));
    contentEl.createEl("p", {
      text: t("format.intro", {
        summary: formatSummary(this.defaultCommandFormat(), t)
      })
    });
    if (!this.previewOnly) {
      const reflowEnabled = this.config.figure_reflow === true;
      new import_obsidian3.Setting(contentEl).setName(t("format.figureFlow.name")).setDesc(t("format.figureFlow.desc")).addButton((button) => {
        button.setButtonText(t("format.figureFlow.keep")).onClick(() => {
          this.config.figure_reflow = false;
          this.render();
        });
        if (!reflowEnabled) {
          button.setCta();
        }
      }).addButton((button) => {
        button.setButtonText(t("format.figureFlow.reflow")).onClick(() => {
          this.config.figure_reflow = true;
          this.render();
        });
        if (reflowEnabled) {
          button.setCta();
        }
      });
    }
    new import_obsidian3.Setting(contentEl).setName(t("format.preset.name")).setDesc(t("format.preset.desc")).addDropdown((dropdown) => {
      dropdown.addOption("__default__", t("format.preset.default"));
      for (const [key, preset] of Object.entries(this.presets)) {
        dropdown.addOption(key, preset.name || key);
      }
      dropdown.setValue(this.selectedPreset).onChange((value) => {
        this.usePreset(value);
      });
    });
    if (!this.previewOnly) {
      new import_obsidian3.Setting(contentEl).setName(t("format.template.name")).setDesc(
        t("format.template.default", { file: DEFAULT_TEMPLATE_FILE })
      ).addDropdown((dropdown) => {
        for (const file of this.templateFiles) {
          dropdown.addOption(file, file);
        }
        dropdown.setValue(this.templateFile).onChange((value) => {
          this.templateFile = value;
        });
      });
    }
    contentEl.createEl("h3", { text: t("format.section.body") });
    this.addFontDropdown(contentEl, "eastAsiaFont", "east_asia_font", EAST_ASIA_FONTS, updateSummary);
    this.addFontDropdown(contentEl, "westernFont", "western_font", WESTERN_FONTS, updateSummary);
    this.addDropdown(
      contentEl,
      t("format.bodySize.name"),
      t("format.defaultValue", { value: formatOptions.sizes["12"] }),
      "body_size_pt",
      formatOptions.sizes
    );
    this.addDropdown(
      contentEl,
      t("format.bodyLineSpacing.name"),
      t("format.defaultValue", { value: formatOptions.lines["1.5"] }),
      "body_line_spacing",
      formatOptions.lines
    );
    this.addDropdown(
      contentEl,
      t("format.bodyIndent.name"),
      t("format.defaultValue", { value: formatOptions.indents["2"] }),
      "body_first_line_chars",
      formatOptions.indents
    );
    contentEl.createEl("h3", { text: t("format.section.headings") });
    this.addDropdown(
      contentEl,
      t("format.titleSize.name"),
      t("format.defaultValue", { value: formatOptions.sizes["16"] }),
      "title_size_pt",
      formatOptions.sizes
    );
    this.addDropdown(
      contentEl,
      t("format.titleLineSpacing.name"),
      t("format.defaultValue", { value: formatOptions.lines["1.5"] }),
      "title_line_spacing",
      formatOptions.lines
    );
    this.addDropdown(
      contentEl,
      t("format.heading1Size.name"),
      t("format.defaultValue", { value: formatOptions.sizes["16"] }),
      "heading1_size_pt",
      formatOptions.sizes
    );
    this.addDropdown(
      contentEl,
      t("format.heading2Size.name"),
      t("format.defaultValue", { value: formatOptions.sizes["14"] }),
      "heading2_size_pt",
      formatOptions.sizes
    );
    this.addDropdown(
      contentEl,
      t("format.heading3Size.name"),
      t("format.defaultValue", { value: formatOptions.sizes["12"] }),
      "heading3_size_pt",
      formatOptions.sizes
    );
    this.addDropdown(
      contentEl,
      t("format.heading4Size.name"),
      t("format.defaultValue", { value: formatOptions.sizes["12"] }),
      "heading4_size_pt",
      formatOptions.sizes
    );
    this.addDropdown(
      contentEl,
      t("format.headingLineSpacing.name"),
      t("format.defaultValue", { value: formatOptions.lines["1.5"] }),
      "heading_line_spacing",
      formatOptions.lines
    );
    contentEl.createEl("h3", {
      text: t("format.section.tablesCaptionsNotes")
    });
    this.addDropdown(
      contentEl,
      t("format.tableSize.name"),
      t("format.defaultValue", { value: formatOptions.sizes["7.5"] }),
      "table_size_pt",
      formatOptions.sizes
    );
    this.addDropdown(
      contentEl,
      t("format.tableLineSpacing.name"),
      t("format.defaultValue", { value: formatOptions.lines["1"] }),
      "table_line_spacing",
      formatOptions.lines
    );
    this.addDropdown(
      contentEl,
      t("format.captionSize.name"),
      t("format.defaultValue", { value: formatOptions.sizes["10.5"] }),
      "caption_size_pt",
      formatOptions.sizes
    );
    this.addDropdown(
      contentEl,
      t("format.captionLineSpacing.name"),
      t("format.defaultValue", { value: formatOptions.lines["1"] }),
      "caption_line_spacing",
      formatOptions.lines
    );
    this.addDropdown(
      contentEl,
      t("format.noteSize.name"),
      t("format.defaultValue", { value: formatOptions.sizes["7.5"] }),
      "note_size_pt",
      formatOptions.sizes
    );
    this.addDropdown(
      contentEl,
      t("format.noteLineSpacing.name"),
      t("format.defaultValue", { value: formatOptions.lines["1.0"] }),
      "note_line_spacing",
      formatOptions.lines
    );
    this.addDropdown(
      contentEl,
      t("format.formulaSize.name"),
      t("format.defaultValue", { value: formatOptions.sizes["12"] }),
      "formula_size_pt",
      formatOptions.sizes
    );
    contentEl.createEl("h3", { text: t("format.section.page") });
    new import_obsidian3.Setting(contentEl).setName(t("format.thesisChapterPageBreaks.name")).setDesc(t("format.thesisChapterPageBreaks.desc")).addToggle((toggle) => toggle.setValue(this.config.thesis_chapter_page_breaks === true).onChange((value) => {
      this.config.thesis_chapter_page_breaks = value;
    }));
    for (const side of ["top", "bottom", "left", "right"]) {
      const key = pageMarginKey(side);
      new import_obsidian3.Setting(contentEl).setName(t("format.margin." + side)).setDesc(t("format.defaultValue", { value: DEFAULT_MARGIN_CM + " cm" })).addText((text) => {
        text.inputEl.type = "number";
        text.inputEl.min = String(MIN_MARGIN_CM);
        text.inputEl.max = String(MAX_MARGIN_CM);
        text.inputEl.step = "any";
        text.inputEl.setAttribute("aria-label", t("format.margin." + side));
        text.inputEl.dataset.marginSide = side;
        text.setValue(String(this.config[key])).onChange(() => {
          this.config[key] = text.inputEl.valueAsNumber;
        });
      });
    }
    if (!this.previewOnly) {
      new import_obsidian3.Setting(contentEl).setName(t("format.saveName.name")).setDesc(t("format.saveName.desc")).addText((text) => text.setPlaceholder(t("format.saveName.placeholder")).setValue(this.presetName).onChange((value) => {
        this.presetName = value;
      }));
    }
    const actions = new import_obsidian3.Setting(contentEl);
    if (this.previewOnly) {
      actions.addButton((button) => button.setButtonText(t("preview.resetFormat")).onClick(() => {
        this.citationStyleId = this.zoteroStyles.styles.some((style) => style.id === this.defaultCitationStyleId) ? this.defaultCitationStyleId : "";
        this.usePreset("__default__");
      }));
    } else {
      actions.addButton((button) => button.setButtonText(t("format.action.useDefault")).onClick(() => this.finish({ useDefault: true })));
    }
    actions.addButton((button) => {
      button.setButtonText(t("format.action.preview")).onClick(() => this.finish({ preview: true }));
      if (this.previewOnly) button.setCta();
    });
    if (!this.previewOnly) {
      actions.addButton((button) => button.setButtonText(t("format.action.saveAndExport")).onClick(() => this.finish({ savePreset: true })));
      actions.addButton((button) => button.setButtonText(t("format.action.export")).setCta().onClick(() => this.finish()));
    }
    actions.addButton((button) => button.setButtonText(t("common.cancel")).onClick(() => this.close()));
  }
  onOpen() {
    this.removeLanguageListener = this.plugin.onLanguageChange(
      () => this.render()
    );
    this.render();
  }
  onClose() {
    this.removeLanguageListener?.();
    this.removeLanguageListener = null;
    this.contentEl.empty();
    if (!this.resolved) {
      this.resolved = true;
      this.resolve(null);
    }
  }
};
var RuntimeDownloadModal = class extends import_obsidian3.Modal {
  constructor(plugin, target, version) {
    super(plugin.app);
    this.plugin = plugin;
    this.target = target;
    this.version = version;
    this.startedAt = Date.now();
    this.stageKey = "runtimeDownload.preparing";
    this.stageParams = {};
    this.detailKey = "";
    this.detailParams = {};
    this.progress = null;
    this.actionState = "running";
    this.downloadActive = false;
    this.controller = null;
    this.failureError = null;
    this.failureKey = "runtimeDownload.failed";
    this.retryResolver = null;
    this.closed = false;
    this.elapsedTimer = null;
    this.lastProgressRenderAt = 0;
    this.removeLanguageListener = null;
  }
  onOpen() {
    this.closed = false;
    this.contentEl.addClass("md-export-word-runtime-download-modal");
    this.removeLanguageListener = this.plugin.onLanguageChange(
      () => this.render()
    );
    this.elapsedTimer = window.setInterval(() => this.refreshText(), 1e3);
    this.render();
  }
  render() {
    const t = this.plugin.t.bind(this.plugin);
    this.titleEl.setText(t("runtimeDownload.title"));
    this.contentEl.empty();
    addLanguageSetting(this.contentEl, this.plugin);
    this.contentEl.createDiv({
      cls: "md-export-word-progress-file",
      text: `${this.target.label} \xB7 ${this.version}`
    });
    this.statusEl = this.contentEl.createDiv({
      cls: "md-export-word-progress-status"
    });
    this.progressEl = this.contentEl.createEl("progress", {
      cls: "md-export-word-progress",
      attr: { max: "100" }
    });
    this.detailEl = this.contentEl.createDiv({
      cls: "md-export-word-progress-detail"
    });
    this.elapsedEl = this.contentEl.createDiv({
      cls: "md-export-word-progress-detail"
    });
    this.actionsEl = this.contentEl.createDiv({
      cls: "md-export-word-progress-actions"
    });
    this.refreshText();
    this.renderActions();
  }
  currentStageText() {
    const t = this.plugin.t.bind(this.plugin);
    if (this.failureError) {
      return t(this.failureKey, {
        message: localizedRuntimeDownloadError(
          this.plugin,
          this.failureError,
          this.version,
          this.target.asset
        )
      });
    }
    return t(this.stageKey, this.stageParams);
  }
  currentDetailText() {
    const t = this.plugin.t.bind(this.plugin);
    if (this.progress) {
      const speed = `${formatBytes(this.progress.bytesPerSecond)}/s`;
      if (this.progress.totalBytes !== null) {
        const params = {
          downloaded: formatBytes(this.progress.receivedBytes),
          total: formatBytes(this.progress.totalBytes),
          percent: Math.min(100, Math.floor(this.progress.percent || 0)),
          speed
        };
        if (this.progress.etaSeconds === null) {
          return t("runtimeDownload.progressKnownCalculating", params);
        }
        return t("runtimeDownload.progressKnown", {
          ...params,
          eta: formatDurationSeconds(this.progress.etaSeconds, t)
        });
      }
      return t("runtimeDownload.progressUnknown", {
        downloaded: formatBytes(this.progress.receivedBytes),
        speed
      });
    }
    return this.detailKey ? t(this.detailKey, this.detailParams) : "";
  }
  refreshText() {
    if (this.closed || !this.statusEl) {
      return;
    }
    const t = this.plugin.t.bind(this.plugin);
    this.statusEl.setText(this.currentStageText());
    this.statusEl.toggleClass(
      "is-error",
      this.actionState === "failed" || this.actionState === "waiting-retry"
    );
    this.statusEl.toggleClass("is-success", this.actionState === "complete");
    this.detailEl?.setText(this.currentDetailText());
    this.elapsedEl?.setText(
      t("runtimeDownload.elapsed", {
        elapsed: formatDurationSeconds(
          (Date.now() - this.startedAt) / 1e3,
          t,
          false
        )
      })
    );
    if (this.progressEl) {
      this.progressEl.toggleAttribute("hidden", !this.progress);
      if (this.progress?.percent === null) {
        this.progressEl.removeAttribute("value");
      } else if (this.progress) {
        this.progressEl.value = Math.max(
          0,
          Math.min(100, this.progress.percent || 0)
        );
      }
    }
  }
  renderActions() {
    if (this.closed || !this.actionsEl) {
      return;
    }
    const t = this.plugin.t.bind(this.plugin);
    this.actionsEl.empty();
    const actions = new import_obsidian3.Setting(this.actionsEl);
    if (this.actionState === "waiting-retry") {
      actions.addButton(
        (button) => button.setButtonText(t("runtimeDownload.retry")).setCta().onClick(() => this.resolveRetry(true))
      ).addButton(
        (button) => button.setButtonText(t("common.close")).setWarning().onClick(() => {
          this.resolveRetry(false);
          this.close();
        })
      );
      return;
    }
    if (this.actionState === "running" && this.controller) {
      actions.addButton(
        (button) => button.setButtonText(t("runtimeDownload.cancel")).setWarning().onClick(() => this.controller?.abort())
      );
    }
    actions.addButton((button) => {
      button.setButtonText(
        this.actionState === "running" ? t("runtimeDownload.hide") : t("common.close")
      ).onClick(() => this.close());
      if (this.actionState === "complete") {
        button.setCta();
      }
    });
  }
  setController(controller) {
    this.controller = controller;
    this.renderActions();
  }
  setStage(stageKey, detailKey = "", params = {}) {
    this.stageKey = stageKey;
    this.stageParams = params;
    this.detailKey = detailKey;
    this.detailParams = params;
    this.progress = null;
    this.failureError = null;
    this.failureKey = "runtimeDownload.failed";
    this.downloadActive = false;
    this.actionState = "running";
    this.refreshText();
    this.renderActions();
  }
  updateDownloadProgress(progress) {
    this.stageKey = "runtimeDownload.downloading";
    this.stageParams = { file: this.target.asset };
    this.detailKey = "";
    this.progress = progress;
    this.failureError = null;
    this.downloadActive = progress.percent === null || progress.percent < 100;
    this.actionState = "running";
    const now = Date.now();
    if (progress.receivedBytes === 0 || progress.percent === 100 || now - this.lastProgressRenderAt >= 100) {
      this.lastProgressRenderAt = now;
      this.refreshText();
    }
  }
  setRetrying(attempt, max) {
    this.setStage("runtimeDownload.downloading", "runtimeDownload.retrying", {
      file: this.target.asset,
      attempt,
      max
    });
  }
  setDownloadComplete() {
    this.stageKey = "runtimeDownload.complete";
    this.stageParams = {};
    this.detailKey = "runtimeDownload.shaPassed";
    this.detailParams = {};
    this.progress = null;
    this.failureError = null;
    this.downloadActive = false;
    this.actionState = "running";
    this.refreshText();
    this.renderActions();
  }
  setCancelled() {
    this.stageKey = "runtimeDownload.cancelled";
    this.stageParams = {};
    this.detailKey = "";
    this.progress = null;
    this.failureError = null;
    this.downloadActive = false;
    this.actionState = "cancelled";
    this.refreshText();
    this.renderActions();
  }
  fail(error, failureKey = "runtimeDownload.failed") {
    this.failureError = error;
    this.failureKey = failureKey;
    this.progress = null;
    this.downloadActive = false;
    this.actionState = "failed";
    this.refreshText();
    this.renderActions();
  }
  requestRetry(error) {
    if (this.closed) {
      return Promise.resolve(false);
    }
    this.failureError = error;
    this.failureKey = "runtimeDownload.failed";
    this.progress = null;
    this.downloadActive = false;
    this.actionState = "waiting-retry";
    this.refreshText();
    this.renderActions();
    return new Promise((resolve2) => {
      this.retryResolver = resolve2;
    });
  }
  resolveRetry(value) {
    const resolve2 = this.retryResolver;
    this.retryResolver = null;
    if (resolve2) {
      resolve2(value);
    }
  }
  completeInstall() {
    this.stageKey = "runtime.status.installed";
    this.stageParams = {
      target: this.target.label,
      version: this.version
    };
    this.detailKey = "runtimeDownload.shaPassed";
    this.detailParams = {};
    this.progress = null;
    this.failureError = null;
    this.downloadActive = false;
    this.actionState = "complete";
    this.refreshText();
    this.renderActions();
  }
  onClose() {
    this.closed = true;
    this.resolveRetry(false);
    if (this.elapsedTimer !== null) {
      window.clearInterval(this.elapsedTimer);
      this.elapsedTimer = null;
    }
    this.removeLanguageListener?.();
    this.removeLanguageListener = null;
  }
};
var ExportProgressModal = class extends import_obsidian3.Modal {
  constructor(plugin, fileName, options = {}) {
    super(plugin.app);
    this.plugin = plugin;
    this.fileName = fileName;
    this.titleKey = options.titleKey || "progressModal.export.title";
    this.successKey = options.successKey || "progressModal.export.success";
    this.failureKey = options.failureKey || "progressModal.export.failure";
    this.logLines = [];
    this.lastPercent = 0;
    this.closedByUser = false;
    this.actionState = "running";
    this.currentEvent = null;
    this.failureLogPath = "";
  }
  onOpen() {
    this.contentEl.addClass("md-export-word-progress-modal");
    this.removeLanguageListener = this.plugin.onLanguageChange(
      () => this.render()
    );
    this.render();
  }
  render() {
    const t = this.plugin.t.bind(this.plugin);
    this.titleEl.setText(t(this.titleKey));
    this.contentEl.empty();
    addLanguageSetting(this.contentEl, this.plugin);
    this.contentEl.createDiv({
      cls: "md-export-word-progress-file",
      text: this.fileName
    });
    this.statusEl = this.contentEl.createDiv({
      cls: "md-export-word-progress-status",
      text: this.currentEvent ? this.localizedEventText().stage : t("progressModal.starting")
    });
    this.progressEl = this.contentEl.createEl("progress", {
      cls: "md-export-word-progress",
      attr: { max: "100", value: String(this.lastPercent) }
    });
    this.detailEl = this.contentEl.createDiv({
      cls: "md-export-word-progress-detail",
      text: `${this.lastPercent}%`
    });
    this.liveHeadingEl = this.contentEl.createEl("h4", {
      text: t("progressModal.liveProcess")
    });
    this.logEl = this.contentEl.createEl("pre", {
      cls: "md-export-word-progress-log",
      attr: {
        tabindex: "0",
        "aria-label": t("progressModal.processAria")
      }
    });
    this.logEl.setText(this.logLines.join("\n"));
    if (this.currentEvent) {
      const { stage, detail } = this.localizedEventText();
      this.setProgressText(stage, detail, this.currentEvent.level);
    }
    this.actionsEl = this.contentEl.createDiv({
      cls: "md-export-word-progress-actions"
    });
    this.renderActions();
  }
  localizedEventText(event = this.currentEvent) {
    if (!event) {
      return {
        stage: this.plugin.t("progressModal.processing"),
        detail: ""
      };
    }
    const params = localizedProgressParams(this.plugin, event.params || {});
    const stage = event.stageKey && hasTranslationKey(event.stageKey) ? translateDynamic(this.plugin.getLanguage(), event.stageKey, params) : event.stage;
    const detail = event.detailKey && hasTranslationKey(event.detailKey) ? translateDynamic(this.plugin.getLanguage(), event.detailKey, params) : event.detail;
    return { stage, detail };
  }
  refreshLocalizedText() {
    const t = this.plugin.t.bind(this.plugin);
    this.titleEl.setText(t(this.titleKey));
    this.liveHeadingEl?.setText(t("progressModal.liveProcess"));
    this.logEl?.setAttr("aria-label", t("progressModal.processAria"));
    if (this.currentEvent) {
      const { stage, detail } = this.localizedEventText();
      this.setProgressText(stage, detail, this.currentEvent.level);
    }
    this.renderActions();
  }
  renderActions() {
    if (!this.actionsEl) {
      return;
    }
    const t = this.plugin.t.bind(this.plugin);
    this.actionsEl.empty();
    const actions = new import_obsidian3.Setting(this.actionsEl);
    if (this.actionState === "failed") {
      actions.addButton(
        (button) => button.setButtonText(t("progressModal.copyErrorLog")).setCta().onClick(() => this.copyLogText(this.failureLogPath))
      );
      if (this.failureLogPath) {
        actions.addButton(
          (button) => button.setButtonText(t("progressModal.openLog")).onClick(() => this.openLogFile(this.failureLogPath))
        );
      }
      actions.addButton(
        (button) => button.setButtonText(t("common.close")).setWarning().onClick(() => this.close())
      );
      return;
    }
    actions.addButton(
      (button) => button.setButtonText(
        this.actionState === "complete" ? t("progressModal.copyProcess") : t("progressModal.copyCurrent")
      ).onClick(() => this.copyLogText())
    );
    actions.addButton((button) => {
      button.setButtonText(
        this.actionState === "complete" ? t("progressModal.doneAndClose") : t("progressModal.hide")
      ).onClick(() => this.close());
      if (this.actionState === "complete") {
        button.setCta();
      }
    });
  }
  updateProgress(percent, stage, detail = "", level = "info", event = {}) {
    const safePercent = Math.max(
      this.lastPercent,
      Math.min(100, Number(percent) || 0)
    );
    this.lastPercent = safePercent;
    this.currentEvent = {
      stage,
      detail,
      level,
      stageKey: event.stageKey || "",
      detailKey: event.detailKey || "",
      params: event.params || {}
    };
    if (this.progressEl) {
      this.progressEl.value = safePercent;
    }
    const localized = this.localizedEventText(this.currentEvent);
    this.setProgressText(localized.stage, localized.detail, level);
    const logStage = event.stage || stage || localized.stage;
    const logDetail = event.detail || detail || localized.detail;
    this.appendLog(
      `[${String(safePercent).padStart(3, " ")}%] ${logStage}` + (logDetail ? ` \u2014 ${logDetail}` : ""),
      level === "error"
    );
  }
  setProgressText(stage, detail = "", level = "info") {
    if (this.statusEl) {
      this.statusEl.setText(
        stage || this.plugin.t("progressModal.processing")
      );
      this.statusEl.toggleClass("is-error", level === "error");
      this.statusEl.toggleClass("is-success", level === "success");
    }
    if (this.detailEl) {
      this.detailEl.setText(
        detail ? `${this.lastPercent}% \xB7 ${detail}` : `${this.lastPercent}%`
      );
    }
  }
  appendLog(line, isError = false) {
    const normalized = String(line || "").trim();
    if (!normalized) {
      return;
    }
    this.logLines.push(isError ? `ERROR ${normalized}` : normalized);
    if (this.logLines.length > 120) {
      this.logLines.splice(0, this.logLines.length - 120);
    }
    if (this.logEl) {
      this.logEl.setText(this.logLines.join("\n"));
      this.logEl.scrollTop = this.logEl.scrollHeight;
    }
  }
  consumeLine(line, isError = false) {
    const normalized = String(line || "").trim();
    if (!normalized) {
      return;
    }
    if (normalized.startsWith(PROGRESS_PREFIX)) {
      try {
        const payload = JSON.parse(normalized.slice(PROGRESS_PREFIX.length));
        this.updateProgress(
          payload.percent,
          payload.stage,
          payload.detail,
          payload.level,
          payload
        );
        return;
      } catch (error) {
        this.appendLog(
          this.plugin.t("progressModal.parseEventFailed", {
            message: error.message
          }),
          true
        );
      }
    }
    this.appendLog(normalized, isError);
  }
  async copyText(text, successMessage) {
    const value = String(text || "").trim();
    if (!value) {
      new import_obsidian3.Notice(this.plugin.t("progressModal.noLog"));
      return false;
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = value;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand("copy");
        textarea.remove();
        if (!copied) {
          throw new Error(this.plugin.t("progressModal.copyRejected"));
        }
      }
      new import_obsidian3.Notice(successMessage);
      return true;
    } catch (error) {
      new import_obsidian3.Notice(
        this.plugin.t("progressModal.copyFailed", {
          message: error.message
        }),
        1e4
      );
      return false;
    }
  }
  async copyLogText(logPath = "") {
    let text = this.logLines.join("\n");
    if (logPath && fs8.existsSync(logPath)) {
      try {
        text = fs8.readFileSync(logPath, "utf8");
      } catch {
      }
    }
    return await this.copyText(
      text,
      logPath ? this.plugin.t("progressModal.failureLogCopied") : this.plugin.t("progressModal.processCopied")
    );
  }
  openLogFile(logPath) {
    if (!logPath || !fs8.existsSync(logPath)) {
      new import_obsidian3.Notice(this.plugin.t("progressModal.logNotFound"), 1e4);
      return;
    }
    const executable = process.platform === "darwin" ? "/usr/bin/open" : "powershell.exe";
    const args = process.platform === "darwin" ? [logPath] : [
      "-NoProfile",
      "-Command",
      `Start-Process -FilePath ${powershellSingleQuoted(logPath)}`
    ];
    try {
      const child = (0, import_node_child_process3.spawn)(executable, args, {
        detached: true,
        stdio: "ignore",
        windowsHide: true
      });
      child.once("error", (error) => {
        new import_obsidian3.Notice(
          this.plugin.t("progressModal.openLogFailed", {
            message: error.message
          }),
          1e4
        );
      });
      child.unref();
    } catch (error) {
      new import_obsidian3.Notice(
        this.plugin.t("progressModal.openLogFailed", {
          message: error.message
        }),
        1e4
      );
    }
  }
  complete(wordName) {
    this.actionState = "complete";
    this.updateProgress(
      100,
      this.plugin.t(this.successKey),
      wordName,
      "success",
      { stageKey: this.successKey }
    );
    this.renderActions();
  }
  fail(summary, logPath) {
    this.actionState = "failed";
    this.failureLogPath = logPath || "";
    this.updateProgress(
      100,
      this.plugin.t(this.failureKey),
      logPath ? this.plugin.t("progressModal.errorLog", { path: logPath }) : summary,
      "error",
      {
        stageKey: this.failureKey,
        detailKey: logPath ? "progressModal.errorLog" : "",
        params: logPath ? { path: logPath } : {}
      }
    );
    if (summary) {
      this.appendLog(summary, true);
    }
    this.renderActions();
  }
  onClose() {
    this.closedByUser = true;
    this.removeLanguageListener?.();
    this.removeLanguageListener = null;
  }
};
var TextInputModal = class extends import_obsidian3.Modal {
  constructor(plugin, titleKey, descriptionKey, initialValue, resolve2) {
    super(plugin.app);
    this.plugin = plugin;
    this.titleKey = titleKey;
    this.descriptionKey = descriptionKey;
    this.value = initialValue || "";
    this.resolve = resolve2;
    this.resolved = false;
  }
  finish(value) {
    if (this.resolved) {
      return;
    }
    this.resolved = true;
    this.resolve(value);
    this.close();
  }
  render() {
    const t = this.plugin.t.bind(this.plugin);
    this.contentEl.empty();
    this.titleEl.setText(t(this.titleKey));
    addLanguageSetting(this.contentEl, this.plugin);
    this.contentEl.createEl("p", { text: t(this.descriptionKey) });
    new import_obsidian3.Setting(this.contentEl).setName(t("repositoryModal.name")).setDesc(t("repositoryModal.format")).addText(
      (text) => text.setPlaceholder(t("settings.repository.placeholder")).setValue(this.value).onChange((value) => {
        this.value = value.trim();
      })
    );
    new import_obsidian3.Setting(this.contentEl).addButton(
      (button) => button.setButtonText(t("common.continue")).setCta().onClick(() => this.finish(this.value))
    ).addButton(
      (button) => button.setButtonText(t("common.cancel")).onClick(() => this.finish(null))
    );
  }
  onOpen() {
    this.removeLanguageListener = this.plugin.onLanguageChange(
      () => this.render()
    );
    this.render();
  }
  onClose() {
    this.removeLanguageListener?.();
    this.removeLanguageListener = null;
    this.contentEl.empty();
    if (!this.resolved) {
      this.resolved = true;
      this.resolve(null);
    }
  }
};
function powershellSingleQuoted(value) {
  return `'${value.replace(/'/g, "''")}'`;
}
function runProcess(executable, args, options = {}) {
  return new Promise((resolve2, reject) => {
    let output = "";
    const child = (0, import_node_child_process3.spawn)(executable, args, {
      windowsHide: true,
      ...options,
      stdio: ["ignore", "pipe", "pipe"]
    });
    const collect = (chunk) => {
      output += chunk.toString("utf8");
      if (output.length > 3e4) {
        output = output.slice(-3e4);
      }
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    child.once("error", reject);
    child.once("close", (code) => resolve2({ code, output }));
  });
}
function humanizeProcessOutput(output, language = "zh-CN") {
  const t = createTranslator(language);
  return String(output || "").split(/\r?\n/).map((line) => {
    const normalized = line.trim();
    if (!normalized.startsWith(PROGRESS_PREFIX)) {
      return line;
    }
    try {
      const event = JSON.parse(normalized.slice(PROGRESS_PREFIX.length));
      const params = { ...event.params || {} };
      if (params.mode === "strict" || params.mode === "compatible") {
        params.mode = t(`export.mode.${params.mode}`);
      }
      const stage = event.stageKey && hasTranslationKey(event.stageKey) ? translateDynamic(language, event.stageKey, params) : event.stage;
      const detail = event.detailKey && hasTranslationKey(event.detailKey) ? translateDynamic(language, event.detailKey, params) : event.detail;
      return `[${event.percent}%] ${stage}` + (detail ? ` \u2014 ${detail}` : "");
    } catch {
      return line;
    }
  }).join("\n").trim();
}
function appendFailureProcessOutput(logPath, output, language = "zh-CN") {
  const humanOutput = humanizeProcessOutput(output, language);
  if (!humanOutput) {
    return;
  }
  const section = "\nObsidian captured process output\n--------------------------------\n" + humanOutput + "\n";
  if (fs8.existsSync(logPath)) {
    fs8.appendFileSync(logPath, section, "utf8");
  } else {
    fs8.writeFileSync(
      logPath,
      "MD Export Word failure report\n" + section,
      "utf8"
    );
  }
}
var MdExportWordSettingTab = class extends import_obsidian3.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    const runtimeInstalling = this.plugin.isRuntimeInstalling();
    const t = this.plugin.t.bind(this.plugin);
    containerEl.empty();
    containerEl.createEl("h2", { text: t("settings.title") });
    addLanguageSetting(containerEl, this.plugin, () => this.display());
    new import_obsidian3.Setting(containerEl).setName(t("settings.repository.name")).setDesc(t("settings.repository.desc")).addText((text) => {
      text.setPlaceholder(t("settings.repository.placeholder")).setValue(this.plugin.getReleaseRepository()).setDisabled(runtimeInstalling).onChange(async (value) => {
        this.plugin.exportSettings.repository = value.trim();
        await this.plugin.saveData(this.plugin.exportSettings);
      });
    });
    new import_obsidian3.Setting(containerEl).setName(t("settings.autoOpen.name")).setDesc(t("settings.autoOpen.desc")).addToggle(
      (toggle) => toggle.setValue(this.plugin.exportSettings.autoOpen !== false).onChange(async (value) => {
        this.plugin.exportSettings.autoOpen = value;
        await this.plugin.saveData(this.plugin.exportSettings);
      })
    );
    new import_obsidian3.Setting(containerEl).setName(t("settings.paragraphSplit.name")).setDesc(t("settings.paragraphSplit.desc")).addToggle(
      (toggle) => toggle.setValue(this.plugin.exportSettings.paragraphSplit !== false).onChange(async (value) => {
        this.plugin.exportSettings.paragraphSplit = value;
        await this.plugin.saveData(this.plugin.exportSettings);
      })
    );
    new import_obsidian3.Setting(containerEl).setName(t("settings.scrollSync.name")).setDesc(t("settings.scrollSync.desc")).addToggle(
      (toggle) => toggle.setValue(this.plugin.exportSettings.scrollSync === true).onChange(async (value) => {
        this.plugin.exportSettings.scrollSync = value;
        await this.plugin.saveData(this.plugin.exportSettings);
      })
    );
    const detectedTarget = detectedRuntimeTargetId();
    new import_obsidian3.Setting(containerEl).setName(t("settings.runtimePlatform.name")).setDesc(t("settings.runtimePlatform.desc")).addDropdown((dropdown) => {
      dropdown.addOption(
        "auto",
        t("settings.runtimePlatform.auto", {
          target: detectedTarget ? RUNTIME_TARGETS[detectedTarget].label : `${process.platform}/${process.arch}`
        })
      );
      for (const target of Object.values(RUNTIME_TARGETS)) {
        dropdown.addOption(target.id, target.label);
      }
      dropdown.setValue(this.plugin.exportSettings.runtimePlatform || "auto").setDisabled(runtimeInstalling).onChange(async (value) => {
        this.plugin.exportSettings.runtimePlatform = value;
        await this.plugin.saveData(this.plugin.exportSettings);
        this.display();
      });
    });
    new import_obsidian3.Setting(containerEl).setName(t("settings.runtime.name")).setDesc(
      runtimeInstalling ? t("settings.runtime.installingDesc") : this.plugin.runtimeStatusText()
    ).addButton((button) => {
      button.setButtonText(
        runtimeInstalling ? t("settings.runtime.installing") : t("settings.runtime.installOrRepair")
      ).setCta().setDisabled(runtimeInstalling).onClick(async () => {
        const installPromise = this.plugin.installRuntime();
        this.display();
        try {
          await installPromise;
        } finally {
          this.display();
        }
      });
    }).addButton((button) => {
      button.setButtonText(t("settings.runtime.doctor")).setDisabled(runtimeInstalling).onClick(async () => {
        await this.plugin.runDoctor();
        this.display();
      });
    });
  }
};
var MdExportWordPlugin = class extends import_obsidian3.Plugin {
  async onload() {
    const loadedSettings = await this.loadData() || {};
    this.exportSettings = {
      ...loadedSettings,
      settingsVersion: 1,
      language: normalizeLocaleMode(loadedSettings.language),
      presets: loadedSettings.presets || {}
    };
    this.languageListeners = /* @__PURE__ */ new Set();
    this.commandsRegistered = false;
    this.activeRuntimeDownloadController = null;
    this.activeRuntimeDownloadModal = null;
    this.settingTab = new MdExportWordSettingTab(this.app, this);
    this.addSettingTab(this.settingTab);
    this.registerView(PREVIEW_VIEW_TYPE, (leaf) => new ExportPreviewView(leaf, this));
    this.registerLocalizedCommands();
    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension?.toLowerCase() !== "md") return;
        const t = this.t.bind(this);
        menu.addItem(
          (item) => item.setTitle(t("preview.editorMenu.name")).setIcon("eye").onClick(() => {
            void this.openPreviewFormat(file);
          })
        );
      })
    );
  }
  onunload() {
    this.activeRuntimeDownloadController?.abort();
    this.activeRuntimeDownloadModal?.resolveRetry(false);
    this.activeRuntimeDownloadModal?.close();
    this.activeRuntimeDownloadController = null;
    this.activeRuntimeDownloadModal = null;
  }
  getLocaleMode() {
    return normalizeLocaleMode(this.exportSettings?.language);
  }
  getLanguage() {
    return resolveLanguage(this.getLocaleMode(), {
      getLanguage: () => typeof import_obsidian3.getLanguage === "function" ? (0, import_obsidian3.getLanguage)() : null,
      getMomentLocale: () => import_obsidian3.moment.locale()
    });
  }
  t(key, params = {}) {
    return createTranslator(this.getLanguage())(key, params);
  }
  onLanguageChange(listener) {
    this.languageListeners.add(listener);
    return () => this.languageListeners.delete(listener);
  }
  async setLocaleMode(value) {
    const mode = normalizeLocaleMode(value);
    if (mode === this.getLocaleMode()) {
      return;
    }
    this.exportSettings.language = mode;
    this.exportSettings.settingsVersion = 1;
    await this.saveData(this.exportSettings);
    this.registerLocalizedCommands();
    for (const listener of this.languageListeners) {
      try {
        listener(this.getLanguage());
      } catch (error) {
        console.warn("Language listener failed:", error);
      }
    }
    this.settingTab?.display();
  }
  registerLocalizedCommands() {
    if (this.commandsRegistered) {
      for (const commandId of LOCALIZED_COMMAND_IDS) {
        this.removeCommand(commandId);
      }
    }
    const t = this.t.bind(this);
    this.addCommand({
      id: "export-current-markdown-to-word",
      name: t("command.exportKeepFigures"),
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        const canExport = Boolean(
          file && typeof file.extension === "string" && file.extension.toLowerCase() === "md"
        );
        if (canExport && !checking) {
          void this.exportCurrentFile(file, {
            figureReflowDefault: false
          });
        }
        return canExport;
      }
    });
    this.addCommand({
      id: "export-current-markdown-to-word-with-figure-reflow",
      name: t("command.exportReflowFigures"),
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        const canExport = Boolean(
          file && typeof file.extension === "string" && file.extension.toLowerCase() === "md"
        );
        if (canExport && !checking) {
          void this.exportCurrentFile(file, {
            figureReflowDefault: true
          });
        }
        return canExport;
      }
    });
    this.addCommand({
      id: "export-preview",
      name: t("command.exportPreview"),
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        const canPreview = Boolean(
          file && typeof file.extension === "string" && file.extension.toLowerCase() === "md"
        );
        if (canPreview && !checking) {
          void this.openPreviewFormat(file);
        }
        return canPreview;
      }
    });
    this.addCommand({
      id: "export-companion-bibliography",
      name: t("command.companionBibliography"),
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        const canRun = Boolean(
          file && typeof file.extension === "string" && file.extension.toLowerCase() === "md"
        );
        if (canRun && !checking) {
          void this.generateCompanionBibliography(file);
        }
        return canRun;
      }
    });
    this.addCommand({
      id: "reapply-blue-zotero-citations",
      name: t("command.reapplyBlueCitations"),
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        const canRecolor = Boolean(
          file && typeof file.extension === "string" && file.extension.toLowerCase() === "md"
        );
        if (canRecolor && !checking) {
          void this.recolorWordCitationsForCurrentFile(file);
        }
        return canRecolor;
      }
    });
    this.addCommand({
      id: "install-or-repair-runtime",
      name: t("command.installRuntime"),
      callback: () => {
        void this.installRuntime();
      }
    });
    this.addCommand({
      id: "check-runtime",
      name: t("command.checkRuntime"),
      callback: () => {
        void this.runDoctor();
      }
    });
    this.commandsRegistered = true;
  }
  getPluginRoot() {
    const adapter = this.app.vault.adapter;
    if (typeof adapter.getBasePath !== "function") {
      return null;
    }
    return path8.join(
      adapter.getBasePath(),
      this.app.vault.configDir,
      "plugins",
      this.manifest.id
    );
  }
  getRuntimeRoot() {
    const pluginRoot = this.getPluginRoot();
    return pluginRoot ? path8.join(pluginRoot, "runtime") : null;
  }
  getTemplateRoot() {
    const pluginRoot = this.getPluginRoot();
    return pluginRoot ? path8.join(pluginRoot, "templates") : null;
  }
  getRuntimeTarget() {
    const selected = String(
      this.exportSettings?.runtimePlatform || "auto"
    ).trim();
    if (selected !== "auto" && RUNTIME_TARGETS[selected]) {
      return RUNTIME_TARGETS[selected];
    }
    const detected = detectedRuntimeTargetId();
    return detected ? RUNTIME_TARGETS[detected] : null;
  }
  runtimeCompatibilityError(target) {
    const t = this.t.bind(this);
    if (!target) {
      return t("runtime.compatibility.unsupported", {
        platform: process.platform,
        arch: process.arch
      });
    }
    if (target.nodePlatform !== process.platform) {
      return t("runtime.compatibility.platformMismatch", {
        target: target.label,
        platform: process.platform,
        arch: process.arch
      });
    }
    if (target.nodeArch !== process.arch && !(process.platform === "darwin" && process.arch === "arm64" && target.nodeArch === "x64")) {
      return t("runtime.compatibility.archMismatch", {
        target: target.label,
        arch: process.arch
      });
    }
    return "";
  }
  runtimePaths(root = this.getRuntimeRoot(), target = this.getRuntimeTarget()) {
    if (!root || !target) {
      return null;
    }
    const binaryRoot = path8.join(root, "Pandoc&pandoc-crossref");
    return {
      root,
      target,
      manifest: path8.join(root, RUNTIME_MANIFEST),
      exporter: path8.join(root, "scripts", "md_export_word_template.py"),
      recolor: path8.join(root, "scripts", "recolor_zotero_citations.py"),
      doctor: path8.join(root, "scripts", "doctor.py"),
      pandoc: path8.join(binaryRoot, target.pandocFile),
      crossref: path8.join(binaryRoot, target.crossrefFile),
      python: path8.join(root, ...target.pythonParts),
      template: path8.join(root, "Word-Template", DEFAULT_TEMPLATE_FILE)
    };
  }
  ensureTemplateLibrary() {
    const runtimeRoot = this.getRuntimeRoot();
    const templateRoot = this.getTemplateRoot();
    if (!runtimeRoot || !templateRoot) {
      return null;
    }
    const bundled = path8.join(runtimeRoot, "Word-Template");
    fs8.mkdirSync(templateRoot, { recursive: true });
    for (const name of fs8.readdirSync(bundled)) {
      if (name.startsWith("~$") || !name.toLowerCase().endsWith(".docx")) {
        continue;
      }
      const source = path8.join(bundled, name);
      const destination = path8.join(templateRoot, name);
      if (!fs8.existsSync(destination)) {
        fs8.copyFileSync(source, destination);
      }
    }
    return templateRoot;
  }
  getReleaseRepository() {
    const saved = String(this.exportSettings?.repository || "").trim();
    if (saved) {
      return saved;
    }
    const stamped = String(
      true ? "2891892831z-ship-it/obsidian-md-export-word" : ""
    ).trim();
    return stamped;
  }
  runtimeStatus(target = this.getRuntimeTarget(), expectedVersion = this.manifest.version) {
    const root = this.getRuntimeRoot();
    if (!root) {
      return {
        ready: false,
        versionMismatch: false,
        message: this.t("runtime.status.noLocalFs")
      };
    }
    const compatibilityError = this.runtimeCompatibilityError(target);
    if (compatibilityError) {
      return {
        ready: false,
        versionMismatch: false,
        message: compatibilityError
      };
    }
    const runtimePaths = this.runtimePaths(root, target);
    const required = [
      runtimePaths.manifest,
      runtimePaths.exporter,
      runtimePaths.recolor,
      runtimePaths.doctor,
      runtimePaths.pandoc,
      runtimePaths.crossref,
      runtimePaths.python,
      runtimePaths.template
    ];
    const missing = required.filter((file) => !fs8.existsSync(file));
    if (missing.length) {
      return {
        ready: false,
        versionMismatch: false,
        message: this.t("runtime.status.incomplete", {
          target: target.label,
          count: missing.length
        })
      };
    }
    try {
      const manifest = JSON.parse(
        fs8.readFileSync(runtimePaths.manifest, "utf8")
      );
      if (manifest.version !== expectedVersion) {
        return {
          ready: true,
          versionMismatch: true,
          message: this.t("runtime.status.versionMismatch", {
            runtimeVersion: manifest.version || this.t("common.unknown"),
            pluginVersion: expectedVersion
          })
        };
      }
      if (manifest.platform !== target.id) {
        return {
          ready: false,
          versionMismatch: false,
          message: this.t("runtime.status.platformMismatch", {
            installed: manifest.platform || this.t("common.unknown"),
            required: target.id
          })
        };
      }
      return {
        ready: true,
        versionMismatch: false,
        message: this.t("runtime.status.installed", {
          target: target.label,
          version: manifest.version || this.t("common.unknown")
        })
      };
    } catch (error) {
      return {
        ready: false,
        versionMismatch: false,
        message: this.t("runtime.status.manifestDamaged", {
          message: errorMessage2(error)
        })
      };
    }
  }
  runtimeStatusText() {
    return this.runtimeStatus().message;
  }
  async askRepository(initialValue = "") {
    return await new Promise((resolve2) => {
      new TextInputModal(
        this,
        "repositoryModal.title",
        "repositoryModal.desc",
        initialValue,
        resolve2
      ).open();
    });
  }
  isRuntimeInstalling() {
    const key = this.getPluginRoot() || this.manifest.id;
    return Boolean(runtimeInstallRegistry()[key]);
  }
  installRuntime() {
    const key = this.getPluginRoot() || this.manifest.id;
    return runSingleFlight(
      runtimeInstallRegistry(),
      key,
      () => this.installRuntimeOnce(),
      () => {
        new import_obsidian3.Notice(this.t("runtime.install.duplicate"), 8e3);
      }
    );
  }
  async installRuntimeOnce() {
    const t = this.t.bind(this);
    const target = this.getRuntimeTarget();
    const compatibilityError = this.runtimeCompatibilityError(target);
    if (compatibilityError) {
      new import_obsidian3.Notice(t("runtime.install.cannotInstall", {
        message: compatibilityError
      }), 12e3);
      return false;
    }
    const pluginRoot = this.getPluginRoot();
    if (!pluginRoot) {
      new import_obsidian3.Notice(t("runtime.install.noLocalFs"));
      return false;
    }
    let repository = this.getReleaseRepository();
    try {
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
        repository = await this.askRepository(repository);
        if (!repository) {
          new import_obsidian3.Notice(t("runtime.install.cancelled"));
          return false;
        }
        if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
          new import_obsidian3.Notice(t("runtime.install.invalidRepository"), 1e4);
          return false;
        }
        this.exportSettings.repository = repository;
        await this.saveData(this.exportSettings);
      }
    } catch (error) {
      new import_obsidian3.Notice(t("runtime.install.saveRepositoryFailed", {
        message: errorMessage2(error)
      }), 12e3);
      return false;
    }
    const version = this.manifest.version || PLUGIN_VERSION;
    const assetUrl = `https://github.com/${repository}/releases/download/${version}/${target.asset}`;
    const checksumUrl = `https://github.com/${repository}/releases/download/${version}/SHA256SUMS-${target.id}.txt`;
    const runtimePath = path8.join(pluginRoot, "runtime");
    let workspace = null;
    let installLock = null;
    let progressStageCode = "prepare";
    let progressStage = t("runtime.install.stage.prepare");
    let progressDetail = "";
    let downloadModal = null;
    let downloadController = null;
    let oldRuntimeBackedUp = false;
    let newRuntimeActivated = false;
    let committed = false;
    let rollbackSucceeded = false;
    const setProgress = (stageCode, stageKey, detailKey = "", params = {}) => {
      progressStageCode = stageCode;
      progressStage = t(stageKey, params);
      progressDetail = detailKey ? t(detailKey, params) : "";
      downloadModal?.setStage(stageKey, detailKey, params);
    };
    try {
      installLock = acquireRuntimeInstallLock(pluginRoot);
      workspace = createRuntimeInstallWorkspace(
        pluginRoot,
        target.id,
        target.asset
      );
      downloadModal = new RuntimeDownloadModal(this, target, version);
      this.activeRuntimeDownloadModal = downloadModal;
      downloadModal.open();
      setProgress("checksum", "runtimeDownload.checksum");
      let downloadResult;
      for (; ; ) {
        downloadController = new AbortController();
        this.activeRuntimeDownloadController = downloadController;
        downloadModal.setController(downloadController);
        try {
          downloadResult = await downloadRuntimeAssetWithRetry({
            assetUrl,
            checksumUrl,
            assetName: target.asset,
            partPath: workspace.partialZipPath,
            bufferedRequest: obsidianBufferedRequest,
            signal: downloadController.signal,
            maxAttempts: RUNTIME_DOWNLOAD_MAX_ATTEMPTS,
            onProgress: (progress) => {
              if (progressStageCode !== "download") {
                setProgress(
                  "download",
                  "runtime.install.stage.download",
                  "runtime.install.detail.download",
                  {
                    target: target.label,
                    version,
                    size: target.sizeHint
                  }
                );
              }
              downloadModal?.updateDownloadProgress(progress);
            },
            onRetry: (_error, nextAttempt, maxAttempts) => {
              downloadModal?.setRetrying(nextAttempt, maxAttempts);
            }
          });
          break;
        } catch (error) {
          if (isManuallyRetryableRuntimeDownloadError(error) && !downloadModal.closed) {
            const retry = await downloadModal.requestRetry(error);
            if (retry) {
              setProgress("checksum", "runtimeDownload.checksum");
              continue;
            }
          }
          throw error;
        } finally {
          downloadController = null;
          this.activeRuntimeDownloadController = null;
          downloadModal.setController(null);
        }
      }
      downloadModal.setDownloadComplete();
      setProgress(
        "validate-download",
        "runtime.install.stage.validateDownload",
        "runtime.install.detail.validateDownload"
      );
      const archiveSize = finalizeDownloadedArchive(
        workspace,
        downloadResult.receivedBytes,
        t
      );
      fs8.mkdirSync(workspace.stagePath, { recursive: true });
      setProgress(
        "extract",
        "runtime.install.stage.extract",
        "runtime.install.detail.extract",
        { size: formatMegabytes(archiveSize) }
      );
      const extractResult = process.platform === "win32" ? await runProcess(
        "powershell.exe",
        [
          "-NoProfile",
          "-ExecutionPolicy",
          "Bypass",
          "-Command",
          `[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Expand-Archive -LiteralPath ${powershellSingleQuoted(workspace.zipPath)} -DestinationPath ${powershellSingleQuoted(workspace.stagePath)} -Force`
        ],
        { cwd: pluginRoot }
      ) : await runProcess(
        "/usr/bin/ditto",
        ["-x", "-k", workspace.zipPath, workspace.stagePath],
        { cwd: pluginRoot }
      );
      if (extractResult.code !== 0) {
        throw new Error(
          extractResult.output.trim() || t("runtime.install.extractFailed", { code: extractResult.code })
        );
      }
      setProgress(
        "validate-package",
        "runtime.install.stage.validatePackage",
        "runtime.install.detail.validatePackage"
      );
      const payloadPath = path8.join(workspace.stagePath, "runtime");
      const payloadManifestPath = path8.join(
        payloadPath,
        RUNTIME_MANIFEST
      );
      if (!fs8.existsSync(payloadManifestPath)) {
        throw new Error(t("runtime.install.manifestMissing"));
      }
      const payloadManifest = JSON.parse(
        fs8.readFileSync(payloadManifestPath, "utf8")
      );
      if (payloadManifest.version !== version || payloadManifest.platform !== target.id) {
        throw new Error(
          t("runtime.install.packageMismatch", {
            version: payloadManifest.version || t("common.unknown"),
            platform: payloadManifest.platform || t("common.unknown")
          })
        );
      }
      setProgress(
        "activate",
        "runtime.install.stage.replace",
        "runtime.install.detail.replace"
      );
      if (fs8.existsSync(runtimePath)) {
        fs8.renameSync(runtimePath, workspace.backupPath);
        oldRuntimeBackedUp = true;
      }
      fs8.renameSync(payloadPath, runtimePath);
      newRuntimeActivated = true;
      setProgress(
        "setup",
        "runtime.install.stage.configurePython",
        "runtime.install.detail.configurePython"
      );
      let setupResult;
      if (process.platform === "win32") {
        const setupPath = path8.join(
          runtimePath,
          "scripts",
          "setup-runtime.ps1"
        );
        setupResult = await runProcess(
          "powershell.exe",
          [
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            setupPath
          ],
          { cwd: runtimePath }
        );
      } else {
        const executablePaths = [
          path8.join(runtimePath, "scripts", "setup-runtime.sh"),
          path8.join(runtimePath, "scripts", "doctor.sh"),
          path8.join(runtimePath, "scripts", "MD\u5BFC\u51FAWord\u6A21\u677F.command"),
          path8.join(
            runtimePath,
            "Pandoc&pandoc-crossref",
            target.pandocFile
          ),
          path8.join(
            runtimePath,
            "Pandoc&pandoc-crossref",
            target.crossrefFile
          )
        ];
        for (const executablePath of executablePaths) {
          if (fs8.existsSync(executablePath)) {
            fs8.chmodSync(executablePath, 493);
          }
        }
        setupResult = await runProcess(
          "/bin/bash",
          [path8.join(runtimePath, "scripts", "setup-runtime.sh")],
          { cwd: runtimePath }
        );
      }
      if (setupResult.code !== 0) {
        throw new Error(
          setupResult.output.trim() || t("runtime.install.pythonFailed", { code: setupResult.code })
        );
      }
      setProgress(
        "doctor",
        "runtime.install.stage.doctor",
        "runtime.install.detail.doctor"
      );
      const status = this.runtimeStatus(target, version);
      if (!status.ready || status.versionMismatch) {
        throw new Error(status.message);
      }
      this.ensureTemplateLibrary();
      committed = true;
      downloadModal?.completeInstall();
      new import_obsidian3.Notice(t("runtime.install.complete", { status: status.message }), 1e4);
      return true;
    } catch (error) {
      if (committed) {
        console.warn("\u8FD0\u884C\u65F6\u5DF2\u5B89\u88C5\uFF0C\u4F46\u5B8C\u6210\u63D0\u793A\u5931\u8D25\uFF1A", error);
        return true;
      }
      if (error instanceof RuntimeDownloadError && error.code === "ABORTED") {
        downloadModal?.setCancelled();
        new import_obsidian3.Notice(t("runtimeDownload.cancelled"), 1e4);
      }
      const failureMessage = error instanceof RuntimeDownloadError ? localizedRuntimeDownloadError(this, error, version, target.asset) : errorMessage2(error);
      let recoveryMessage = "";
      try {
        if (newRuntimeActivated && fs8.existsSync(runtimePath)) {
          fs8.rmSync(runtimePath, { recursive: true, force: true });
        }
        if (oldRuntimeBackedUp) {
          if (!workspace || !fs8.existsSync(workspace.backupPath)) {
            throw new Error(t("runtime.install.backupMissing"));
          }
          if (fs8.existsSync(runtimePath)) {
            fs8.rmSync(runtimePath, { recursive: true, force: true });
          }
          fs8.renameSync(workspace.backupPath, runtimePath);
        }
        rollbackSucceeded = true;
      } catch (rollbackError) {
        recoveryMessage = t("runtime.install.restoreFailed", {
          message: errorMessage2(rollbackError)
        });
      }
      if (error instanceof RuntimeInstallBusyError) {
        new import_obsidian3.Notice(t("runtime.install.busy"), 1e4);
        return false;
      }
      if (error instanceof RuntimeDownloadError && error.code === "ABORTED") {
        return false;
      }
      const downloadFailure = ["checksum", "download", "validate-download"].includes(progressStageCode);
      const retryHint = downloadFailure ? t("runtime.install.networkHint") : t("runtime.install.retryHint");
      const backupAvailable = !rollbackSucceeded && oldRuntimeBackedUp && workspace && fs8.existsSync(workspace.backupPath);
      const backupHint = backupAvailable ? t("runtime.install.backupRetained", { path: workspace.backupPath }) : !rollbackSucceeded ? t("runtime.install.cleanupIncomplete") : "";
      if (!(error instanceof RuntimeDownloadError && error.code === "ABORTED")) {
        downloadModal?.fail(
          error,
          downloadFailure ? "runtimeDownload.failed" : "runtime.install.cannotInstall"
        );
      }
      new import_obsidian3.Notice(
        t("runtime.install.failed", {
          stage: progressStage,
          message: failureMessage,
          hint: `${retryHint}${backupHint}`,
          recovery: recoveryMessage
        }),
        2e4
      );
      return false;
    } finally {
      this.activeRuntimeDownloadController = null;
      if (this.activeRuntimeDownloadModal === downloadModal) {
        this.activeRuntimeDownloadModal = null;
      }
      if (committed || rollbackSucceeded || !oldRuntimeBackedUp) {
        const cleanupError = removeTreeBestEffort(workspace?.root || null);
        if (cleanupError) {
          console.warn(t("runtime.install.cleanupFailed", {
            message: errorMessage2(cleanupError)
          }));
        }
      }
      const lockError = releaseRuntimeInstallLock(installLock);
      if (lockError) {
        console.warn(t("runtime.install.lockCleanupFailed", {
          message: errorMessage2(lockError)
        }));
      }
    }
  }
  async runDoctor() {
    const t = this.t.bind(this);
    const root = this.getRuntimeRoot();
    const status = this.runtimeStatus();
    if (!root || !status.ready) {
      new import_obsidian3.Notice(t("runtime.doctor.notReady", { status: status.message }), 12e3);
      return false;
    }
    const runtimePaths = this.runtimePaths(root);
    if (!runtimePaths || !fs8.existsSync(runtimePaths.doctor) || !fs8.existsSync(runtimePaths.python)) {
      new import_obsidian3.Notice(t("runtime.doctor.missing"));
      return false;
    }
    const result = await runProcess(
      runtimePaths.python,
      ["-B", runtimePaths.doctor],
      {
        cwd: root,
        env: {
          ...process.env,
          PYTHONUTF8: "1",
          PYTHONDONTWRITEBYTECODE: "1"
        }
      }
    );
    const summary = result.output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(-6).join("\uFF1B");
    new import_obsidian3.Notice(
      result.code === 0 ? t("runtime.doctor.passed", { summary }) : t("runtime.doctor.failed", { summary }),
      15e3
    );
    return result.code === 0;
  }
  selectExportMode() {
    return new Promise((resolve2) => {
      new ExportModeModal(this, resolve2).open();
    });
  }
  async getFormatContext(file, source) {
    const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter || {};
    const plugins = this.app.plugins.plugins;
    const citationView = plugins["paper-caption-preview"];
    const fallbackStyle = frontmatter.csl || plugins["obsidian-pandoc-reference-list"]?.settings?.cslStylePath || "";
    const documentLanguage = (citationView?.languageFor?.(file, source) ?? detectDocumentLanguage(source, frontmatter)) === "en" ? "en-US" : "zh-CN";
    const citationReport = citationView?.citationLanguageReport ? await citationView.citationLanguageReport(file, source) : { style: fallbackStyle };
    return { documentLanguage, citationReport };
  }
  async openPreviewFormat(file, options = {}) {
    const t = this.t.bind(this);
    try {
      const source = await this.app.vault.cachedRead(file);
      const metadataTitle = this.app.metadataCache.getFileCache(file)?.frontmatter?.title;
      const title = markdownArticleTitle(source, file.basename, metadataTitle);
      const pdfName = options.initialPdfName ?? safeDefaultOutputBaseName(title, file.basename, t);
      const selection = await this.selectFormatSettings([], pdfName, {
        ...await this.getFormatContext(file, source),
        ...options,
        previewOnly: true
      });
      if (!selection) return;
      await this.renderPreviewSelection(file, selection);
    } catch (error) {
      new import_obsidian3.Notice(errorMessage2(error));
    }
  }
  async renderPreviewSelection(file, selection) {
    const root = this.getRuntimeRoot();
    const pandoc = root && this.runtimePaths(root)?.pandoc;
    if ((!pandoc || !fs8.existsSync(pandoc)) && !await this.installRuntime()) return;
    await runExportPreview(this, file, selection.config, false, selection.citationStyle, selection.preset, selection.pdfName);
  }
  async selectFormatSettings(templateFiles, outputName, options = {}) {
    const zoteroStyles = options.zoteroStyles || await discoverZoteroStyles();
    return new Promise((resolve2) => {
      new FormatSettingsModal(
        this,
        {
          presets: this.exportSettings.presets,
          templateFiles,
          outputName,
          figureReflowDefault: options.figureReflowDefault === true,
          documentLanguage: options.documentLanguage,
          citationReport: options.citationReport,
          previewOnly: options.previewOnly,
          initialConfig: options.initialConfig,
          initialPreset: options.initialPreset,
          initialCitationStyleId: options.initialCitationStyleId,
          zoteroStyles
        },
        resolve2
      ).open();
    });
  }
  selectWordFile(files) {
    return new Promise((resolve2) => {
      new WordFileSelectModal(this, files, resolve2).open();
    });
  }
  async recolorWordCitationsForCurrentFile(file) {
    const t = this.t.bind(this);
    const adapter = this.app.vault.adapter;
    if (typeof adapter.getBasePath !== "function") {
      new import_obsidian3.Notice(t("recolor.noLocalFs"));
      return;
    }
    let runtimeStatus = this.runtimeStatus();
    if (!runtimeStatus.ready) {
      const installed = await this.installRuntime();
      if (!installed) {
        return;
      }
      runtimeStatus = this.runtimeStatus();
      if (!runtimeStatus.ready) {
        new import_obsidian3.Notice(
          t("recolor.runtimeUnavailable", { status: runtimeStatus.message }),
          12e3
        );
        return;
      }
    }
    const runtimePaths = this.runtimePaths(this.getRuntimeRoot());
    if (!runtimePaths || !fs8.existsSync(runtimePaths.python) || !fs8.existsSync(runtimePaths.recolor)) {
      new import_obsidian3.Notice(t("recolor.toolMissing"));
      return;
    }
    const markdownPath = path8.join(adapter.getBasePath(), file.path);
    const directory = path8.dirname(markdownPath);
    let wordFiles = [];
    try {
      wordFiles = fs8.readdirSync(directory, { withFileTypes: true }).filter(
        (entry) => entry.isFile() && !entry.name.startsWith("~$") && entry.name.toLowerCase().endsWith(".docx")
      ).map((entry) => {
        const wordPath = path8.join(directory, entry.name);
        const modified = fs8.statSync(wordPath).mtime;
        return {
          path: wordPath,
          modified,
          label: `${entry.name} \xB7 ` + modified.toLocaleString(
            this.getLanguage() === "en" ? "en-US" : "zh-CN",
            { hour12: false }
          )
        };
      }).sort((a, b) => b.modified.getTime() - a.modified.getTime());
    } catch (error) {
      new import_obsidian3.Notice(
        t("recolor.readFolderFailed", { message: errorMessage2(error) }),
        1e4
      );
      return;
    }
    if (!wordFiles.length) {
      new import_obsidian3.Notice(t("recolor.noFiles"));
      return;
    }
    const selectedPath = await this.selectWordFile(wordFiles);
    if (!selectedPath) {
      new import_obsidian3.Notice(t("recolor.cancelled"));
      return;
    }
    if (!fs8.existsSync(selectedPath)) {
      new import_obsidian3.Notice(t("recolor.fileMissing", { path: selectedPath }), 1e4);
      return;
    }
    const requestedOutput = path8.join(
      path8.dirname(selectedPath),
      `${path8.basename(selectedPath, path8.extname(selectedPath))}-\u5F15\u6587\u84DD\u8272.docx`
    );
    const outputPath = uniqueOutputPath(requestedOutput);
    const failureLogPath = path8.join(
      path8.dirname(selectedPath),
      `${path8.basename(selectedPath, path8.extname(selectedPath))}-\u5F15\u6587\u7740\u8272\u5931\u8D25.log.txt`
    );
    if (fs8.existsSync(failureLogPath)) {
      try {
        fs8.unlinkSync(failureLogPath);
      } catch {
      }
    }
    const progressModal = new ExportProgressModal(
      this,
      path8.basename(selectedPath),
      {
        titleKey: "progressModal.recolor.title",
        successKey: "progressModal.recolor.success",
        failureKey: "progressModal.recolor.failure"
      }
    );
    progressModal.open();
    progressModal.updateProgress(
      1,
      t("recolor.launchStage"),
      t("recolor.launchDetail"),
      "info",
      {
        stageKey: "recolor.launchStage",
        detailKey: "recolor.launchDetail"
      }
    );
    const recolorArgs = [
      "-B",
      runtimePaths.recolor,
      selectedPath,
      "--output",
      outputPath
    ];
    if (this.exportSettings.autoOpen === false) {
      recolorArgs.push("--no-open");
    }
    let output = "";
    let failedToStart = false;
    const child = (0, import_node_child_process3.spawn)(runtimePaths.python, recolorArgs, {
      cwd: path8.dirname(runtimePaths.recolor),
      env: {
        ...process.env,
        PYTHONUTF8: "1",
        PYTHONDONTWRITEBYTECODE: "1",
        PYTHONUNBUFFERED: "1",
        MD_EXPORT_WORD_FAILURE_LOG: failureLogPath
      },
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"]
    });
    const lineBuffers = { stdout: "", stderr: "" };
    const collectOutput = (data, streamName) => {
      const text = data.toString("utf8");
      output += text;
      if (output.length > 12e3) {
        output = output.slice(-12e3);
      }
      lineBuffers[streamName] += text;
      const lines = lineBuffers[streamName].split(/\r?\n/);
      lineBuffers[streamName] = lines.pop() || "";
      for (const line of lines) {
        progressModal.consumeLine(line, streamName === "stderr");
      }
    };
    const flushLineBuffers = () => {
      for (const streamName of ["stdout", "stderr"]) {
        if (lineBuffers[streamName]) {
          progressModal.consumeLine(
            lineBuffers[streamName],
            streamName === "stderr"
          );
          lineBuffers[streamName] = "";
        }
      }
    };
    child.stdout.on("data", (data) => collectOutput(data, "stdout"));
    child.stderr.on("data", (data) => collectOutput(data, "stderr"));
    child.once("error", (error) => {
      failedToStart = true;
      const launchError = t("recolor.launchFailed", {
        message: errorMessage2(error)
      });
      output += `
${launchError}
`;
      try {
        appendFailureProcessOutput(
          failureLogPath,
          output,
          this.getLanguage()
        );
      } catch {
      }
      progressModal.fail(launchError, failureLogPath);
      new import_obsidian3.Notice(launchError, 1e4);
    });
    child.once("close", (code) => {
      flushLineBuffers();
      if (failedToStart) {
        return;
      }
      if (code === 0) {
        const wordMatch = output.match(/Word：([^\r\n]+)/);
        const wordName = wordMatch ? path8.basename(wordMatch[1].trim()) : path8.basename(outputPath);
        if (fs8.existsSync(failureLogPath)) {
          try {
            fs8.unlinkSync(failureLogPath);
          } catch {
          }
        }
        progressModal.complete(wordName);
        new import_obsidian3.Notice(t("recolor.completed", { file: wordName }), 1e4);
        return;
      }
      try {
        appendFailureProcessOutput(
          failureLogPath,
          output,
          this.getLanguage()
        );
      } catch {
      }
      const details = humanizeProcessOutput(output, this.getLanguage()).split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(-4).join(this.getLanguage() === "en" ? "; " : "\uFF1B");
      const failure = details ? t("recolor.failedWithDetails", { code, details }) : t("recolor.failedWithCode", { code });
      progressModal.fail(
        failure,
        failureLogPath
      );
      new import_obsidian3.Notice(failure, 12e3);
    });
    new import_obsidian3.Notice(t("recolor.running", { file: path8.basename(outputPath) }), 8e3);
  }
  // 随稿文献库：把当前笔记引用到的条目从源文献库抽成 <笔记名>.bib，放在
  // 笔记旁边。库同步到哪台机器，预览就能在那台机器渲染引用——不要求
  // 使用者装有作者的 Zotero。
  async generateCompanionBibliography(file) {
    const t = this.t.bind(this);
    const adapter = this.app.vault.adapter;
    if (typeof adapter.getBasePath !== "function") {
      new import_obsidian3.Notice(t("export.noLocalFs"));
      return;
    }
    const vaultRoot = adapter.getBasePath();
    const markdownPath = path8.join(vaultRoot, file.path);
    let source = "";
    try {
      source = await this.app.vault.cachedRead(file);
    } catch (error) {
      new import_obsidian3.Notice(t("export.readMarkdownFailed", { message: errorMessage2(error) }));
      return;
    }
    const keys = extractCitedKeys(source);
    if (!keys.length) {
      new import_obsidian3.Notice(t("preview.companionBib.none"));
      return;
    }
    const cache = this.app.metadataCache.getFileCache(file);
    const frontmatter = cache && cache.frontmatter || {};
    const { bibliography } = resolveBibliographyConfig(frontmatter, vaultRoot);
    let sourceBib = bibliography;
    if (!sourceBib) {
      try {
        const companion = path8.normalize(path8.join(vaultRoot, file.path, "..", file.basename + ".bib"));
        if (fs8.existsSync(companion)) sourceBib = companion;
      } catch {
      }
    }
    if (!sourceBib) {
      new import_obsidian3.Notice(t("preview.companionBib.noSource"), 12e3);
      return;
    }
    let bibText = "";
    try {
      bibText = fs8.readFileSync(sourceBib, "utf8");
    } catch (error) {
      new import_obsidian3.Notice(t("preview.companionBib.readFailed", { message: errorMessage2(error) }), 12e3);
      return;
    }
    const { text, found, missing } = extractBibEntries(bibText, keys);
    if (!found.length) {
      new import_obsidian3.Notice(t("preview.companionBib.noMatch", { source: sourceBib }), 12e3);
      return;
    }
    const outPath = path8.join(path8.dirname(markdownPath), file.basename + ".bib");
    fs8.writeFileSync(outPath, text + "\n", "utf8");
    const missingPart = missing.length ? t("preview.companionBib.missingPart", { missing: missing.slice(0, 5).join(", "), count: missing.length }) : "";
    const hint = !frontmatter.bibliography ? t("preview.companionBib.frontmatterHint", { relative: file.basename + ".bib" }) : "";
    new import_obsidian3.Notice(
      t("preview.companionBib.done", { file: file.basename + ".bib", found: found.length }) + missingPart + hint,
      2e4
    );
  }
  async exportCurrentFile(file, options = {}) {
    const t = this.t.bind(this);
    const exportMode = await this.selectExportMode();
    if (!exportMode) {
      new import_obsidian3.Notice(t("export.cancelled"));
      return;
    }
    if (exportMode === "preview") {
      await this.openPreviewFormat(file, { figureReflowDefault: options.figureReflowDefault === true });
      return;
    }
    const adapter = this.app.vault.adapter;
    if (typeof adapter.getBasePath !== "function") {
      new import_obsidian3.Notice(t("export.noLocalFs"));
      return;
    }
    const vaultPath = adapter.getBasePath();
    const markdownPath = path8.join(vaultPath, file.path);
    let markdownSource = "";
    try {
      markdownSource = await this.app.vault.cachedRead(file);
    } catch (error) {
      new import_obsidian3.Notice(
        t("export.readMarkdownFailed", { message: errorMessage2(error) })
      );
      return;
    }
    const defaultOutputName = safeDefaultOutputBaseName(
      markdownArticleTitle(markdownSource, file.basename),
      file.basename,
      t
    );
    let runtimeStatus = this.runtimeStatus();
    if (!runtimeStatus.ready) {
      const installed = await this.installRuntime();
      if (!installed) {
        return;
      }
      runtimeStatus = this.runtimeStatus();
      if (!runtimeStatus.ready) {
        new import_obsidian3.Notice(
          t("export.runtimeUnavailable", { status: runtimeStatus.message }),
          12e3
        );
        return;
      }
    }
    const pandocRoot = this.getRuntimeRoot();
    const runtimePaths = this.runtimePaths(pandocRoot);
    const templateDir = this.ensureTemplateLibrary();
    if (!templateDir) {
      new import_obsidian3.Notice(t("export.templateDirectoryFailed"));
      return;
    }
    if (!runtimePaths || !fs8.existsSync(runtimePaths.python) || !fs8.existsSync(runtimePaths.exporter)) {
      new import_obsidian3.Notice(t("export.pythonMissing"));
      return;
    }
    let templateFiles = [];
    try {
      templateFiles = fs8.readdirSync(templateDir).filter(
        (name) => !name.startsWith("~$") && name.toLowerCase().endsWith(".docx")
      ).sort((a, b) => a.localeCompare(b, "zh-CN"));
    } catch (error) {
      new import_obsidian3.Notice(
        t("export.readTemplatesFailed", { message: errorMessage2(error) })
      );
      return;
    }
    if (!templateFiles.length) {
      new import_obsidian3.Notice(t("export.noTemplates", { path: templateDir }));
      return;
    }
    const formatSelection = await this.selectFormatSettings(templateFiles, defaultOutputName, {
      ...await this.getFormatContext(file, markdownSource),
      figureReflowDefault: options.figureReflowDefault === true
    });
    if (!formatSelection) {
      new import_obsidian3.Notice(t("export.cancelled"));
      return;
    }
    if (formatSelection.preview) {
      try {
        await this.renderPreviewSelection(file, formatSelection);
      } catch (error) {
        new import_obsidian3.Notice(errorMessage2(error));
      }
      return;
    }
    const templatePath = path8.join(
      templateDir,
      formatSelection.templateFile
    );
    if (!fs8.existsSync(templatePath)) {
      new import_obsidian3.Notice(t("export.templateMissing", { path: templatePath }));
      return;
    }
    if (formatSelection.savePreset) {
      this.exportSettings.presets[formatSelection.presetName] = {
        name: formatSelection.presetName,
        config: formatSelection.config,
        templateFile: formatSelection.templateFile
      };
      await this.saveData(this.exportSettings);
      new import_obsidian3.Notice(
        t("export.presetSaved", { name: formatSelection.presetName })
      );
    }
    const requestedOutputPath = path8.join(
      path8.dirname(markdownPath),
      `${formatSelection.outputName}.docx`
    );
    const outputPath = uniqueOutputPath(requestedOutputPath);
    if (outputPath !== requestedOutputPath) {
      new import_obsidian3.Notice(
        t("export.outputRenamed", { file: path8.basename(outputPath) }),
        1e4
      );
    }
    let output = "";
    let failedToStart = false;
    const failureLogPath = path8.join(
      path8.dirname(markdownPath),
      `${file.basename}-\u5BFC\u51FA\u5931\u8D25.log.txt`
    );
    if (fs8.existsSync(failureLogPath)) {
      try {
        fs8.unlinkSync(failureLogPath);
      } catch {
      }
    }
    const progressModal = new ExportProgressModal(this, file.name);
    progressModal.open();
    const modeLabel = t(`export.mode.${exportMode}`);
    progressModal.updateProgress(
      1,
      t("export.launchStage"),
      t("export.launchDetail", {
        mode: modeLabel,
        format: formatSelection.displayName
      }),
      "info",
      {
        stageKey: "export.launchStage",
        detailKey: "export.launchDetail",
        params: {
          mode: exportMode,
          format: formatSelection.displayName
        }
      }
    );
    const exporterArgs = [
      "-B",
      "-c",
      // Run the exporter bundled with the plugin using the installed runtime's dependencies.
      "import os, sys\nsys.argv = sys.argv[1:]\n__file__ = sys.argv[0]\nsys.path[0] = os.path.dirname(__file__)\nexec(compile(sys.stdin.buffer.read(), __file__, 'exec'))",
      runtimePaths.exporter,
      markdownPath,
      "--yes",
      "--mode",
      exportMode
    ];
    if (this.exportSettings.autoOpen === false) {
      exporterArgs.push("--no-open");
    }
    const child = (0, import_node_child_process3.spawn)(
      runtimePaths.python,
      exporterArgs,
      {
        cwd: path8.dirname(runtimePaths.exporter),
        env: {
          ...process.env,
          PYTHONUTF8: "1",
          PYTHONDONTWRITEBYTECODE: "1",
          PYTHONUNBUFFERED: "1",
          MD_EXPORT_WORD_FAILURE_LOG: failureLogPath,
          MD_EXPORT_WORD_OUTPUT: outputPath,
          MD_EXPORT_WORD_MODE: exportMode,
          MD_EXPORT_WORD_TEMPLATE: templatePath,
          MD_EXPORT_WORD_FORMAT_JSON: JSON.stringify(formatSelection.config),
          MD_EXPORT_WORD_CSL: formatSelection.citationStyle?.path || "",
          MD_EXPORT_WORD_CSL_RENDER: formatSelection.citationStyle?.renderPath || "",
          MD_EXPORT_WORD_CITATION_DISPLAY: formatSelection.citationDisplay,
          MD_EXPORT_WORD_PANDOC: runtimePaths.pandoc,
          MD_EXPORT_WORD_CROSSREF: runtimePaths.crossref
        },
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"]
      }
    );
    const lineBuffers = { stdout: "", stderr: "" };
    const collectOutput = (data, streamName) => {
      const text = data.toString("utf8");
      output += text;
      if (output.length > 12e3) {
        output = output.slice(-12e3);
      }
      lineBuffers[streamName] += text;
      const lines = lineBuffers[streamName].split(/\r?\n/);
      lineBuffers[streamName] = lines.pop() || "";
      for (const line of lines) {
        progressModal.consumeLine(line, streamName === "stderr");
      }
    };
    const flushLineBuffers = () => {
      for (const streamName of ["stdout", "stderr"]) {
        if (lineBuffers[streamName]) {
          progressModal.consumeLine(
            lineBuffers[streamName],
            streamName === "stderr"
          );
          lineBuffers[streamName] = "";
        }
      }
    };
    child.stdout.on("data", (data) => collectOutput(data, "stdout"));
    child.stderr.on("data", (data) => collectOutput(data, "stderr"));
    child.stdin.on("error", () => {
    });
    child.once("error", (error) => {
      failedToStart = true;
      const launchError = t("export.launchFailed", {
        message: errorMessage2(error)
      });
      output += `
${launchError}
`;
      try {
        appendFailureProcessOutput(
          failureLogPath,
          output,
          this.getLanguage()
        );
      } catch {
      }
      progressModal.fail(launchError, failureLogPath);
      new import_obsidian3.Notice(launchError);
    });
    child.once("close", (code) => {
      flushLineBuffers();
      if (failedToStart) {
        return;
      }
      if (code === 0) {
        const wordMatch = output.match(/Word：([^\r\n]+)/);
        const wordName = wordMatch ? path8.basename(wordMatch[1].trim()) : path8.basename(outputPath);
        if (fs8.existsSync(failureLogPath)) {
          try {
            fs8.unlinkSync(failureLogPath);
          } catch {
          }
        }
        progressModal.complete(wordName);
        new import_obsidian3.Notice(t("export.completed", { file: wordName }), 8e3);
        return;
      }
      try {
        appendFailureProcessOutput(
          failureLogPath,
          output,
          this.getLanguage()
        );
      } catch {
      }
      const details = humanizeProcessOutput(output, this.getLanguage()).split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(-4).join(this.getLanguage() === "en" ? "; " : "\uFF1B");
      const failure = details ? t("export.failedWithDetails", { code, details }) : t("export.failedWithCode", { code });
      progressModal.fail(
        failure,
        failureLogPath
      );
      new import_obsidian3.Notice(failure, 12e3);
    });
    child.stdin.end(md_export_word_template_default, "utf8");
    new import_obsidian3.Notice(
      t("export.running", {
        mode: modeLabel,
        format: formatSelection.displayName,
        file: path8.basename(outputPath)
      })
    );
  }
};
