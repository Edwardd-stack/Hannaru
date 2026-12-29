-- Demo data: two simulated sites. It is safe to run again: it renews the two maps and leaves other rows as they are.
-- The roads run along the middle of the lanes. A node named like a stack is the place to pick up and drop there.
INSERT INTO "sites" ("siteCode", "siteNameKo", "siteNameEn", "mapWidth", "mapHeight", "mapAreas", "roadMap")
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
	]',
	'{
		"nodes": [
			{"id": "x1y1", "x": 6, "y": 4},
			{"id": "x1y2", "x": 6, "y": 23.5},
			{"id": "x1y3", "x": 6, "y": 44},
			{"id": "x2y1", "x": 42.5, "y": 4},
			{"id": "x2y2", "x": 42.5, "y": 23.5},
			{"id": "x2y3", "x": 42.5, "y": 44},
			{"id": "x3y1", "x": 77.5, "y": 4},
			{"id": "x3y2", "x": 77.5, "y": 23.5},
			{"id": "x3y3", "x": 77.5, "y": 44},
			{"id": "x4y1", "x": 114, "y": 4},
			{"id": "x4y2", "x": 114, "y": 23.5},
			{"id": "x4y3", "x": 114, "y": 44},
			{"id": "A1", "x": 24.25, "y": 4},
			{"id": "A2", "x": 60, "y": 4},
			{"id": "A3", "x": 95.75, "y": 4},
			{"id": "B1", "x": 24.25, "y": 44},
			{"id": "B2", "x": 60, "y": 44},
			{"id": "B3", "x": 95.75, "y": 44}
		],
		"roads": [
			["x1y1", "A1"], ["A1", "x2y1"], ["x2y1", "A2"], ["A2", "x3y1"], ["x3y1", "A3"],
			["A3", "x4y1"], ["x1y2", "x2y2"], ["x2y2", "x3y2"], ["x3y2", "x4y2"], ["x1y3", "B1"],
			["B1", "x2y3"], ["x2y3", "B2"], ["B2", "x3y3"], ["x3y3", "B3"], ["B3", "x4y3"],
			["x1y1", "x1y2"], ["x1y2", "x1y3"], ["x2y1", "x2y2"], ["x2y2", "x2y3"], ["x3y1", "x3y2"],
			["x3y2", "x3y3"], ["x4y1", "x4y2"], ["x4y2", "x4y3"]
		]
	}'
)
ON CONFLICT ("siteCode") DO UPDATE SET "mapAreas" = EXCLUDED."mapAreas", "roadMap" = EXCLUDED."roadMap";

INSERT INTO "sites" ("siteCode", "siteNameKo", "siteNameEn", "mapWidth", "mapHeight", "mapAreas", "roadMap")
VALUES (
	'SIM-B', '시뮬레이션 창고 B', 'Simulation Warehouse B', 80, 40,
	'[
		{"type": "LANE", "x": 4, "y": 2, "width": 72, "height": 4},
		{"type": "LANE", "x": 4, "y": 34, "width": 72, "height": 4},
		{"type": "LANE", "x": 4, "y": 2, "width": 4, "height": 36},
		{"type": "LANE", "x": 72, "y": 2, "width": 4, "height": 36},
		{"type": "STACK", "label": "C1", "x": 10, "y": 8, "width": 28, "height": 24},
		{"type": "STACK", "label": "C2", "x": 42, "y": 8, "width": 28, "height": 24}
	]',
	'{
		"nodes": [
			{"id": "x1y1", "x": 6, "y": 4},
			{"id": "x1y2", "x": 6, "y": 36},
			{"id": "x2y1", "x": 74, "y": 4},
			{"id": "x2y2", "x": 74, "y": 36},
			{"id": "C1", "x": 24, "y": 4},
			{"id": "C2", "x": 56, "y": 4}
		],
		"roads": [
			["x1y1", "C1"], ["C1", "C2"], ["C2", "x2y1"], ["x1y2", "x2y2"], ["x1y1", "x1y2"],
			["x2y1", "x2y2"]
		]
	}'
)
ON CONFLICT ("siteCode") DO UPDATE SET "mapAreas" = EXCLUDED."mapAreas", "roadMap" = EXCLUDED."roadMap";

INSERT INTO "robots" ("siteId", "robotName", "manufacturer", "serialNumber", "version")
SELECT "id", '한나루 ' || n || '호', 'hannaru', 'HNR-' || lpad(n::text, 3, '0'), 1
FROM "sites", generate_series(1, 10) AS n WHERE "siteCode" = 'SIM-A'
ON CONFLICT ("manufacturer", "serialNumber") DO NOTHING;

-- Not simulated yet, so it stays offline.
INSERT INTO "robots" ("siteId", "robotName", "manufacturer", "serialNumber", "version")
SELECT "id", '한나루 11호', 'hannaru', 'HNR-011', 1 FROM "sites" WHERE "siteCode" = 'SIM-B'
ON CONFLICT ("manufacturer", "serialNumber") DO NOTHING;
