
import {
  httpRequestsTotal,
  httpRequestDurationSeconds,
  httpRequestSizeBytes,
  httpResponseSizeBytes,
  httpResponsesTotal,
  httpRequests4xxTotal,
  httpRequests5xxTotal,
  httpRequestErrorsTotal,
  httpRequestsAbortedTotal,
  httpRequestsInFlight,
} from "../config/metrics.js";

const getRoute = (req, res) => {
  if (req.route?.path) {
    const path = Array.isArray(req.route.path)
      ? req.route.path.join("|")
      : req.route.path;

    return `${req.baseUrl || ""}${path}`;
  }

  return res.statusCode === 404
    ? "__not_found__"
    : "__unmatched__";
};

const getStatusClass = (statusCode) =>
  `${Math.floor(statusCode / 100)}xx`;

const getChunkSize = (chunk, encoding) => {
  if (chunk == null) return 0;

  if (typeof chunk === "string") {
    return Buffer.byteLength(chunk, encoding);
  }

  if (Buffer.isBuffer(chunk)) {
    return chunk.length;
  }

  if (ArrayBuffer.isView(chunk)) {
    return chunk.byteLength;
  }

  return 0;
};

export const metricsMiddleware = (req, res, next) => {
  // Do not count Prometheus scrapes as application requests.
  if (req.path === "/metrics") {
    return next();
  }

  const startTime = process.hrtime.bigint();
  const method = req.method;

  // Content-Length measures the declared incoming body size.
  // Requests without Content-Length are recorded as zero.
  const contentLength = Number(req.headers["content-length"]);
  const requestSize =
    Number.isFinite(contentLength) && contentLength > 0
      ? contentLength
      : 0;

  let responseSize = 0;
  let recorded = false;

  httpRequestsInFlight.inc({ method });

  // Capture response bytes without changing Express's response API.
  const originalWrite = res.write;
  const originalEnd = res.end;

  res.write = function (chunk, ...args) {
    const encoding =
      typeof args[0] === "string" ? args[0] : undefined;

    responseSize += getChunkSize(chunk, encoding);

    return originalWrite.call(this, chunk, ...args);
  };

  res.end = function (chunk, ...args) {
    const encoding =
      typeof args[0] === "string" ? args[0] : undefined;

    responseSize += getChunkSize(chunk, encoding);

    return originalEnd.call(this, chunk, ...args);
  };

  const record = (aborted = false) => {
    // A response can emit both close and finish.
    // Record and decrement the gauge only once.
    if (recorded) return;
    recorded = true;

    const durationSeconds =
      Number(process.hrtime.bigint() - startTime) / 1e9;

    const route = getRoute(req, res);
    const statusCode = String(res.statusCode);
    const statusClass = getStatusClass(res.statusCode);

    const requestLabels = {
      method,
      route,
      status_code: statusCode,
    };

    httpRequestsTotal.inc(requestLabels);

    httpRequestDurationSeconds.observe(
      requestLabels,
      durationSeconds
    );

    httpRequestSizeBytes.observe(
      { method, route },
      requestSize
    );

    httpResponseSizeBytes.observe(
      { method, route, status_class: statusClass },
      responseSize
    );

    httpResponsesTotal.inc({
      method,
      route,
      status_class: statusClass,
    });

    if (res.statusCode >= 400 && res.statusCode < 500) {
      httpRequests4xxTotal.inc({ method, route });
    }

    if (res.statusCode >= 500) {
      httpRequests5xxTotal.inc({ method, route });

      httpRequestErrorsTotal.inc({
        method,
        route,
        error_type: `HTTP_${statusCode}`,
      });
    }

    if (aborted) {
      httpRequestsAbortedTotal.inc({ method, route });
    }

    httpRequestsInFlight.dec({ method });
  };

  res.once("finish", () => {
    record(false);
  });

  res.once("close", () => {
    if (!res.writableFinished) {
      record(true);
    }
  });

  next();
};
