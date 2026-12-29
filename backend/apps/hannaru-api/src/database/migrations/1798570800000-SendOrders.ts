import type { MigrationInterface, QueryRunner } from 'typeorm';

const BEFORE = ['PENDING', 'ASSIGNED', 'CANCELLED'];
const AFTER = ['PENDING', 'ASSIGNED', 'ACCEPTED', 'COMPLETED', 'FAILED', 'CANCELLED'];

export class SendOrders1798570800000 implements MigrationInterface {
	name = 'SendOrders1798570800000';

	public async up(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`ALTER TABLE "sites" ADD "roadMap" jsonb NOT NULL DEFAULT '{"nodes": [], "roads": []}'`);
		await queryRunner.query(`ALTER TABLE "missions" ADD "assignedAt" timestamptz(3), ADD "failureCode" text`);
		// Until now an assignment was only a note in the database. No robot got an order for it.
		await queryRunner.query(`
			UPDATE "missions" SET "missionStatus" = 'PENDING', "robotId" = NULL, "version" = "version" + 1
			WHERE "missionStatus" = 'ASSIGNED'
		`);
		await this.replaceStatus(
			queryRunner,
			AFTER,
			`"missionStatus" IN ('PENDING', 'CANCELLED') OR "robotId" IS NOT NULL`,
			`"missionStatus" IN ('ASSIGNED', 'ACCEPTED')`,
		);
	}

	public async down(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`
			UPDATE "missions" SET "missionStatus" = 'CANCELLED', "version" = "version" + 1
			WHERE "missionStatus" IN ('ACCEPTED', 'COMPLETED', 'FAILED')
		`);
		await this.replaceStatus(
			queryRunner,
			BEFORE,
			`"missionStatus" <> 'ASSIGNED' OR "robotId" IS NOT NULL`,
			`"missionStatus" = 'ASSIGNED'`,
		);
		await queryRunner.query(`ALTER TABLE "missions" DROP "assignedAt", DROP "failureCode"`);
		await queryRunner.query(`ALTER TABLE "sites" DROP "roadMap"`);
	}

	/** PostgreSQL cannot use a new enum value in the transaction that adds it, so the type is built anew. */
	private async replaceStatus(
		queryRunner: QueryRunner,
		values: string[],
		robotCheck: string,
		busyRobot: string,
	): Promise<void> {
		const type = '"missions_missionstatus_enum"';
		await queryRunner.query(`DROP INDEX "missions_busy_robot_key"`);
		await queryRunner.query(`ALTER TABLE "missions" DROP CONSTRAINT "missions_assigned_robot_check"`);
		await queryRunner.query(`ALTER TABLE "missions" ALTER "missionStatus" DROP DEFAULT`);
		await queryRunner.query(`ALTER TYPE ${type} RENAME TO "missions_missionstatus_old"`);
		await queryRunner.query(`CREATE TYPE ${type} AS ENUM (${values.map((value) => `'${value}'`).join(', ')})`);
		await queryRunner.query(`
			ALTER TABLE "missions" ALTER "missionStatus" TYPE ${type} USING "missionStatus"::text::${type}
		`);
		await queryRunner.query(`DROP TYPE "missions_missionstatus_old"`);
		await queryRunner.query(`ALTER TABLE "missions" ALTER "missionStatus" SET DEFAULT 'PENDING'`);
		await queryRunner.query(
			`ALTER TABLE "missions" ADD CONSTRAINT "missions_assigned_robot_check" CHECK (${robotCheck})`,
		);
		// One robot, one mission at a time, also when two requests arrive at the same moment.
		await queryRunner.query(
			`CREATE UNIQUE INDEX "missions_busy_robot_key" ON "missions" ("robotId") WHERE ${busyRobot}`,
		);
	}
}
