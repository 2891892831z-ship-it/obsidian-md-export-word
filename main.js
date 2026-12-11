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
  "preview.banner": "<b>Export preview</b> \xB7 Page numbers are approximate. <b>Ctrl+click</b> a citation or cross-reference to jump to its target. Click an image to adjust its width. Press Ctrl+Z (Cmd+Z on Mac) to undo. Click a table to drag its column boundaries.",
  "preview.tableBoundary": "Column boundary",
  "preview.imageWidth": "Image width (% of text area)",
  "preview.imageWidthDefault": "Restore default width (100%)",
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
  "format.section.body": "Body text and fonts",
  "format.eastAsiaFont.name": "East Asian font",
  "format.eastAsiaFont.default": "Default: {font}",
  "format.westernFont.name": "Latin and numeric font",
  "format.westernFont.default": "Default: {font}",
  "format.bodySize.name": "Body font size",
  "format.bodyLineSpacing.name": "Body line spacing",
  "format.bodyIndent.name": "Body first-line indent",
  "format.documentLanguage.name": "Manuscript language",
  "format.englishCaptions.name": "Include English figure/table captions",
  "format.englishCaptions.desc": "On by default: export existing English captions. Turn off to omit Figure Caption EN and Table Caption EN blocks from this Word output only. Markdown is unchanged; no translation is generated. Can be saved in a format preset.",
  "format.documentLanguage.desc": "Defaults to the note's lang. English uses a two-halfwidth-character indent (1 em) and Times New Roman; Chinese uses two fullwidth characters (2 em). Body text is justified; settings remain editable.",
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
  "format.margin.name": "A4 margins",
  "format.saveName.name": "Preset name (optional)",
  "format.saveName.desc": "Enter a name to save these settings as a thesis, journal, or other preset.",
  "format.saveName.placeholder": "For example: Thesis",
  "format.saveName.required": "Enter a preset name, such as a thesis or journal name.",
  "format.action.useDefault": "Use default template",
  "format.action.preview": "Preview current format (no export)",
  "format.action.saveAndExport": "Save preset and export",
  "format.action.export": "Export with current settings",
  "format.summary": "East Asian font {eastAsiaFont}; Latin/numeric font {westernFont}; body {bodySize} pt, {bodyLineSpacing} line spacing, {bodyIndent}-character first-line indent; tables {tableSize} pt, {tableLineSpacing} line spacing; captions {captionSize} pt; notes {noteSize} pt; A4 margins {margin} cm; figure gap fill {figureReflow}",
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
  "format.option.margin.2": "2.00 cm on all sides",
  "format.option.margin.2_2": "2.20 cm on all sides",
  "format.option.margin.2_54": "2.54 cm on all sides",
  "format.option.margin.3": "3.00 cm on all sides",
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
  "preview.banner": "<b>\u6F14\u7EC3\u9884\u89C8</b> \xB7 \u9875\u7801\u4E3A\u4F30\u7B97\u503C\u3002<b>\u6309\u4F4F Ctrl \u70B9\u51FB</b>\u5F15\u6587\u6216\u56FE\u8868\u7F16\u53F7\u53EF\u8DF3\u8F6C\u3002 \u70B9\u51FB\u56FE\u7247\u53EF\u8C03\u6574\u5BBD\u5EA6\uFF0CCtrl+Z \u64A4\u56DE\u3002 \u70B9\u51FB\u8868\u683C\u53EF\u62D6\u52A8\u5217\u8FB9\u754C\u3002",
  "preview.tableBoundary": "\u5217\u8FB9\u754C",
  "preview.imageWidth": "\u56FE\u7247\u5BBD\u5EA6\uFF08\u5360\u7248\u5FC3\uFF09",
  "preview.imageWidthDefault": "\u6062\u590D\u9ED8\u8BA4\u5BBD\u5EA6\uFF08100%\uFF09",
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
  "format.section.body": "\u6B63\u6587\u4E0E\u5B57\u4F53",
  "format.eastAsiaFont.name": "\u4E2D\u6587\u5B57\u4F53",
  "format.eastAsiaFont.default": "\u9ED8\u8BA4\uFF1A{font}",
  "format.westernFont.name": "\u82F1\u6587\u548C\u6570\u5B57\u5B57\u4F53",
  "format.westernFont.default": "\u9ED8\u8BA4\uFF1A{font}",
  "format.bodySize.name": "\u6B63\u6587\u5B57\u53F7",
  "format.bodyLineSpacing.name": "\u6B63\u6587\u884C\u8DDD",
  "format.bodyIndent.name": "\u6B63\u6587\u9996\u884C\u7F29\u8FDB",
  "format.documentLanguage.name": "\u7A3F\u4EF6\u8BED\u8A00",
  "format.englishCaptions.name": "\u5305\u542B\u82F1\u6587\u56FE\u9898\uFF0F\u8868\u9898",
  "format.englishCaptions.desc": "\u9ED8\u8BA4\u5F00\u542F\uFF0C\u5BFC\u51FA\u7A3F\u4EF6\u4E2D\u5DF2\u6709\u7684\u5BF9\u5E94\u82F1\u6587\u9898\u540D\u3002\u5173\u95ED\u540E\u4EC5\u4ECE\u672C\u6B21 Word \u8F93\u51FA\u4E2D\u7701\u7565 Figure Caption EN \u548C Table Caption EN \u9898\u6CE8\u5757\uFF0C\u4E0D\u4FEE\u6539 Markdown\uFF0C\u4E5F\u4E0D\u81EA\u52A8\u751F\u6210\u7FFB\u8BD1\u3002\u53EF\u4FDD\u5B58\u5230\u683C\u5F0F\u65B9\u6848\u3002",
  "format.documentLanguage.desc": "\u9ED8\u8BA4\u6CBF\u7528\u7B14\u8BB0 lang\uFF1B\u82F1\u6587\u7A3F\u9996\u884C\u7F29\u8FDB\u4E24\u4E2A\u534A\u89D2\u5B57\u7B26\u5BBD\uFF081 em\uFF09\u3001\u5168\u5B57\u4F53\u65B0\u7F57\u9A6C\uFF0C\u4E2D\u6587\u7A3F\u9996\u884C\u7F29\u8FDB\u4E24\u4E2A\u5168\u89D2\u5B57\u5BBD\uFF082 em\uFF09\u3002\u6B63\u6587\u5747\u4E24\u7AEF\u5BF9\u9F50\uFF0C\u53EF\u7EE7\u7EED\u8C03\u6574\u3002",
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
  "format.margin.name": "A4 \u9875\u8FB9\u8DDD",
  "format.saveName.name": "\u65B9\u6848\u540D\u79F0\uFF08\u53EF\u9009\uFF09",
  "format.saveName.desc": "\u586B\u5199\u540E\u53EF\u4FDD\u5B58\u4E3A\u201C\u6BD5\u4E1A\u8BBA\u6587\u201D\u201C\u67D0\u671F\u520A\u201D\u7B49\u65B9\u6848\u3002",
  "format.saveName.placeholder": "\u4F8B\u5982\uFF1A\u6BD5\u4E1A\u8BBA\u6587",
  "format.saveName.required": "\u8BF7\u5148\u586B\u5199\u683C\u5F0F\u65B9\u6848\u540D\u79F0\uFF0C\u4F8B\u5982\u201C\u6BD5\u4E1A\u8BBA\u6587\u201D\u6216\u671F\u520A\u540D\u79F0\u3002",
  "format.action.useDefault": "\u4F7F\u7528\u9ED8\u8BA4\u6A21\u677F",
  "format.action.preview": "\u9884\u89C8\u5F53\u524D\u683C\u5F0F\uFF08\u4E0D\u5BFC\u51FA\uFF09",
  "format.action.saveAndExport": "\u4FDD\u5B58\u65B9\u6848\u5E76\u5BFC\u51FA",
  "format.action.export": "\u6309\u5F53\u524D\u8BBE\u7F6E\u5BFC\u51FA",
  "format.summary": "\u4E2D\u6587 {eastAsiaFont}\uFF1B\u82F1\u6587/\u6570\u5B57 {westernFont}\uFF1B\u6B63\u6587 {bodySize} pt\u3001{bodyLineSpacing} \u500D\u884C\u8DDD\u3001\u9996\u884C {bodyIndent} \u5B57\uFF1B\u8868\u683C {tableSize} pt\u3001{tableLineSpacing} \u500D\u884C\u8DDD\uFF1B\u56FE\u8868\u9898 {captionSize} pt\uFF1B\u56FE\u8868\u6CE8 {noteSize} pt\uFF1BA4 \u56DB\u8FB9 {margin} cm\uFF1B\u56FE\u7247\u5206\u9875\u56DE\u586B {figureReflow}",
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
  "format.option.margin.2": "\u56DB\u8FB9 2.00 cm",
  "format.option.margin.2_2": "\u56DB\u8FB9 2.20 cm",
  "format.option.margin.2_54": "\u56DB\u8FB9 2.54 cm",
  "format.option.margin.3": "\u56DB\u8FB9 3.00 cm",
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
  "@page{size:A4;margin:0}",
  "html,body{width:210mm;overflow:hidden;padding:0;margin:0;background:#fff;print-color-adjust:exact}",
  // Clip sheet overflow to keep Chromium from shrinking the entire document.
  // The 1px height allowance prevents a rounding error from adding blank sheets.
  ".mew-pdf-sheet{width:210mm;height:calc(297mm - 1px);position:relative;overflow:hidden;break-after:page;break-inside:avoid}",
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
    const sheet = snapshot.createElement("section");
    sheet.className = "mew-pdf-sheet";
    const copy = snapshot.importNode(page, true);
    copy.style.width = width + "px";
    copy.style.height = height + "px";
    const scale = Math.min(1, (210 * 96 / 25.4 - 1) / width, (297 * 96 / 25.4 - 2) / height);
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
            if colors["foreground"]:
                set_properties(props, {"color": {"val": colors["foreground"]}})
            if colors["background"]:
                set_properties(props, {"shd": {"val": "clear", "fill": colors["background"]}})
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


