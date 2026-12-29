import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAuditLogs1798581600000 implements MigrationInterface {
	name = 'CreateAuditLogs1798581600000';

	public async up(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`
			CREATE TABLE "audit_logs" (
				"id" bigint GENERATED ALWAYS AS IDENTITY,
				"memberId" uuid NOT NULL,
				"command" text NOT NULL,
				"input" jsonb NOT NULL,
				"siteId" uuid,
				"missionId" uuid,
				"result" text,
				"createdAt" timestamptz(3) NOT NULL DEFAULT now(),
				PRIMARY KEY ("id"),
				FOREIGN KEY ("memberId") REFERENCES "members" ("id") ON DELETE RESTRICT,
				FOREIGN KEY ("siteId") REFERENCES "sites" ("id") ON DELETE RESTRICT,
				FOREIGN KEY ("missionId") REFERENCES "missions" ("id") ON DELETE RESTRICT
			)
		`);
		await queryRunner.query(`CREATE INDEX "audit_logs_siteId_id_idx" ON "audit_logs" ("siteId", "id")`);
		// A record is written before the command and completed once after it. Nothing else may touch it.
		await queryRunner.query(`
			CREATE FUNCTION "audit_logs_protect"() RETURNS trigger LANGUAGE plpgsql AS $$
			BEGIN
				IF TG_OP = 'UPDATE' AND OLD."result" IS NULL THEN RETURN NEW; END IF;
				RAISE EXCEPTION 'A record of the audit log cannot be changed or deleted';
			END $$
		`);
		await queryRunner.query(`
			CREATE TRIGGER "audit_logs_protect" BEFORE UPDATE OR DELETE ON "audit_logs"
			FOR EACH ROW EXECUTE FUNCTION "audit_logs_protect"()
		`);
	}

	public async down(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`DROP TABLE "audit_logs"`);
		await queryRunner.query(`DROP FUNCTION "audit_logs_protect"`);
	}
}
