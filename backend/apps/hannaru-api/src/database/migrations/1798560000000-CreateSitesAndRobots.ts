import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSitesAndRobots1798560000000 implements MigrationInterface {
	name = 'CreateSitesAndRobots1798560000000';

	public async up(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`
			CREATE TABLE "sites" (
				"id" uuid NOT NULL DEFAULT gen_random_uuid(),
				"siteCode" text NOT NULL,
				"siteNameKo" text NOT NULL,
				"siteNameEn" text NOT NULL,
				"mapWidth" double precision NOT NULL,
				"mapHeight" double precision NOT NULL,
				"mapAreas" jsonb NOT NULL DEFAULT '[]',
				PRIMARY KEY ("id"),
				UNIQUE ("siteCode")
			)
		`);
		await queryRunner.query(`
			CREATE TYPE "robots_connection_enum" AS ENUM ('ONLINE', 'OFFLINE', 'HIBERNATING', 'CONNECTION_BROKEN')
		`);
		await queryRunner.query(`
			CREATE TABLE "robots" (
				"id" uuid NOT NULL DEFAULT gen_random_uuid(),
				"siteId" uuid NOT NULL,
				"robotName" text NOT NULL,
				"manufacturer" text NOT NULL,
				"serialNumber" text NOT NULL,
				"connection" "robots_connection_enum" NOT NULL DEFAULT 'OFFLINE',
				"x" double precision,
				"y" double precision,
				"theta" double precision,
				"battery" double precision,
				"charging" boolean NOT NULL DEFAULT false,
				"driving" boolean NOT NULL DEFAULT false,
				"stateAt" timestamptz(3),
				"version" integer NOT NULL,
				PRIMARY KEY ("id"),
				UNIQUE ("manufacturer", "serialNumber"),
				FOREIGN KEY ("siteId") REFERENCES "sites" ("id") ON DELETE RESTRICT
			)
		`);
		await queryRunner.query(`CREATE INDEX ON "robots" ("siteId")`);
	}

	public async down(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`DROP TABLE "robots"`);
		await queryRunner.query(`DROP TYPE "robots_connection_enum"`);
		await queryRunner.query(`DROP TABLE "sites"`);
	}
}
