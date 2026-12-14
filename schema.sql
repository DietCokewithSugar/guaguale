CREATE TABLE `players` (
	`uid` text PRIMARY KEY NOT NULL,
	`name` text,
	`code` text NOT NULL,
	`inviter` text,
	`version` integer DEFAULT 0 NOT NULL,
	`state` text NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`wins` integer DEFAULT 0 NOT NULL,
	`plays` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `players_name_unique` ON `players` (`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `players_code_unique` ON `players` (`code`);--> statement-breakpoint
CREATE INDEX `by_inviter` ON `players` (`inviter`);--> statement-breakpoint
CREATE INDEX `by_total` ON `players` (`total`);--> statement-breakpoint
CREATE INDEX `by_wins` ON `players` (`wins`);--> statement-breakpoint
CREATE INDEX `by_plays` ON `players` (`plays`);