import { spawn, spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";

const compose = resolveComposeCommand();
const production = JSON.parse(
  await capture(compose.command, [
    ...compose.args,
    "--env-file",
    "/dev/null",
    "-f",
    "compose.yaml",
    "--profile",
    "operations",
    "config",
    "--format",
    "json",
  ]),
);
const e2e = JSON.parse(
  await capture(compose.command, [
    ...compose.args,
    "--env-file",
    "/dev/null",
    "-f",
    "compose.yaml",
    "-f",
    "compose.e2e.yaml",
    "config",
    "--format",
    "json",
  ]),
);

const publishedProductionPorts = Object.entries(production.services).flatMap(
  ([service, configuration]) =>
    (configuration.ports ?? []).map((port) => ({ service, ...port })),
);
assert(
  publishedProductionPorts.length === 1 &&
    publishedProductionPorts[0].service === "proxy" &&
    publishedProductionPorts[0].host_ip === "127.0.0.1",
  "Production must publish only a loopback-bound proxy port.",
);
assert(
  !production.services.db.ports,
  "Production PostgreSQL must not publish a port.",
);
assert(
  !production.services.web.ports,
  "Production web must not publish a port.",
);
assert(
  !production.services["wuzhi-trace"].ports,
  "Material trace application must not publish a port.",
);
assert(
  production.services["wuzhi-trace"].environment.QNEXUS_SSO === "1",
  "Material trace application must run in Q Nexus SSO mode.",
);
assert(
  production.services["wuzhi-trace"].environment.SHARE_DATA_DIR ===
    "/app/data/wuzhi-trace",
  "Material trace data must live inside the backed-up Q Nexus data volume.",
);
assert(
  production.services["wuzhi-trace"].environment.WZ_SYSTEM_ADMIN_NAMES ===
    "武欣雨,熊光芬",
  "Material trace member maintenance must be bound to the named system administrator.",
);
assert(
  production.services["wuzhi-trace"].environment.WZ_ALERT_SCHEDULER === "1",
  "Material trace alert scheduler must be enabled in production.",
);
assert(
  typeof production.services["wuzhi-trace"].environment.WZ_PUBLIC_BASE_URL ===
    "string",
  "Material trace alert links must have a configurable public base URL.",
);
for (const key of [
  "WZ_WECOM_CORP_ID",
  "WZ_WECOM_AGENT_ID",
  "WZ_WECOM_CORP_SECRET",
]) {
  assert(
    key in production.services["wuzhi-trace"].environment,
    `Material trace WeCom configuration must expose ${key}.`,
  );
}

assert(
  production.services["wuzhi-trace"].volumes?.some(
    (volume) => volume.target === "/app/data" && volume.type === "volume",
  ),
  "Material trace application must mount the Q Nexus data volume.",
);
assert(
  production.services.web.environment.BACKUP_PASSPHRASE ===
    "compose-verification-only",
  "Production web must receive the backup passphrase for administrator-triggered backups.",
);
assert(
  production.services.web.environment.BACKUP_TARGET_DIR === "/backups",
  "Production web must write backups to the dedicated backup mount.",
);
assert(
  production.services.web.environment.APP_GATEWAY_SECRET ===
    "compose-verification-only",
  "Production web must receive the independent application gateway secret.",
);
assert(
  production.services.web.volumes?.some(
    (volume) => volume.target === "/backups" && volume.type === "bind",
  ),
  "Production web must mount the host backup directory.",
);
assert(
  e2e.services.db.ports?.length === 1 &&
    e2e.services.db.ports[0].host_ip === "127.0.0.1",
  "E2E PostgreSQL must publish exactly one loopback-bound port.",
);
assert(
  e2e.services.db.environment.POSTGRES_DB === "q_nexus_e2e",
  "E2E database must have a distinct name.",
);
for (const service of ["proxy", "web", "wuzhi-trace", "db"]) {
  assert(
    production.services[service].restart === "unless-stopped",
    `${service} must restart unless stopped.`,
  );
  assert(
    production.services[service].healthcheck,
    `${service} must define a healthcheck.`,
  );
}
assert(
  production.services["datadir-init"],
  "Production must initialize the data directory ownership before web starts.",
);
assert(
  production.services.web.depends_on["datadir-init"]?.condition ===
    "service_completed_successfully",
  "web must wait for datadir-init before starting.",
);
assert(
  production.services["wuzhi-trace"].depends_on["datadir-init"]?.condition ===
    "service_completed_successfully",
  "Material trace application must wait for datadir-init.",
);
assert(
  production.services.proxy.depends_on["wuzhi-trace"]?.condition ===
    "service_healthy",
  "Proxy must wait for the material trace application to become healthy.",
);
assert(
  production.services["backupdir-init"],
  "Production must initialize the backup directory ownership before backup writers start.",
);
for (const service of ["web", "backup"]) {
  assert(
    production.services[service].depends_on["backupdir-init"]?.condition ===
      "service_completed_successfully",
    `${service} must wait for backupdir-init before writing backups.`,
  );
}
assert(
  production.services.backup.depends_on["datadir-init"]?.condition ===
    "service_completed_successfully",
  "backup must wait for datadir-init before reading uploaded files.",
);
const nginxConf = await readFile(
  new URL("../ops/nginx.conf", import.meta.url),
  "utf8",
);
assert(
  /client_max_body_size\s+5\d0m/.test(nginxConf),
  "Nginx proxy must allow template uploads up to the 500 MB limit (TPL-06).",
);
assert(
  nginxConf.includes("location /wz/") &&
    nginxConf.includes("__qnexus_wuzhi_auth") &&
    nginxConf.includes("wuzhi-trace:8082"),
  "Nginx must protect and proxy the material trace application.",
);
process.stdout.write("Compose deployment contract verified.\n");

function resolveComposeCommand() {
  if (commandSucceeds("docker", ["compose", "version"])) {
    return { command: "docker", args: ["compose"] };
  }
  if (commandSucceeds("docker-compose", ["version"])) {
    return { command: "docker-compose", args: [] };
  }
  throw new Error("Docker Compose is required.");
}

function commandSucceeds(command, args) {
  return spawnSync(command, args, { stdio: "ignore" }).status === 0;
}

async function capture(command, args) {
  const child = spawn(command, args, {
    env: {
      ...process.env,
      Q_NEXUS_DB_PASSWORD: "compose-verification-only",
      APP_GATEWAY_SECRET: "compose-verification-only",
      BACKUP_PASSPHRASE: "compose-verification-only",
      BACKUP_ADMIN_USER_ID: "00000000-0000-4000-8000-000000000000",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  const code = await new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("exit", resolve);
  });
  if (code !== 0) throw new Error(`${command} ${args.join(" ")} failed.`);
  return output;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
