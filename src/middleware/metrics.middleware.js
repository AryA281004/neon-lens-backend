import {
  httpRequestsTotal,
  httpRequestDurationSeconds,
  httpRequests4xxTotal,
  httpRequests5xxTotal,
  httpRequestsInFlight,
} from "../config/metrics.js";

export const metricsMiddleware = (req, res, next) => {
  if (req.path === "/metrics") {
    return next();
  }

  const start = process.hrtime.bigint();

  httpRequestsInFlight.inc({
    method: req.method,
  });

  let recorded = false;

  const record = () => {
    if (recorded) {
      return;
    }

    recorded = true;

    const durationSeconds =
      Number(process.hrtime.bigint() - start) / 1e9;

    let route = "__unknown__";

    if (req.route?.path) {
      const routePath = Array.isArray(req.route.path)
        ? req.route.path.join("|")
        : req.route.path;

      route = `${req.baseUrl || ""}${routePath}`;
    } else if (res.statusCode === 404) {
      route = "__not_found__";
    }

    const statusCode = String(res.statusCode);

    httpRequestsTotal.inc({
      method: req.method,
      route,
      status_code: statusCode,
    });

    httpRequestDurationSeconds.observe(
      {
        method: req.method,
        route,
        status_code: statusCode,
      },
      durationSeconds
    );

    if (res.statusCode >= 400 && res.statusCode < 500) {
      httpRequests4xxTotal.inc({
        method: req.method,
        route,
      });
    }

    if (res.statusCode >= 500) {
      httpRequests5xxTotal.inc({
        method: req.method,
        route,
      });
    }

    httpRequestsInFlight.dec({
      method: req.method,
    });
  };

  res.once("finish", record);

  res.once("close", () => {
    if (!res.writableFinished) {
      record();
    }
  });

  next();
};