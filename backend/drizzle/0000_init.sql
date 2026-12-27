-- Initial migration for Pad Platform Backend (Better Auth + Everything Apps KV/FS/Rooms)
-- Compatible with Neon PostgreSQL

CREATE TABLE IF NOT EXISTS "user" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "email_verified" BOOLEAN NOT NULL DEFAULT FALSE,
  "image" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "session" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "token" TEXT NOT NULL UNIQUE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "ip_address" TEXT,
  "user_agent" TEXT,
  "user_id" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "session_user_id_idx" ON "session" ("user_id");

CREATE TABLE IF NOT EXISTS "account" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "account_id" TEXT NOT NULL,
  "provider_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "access_token" TEXT,
  "refresh_token" TEXT,
  "id_token" TEXT,
  "access_token_expires_at" TIMESTAMPTZ,
  "refresh_token_expires_at" TIMESTAMPTZ,
  "scope" TEXT,
  "password" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "account_user_id_idx" ON "account" ("user_id");

CREATE TABLE IF NOT EXISTS "verification" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "created_at" TIMESTAMPTZ DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "verification_identifier_idx" ON "verification" ("identifier");

CREATE TABLE IF NOT EXISTS "app_kv" (
  "owner_id" TEXT NOT NULL,
  "app_slug" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("owner_id", "app_slug", "key")
);
CREATE INDEX IF NOT EXISTS "app_kv_owner_app_idx" ON "app_kv" ("owner_id", "app_slug");

CREATE TABLE IF NOT EXISTS "app_fs_entries" (
  "owner_id" TEXT NOT NULL,
  "path" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "parent_path" TEXT NOT NULL,
  "is_dir" BOOLEAN NOT NULL DEFAULT FALSE,
  "size" BIGINT NOT NULL DEFAULT 0,
  "mime_type" TEXT,
  "r2_key" TEXT,
  "etag" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("owner_id", "path")
);
CREATE INDEX IF NOT EXISTS "app_fs_parent_idx" ON "app_fs_entries" ("owner_id", "parent_path");

CREATE TABLE IF NOT EXISTS "shared_rooms" (
  "room_id" TEXT NOT NULL,
  "app_slug" TEXT NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'room',
  "owner_id" TEXT NOT NULL,
  "state_json" TEXT NOT NULL DEFAULT '{}',
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "expires_at" TIMESTAMPTZ,
  PRIMARY KEY ("app_slug", "room_id")
);

CREATE TABLE IF NOT EXISTS "room_events" (
  "id" BIGSERIAL PRIMARY KEY,
  "app_slug" TEXT NOT NULL,
  "room_id" TEXT NOT NULL,
  "sender_id" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "payload_json" TEXT NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "room_events_lookup_idx" ON "room_events" ("app_slug", "room_id", "id");
