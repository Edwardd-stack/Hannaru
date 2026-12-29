import type { MigrationInterface, QueryRunner } from 'typeorm';

const BEFORE = ['PENDING', 'ASSIGNED', 'ACCEPTED', 'COMPLETED', 'FAILED', 'CANCELLED'];
const AFTER = ['PENDING', 'ASSIGNED', 'ACCEPTED', 'CANCELLING', 'COMPLETED', 'FAILED', 'CANCELLED'];

export class CancelOrders1798574400000 implements MigrationInterface {
	name = 'CancelOrders1798574400000';

	public async up(queryRunner: QueryRunner): Promise<void> {
		await this.replaceStatus(queryRunner, AFTER, `"missionStatus" IN ('ASSIGNED', 'ACCEPTED', 'CANCELLING')`);
	}

	public async down(queryRunner: QueryRunner): Promise<void> {
		// The robot has not confirmed that it stopped, so it may still work on the order.
		await queryRunner.query(`
			UPDATE "missions" SET "missionStatus" = 'ACCEPTED', "version" = "version" + 1
			WHERE "missionStatus" = 'CANCELLING'
		`);
		await this.replaceStatus(queryRunner, BEFORE, `"missionStatus" IN ('ASSIGNED', 'ACCEPTED')`);
	}

	/** PostgreSQL cannot use a new enum value in the transaction that adds it, so the type is built anew. */
	private async replaceStatus(queryRunner: QueryRunner, values: string[], busyRobot: string): Promise<void> {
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
			`ALTER TABLE "missions" ADD CONSTRAINT "missions_assigned_robot_check"
			 CHECK ("missionStatus" IN ('PENDING', 'CANCELLED') OR "robotId" IS NOT NULL)`,
		);
		// One robot, one mission at a time, also when two requests arrive at the same moment.
		await queryRunner.query(
			`CREATE UNIQUE INDEX "missions_busy_robot_key" ON "missions" ("robotId") WHERE ${busyRobot}`,
		);
	}
}
