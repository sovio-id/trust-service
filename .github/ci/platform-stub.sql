-- Copyright 2026 AYANWORKS Technology Solutions Private Limited
-- SPDX-License-Identifier: Apache-2.0

-- Minimal stand-ins for the CREDEBL platform tables in the `public` schema that
-- packages/db/src/migrate.ts reads when it creates the user_org_ecosystem_details view.
-- Only the referenced columns are modelled; this is for CI/local migration checks only.
CREATE TABLE IF NOT EXISTS public."user" (
  id uuid PRIMARY KEY,
  "keycloakUserId" text,
  email text,
  "firstName" text,
  "lastName" text
);
CREATE TABLE IF NOT EXISTS public.organisation (
  id uuid PRIMARY KEY,
  name text,
  description text,
  "orgSlug" text,
  "logoUrl" text
);
CREATE TABLE IF NOT EXISTS public.org_roles (id uuid PRIMARY KEY, name text);
CREATE TABLE IF NOT EXISTS public.user_org_roles (
  id uuid PRIMARY KEY,
  "userId" uuid,
  "orgId" uuid,
  "orgRoleId" uuid
);
CREATE TABLE IF NOT EXISTS public.ecosystem (
  id uuid PRIMARY KEY,
  name text,
  description text,
  "logoUrl" text
);
CREATE TABLE IF NOT EXISTS public.ecosystem_roles (id uuid PRIMARY KEY, name text);
CREATE TABLE IF NOT EXISTS public.ecosystem_orgs (
  id uuid PRIMARY KEY,
  "orgId" uuid,
  "ecosystemId" uuid,
  "ecosystemRoleId" uuid,
  status text
);
CREATE TABLE IF NOT EXISTS public.org_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "orgId" uuid,
  "tenantId" text
);
