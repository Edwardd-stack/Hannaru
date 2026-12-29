import json
import math
import os
from pathlib import Path

import pytest
from jsonschema import Draft202012Validator

from simulator.robot import Robot

SCHEMAS = Path(os.environ.get("CONTRACTS_DIR", "/contracts")) / "schemas"


def validator(name: str) -> Draft202012Validator:
    schema = json.loads((SCHEMAS / f"{name}.schema.json").read_text())
    return Draft202012Validator(schema, format_checker=Draft202012Validator.FORMAT_CHECKER)


@pytest.fixture
def robot() -> Robot:
    return Robot("hannaru", "HNR-001", "SIM-A")


def test_messages_match_the_official_schemas(robot: Robot) -> None:
    robot.step(0.5)
    validator("state").validate(robot.state())
    for state in ("ONLINE", "OFFLINE", "CONNECTION_BROKEN"):
        validator("connection").validate(robot.connection(state))


def test_header_ids_count_up_separately_for_each_topic(robot: Robot) -> None:
    assert [robot.state()["headerId"] for _ in range(3)] == [0, 1, 2]
    assert robot.connection("ONLINE")["headerId"] == 0


def test_moves_at_its_speed_and_turns_at_a_corner(robot: Robot) -> None:
    robot.step(10)  # 20 m along the first lane
    assert (robot.x, robot.y) == pytest.approx((26, 4))
    assert robot.theta == 0
    robot.step(10)  # 16.5 m to the corner, then 3.5 m up
    assert (robot.x, robot.y) == pytest.approx((42.5, 7.5))
    assert robot.theta == pytest.approx(math.pi / 2)


def test_returns_to_the_start_after_one_loop(robot: Robot) -> None:
    corners = robot.route + robot.route[:1]
    length = sum(math.dist(a, b) for a, b in zip(corners, corners[1:]))
    robot.step(length / robot.speed)
    assert (robot.x, robot.y) == pytest.approx(robot.route[0], abs=1e-6)


def test_stops_to_charge_when_the_battery_is_low(robot: Robot) -> None:
    robot.battery = 20.01
    robot.step(1)
    assert robot.charging
    place = (robot.x, robot.y)
    robot.step(10)
    assert (robot.x, robot.y) == place
    assert robot.state()["driving"] is False
    robot.step(100)
    assert not robot.charging
