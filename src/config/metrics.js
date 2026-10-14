
import client from "prom-client";

const {
  Counter,
  Gauge,
  Histogram,
  collectDefaultMetrics,
  register,
} = client;

// Collect Node.js process and runtime metrics.
collectDefaultMetrics({
  register,
  prefix: "neonlens_",
});

// Total HTTP requests grouped by method, route, and status code.
export const httpRequestsTotal = new Counter({
  name: "neonlens_http_requests_total",
  help: "Total number of HTTP requests.",
  labelNames: ["method", "route", "status_code"],
  registers: [register],
});

// HTTP request duration in seconds.
export const httpRequestDurationSeconds = new Histogram({
  name: "neonlens_http_request_duration_seconds",
  help: "HTTP request duration in seconds.",
  labelNames: ["method", "route", "status_code"],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 30],
  registers: [register],
});

// Incoming request size in bytes.
export const httpRequestSizeBytes = new Histogram({
  name: "neonlens_http_request_size_bytes",
  help: "Size of incoming HTTP requests in bytes.",
  labelNames: ["method", "route"],
  buckets: [100, 1000, 10000, 100000, 1000000, 10000000],
  registers: [register],
});

// Outgoing response size in bytes.
export const httpResponseSizeBytes = new Histogram({
  name: "neonlens_http_response_size_bytes",
  help: "Size of outgoing HTTP responses in bytes.",
  labelNames: ["method", "route", "status_class"],
  buckets: [100, 1000, 10000, 100000, 1000000, 10000000],
  registers: [register],
});

// Total completed HTTP responses grouped by status class.
export const httpResponsesTotal = new Counter({
  name: "neonlens_http_responses_total",
  help: "Total number of HTTP responses grouped by status class.",
  labelNames: ["method", "route", "status_class"],
  registers: [register],
});

// HTTP 4xx responses.
export const httpRequests4xxTotal = new Counter({
  name: "neonlens_http_requests_4xx_total",
  help: "Total number of HTTP 4xx responses.",
  labelNames: ["method", "route"],
  registers: [register],
});

// HTTP 5xx responses.
export const httpRequests5xxTotal = new Counter({
  name: "neonlens_http_requests_5xx_total",
  help: "Total number of HTTP 5xx responses.",
  labelNames: ["method", "route"],
  registers: [register],
});

// Requests that complete with an HTTP 5xx response.
export const httpRequestErrorsTotal = new Counter({
  name: "neonlens_http_request_errors_total",
  help: "Total number of HTTP requests that completed with a 5xx response.",
  labelNames: ["method", "route", "error_type"],
  registers: [register],
});

// Connections that close before the response finishes.
export const httpRequestsAbortedTotal = new Counter({
  name: "neonlens_http_requests_aborted_total",
  help: "Total number of HTTP requests whose connection closed before completion.",
  labelNames: ["method", "route"],
  registers: [register],
});

// Requests currently being processed.
export const httpRequestsInFlight = new Gauge({
  name: "neonlens_http_requests_in_flight",
  help: "Current number of HTTP requests being processed.",
  labelNames: ["method"],
  registers: [register],
});

export { register };
