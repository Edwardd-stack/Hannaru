import copy
import json
import math
import os
from pathlib import Path

import pytest
from jsonschema import Draft202012Validator

from simulator.robot import Robot, fleet

SCHEMAS = Path(os.environ.get("CONTRACTS_DIR", "/contracts")) / "schemas"


def validator(name: str) -> Draft202012Validator:
    schema = json.loads((SCHEMAS / f"{name}.schema.json").read_text())
    return Draft202012Validator(schema, format_checker=Draft202012Validator.FORMAT_CHECKER)


STATE = validator("state")


def make_order(order_id: str = "mission-1") -> dict:
    """From the start 20 m to the right, pick, then 10 m up and drop."""
    places = [("start", 6, 4, None), ("A1", 26, 4, "pick"), ("B1", 26, 14, "drop")]
    order = {
        "headerId": 0,
        "timestamp": "2026-12-30T00:00:00.000Z",
        "version": "3.0.1",
        "manufacturer": "hannaru",
        "serialNumber": "HNR-001",
        "orderId": order_id,
        "orderUpdateId": 0,
        "nodes": [
            {
                "nodeId": name,
                "sequenceId": 2 * i,
                "released": True,
                "nodePosition": {"x": x, "y": y, "mapId": "SIM-A"},
                "actions": [{"actionType": action, "actionId": f"{order_id}:{action}", "blockingType": "HARD"}]
                if action
                else [],
            }
            for i, (name, x, y, action) in enumerate(places)
        ],
        "edges": [
            {"edgeId": f"edge-{i}", "sequenceId": 2 * i + 1, "released": True, "actions": []} for i in range(2)
        ],
    }
    validator("order").validate(order)
    return order


@pytest.fixture
def robot() -> Robot:
    return Robot("hannaru", "HNR-001", "SIM-A")


def error_of(robot: Robot) -> str | None:
    state = robot.state()
    STATE.validate(state)
    return state["errors"][0]["errorType"] if state["errors"] else None


def test_connection_messages_match_the_official_schema(robot: Robot) -> None:
    for state in ("ONLINE", "OFFLINE", "CONNECTION_BROKEN"):
        validator("connection").validate(robot.connection(state))


def test_header_ids_count_up_separately_for_each_topic(robot: Robot) -> None:
    assert [robot.state()["headerId"] for _ in range(3)] == [0, 1, 2]
    assert robot.connection("ONLINE")["headerId"] == 0


def test_stands_still_without_an_order(robot: Robot) -> None:
    robot.step(60)
    assert (robot.x, robot.y, robot.battery) == (6, 4, 100)
    state = robot.state()
    assert (state["orderId"], state["driving"]) == ("", False)


def test_carries_out_an_order_from_the_first_node_to_the_last(robot: Robot) -> None:
    robot.receive_order(make_order())
    state = robot.state()
    assert state["orderId"] == "mission-1"
    assert [node["nodeId"] for node in state["nodeStates"]] == ["start", "A1", "B1"]
    assert [action["actionStatus"] for action in state["actionStates"]] == ["WAITING", "WAITING"]

    robot.step(5)  # 10 m
    assert (robot.x, robot.y, robot.theta) == (pytest.approx(16), 4, 0)
    state = robot.state()
    assert (state["driving"], state["lastNodeId"], len(state["edgeStates"])) == (True, "start", 2)

    robot.step(6)  # 5 s to A1, then 1 s of picking
    state = robot.state()
    assert (state["driving"], state["lastNodeId"], state["loads"]) == (False, "A1", [])
    assert [action["actionStatus"] for action in state["actionStates"]] == ["RUNNING", "WAITING"]

    robot.step(3)  # 2 s of picking, then 2 m up
    assert (robot.x, robot.y) == (26, pytest.approx(6))
    assert robot.theta == pytest.approx(math.pi / 2)
    assert robot.state()["loads"]

    robot.step(100)
    state = robot.state()
    STATE.validate(state)
    assert (robot.x, robot.y) == (26, 14)
    assert (state["orderId"], state["nodeStates"], state["edgeStates"]) == ("mission-1", [], [])
    assert [action["actionStatus"] for action in state["actionStates"]] == ["FINISHED", "FINISHED"]
    assert (state["driving"], state["loads"]) == (False, [])


