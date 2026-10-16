import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { createServer, request } from "node:http";
import express from "express";

import { metricsMiddleware } from "../middleware/metrics.middleware.js";
import { register } from "../config/metrics.js";

const app = express();

app.use(metricsMiddleware);

// Successful response: JSON body is exactly 11 bytes.
app.get("/test", (_req, res) => {
  res.status(200).json({ ok: true });
});

// Empty response.
app.get("/empty", (_req, res) => {
  res.status(204).end();
});

// Redirect response.
app.get("/redirect", (_req, res) => {
  res.redirect(302, "/test");
});

// Client error.
app.get("/bad-request", (_req, res) => {
  res.status(400).json({ error: "bad request" });
});

// Server error.
app.get("/failure", (_req, res) => {
  res.status(500).json({ error: "test failure" });
});

// Keep the connection open so the client can disconnect.
app.get("/slow-response", (_req, res) => {
  res.write("starting response");

  setTimeout(() => {
    if (!res.destroyed) {
      res.end("finished response");
    }
  }, 1000);
});

// Request body parsing.
app.use(express.text());

app.post("/echo", (req, res) => {
  res.status(200).send(req.body);
});

// Prometheus scrape endpoint.
app.get("/metrics", async (_req, res) => {
  res.set("Content-Type", register.contentType);
  res.end(await register.metrics());
});

// Unmatched routes.
app.use((_req, res) => {
  res.status(404).json({ message: "not found" });
});

const server = createServer(app);
let baseUrl;

before(async () => {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
});

beforeEach(() => {
  register.resetMetrics();
});

// Helpers.

async function scrapeMetrics() {
  const response = await fetch(`${baseUrl}/metrics`);

  assert.equal(response.status, 200);

  return response.text();
}

async function getAndDrain(path, options) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const body = await response.arrayBuffer();

  return { response, body };
}

// 1. Successful requests, labels, latency, and in-flight gauge.

test("records successful requests and latency exactly once", async () => {
  const { response } = await getAndDrain("/test");

  assert.equal(response.status, 200);

  const metrics = await scrapeMetrics();

  assert.match(
    metrics,
    /neonlens_http_requests_total\{method="GET",route="\/test",status_code="200"\} 1/
  );

  assert.match(
    metrics,
    /neonlens_http_request_duration_seconds_count\{method="GET",route="\/test",status_code="200"\} 1/
  );

  assert.match(
    metrics,
    /neonlens_http_request_duration_seconds_sum\{method="GET",route="\/test",status_code="200"\} [\d.e+-]+/
  );

  assert.match(
    metrics,
    /neonlens_http_responses_total\{method="GET",route="\/test",status_class="2xx"\} 1/
  );

  assert.match(
    metrics,
    /neonlens_http_requests_in_flight\{method="GET"\} 0/
  );
});

// 2. HTTP 5xx responses and error classification.

test("records HTTP 5xx responses and error types", async () => {
  const { response } = await getAndDrain("/failure");

  assert.equal(response.status, 500);

  const metrics = await scrapeMetrics();

  assert.match(
    metrics,
    /neonlens_http_requests_5xx_total\{method="GET",route="\/failure"\} 1/
  );

  assert.match(
    metrics,
    /neonlens_http_request_errors_total\{method="GET",route="\/failure",error_type="HTTP_500"\} 1/
  );

  assert.match(
    metrics,
    /neonlens_http_responses_total\{method="GET",route="\/failure",status_class="5xx"\} 1/
  );
});

// 3. HTTP 4xx responses.

test("records HTTP 4xx responses", async () => {
  const { response } = await getAndDrain("/bad-request");

  assert.equal(response.status, 400);

  const metrics = await scrapeMetrics();

  assert.match(
    metrics,
    /neonlens_http_requests_4xx_total\{method="GET",route="\/bad-request"\} 1/
  );

  assert.match(
    metrics,
    /neonlens_http_responses_total\{method="GET",route="\/bad-request",status_class="4xx"\} 1/
  );

  assert.doesNotMatch(
    metrics,
    /neonlens_http_requests_5xx_total\{method="GET",route="\/bad-request"\}/
  );
});