def apply_document(document, styles, layout):
    body = document.find(w("body"))
    section = body.find(w("sectPr"))
    margins = {side: round(value * 15) for side, value in layout["margins"].items()}
    content_width = PAGE_WIDTH - margins["left"] - margins["right"]
    remove(section, "headerReference", "titlePg", "pgNumType")
    for footer in section.findall(w("footerReference")):
        if footer.get(w("type")) != "default":
            section.remove(footer)
    set_properties(section, {
        "pgSz": {"w": PAGE_WIDTH, "h": PAGE_HEIGHT},
        "pgMar": {**margins, "header": 0, "footer": round(margins["bottom"] / 2.5), "gutter": 0},
    })
    prefix = layout["prefix"]
    page_breaks = 0
    pending_break = False
    pending_table = None
    table_count = 0
    for block in list(body):
        if block.tag == w("p"):
            text = "".join(block.xpath(".//w:t/text()", namespaces=NS))
            if text == prefix + "PAGE":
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
        elif block.tag == w("tbl"):
            if pending_table is None:
                raise ValueError("Could not locate a table in the paginated preview")
            set_table_widths(block, layout["tables"][pending_table], content_width, styles, layout)
            pending_table = None
            table_count += 1
            if pending_break:
                paragraph = etree.Element(w("p"))
                ppr = ensure(paragraph, "pPr")
                set_properties(ppr, {"pageBreakBefore": {"val": 1}, "spacing": {"before": 0, "after": 0, "line": 1, "lineRule": "exact"}})
                block.addprevious(paragraph)
                pending_break = False
                page_breaks += 1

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
        details.set("title", image["title"])
        image_count += 1

    equations = 0
    for text in document.xpath(".//w:t", namespaces=NS):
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

    if (page_breaks != layout["pageCount"] - 1 or table_count != len(layout["tables"])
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
  const westernFont = config.western_font || "Times New Roman";
  const english = /^en(?:[-_]|$)/i.test(source.documentElement.lang || config.document_language || "");
  const margins = Object.fromEntries(["top", "right", "bottom", "left"].map((side) => [
    side,
    parseFloat(pageStyle.getPropertyValue("padding-" + side))
  ]));
  const layout = {
    prefix,
    margins,
    pageCount: pages.length,
    title: source.querySelector(".mew-page h1.title")?.textContent?.trim() || "",
    westernFont,
    eastAsiaFont: english ? westernFont : config.east_asia_font || "\u5B8B\u4F53",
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
    const formats = "p, h1, h2, h3, h4, h5, h6, figure, figcaption, caption, th, td, .csl-entry, .mew-eq-row";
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
      } else if (original.classList.contains("csl-entry")) {
        paragraphStyle("Preview References", style);
        const paragraph = snapshot.createElement("p");
        paragraph.append(...Array.from(node.childNodes));
        node.append(paragraph);
        node.setAttribute("custom-style", "Preview References");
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
        paragraphStyle("Preview Figure Caption", style);
      } else if (tag === "CAPTION") {
        paragraphStyle("Table Caption", style);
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
        const role = original.classList.contains("mew-p-cont") ? "Preview Continuation" : original.classList.contains("mew-table-note") ? "Preview Note" : original.closest("[data-custom-style], [custom-style]") ? "Preview Caption" : original.querySelector("img") ? "Preview Image" : original.parentElement === page ? "Preview Body" : "";
        if (role) {
          paragraphStyle(role, style);
          styleBlock(node, role);
        }
      }
    }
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
      const title = original.title;
      image.title = prefix + "IMAGE" + layout.images.length;
      layout.images.push({ width, height, title, file, localName, loaded: original.naturalWidth > 0 });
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

