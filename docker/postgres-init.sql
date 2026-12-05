-- Runs once when the Postgres container starts empty. The test DB (zuihitsu_test)
-- is created by POSTGRES_DB; this adds a separate DB for local `next dev`.
CREATE DATABASE zuihitsu_dev;
