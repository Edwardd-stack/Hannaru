import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateMissionEvents1798585200000 implements MigrationInterface {
	name = 'CreateMissionEvents1798585200000';

	public async up(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`
			CREATE TABLE "mission_events" (
				"id" bigint GENERATED ALWAYS AS IDENTITY,
				"missionId" uuid NOT NULL,
				"missionStatus" "missions_missionstatus_enum" NOT NULL,
				"createdAt" timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
				PRIMARY KEY ("id"),
				FOREIGN KEY ("missionId") REFERENCES "missions" ("id") ON DELETE RESTRICT
			)
		`);
		await queryRunner.query(`CREATE INDEX "mission_events_missionId_id_idx" ON "mission_events" ("missionId", "id")`);
		// Of the missions before this table only two times are known. The others are not made up.
		await queryRunner.query(`
			INSERT INTO "mission_events" ("missionId", "missionStatus", "createdAt")
			SELECT "id", 'PENDING', "createdAt" FROM "missions" ORDER BY "createdAt"
		`);
		await queryRunner.query(`
			INSERT INTO "mission_events" ("missionId", "missionStatus", "createdAt")
			SELECT "id", 'ASSIGNED', "assignedAt" FROM "missions" WHERE "assignedAt" IS NOT NULL ORDER BY "assignedAt"
		`);
		await queryRunner.query(`
			CREATE FUNCTION "missions_record_event"() RETURNS trigger LANGUAGE plpgsql AS $$
			BEGIN
				IF TG_OP = 'INSERT' OR NEW."missionStatus" <> OLD."missionStatus" THEN
					INSERT INTO "mission_events" ("missionId", "missionStatus") VALUES (NEW."id", NEW."missionStatus");
				END IF;
				RETURN NULL;
			END $$
		`);
		await queryRunner.query(`
			CREATE TRIGGER "missions_record_event" AFTER INSERT OR UPDATE ON "missions"
			FOR EACH ROW EXECUTE FUNCTION "missions_record_event"()
		`);
		// The history is read newest first. This index also does the work of the old one.
		await queryRunner.query(
			`CREATE INDEX "missions_siteId_createdAt_id_idx" ON "missions" ("siteId", "createdAt", "id")`,
		);
		await queryRunner.query(`DROP INDEX "missions_siteId_idx"`);
	}

	public async down(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`CREATE INDEX "missions_siteId_idx" ON "missions" ("siteId")`);
		await queryRunner.query(`DROP INDEX "missions_siteId_createdAt_id_idx"`);
		await queryRunner.query(`DROP TRIGGER "missions_record_event" ON "missions"`);
		await queryRunner.query(`DROP FUNCTION "missions_record_event"`);
		await queryRunner.query(`DROP TABLE "mission_events"`);
	}
}
