// Single source of truth for the E2E test environment. Ports match
// docker-compose.yml defaults and can be overridden the same way.
const pgPort = process.env.ZUIHITSU_PG_PORT ?? "54329";
const smtpPort = process.env.ZUIHITSU_SMTP_PORT ?? "51025";
const mailpitPort = process.env.ZUIHITSU_MAILPIT_PORT ?? "58025";
const webPort = process.env.ZUIHITSU_WEB_PORT ?? "3100";
const gradingPort = process.env.ZUIHITSU_GRADING_PORT ?? "58100";
const stubLlmPort = process.env.ZUIHITSU_STUB_LLM_PORT ?? "58101";

const baseURL = `http://localhost:${webPort}`;
const databaseURL = `postgres://zuihitsu:zuihitsu@localhost:${pgPort}/zuihitsu_test`;
// 127.0.0.1, not localhost: the Python servers listen on IPv4 only.
const gradingURL = `http://127.0.0.1:${gradingPort}`;
const stubLlmURL = `http://127.0.0.1:${stubLlmPort}`;
// Only the web app may call the grading service; both sides get the same secret.
const gradingSharedSecret = "e2e-grading-shared-secret";

/** Allow-listed admins: one address per test that needs an admin. */
export function adminEmail(n: number): string {
  return `admin-${n}@zuihitsu.test`;
}
const adminEmails = Array.from({ length: 10 }, (_, i) => adminEmail(i + 1)).join(",");

export const testEnv = {
  webPort,
  baseURL,
  databaseURL,
  mailpitURL: `http://localhost:${mailpitPort}`,
  gradingPort,
  gradingURL,
  stubLlmPort,
  stubLlmURL,
  /** The grading service talks to the stub LLM, never the real model. */
  gradingServerEnv: {
    ANTHROPIC_BASE_URL: stubLlmURL,
    ANTHROPIC_API_KEY: "stub",
    GRADING_SHARED_SECRET: gradingSharedSecret,
  },
  webServerEnv: {
    GRADING_SERVICE_URL: gradingURL,
    GRADING_SHARED_SECRET: gradingSharedSecret,
    DATABASE_URL: databaseURL,
    BETTER_AUTH_URL: baseURL,
    BETTER_AUTH_SECRET: "e2e-test-secret-not-for-production-0123456789",
    SMTP_HOST: "localhost",
    SMTP_PORT: smtpPort,
    MAIL_FROM: "Zuihitsu <no-reply@zuihitsu.test>",
    // Fake credentials: they make the Google button appear. Tests stub Google itself.
    GOOGLE_CLIENT_ID: "e2e-google-client-id.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "e2e-google-client-secret",
    // Lets tests set "now" per browser with a cookie (support/clock.ts).
    ZUIHITSU_TEST_CLOCK: "1",
    // Lets tests fake grading service faults per browser (support/grading-fault.ts).
    ZUIHITSU_TEST_HOOKS: "1",
    // Who can reach /admin (comma-separated, case-insensitive).
    ADMIN_EMAILS: adminEmails,
  },
};