// src/preview-table-editor.ts
var PreviewTableEditor = class {
  table = null;
  overlay = null;
  restoreColumns = null;
  startDrag = null;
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
    const position = (values) => {
      const box = table.getBoundingClientRect();
      const scroll = doc.scrollingElement;
      overlay.style.left = box.left + (scroll?.scrollLeft || 0) + "px";
      overlay.style.top = box.top + (scroll?.scrollTop || 0) + (table.caption?.offsetHeight || 0) + "px";
      overlay.style.width = box.width + "px";
      overlay.style.height = box.height - (table.caption?.offsetHeight || 0) + "px";
      let offset = 0;
      handles.forEach((handle, index) => {
        offset += values[index];
        handle.style.left = offset + "%";
      });
    };
    const adjusted = (values, index, distance) => {
      const width = table.getBoundingClientRect().width;
      const delta = distance / width * 100;
      const min = Math.min(2600 / width, values[index], values[index + 1]);
      const shift = Math.max(min - values[index], Math.min(delta, values[index + 1] - min));
      const result = values.slice();
      result[index] += shift;
      result[index + 1] -= shift;
      return result;
    };
    handles.forEach((handle, index) => {
      let drag = null;
      const start = (event) => {
        if (event.button !== 0 || drag) return;
        const initial = measureTableColumns(table);
        if (initial.length !== widths.length) return;
        handle.setPointerCapture(event.pointerId);
        event.preventDefault();
        event.stopPropagation();
        handle.focus({ preventScroll: true });
        handle.classList.add("mew-table-dragging");
        drag = { start: event.clientX, initial, result: initial };
        const originalStyle = table.getAttribute("style");
        const columns = Array.from(table.querySelectorAll(":scope > colgroup > col"));
        const styles = columns.map((column) => column.getAttribute("style"));
        this.restoreColumns = () => {
          if (originalStyle === null) table.removeAttribute("style");
          else table.setAttribute("style", originalStyle);
          columns.forEach((column, i) => {
            if (styles[i] === null) column.removeAttribute("style");
            else column.setAttribute("style", styles[i]);
          });
        };
      };
      starters.set(handle, start);
      handle.addEventListener("pointerdown", start);
      handle.addEventListener("pointermove", (event) => {
        if (!drag) return;
        drag.result = adjusted(drag.initial, index, event.clientX - drag.start);
        setTableColumns(table, drag.result);
        position(drag.result);
      });
      const stop = (save) => {
        if (!drag) return;
        const { initial, result } = drag;
        drag = null;
        handle.classList.remove("mew-table-dragging");
        this.restoreColumns?.();
        this.restoreColumns = null;
        if (save && Math.abs(result[index] - initial[index]) > 0.05) commit(table, result);
        else position(initial);
      };
      handle.addEventListener("pointerup", () => stop(true));
      handle.addEventListener("lostpointercapture", () => stop(false));
      handle.addEventListener("pointercancel", () => stop(false));
      handle.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const initial = measureTableColumns(table);
        if (initial.length === widths.length) commit(table, adjusted(initial, index, event.key === "ArrowLeft" ? -8 : 8));
      });
    });
    position(widths);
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
    image.style.width = width + "%";
    image.style.maxWidth = width + "%";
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
      return '<figure id="fig:' + id + '">' + middle + "<figcaption" + figAttr + ">" + titles.fig + number + "\u3000";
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
    const prefix = /表\s*\d+/.test(original) ? "" : titles.tbl + " " + orderNo + "\u3000";
    const en2 = enTableCaptions[captionIndex - 1];
    const enFixed = en2 ? en2.replace(/Table \d+/g, "Table " + orderNo) : "";
    const enHtml = enFixed ? "\u3000<br>" + enFixed : "";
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
function buildPreviewCss(config = {}) {
  const f = {
    east_asia_font: "\u5B8B\u4F53",
    western_font: "Times New Roman",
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
    margin_cm: 2.54,
    ...config
  };
  const indent = Number(f.body_first_line_chars);
  const pagePad = Math.round(Number(f.margin_cm || 2.54) * 37.795);
  const indentChars = Number.isFinite(indent) && indent >= 0 ? indent : 2;
  const textIndent = (f.doc_language === "en" ? indentChars / 2 : indentChars) + "em";
  const westernFont = "'" + String(f.western_font).replace(/'/g, "") + "'";
  const lineFactor = 1.3;
  const L = (value, dflt) => {
    const multiple = Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : dflt;
    return Math.round(multiple * lineFactor * 100) / 100;
  };
  return [
    "body{margin:0;padding:34px 0 40px;background:#e3e3e3;color:#1a1a1a;",
    "font-family:'" + String(f.western_font).replace(/'/g, "") + "','" + String(f.east_asia_font).replace(/'/g, "") + "',serif;",
    "font-size:" + ptToPx(f.body_size_pt) + ";line-height:" + L(f.body_line_spacing, 1.5) + ";}",
    // 横幅不悬浮：随内容滚动。此前 position:fixed 让横幅永远钉在面板
    // 顶部，文档滚到中部时横幅仍在"顶部"，用户会误以为标题/摘要丢失。
    ".mew-preview-banner{position:static;background:#fff8e1;border-bottom:1px solid #dcc36a;color:#6b5b1e;",
    "font-family:system-ui,sans-serif;font-size:12px;line-height:1.4;padding:5px 14px;text-indent:0;text-align:left;}",
    ".mew-page{width:794px;min-height:1123px;padding:" + pagePad + "px;background:#ffffff;margin:12px auto;box-shadow:0 1px 5px rgba(0,0,0,.28);box-sizing:border-box;position:relative;}",
    ".mew-page-content{min-height:" + (1123 - pagePad * 2) + "px;}",
    ".mew-page-no{position:absolute;bottom:" + Math.round(pagePad / 2.5) + "px;left:0;right:0;text-align:center;color:#4a4a4a;",
    "font-size:" + ptToPx(9) + ";font-family:'" + String(f.western_font).replace(/'/g, "") + "','" + String(f.east_asia_font).replace(/'/g, "") + "',serif;text-indent:0;}",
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
    ".mew-page img[data-mew-image-key]{cursor:pointer;}",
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
    ".mew-page caption{font-size:" + ptToPx(f.caption_size_pt) + ";line-height:" + L(f.caption_line_spacing, 1) + ";margin-bottom:0;}",
    ".mew-page math{font-size:inherit;font-family:'Cambria Math','STIX Two Math','Times New Roman'," + String(f.east_asia_font).replace(/'/g, "") + ",serif;}",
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
    "div#refs p,div#refs .csl-entry,.mew-reference-section p,.mew-reference-section .csl-entry{padding-left:2em;text-indent:-2em;margin:0 0 .3em;text-align:justify;}",
    // 打印 / 导出 PDF：隐藏界面元素、每张 A4 纸独占一页。打印页高必须用
    // 297mm 与 @page 精确相等——用 1123px 会让每页多出约 0.5px，逐页累积
    // 后 PDF 分割线漂移、出现窄条空白页。末页取消 break-after，避免多出
    // 一张空白尾页。
    "@media print{body{background:#ffffff;padding:0;}.mew-preview-banner{display:none !important;}",
    ".mew-page{width:210mm;min-height:0;height:297mm;margin:0;box-shadow:none;page-break-after:always;break-after:page;overflow:hidden;}",
    ".mew-page:last-of-type{page-break-after:auto;break-after:auto;}}",
    "@page{size:A4;margin:0;}"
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
  const plain = (s) => String(s || "").replace(/<[^>]*>/g, "").replace(/\s+/g, "");
  const first = /^\s*<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(String(bodyHtml || ""));
  if (first && (title ? plain(first[1]) === plain(title) : !isArticleSectionHeading(first[1].replace(/<[^>]*>/g, "").trim()))) {
    const doc = new DOMParser().parseFromString("<html><body>" + first[0] + "</body></html>", "text/html");
    const heading = doc.body.firstElementChild;
    heading.classList.add("title");
    return heading.outerHTML + bodyHtml.slice(first[0].length);
  }
  if (!title) return bodyHtml;
  const escaped = title.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return '<h1 class="title">' + escaped + "</h1>\n" + String(bodyHtml || "");
}
function isArticleSectionHeading(title) {
  return /^(?:第\s*[零〇一二三四五六七八九十百千\d]+\s*[章节篇部]|chapter\s*\d+|chapter\s+[ivxlcdm]+\b)/i.test(title) || /^(?:摘要|abstract|引言|introduction|绪论|目录|contents)$/i.test(title);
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
    const doc = frame.contentDocument;
    doc.open();
    doc.write("<!DOCTYPE html><html><head></head><body></body></html>");
    doc.close();
    doc.addEventListener("contextmenu", (event) => {
      if (!this.showImageWidthMenu(event)) this.showContextMenu(event);
    });
    doc.addEventListener("pointerdown", (event) => {
      this.imageWidthMenu?.hide();
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.target?.closest?.("a, .mew-table-guides")) return;
      const table = event.target?.closest?.("table[data-mew-table-key]") || null;
      this.selectPreviewTable(table);
      if (table) this.tableEditor.startAtBoundary(event);
    });
    this.registerDomEvent(this.contentEl, "keydown", (event) => this.handleImageUndo(event));
    doc.addEventListener("keydown", (event) => {
      this.handleImageUndo(event);
      if (event.key === "Escape") {
        this.imageWidthMenu?.hide();
        this.tableEditor.clear();
      }
      if (event.key === "Enter" || event.key === " ") this.showImageWidthMenu(event);
    });
    doc.addEventListener("click", (event) => this.handlePreviewClick(event, doc));
    doc.addEventListener("scroll", () => this.syncFromPreview(doc.scrollingElement || doc.documentElement), { passive: true });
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
  showImageWidthMenu(event) {
    const image = event.target?.closest?.("img[data-mew-image-key]");
    const frame = this.frame;
    if (!image || !frame || image.ownerDocument !== frame.contentDocument || !this.sourceFile) return false;
    event.preventDefault();
    const t = this.plugin.t.bind(this.plugin);
    const source = this.sourceFile.path;
    const key = image.dataset.mewImageKey;
    const current = this.imageWidthsBySource.get(source)?.get(key);
    const selectWidth = (width) => {
      if (!image.isConnected || this.frame !== frame || this.sourceFile?.path !== source || current === width) return;
      const history = this.imageWidthHistory.get(source) || [];
      history.push({ key, width: current });
      this.imageWidthHistory.set(source, history);
      this.setImageWidth(source, key, width);
      this.applyHtml({ key, top: image.getBoundingClientRect().top, focus: true });
    };
    this.imageWidthMenu?.hide();
    const menu = new import_obsidian2.Menu();
    this.imageWidthMenu = menu;
    menu.onHide(() => {
      if (this.imageWidthMenu === menu) this.imageWidthMenu = null;
    });
    menu.addItem((item) => item.setTitle(t("preview.imageWidth")).setDisabled(true));
    for (const width of [50, 65, 70, 80, 90]) {
      menu.addItem((item) => item.setTitle(width + "%").setChecked(current === width).onClick(() => selectWidth(width)));
    }
    menu.addItem((item) => item.setTitle(t("preview.imageWidthDefault")).setChecked(current === void 0).onClick(() => selectWidth(void 0)));
    const bounds = frame.getBoundingClientRect();
    const imageBounds = image.getBoundingClientRect();
    const pointer = event.type === "click" || event.type === "contextmenu";
    const x = pointer ? event.clientX : imageBounds.left + imageBounds.width / 2;
    const y = pointer ? event.clientY : imageBounds.top + imageBounds.height / 2;
    const zoomX = bounds.width / frame.offsetWidth || 1;
    const zoomY = bounds.height / frame.offsetHeight || 1;
    menu.showAtPosition({ x: bounds.left + x * zoomX, y: bounds.top + y * zoomY }, frame.ownerDocument);
    return true;
  }
  showContextMenu(event) {
    const t = this.plugin.t.bind(this.plugin);
    event.preventDefault();
    const menu = new import_obsidian2.Menu();
    menu.addItem(
      (item) => item.setTitle(t("preview.refresh")).setIcon("refresh-cw").onClick(() => this.refresh())
    );
    menu.addItem(
      (item) => item.setTitle(t("preview.pdf")).setIcon("file-down").onClick(() => this.exportPdf())
    );
    menu.addItem(
      (item) => item.setTitle(t("preview.word")).setIcon("file-text").onClick(() => this.savePreview("word"))
    );
    menu.showAtMouseEvent(event);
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
      const articleTitle = doc?.querySelector(".mew-page h1.title")?.textContent.trim() || name;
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
    this.imageWidthMenu?.hide();
    this.renderController?.abort();
    this.layoutObserver?.disconnect();
    globalThis.clearTimeout(this.refreshTimer);
    this.refreshTimer = null;
    if (this.mdSyncFrame) {
      globalThis.cancelAnimationFrame(this.mdSyncFrame);
      this.mdSyncFrame = 0;
    }
    this.contentEl.empty();
    this.frame = null;
    this.previewImageFiles = null;
  }
  setPreviewContext(sourceFile, config, vaultRoot, citationStyle, preset, pdfName) {
    this.previewPdfName = pdfName;
    this.previewPreset = preset;
    this.previewCitationStyle = citationStyle;
    this.previewVaultRoot = vaultRoot;
    this.sourceFile = sourceFile instanceof import_obsidian2.TFile ? sourceFile : null;
    this.previewConfig = config || null;
  }
  setPreview(html, sourceName, labelNumbers, titles, langMap) {
    this.html = html;
    this.sourceName = sourceName || "";
    if (labelNumbers) this.labelNumbers = labelNumbers;
    if (titles) this.labelTitles = titles;
    if (langMap) this.langMap = langMap;
    this.applyHtml();
  }
  applyHtml(imageAnchor = null) {
    const frame = this.frame;
    const doc = frame?.contentDocument;
    if (!doc || !this.html) return;
    this.tableEditor?.clear();
    this.imageWidthMenu?.hide();
    const naturalSizes = /* @__PURE__ */ new Map();
    if (imageAnchor) {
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
    const isCurrent = () => !controller.signal.aborted && this.frame === frame && doc.body === body;
    this.previewReady = this.preparePreview(doc, controller.signal).then(() => {
      if (!isCurrent()) return;
      this.paginateFrame();
      const scroller = doc.scrollingElement || body;
      if (imageAnchor?.tableKey) {
        const fragments = Array.from(doc.querySelectorAll("table[data-mew-table-key]")).filter((table2) => table2.dataset.mewTableKey === imageAnchor.tableKey);
        const table = fragments.reverse().find((part) => Number(part.dataset.mewTableRow || 0) <= imageAnchor.row);
        if (table) {
          scroller.scrollTop += table.getBoundingClientRect().top - imageAnchor.top;
          this.selectPreviewTable(table);
        }
      } else if (imageAnchor) {
        const image = Array.from(doc.images).find((item) => item.dataset.mewImageKey === imageAnchor.key);
        if (image) {
          if (imageAnchor.reveal) {
            image.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
          } else {
            scroller.scrollTop += image.getBoundingClientRect().top - imageAnchor.top;
          }
          if (imageAnchor.focus) image.focus({ preventScroll: true });
        }
      } else {
        scroller.scrollTop = 0;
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
    this.smartTableColumns(doc);
    const widths = this.tableWidthsBySource?.get(this.sourceFile?.path);
    Array.from(doc.body.querySelectorAll(":scope > table")).forEach((table, index) => {
      const key = table.id || "table-" + index;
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
    this.imageWidthMenu?.hide();
    if (!event.ctrlKey && !event.metaKey && this.showImageWidthMenu(event)) return;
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
      const pageStyle = win.getComputedStyle(measure.page);
      const verticalPadding = parseFloat(pageStyle.paddingTop) + parseFloat(pageStyle.paddingBottom);
      const available = 1123 - verticalPadding;
      if (!(available > 0) || !measure.content.getBoundingClientRect().width) {
        body.replaceChildren(...original);
        return;
      }
      const manualWidths = this.tableWidthsBySource?.get(this.sourceFile?.path);
      for (const table of measure.content.querySelectorAll(":scope > table")) {
        if (!manualWidths?.has(table.dataset.mewTableKey)) optimizePreviewTable(table);
      }
      for (const img of measure.content.querySelectorAll("img")) {
        const height = img.getBoundingClientRect().height;
        const block = img.closest("figure,p");
        const extra = block?.querySelectorAll("img").length === 1 ? block.getBoundingClientRect().height - height : 0;
        const captionHeight = followingBlocks.get(block)?.getBoundingClientRect().height || 0;
        const usable = available - Math.max(24, extra + captionHeight + 2);
        if (usable > 0 && height > usable) {
          img.style.maxHeight = usable + "px";
          img.style.width = "auto";
        }
      }
      measure.content.replaceChildren();
      const pages = [];
      const content = measure.content;
      const splitEnabled = this.plugin.exportSettings.paragraphSplit !== false;
      const finishPage = () => {
        const page = makePage();
        page.content.append(...content.children);
        pages.push(page);
      };
      for (let index = 0; index < nodes.length; index++) {
        let next = nodes[index];
        const caption = followingBlocks.get(next);
        const isTable = next.tagName === "TABLE";
        if (caption) index++;
        for (; ; ) {
          content.appendChild(next);
          if (caption) content.appendChild(caption);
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
    const text = replaceCrossReferences(source, targets);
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
      bodyHtml = bodyHtml.replace(PLACEHOLDER_PATTERN, (_match, index) => {
        const target = targets[Number(index)];
        if (!target) return "";
        const label = target.kind === "fig" ? titles.fig : target.kind === "tbl" ? titles.tbl : titles.eq;
        const map = numbers[target.kind];
        const number = map ? map.get(target.id) : null;
        if (number == null) return "";
        const text2 = target.refOnly ? String(number) : label + " " + number;
        if (target.kind === "eq") {
          return '<span class="mew-eq-anchor" data-eqid="' + target.id + '">' + text2 + "</span>";
        }
        return '<a href="#' + target.kind + ":" + target.id + '" class="mew-xref" data-kind="' + target.kind + '" data-id="' + target.id + '">' + text2 + "</a>";
      });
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
        view.setPreviewContext(file, config, vaultRoot, citationStyle, preset, pdfName);
        view.setPreview(page, file.basename, numbers, titles, langMap);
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

// src/main.ts
var PLUGIN_VERSION = "1.7.8";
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
  include_english_captions: true,
  east_asia_font: "\u5B8B\u4F53",
  western_font: "Times New Roman",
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
  margin_cm: 2.54,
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
    },
    margins: {
      "2": t("format.option.margin.2"),
      "2.2": t("format.option.margin.2_2"),
      "2.54": t("format.option.margin.2_54"),
      "3": t("format.option.margin.3")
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
  return { ...DEFAULT_FORMAT, ...config };
}
function formatSummary(config, t = DEFAULT_TRANSLATOR) {
  return t("format.summary", {
    documentLanguage: config.document_language === "en-US" ? "English" : "\u4E2D\u6587",
    eastAsiaFont: config.east_asia_font,
    westernFont: config.western_font,
    bodySize: config.body_size_pt,
    bodyLineSpacing: config.body_line_spacing,
    bodyIndent: config.body_first_line_chars,
    tableSize: config.table_size_pt,
    tableLineSpacing: config.table_line_spacing,
    captionSize: config.caption_size_pt,
    noteSize: config.note_size_pt,
    margin: config.margin_cm,
    figureReflow: config.figure_reflow ? t("common.enabled") : t("common.disabled")
  });
}
function visibleMarkdownHeading(text) {
  return String(text || "").trim().replace(/\s+#+\s*$/, "").replace(/<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^<>]*)?\/?>/g, "").replace(/[*_`~]/g, "").trim();
}
function markdownArticleTitle(source, fallback, forPreview = false) {
  const lines = String(source || "").split(/\r?\n/);
  let bodyStart = 0;
  let metadataTitle = "";
  if (lines[0]?.trim() === "---") {
    const frontmatterEnd = lines.slice(1).findIndex((line) => line.trim() === "---");
    if (frontmatterEnd >= 0) {
      bodyStart = frontmatterEnd + 2;
      for (const line of lines.slice(1, bodyStart - 1)) {
        const match = line.match(/^\s*title\s*:\s*(.*?)\s*$/i);
        if (match && !["", "|", ">", "|-", ">-"].includes(match[1].trim())) {
          metadataTitle = match[1].trim().replace(/^["']|["']$/g, "");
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
        if (forPreview && isArticleSectionHeading(title)) return metadataTitle || fallback;
        if (metadataTitle && (/^(?:第\s*[零〇一二三四五六七八九十百千\d]+\s*[章节篇部]|chapter\s+(?:\d+|[ivxlcdm]+)\b)/i.test(title) || /^(?:摘要|abstract)$/i.test(title))) return metadataTitle;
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
      ...this.documentLanguage === "en-US" ? { body_first_line_chars: 2, east_asia_font: "Times New Roman" } : {},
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
      const lines = uiEnglish ? ["Current export format", `Manuscript: ${english ? "English" : "Chinese"}`, `Font: ${english ? this.config.western_font : this.config.east_asia_font + " / " + this.config.western_font}`, `Body: ${this.config.body_size_pt} pt; line spacing ${this.config.body_line_spacing}`, `First-line indent: ${indent} em; alignment: justified`, `CSL: ${this.citationReport.style || "Global/default citation style"}`] : ["\u672C\u6B21\u5B9E\u9645\u5BFC\u51FA\u683C\u5F0F", `\u7A3F\u4EF6\uFF1A${english ? "\u82F1\u6587" : "\u4E2D\u6587"}`, `\u5B57\u4F53\uFF1A${english ? this.config.western_font : this.config.east_asia_font + " / " + this.config.western_font}`, `\u6B63\u6587\uFF1A${this.config.body_size_pt} pt\uFF1B\u884C\u8DDD ${this.config.body_line_spacing} \u500D`, `\u9996\u884C\u7F29\u8FDB\uFF1A${indent} em\uFF1B\u6B63\u6587\u4E24\u7AEF\u5BF9\u9F50`, `\u5F15\u7528\u6837\u5F0F\uFF1A${this.citationReport.style || "\u5168\u5C40\uFF0F\u9ED8\u8BA4 CSL"}`];
      lines[lines.length - 1] = (uiEnglish ? "Citation style: " : "\u5F15\u7528\u6837\u5F0F\uFF1A") + (styleLabel || t("format.citationStyle.follow"));
      if (!selectedStyle && this.citationReport.issues?.length) lines.push((uiEnglish ? "Check: " : "\u9700\u6838\u5B9E\uFF1A") + this.citationReport.issues.join("\n"));
      if (this.previewOnly) lines[0] = t("preview.formatSummary");
      summary.setText(lines.join("\n"));
    };
    updateSummary();
    contentEl.oninput = () => queueMicrotask(updateSummary);
    contentEl.onchange = () => queueMicrotask(updateSummary);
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
        this.config.east_asia_font = "\u5B8B\u4F53";
        this.render();
      });
      if (this.config.document_language !== "en-US") button.setCta();
    }).addButton((button) => {
      button.setButtonText(t("format.documentLanguage.en")).onClick(() => {
        this.config.document_language = "en-US";
        this.config.body_first_line_chars = 2;
        this.config.east_asia_font = this.config.western_font;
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
    new import_obsidian3.Setting(contentEl).setName(t("format.eastAsiaFont.name")).setDesc(
      t("format.eastAsiaFont.default", {
        font: DEFAULT_FORMAT.east_asia_font
      })
    ).addText(
      (text) => text.setValue(this.config.east_asia_font).onChange((value) => {
        this.config.east_asia_font = value.trim() || DEFAULT_FORMAT.east_asia_font;
      })
    );
    new import_obsidian3.Setting(contentEl).setName(t("format.westernFont.name")).setDesc(
      t("format.westernFont.default", {
        font: DEFAULT_FORMAT.western_font
      })
    ).addText(
      (text) => text.setValue(this.config.western_font).onChange((value) => {
        this.config.western_font = value.trim() || DEFAULT_FORMAT.western_font;
      })
    );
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
    this.addDropdown(
      contentEl,
      t("format.margin.name"),
      t("format.defaultValue", { value: formatOptions.margins["2.54"] }),
      "margin_cm",
      formatOptions.margins
    );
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
      const title = typeof metadataTitle === "string" && metadataTitle.trim() ? visibleMarkdownHeading(metadataTitle) : markdownArticleTitle(source, file.basename, true);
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
    child.stdin.end();
    new import_obsidian3.Notice(
      t("export.running", {
        mode: modeLabel,
        format: formatSelection.displayName,
        file: path8.basename(outputPath)
      })
    );
  }
};
