
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = process.cwd();
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));

const OUTPUT_DIR = path.join(ROOT, "monitoring", "routes");

const ENVIRONMENTS = {
  dev: process.env.DEV_API_URL || "https://dev-api.aryandudhat.qd.je",
  pre: process.env.PRE_API_URL || "https://pre-api.aryandudhat.qd.je",
  prod: process.env.PROD_API_URL || "https://api.aryandudhat.qd.je",
};

// Explicit mappings from the verified app.js router mounts.
const ROUTERS = [
  ["auth.route.js", "/api/auth"],
  ["post.route.js", "/api/posts"],
  ["search.route.js", "/api/search"],
  ["user.route.js", "/api/users"],
  [".route.js", "/api/follow", "follow"],
  ["dashboard.route.js", "/api/dashboard"],
  ["conversation.route.js", "/api/conversations"],
  ["message.route.js", "/api/messages"],
  ["edit.route.js", "/api/settings"],
  ["contact.route.js", "/api/contact"],
  ["activity.route.js", "/api/activity"],
  ["notification.route.js", "/api/notifications"],
  ["project.route.js", "/api/projects"],
];

const METHODS = new Set([
  "get",
  "post",
  "put",
  "patch",
  "delete",
  "options",
  "head",
  "all",
]);

function walk(dir) {
  if (!fs.existsSync(dir)) return [];

  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) return walk(fullPath);
    if (entry.isFile() && /\.(js|mjs|cjs)$/.test(entry.name)) {
      return [fullPath];
    }

    return [];
  });
}

function normalizeRoute(route) {
  if (!route || typeof route !== "string") return null;
  if (!route.startsWith("/")) return null;
  if (route.includes("${") || route.includes("`")) return null;

  return route.length > 1 ? route.replace(/\/+$/, "") : "/";
}

function joinRoute(prefix, route) {
  const joined = `${prefix}/${route}`.replace(/\/+/g, "/");
  return normalizeRoute(joined);
}

function hasAuthMiddleware(line) {
  return /\bauthMiddleware\b|\brequireAuth\b|\bisAuthenticated\b/.test(
    line
  );
}

function scanFile(file, prefix) {
  const source = fs.readFileSync(file, "utf8");
  const records = [];

  // This scanner handles conventional single-line Express route registrations.
  // It intentionally does not treat controllers, tests, or arbitrary .get()
  // calls as API route registrations.
  const routePattern =
    /\b(?:router|route)\s*\.\s*(get|post|put|patch|delete|options|head|all)\s*\(\s*(["'`])([^"'`]+)\2/g;

  for (const match of source.matchAll(routePattern)) {
    const method = match[1].toUpperCase();
    const relativeRoute = match[3];

    const lineStart = source.lastIndexOf("\n", match.index) + 1;
    const lineEnd = source.indexOf("\n", match.index);
    const line = source.slice(
      lineStart,
      lineEnd === -1 ? source.length : lineEnd
    );

    const route = joinRoute(prefix, relativeRoute);
    if (!route) continue;

    const parameterized = /(^|\/):[^/]+/.test(route);
    const wildcard = route.includes("*") || route.includes("{");

    records.push({
      method,
      route,
      source: path.relative(ROOT, file).replaceAll("\\", "/"),
      requires_auth_review: hasAuthMiddleware(line),
      parameterized,
      write_method: !["GET", "HEAD", "OPTIONS"].includes(method),
      probe_ready: false,
      note: parameterized
        ? "Parameterized route; requires a valid safe test value"
        : "Inventory only; probe eligibility must be reviewed",
      wildcard,
    });
  }

  return records;
}

function main() {
  const routesDir = path.join(ROOT, "src", "routes");
  const allFiles = walk(routesDir);
  const records = [];

  for (const [filename, prefix, requiredSubdirectory] of ROUTERS) {
    const candidates = allFiles.filter((file) => {
      if (path.basename(file) !== filename) return false;

      if (
        requiredSubdirectory &&
        path.basename(path.dirname(file)) !== requiredSubdirectory
      ) {
        return false;
      }

      return true;
    });

    if (candidates.length === 0) {
      console.warn(`WARNING: route file not found: ${filename}`);
      continue;
    }

    for (const file of candidates) {
      records.push(...scanFile(file, prefix));
    }
  }

  // Explicit application-level routes verified in src/app.js.
  const appFile = path.join(ROOT, "src", "app.js");

  if (fs.existsSync(appFile)) {
    const appSource = fs.readFileSync(appFile, "utf8");

    for (const match of appSource.matchAll(
      /\bapp\s*\.\s*(get|post|put|patch|delete|options|head|all)\s*\(\s*(["'])([^"']+)\2/g
    )) {
      const method = match[1].toUpperCase();
      const route = normalizeRoute(match[3]);
      if (!route) continue;

      records.push({
        method,
        route,
        source: "src/app.js",
        requires_auth_review: false,
        parameterized: /(^|\/):[^/]+/.test(route),
        write_method: !["GET", "HEAD", "OPTIONS"].includes(method),
        probe_ready: false,
        note: "Application-level route; probe eligibility must be reviewed",
        wildcard: route.includes("*"),
      });
    }
  }

  const unique = new Map();

  for (const record of records) {
    const key = `${record.method} ${record.route}`;
    if (!unique.has(key)) unique.set(key, record);
  }

  const routes = [...unique.values()].sort((a, b) =>
    `${a.route} ${a.method}`.localeCompare(`${b.route} ${b.method}`)
  );

  const inventory = {
    generated_at: new Date().toISOString(),
    generation_method: "explicit-router-prefix source scan",
    environments: {},
    caveats: [
      "Static source scanning is not guaranteed to discover dynamically registered routes.",
      "Review middleware and authorization before classifying routes as public.",
      "Routes with parameters need safe test values before probing.",
      "Test files are excluded because only src/routes and explicit app routes are scanned.",
    ],
  };

  for (const [environment, baseUrl] of Object.entries(ENVIRONMENTS)) {
    inventory.environments[environment] = routes.map((route) => ({
      ...route,
      environment,
      base_url: baseUrl.replace(/\/+$/, ""),
      probe_url: route.parameterized || route.wildcard
        ? null
        : `${baseUrl.replace(/\/+$/, "")}${route.route === "/" ? "" : route.route}`,
    }));
  }

  // Only explicitly approved, dependency-aware health probes are enabled.
  // Do not automatically probe every GET route.
  const targets = [];

  for (const [environment, baseUrl] of Object.entries(ENVIRONMENTS)) {
    targets.push({
      targets: [`${baseUrl.replace(/\/+$/, "")}/health`],
      labels: {
        environment,
        route: "/health",
        method: "GET",
        probe_type: "dependency_health",
      },
    });
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const inventoryPath = path.join(OUTPUT_DIR, "route-inventory.json");
  const targetsPath = path.join(OUTPUT_DIR, "blackbox-targets.json");

  fs.writeFileSync(
    inventoryPath,
    JSON.stringify(inventory, null, 2) + "\n",
    "utf8"
  );

  fs.writeFileSync(
    targetsPath,
    JSON.stringify(targets, null, 2) + "\n",
    "utf8"
  );

  console.log(`Route files scanned: ${allFiles.length}`);
  console.log(`Unique route/method combinations: ${routes.length}`);
  console.log(`Environment inventory entries: ${
    Object.values(inventory.environments).reduce(
      (total, entries) => total + entries.length,
      0
    )
  }`);
  console.log(`Approved initial health probes: ${targets.length}`);
  console.log(`Wrote: ${inventoryPath}`);
  console.log(`Wrote: ${targetsPath}`);
}

main();
