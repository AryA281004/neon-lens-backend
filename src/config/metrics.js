import client from "prom-client";

const {
  Counter,
  Gauge,
  Histogram,
  collectDefaultMetrics,
  register,
} = client;

collectDefaultMetrics({
  register,
  prefix: "neonlens_",
});

export const httpRequestsTotal = new Counter({
  name: "neonlens_http_requests_total",
  help: "Total number of HTTP requests.",
  labelNames: ["method", "route", "status_code"],
  registers: [register],
});

export const httpRequestDurationSeconds = new Histogram({
  name: "neonlens_http_request_duration_seconds",
  help: "HTTP request duration in seconds.",
  labelNames: ["method", "route", "status_code"],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10],
  registers: [register],
});

export const httpRequests4xxTotal = new Counter({
  name: "neonlens_http_requests_4xx_total",
  help: "Total number of HTTP 4xx responses.",
  labelNames: ["method", "route"],
  registers: [register],
});

export const httpRequests5xxTotal = new Counter({
  name: "neonlens_http_requests_5xx_total",
  help: "Total number of HTTP 5xx responses.",
  labelNames: ["method", "route"],
  registers: [register],
});

export const httpRequestsInFlight = new Gauge({
  name: "neonlens_http_requests_in_flight",
  help: "Current number of HTTP requests being processed.",
  labelNames: ["method"],
  registers: [register],
});

export { register };