def test_small_and_large_steps_end_at_the_same_place(robot: Robot) -> None:
    other = Robot("hannaru", "HNR-002", "SIM-A")
    robot.receive_order(make_order())
    other.receive_order(make_order())
    robot.step(14)
    for _ in range(28):
        other.step(0.5)
    assert (other.x, other.y) == pytest.approx((robot.x, robot.y))
    assert other.battery == pytest.approx(robot.battery)


def test_ignores_the_same_order_when_it_arrives_twice(robot: Robot) -> None:
    robot.receive_order(make_order())
    robot.step(5)
    robot.receive_order(make_order() | {"headerId": 1})
    assert error_of(robot) is None
    assert robot.x == pytest.approx(16)
    robot.step(100)
    robot.receive_order(make_order())  # also after the end: the load is not carried twice
    assert not robot.busy


def test_refuses_another_order_while_one_is_active_and_finishes_the_first(robot: Robot) -> None:
    robot.receive_order(make_order())
    robot.step(5)
    robot.receive_order(make_order("mission-2"))
    assert error_of(robot) == "OTHER_ORDER_ACTIVE"
    assert robot.state()["errors"][0]["errorReferences"] == [
        {"referenceKey": "orderId", "referenceValue": "mission-2"}
    ]
    assert robot.state()["orderId"] == "mission-1"
    robot.step(100)
    assert (robot.x, robot.y) == (26, 14)


def test_refuses_orders_that_it_cannot_carry_out(robot: Robot) -> None:
    far, other_map, lift, changed, unreleased = (make_order() for _ in range(5))
    far["nodes"][0]["nodePosition"]["x"] = 7.5
    other_map["nodes"][2]["nodePosition"]["mapId"] = "SIM-B"
    lift["nodes"][1]["actions"][0]["actionType"] = "lift"
    unreleased["nodes"][2]["released"] = False

    for order, error in [
        (far, "START_NODE_OUT_OF_RANGE"),
        (other_map, "START_NODE_OUT_OF_RANGE"),
        (lift, "INVALID_ORDER_ACTION"),
        (unreleased, "VALIDATION_FAILURE"),
        ({"orderId": "broken"}, "VALIDATION_FAILURE"),
        ([], "VALIDATION_FAILURE"),
        (make_order() | {"nodes": []}, "VALIDATION_FAILURE"),
        (make_order() | {"edges": []}, "VALIDATION_FAILURE"),
    ]:
        robot.receive_order(copy.deepcopy(order))
        assert error_of(robot) == error
        assert (robot.state()["orderId"], robot.busy) == ("", False)

    robot.receive_order(make_order())
    assert error_of(robot) is None  # a new order clears the error
    changed["nodes"][2]["nodePosition"]["x"] = 50
    robot.receive_order(changed)
    assert error_of(robot) == "SAME_ORDER_UPDATE_ID"


def test_stops_to_charge_when_the_battery_is_low_and_then_goes_on(robot: Robot) -> None:
    robot.receive_order(make_order())
    robot.battery = 20.01
    robot.step(1)
    assert robot.charging
    place = (robot.x, robot.y)
    robot.step(10)
    assert (robot.x, robot.y) == place
    assert robot.state()["driving"] is False
    robot.step(100)
    assert not robot.charging
    robot.step(100)
    assert (robot.x, robot.y) == (26, 14)


def cancel(robot: Robot, order_id: str = "mission-1", action_id: str = "cancel-1", action_type: str = "cancelOrder") -> str:
    """Sends the instant action and returns its state."""
    message = {
        "headerId": 0,
        "timestamp": "2026-12-30T00:00:00.000Z",
        "version": "3.0.1",
        "manufacturer": "hannaru",
        "serialNumber": "HNR-001",
        "actions": [
            {
                "actionType": action_type,
                "actionId": action_id,
                "blockingType": "NONE",
                "actionParameters": [{"key": "orderId", "value": order_id}],
            }
        ],
    }
    validator("instantActions").validate(message)
    robot.receive_instant_actions(message)
    return cancel_status(robot, action_id)


def cancel_status(robot: Robot, action_id: str = "cancel-1") -> str:
    state = robot.state()
    STATE.validate(state)
    [status] = [a["actionStatus"] for a in state["instantActionStates"] if a["actionId"] == action_id]
    return status


def statuses(robot: Robot) -> list[str]:
    return [action["actionStatus"] for action in robot.state()["actionStates"]]


