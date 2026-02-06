CREATE TABLE `dids` (
	`id` text PRIMARY KEY NOT NULL,
	`did` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`entity_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`entity_id`) REFERENCES `trusted_entities`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `dids_did_unique` ON `dids` (`did`);--> statement-breakpoint
CREATE TABLE `trusted_entities` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`roles` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	`code` text NOT NULL,
	`service_endpoint` text NOT NULL,
	`consent_revocation_endpoint` text,
	`status` text DEFAULT 'active' NOT NULL,
	`org_id` text NOT NULL,
	`ecosystem_id` text NOT NULL,
	`is_external` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `trusted_entities_code_unique` ON `trusted_entities` (`code`);--> statement-breakpoint
CREATE TABLE `x509_certificates` (
	`id` text PRIMARY KEY NOT NULL,
	`certificate_data` text NOT NULL,
	`expires_at` integer NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`entity_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`entity_id`) REFERENCES `trusted_entities`(`id`) ON UPDATE no action ON DELETE cascade
);
