-- Demo data for a simulated site. It is safe to run again: existing rows stay as they are.
INSERT INTO "sites" ("siteCode", "siteNameKo", "siteNameEn", "mapWidth", "mapHeight", "mapAreas")
VALUES (
	'SIM-A', '시뮬레이션 야드 A', 'Simulation Yard A', 120, 60,
	'[
		{"type": "WATER", "x": 0, "y": 50, "width": 120, "height": 10},
		{"type": "LANE", "x": 4, "y": 2, "width": 112, "height": 4},
		{"type": "LANE", "x": 4, "y": 21.5, "width": 112, "height": 4},
		{"type": "LANE", "x": 4, "y": 42, "width": 112, "height": 4},
		{"type": "LANE", "x": 4, "y": 2, "width": 4, "height": 44},
		{"type": "LANE", "x": 40.5, "y": 2, "width": 4, "height": 44},
		{"type": "LANE", "x": 75.5, "y": 2, "width": 4, "height": 44},
		{"type": "LANE", "x": 112, "y": 2, "width": 4, "height": 44},
		{"type": "STACK", "label": "A1", "x": 10, "y": 8, "width": 28.5, "height": 11.5},
		{"type": "STACK", "label": "A2", "x": 46.5, "y": 8, "width": 27, "height": 11.5},
		{"type": "STACK", "label": "A3", "x": 81.5, "y": 8, "width": 28.5, "height": 11.5},
		{"type": "STACK", "label": "B1", "x": 10, "y": 27.5, "width": 28.5, "height": 12.5},
		{"type": "STACK", "label": "B2", "x": 46.5, "y": 27.5, "width": 27, "height": 12.5},
		{"type": "STACK", "label": "B3", "x": 81.5, "y": 27.5, "width": 28.5, "height": 12.5}
	]'
)
ON CONFLICT ("siteCode") DO NOTHING;

INSERT INTO "robots" ("siteId", "robotName", "manufacturer", "serialNumber", "version")
SELECT "id", '한나루 1호', 'hannaru', 'HNR-001', 1 FROM "sites" WHERE "siteCode" = 'SIM-A'
ON CONFLICT ("manufacturer", "serialNumber") DO NOTHING;