def test_cancels_on_the_way_and_stops_at_the_next_node(robot: Robot) -> None:
    robot.receive_order(make_order())
    robot.step(5)  # 10 m before A1
    assert cancel(robot) == "RUNNING"
    assert statuses(robot) == ["FAILED", "FAILED"]
    state = robot.state()
    assert [node["nodeId"] for node in state["nodeStates"]] == ["A1"]
    assert ([edge["edgeId"] for edge in state["edgeStates"]], state["driving"]) == (["edge-0"], True)

    assert cancel(robot) == "RUNNING"  # the same message twice
    robot.receive_order(make_order("mission-2"))
    assert error_of(robot) == "OTHER_ORDER_ACTIVE"  # not free before it stands

    robot.step(100)
    assert cancel_status(robot) == "FINISHED"
    state = robot.state()
    assert (robot.x, robot.y, state["loads"], state["driving"]) == (26, 4, [], False)
    assert (state["orderId"], state["nodeStates"], state["edgeStates"]) == ("mission-1", [], [])

    order = make_order("mission-2")
    order["nodes"], order["edges"] = order["nodes"][1:], order["edges"][1:]
    for i, part in enumerate([order["nodes"][0], order["edges"][0], order["nodes"][1]]):
        part["sequenceId"] = i
    robot.receive_order(order)
    assert error_of(robot) is None
    robot.step(100)
    assert (robot.x, robot.y, statuses(robot)) == (26, 14, ["FINISHED", "FINISHED"])


def test_cancels_at_once_when_it_stands_at_a_node(robot: Robot) -> None:
    robot.receive_order(make_order())
    robot.step(13)  # the pick has just ended
    assert (robot.x, robot.y) == (26, 4)
    assert cancel(robot) == "FINISHED"
    assert statuses(robot) == ["FINISHED", "FAILED"]
    robot.step(100)
    assert (robot.x, robot.y) == (26, 4)


def test_finishes_a_pick_or_drop_that_has_begun(robot: Robot) -> None:
    robot.receive_order(make_order())
    robot.step(11)  # 1 s into the pick
    assert cancel(robot) == "RUNNING"
    assert statuses(robot) == ["RUNNING", "FAILED"]
    robot.step(2)
    assert (cancel_status(robot), statuses(robot)) == ("FINISHED", ["FINISHED", "FAILED"])
    assert robot.state()["loads"]


def test_charging_does_not_delay_the_end_of_a_cancellation(robot: Robot) -> None:
    robot.receive_order(make_order())
    robot.battery = 20.48
    robot.step(9)  # 2 m before A1; the battery gets low at A1
    assert cancel(robot) == "RUNNING"
    robot.step(1)
    assert robot.charging
    assert cancel_status(robot) == "FINISHED"


def test_refuses_to_cancel_what_it_does_not_do(robot: Robot) -> None:
    assert cancel(robot) == "FAILED"
    assert error_of(robot) == "NO_ORDER_TO_CANCEL"
    assert robot.state()["errors"][0]["errorReferences"] == [{"referenceKey": "actionId", "referenceValue": "cancel-1"}]

    robot.receive_order(make_order())
    assert error_of(robot) is None
    assert cancel(robot, "mission-9", "cancel-2") == "FAILED"
    assert cancel(robot, "mission-1", "jump-1", "jump") == "FAILED"
    assert error_of(robot) == "INVALID_INSTANT_ACTION"
    for broken in ([], {}, {"actions": [{}]}, {"actions": [{"actionId": "x", "actionType": "y", "actionParameters": 1}]}):
        robot.receive_instant_actions(broken)
        assert error_of(robot) == "VALIDATION_FAILURE"

    robot.step(100)
    assert statuses(robot) == ["FINISHED", "FINISHED"]  # none of this touched the order
    assert cancel(robot, action_id="cancel-3") == "FAILED"  # too late


def test_a_fleet_gets_one_robot_for_every_start_with_counted_serial_numbers() -> None:
    robots = fleet("hannaru", "HNR-009", "SIM-A", "6,4 42.5,23.5", 2)
    assert [(robot.serial_number, robot.x, robot.y) for robot in robots] == [("HNR-009", 6, 4), ("HNR-010", 42.5, 23.5)]
    assert [robot.serial_number for robot in fleet("hannaru", "solo", "SIM-A", "6,4", 2)] == ["solo"]
    for serial, starts in (("solo", "6,4 7,4"), ("HNR-001", ""), ("HNR-001", "6 4")):
        with pytest.raises(ValueError):
            fleet("hannaru", serial, "SIM-A", starts, 2)