// 4. Unknown routes must use a fixed, low-cardinality label.

test("uses a fixed label for unknown routes without leaking query parameters", async () => {
  const { response } = await getAndDrain(
    "/missing-path?userId=private-value&token=secret-value"
  );

  assert.equal(response.status, 404);

  const metrics = await scrapeMetrics();

  assert.match(
    metrics,
    /neonlens_http_requests_total\{method="GET",route="__not_found__",status_code="404"\} 1/
  );

  assert.match(
    metrics,
    /neonlens_http_requests_4xx_total\{method="GET",route="__not_found__"\} 1/
  );

  assert.doesNotMatch(metrics, /private-value|secret-value/);
});

// 5. Prometheus scrapes must not count as application requests.

test("excludes metrics scrapes from application request metrics", async () => {
  await getAndDrain("/test");

  // Scrape multiple times.
  await scrapeMetrics();
  const metrics = await scrapeMetrics();

  assert.match(
    metrics,
    /neonlens_http_requests_total\{method="GET",route="\/test",status_code="200"\} 1/
  );

  assert.doesNotMatch(metrics, /route="\/metrics"/);
});

// 6. Completed response size.

test("records the exact byte size of completed JSON responses", async () => {
  const { response, body } = await getAndDrain("/test");

  assert.equal(response.status, 200);
  assert.equal(body.byteLength, 11);

  const metrics = await scrapeMetrics();

  assert.match(
    metrics,
    /neonlens_http_response_size_bytes_count\{method="GET",route="\/test",status_class="2xx"\} 1/
  );

  assert.match(
    metrics,
    /neonlens_http_response_size_bytes_sum\{method="GET",route="\/test",status_class="2xx"\} 11/
  );
});

// 7. Empty response size.

test("records zero response bytes for an empty 204 response", async () => {
  const { response, body } = await getAndDrain("/empty");

  assert.equal(response.status, 204);
  assert.equal(body.byteLength, 0);

  const metrics = await scrapeMetrics();

  assert.match(
    metrics,
    /neonlens_http_requests_total\{method="GET",route="\/empty",status_code="204"\} 1/
  );

  assert.match(
    metrics,
    /neonlens_http_response_size_bytes_count\{method="GET",route="\/empty",status_class="2xx"\} 1/
  );

  assert.match(
    metrics,
    /neonlens_http_response_size_bytes_sum\{method="GET",route="\/empty",status_class="2xx"\} 0/
  );
});

// 8. Redirect / 3xx classification.

test("records redirects with a 3xx status class", async () => {
  const { response } = await getAndDrain("/redirect", {
    redirect: "manual",
  });

  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), "/test");

  const metrics = await scrapeMetrics();

  assert.match(
    metrics,
    /neonlens_http_requests_total\{method="GET",route="\/redirect",status_code="302"\} 1/
  );

  assert.match(
    metrics,
    /neonlens_http_responses_total\{method="GET",route="\/redirect",status_class="3xx"\} 1/
  );
});

// 9. Request body size.

test("records request body size in bytes", async () => {
  const body = "hello neon lens";

  const { response, body: responseBody } = await getAndDrain("/echo", {
    method: "POST",
    headers: {
      "Content-Type": "text/plain",
    },
    body,
  });

  assert.equal(response.status, 200);
  assert.equal(Buffer.byteLength(body), 15);
  

  const metrics = await scrapeMetrics();

  assert.match(
    metrics,
    /neonlens_http_request_size_bytes_count\{method="POST",route="\/echo"\} 1/
  );

  assert.match(
    metrics,
    /neonlens_http_request_size_bytes_sum\{method="POST",route="\/echo"\} 15/
  );

  assert.match(
    metrics,
    /neonlens_http_requests_total\{method="POST",route="\/echo",status_code="200"\} 1/
  );
});

