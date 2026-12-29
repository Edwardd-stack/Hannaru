import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAlarms1798578000000 implements MigrationInterface {
	name = 'CreateAlarms1798578000000';

	public async up(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`ALTER TABLE "robots" ADD "reportedAt" timestamptz(3)`);
		await queryRunner.query(`
			CREATE TABLE "alarms" (
				"id" uuid NOT NULL DEFAULT gen_random_uuid(),
				"siteId" uuid NOT NULL,
				"alarmCode" text NOT NULL,
				"missionId" uuid NOT NULL,
				"createdAt" timestamptz(3) NOT NULL DEFAULT now(),
				"acknowledgedAt" timestamptz(3),
				"acknowledgedById" uuid,
				"version" integer NOT NULL,
				PRIMARY KEY ("id"),
				FOREIGN KEY ("siteId") REFERENCES "sites" ("id") ON DELETE RESTRICT,
				FOREIGN KEY ("missionId") REFERENCES "missions" ("id") ON DELETE RESTRICT,
				FOREIGN KEY ("acknowledgedById") REFERENCES "members" ("id") ON DELETE RESTRICT
			)
		`);
		await queryRunner.query(`CREATE INDEX ON "alarms" ("siteId")`);
	}

	public async down(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`DROP TABLE "alarms"`);
		await queryRunner.query(`ALTER TABLE "robots" DROP "reportedAt"`);
	}
}
