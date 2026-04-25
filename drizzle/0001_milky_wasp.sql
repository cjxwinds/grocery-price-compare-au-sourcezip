CREATE TABLE `grocery_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`searchId` int NOT NULL,
	`itemName` varchar(255) NOT NULL,
	`quantity` decimal(10,2),
	`unit` varchar(50),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `grocery_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `item_prices` (
	`id` int AUTO_INCREMENT NOT NULL,
	`itemId` int NOT NULL,
	`store` enum('woolworths','coles','aldi') NOT NULL,
	`price` decimal(10,2),
	`quantity` decimal(10,2),
	`unit` varchar(50),
	`unitPrice` decimal(10,4),
	`productUrl` text,
	`found` boolean NOT NULL DEFAULT true,
	`searchedAt` timestamp NOT NULL DEFAULT (now()),
	`expiresAt` timestamp,
	CONSTRAINT `item_prices_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `shopping_searches` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`rawInput` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `shopping_searches_id` PRIMARY KEY(`id`)
);