// 10. UTF-8 request bodies must use byte length, not character count.

test("records UTF-8 request body size in bytes", async () => {
  const body = "café";

  const { response } = await getAndDrain("/echo", {
    method: "POST",
    headers: {
      "Content-Type": "text/plain",
    },
    body,
  });

  assert.equal(response.status, 200);
  assert.equal(Buffer.byteLength(body, "utf8"), 5);

  const metrics = await scrapeMetrics();

  assert.match(
    metrics,
    /neonlens_http_request_size_bytes_count\{method="POST",route="\/echo"\} 1/
  );

  assert.match(
    metrics,
    /neonlens_http_request_size_bytes_sum\{method="POST",route="\/echo"\} 5/
  );
});

// 11. Requests without a body have a recorded size of zero.

test("records zero request body size for GET requests", async () => {
  await getAndDrain("/test");

  const metrics = await scrapeMetrics();

  assert.match(
    metrics,
    /neonlens_http_request_size_bytes_count\{method="GET",route="\/test"\} 1/
  );

  assert.match(
    metrics,
    /neonlens_http_request_size_bytes_sum\{method="GET",route="\/test"\} 0/
  );
});

// 12. Aborted requests must be recorded exactly once.

test("records aborted requests once and restores the in-flight gauge", async () => {
  await new Promise((resolve, reject) => {
    const clientRequest = request(
      `${baseUrl}/slow-response`,
      (response) => {
        response.once("error", () => {
          // Expected when the incomplete response is destroyed.
        });

        response.once("data", () => {
          response.destroy();
        });

        response.once("close", resolve);
      }
    );

    clientRequest.once("error", reject);
    clientRequest.end();
  });

  let metrics = "";
  let abortedRecorded = false;

  // Poll until the server has recorded the disconnect.
  for (let attempt = 0; attempt < 20; attempt++) {
    metrics = await scrapeMetrics();

    const match = metrics.match(
      /neonlens_http_requests_aborted_total\{method="GET",route="\/slow-response"\} ([\d.]+)/
    );

    if (match && Number(match[1]) === 1) {
      abortedRecorded = true;
      break;
    }

    await new Promise((resolve) => setTimeout(resolve, 25));
  }

  assert.equal(
    abortedRecorded,
    true,
    "Expected exactly one aborted request to be recorded"
  );

  assert.match(
    metrics,
    /neonlens_http_requests_total\{method="GET",route="\/slow-response",status_code="200"\} 1/
  );

  assert.match(
    metrics,
    /neonlens_http_request_duration_seconds_count\{method="GET",route="\/slow-response",status_code="200"\} 1/
  );

  assert.match(
    metrics,
    /neonlens_http_requests_in_flight\{method="GET"\} 0/
  );
});

// 13. Concurrent requests must all be counted, without leaking in-flight work.

test("records concurrent requests and restores the in-flight gauge", async () => {
  const requestCount = 10;

  const responses = await Promise.all(
    Array.from({ length: requestCount }, () =>
      getAndDrain("/test")
    )
  );

  for (const { response } of responses) {
    assert.equal(response.status, 200);
  }

  const metrics = await scrapeMetrics();

  assert.match(
    metrics,
    /neonlens_http_requests_total\{method="GET",route="\/test",status_code="200"\} 10/
  );

  assert.match(
    metrics,
    /neonlens_http_request_duration_seconds_count\{method="GET",route="\/test",status_code="200"\} 10/
  );

  assert.match(
    metrics,
    /neonlens_http_response_size_bytes_count\{method="GET",route="\/test",status_class="2xx"\} 10/
  );

  assert.match(
    metrics,
    /neonlens_http_requests_in_flight\{method="GET"\} 0/
  );
});