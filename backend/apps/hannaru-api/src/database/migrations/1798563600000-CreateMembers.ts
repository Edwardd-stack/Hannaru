import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateMembers1798563600000 implements MigrationInterface {
	name = 'CreateMembers1798563600000';

	public async up(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`CREATE TYPE "members_memberrole_enum" AS ENUM ('OPERATOR', 'SITE_MANAGER', 'ADMIN')`);
		await queryRunner.query(`CREATE TYPE "members_memberstatus_enum" AS ENUM ('ACTIVE', 'BLOCKED')`);
		await queryRunner.query(`
			CREATE TABLE "members" (
				"id" uuid NOT NULL DEFAULT gen_random_uuid(),
				"loginId" text NOT NULL,
				"memberPassword" text NOT NULL,
				"memberName" text NOT NULL,
				"memberRole" "members_memberrole_enum" NOT NULL DEFAULT 'OPERATOR',
				"memberStatus" "members_memberstatus_enum" NOT NULL DEFAULT 'ACTIVE',
				PRIMARY KEY ("id"),
				UNIQUE ("loginId")
			)
		`);
		await queryRunner.query(`
			CREATE TABLE "site_members" (
				"siteId" uuid NOT NULL,
				"memberId" uuid NOT NULL,
				PRIMARY KEY ("siteId", "memberId"),
				FOREIGN KEY ("siteId") REFERENCES "sites" ("id") ON DELETE CASCADE,
				FOREIGN KEY ("memberId") REFERENCES "members" ("id") ON DELETE CASCADE
			)
		`);
		await queryRunner.query(`CREATE INDEX ON "site_members" ("memberId")`);
	}

	public async down(queryRunner: QueryRunner): Promise<void> {
		await queryRunner.query(`DROP TABLE "site_members"`);
		await queryRunner.query(`DROP TABLE "members"`);
		await queryRunner.query(`DROP TYPE "members_memberstatus_enum"`);
		await queryRunner.query(`DROP TYPE "members_memberrole_enum"`);
	}
}
