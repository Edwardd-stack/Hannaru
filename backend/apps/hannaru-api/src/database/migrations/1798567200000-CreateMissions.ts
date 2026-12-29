import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateMissions1798567200000 implements MigrationInterface {
	name = 'CreateMissions1798567200000';

	public async up(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`CREATE TYPE "missions_missionstatus_enum" AS ENUM ('PENDING', 'ASSIGNED', 'CANCELLED')`);
		await queryRunner.query(`
			CREATE TABLE "missions" (
				"id" uuid NOT NULL DEFAULT gen_random_uuid(),
				"siteId" uuid NOT NULL,
				"pickup" text NOT NULL,
				"dropoff" text NOT NULL,
				"missionStatus" "missions_missionstatus_enum" NOT NULL DEFAULT 'PENDING',
				"robotId" uuid,
				"createdAt" timestamptz(3) NOT NULL DEFAULT now(),
				"version" integer NOT NULL,
				PRIMARY KEY ("id"),
				FOREIGN KEY ("siteId") REFERENCES "sites" ("id") ON DELETE RESTRICT,
				FOREIGN KEY ("robotId") REFERENCES "robots" ("id") ON DELETE RESTRICT,
				CONSTRAINT "missions_assigned_robot_check" CHECK ("missionStatus" <> 'ASSIGNED' OR "robotId" IS NOT NULL)
			)
		`);
		await queryRunner.query(`CREATE INDEX ON "missions" ("siteId")`);
		// One robot, one mission at a time, also when two requests arrive at the same moment.
		await queryRunner.query(`
			CREATE UNIQUE INDEX "missions_busy_robot_key" ON "missions" ("robotId") WHERE "missionStatus" = 'ASSIGNED'
		`);
	}

	public async down(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`DROP TABLE "missions"`);
		await queryRunner.query(`DROP TYPE "missions_missionstatus_enum"`);
	}
}
