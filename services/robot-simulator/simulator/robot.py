"""The simulated robot: what it does with an order, and the VDA 5050 messages that describe it.

Nothing here touches the network, so it can be tested without a broker.
"""

import math
from dataclasses import dataclass
from datetime import datetime, timezone

VDA_VERSION = "3.0.1"
SUPPORTED_ACTIONS = ("pick", "drop")
ACTION_SECONDS = 3.0
START_TOLERANCE = 1.0  # metres between the robot and the first node of an order

Point = tuple[float, float]


def timestamp() -> str:
    """ISO 8601 in UTC with milliseconds, as VDA 5050 asks."""
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


class Rejected(Exception):
    """An order that the robot does not take. The names of the errors come from VDA 5050, table 9."""

    def __init__(self, error_type: str, description: str, **references: object) -> None:
        super().__init__(description)
        self.error = {
            "errorType": error_type,
            "errorLevel": "WARNING",
            "errorDescription": description,
            "errorReferences": [{"referenceKey": k, "referenceValue": str(v)} for k, v in references.items()],
        }


@dataclass
class Robot:
    """Stands still until it gets an order. Then it drives from node to node and picks and drops on the way."""

    manufacturer: str
    serial_number: str
    map_id: str
    start: Point = (6.0, 4.0)
    speed: float = 2.0  # m/s
    battery: float = 100.0  # percent
    charging: bool = False

    def __post_init__(self) -> None:
        self.x, self.y = self.start
        self.theta = 0.0
        self.loaded = False
        # VDA 5050 counts messages separately for every topic.
        self._header_ids: dict[str, int] = {}
        # The order, and what is left of it.
        self._order: dict | None = None
        self._nodes: list[dict] = []
        self._edges: list[dict] = []
        self._actions: list[dict] = []  # the action states of the whole order
        self._to_run: list[dict] = []  # the actions of the node where the robot stands
        self._action_left = 0.0
        self._last_node = {"nodeId": "", "sequenceId": 0}
        self._error: dict | None = None

    def topic(self, name: str) -> str:
        return f"vda5050/v3/{self.manufacturer}/{self.serial_number}/{name}"

    @property
    def busy(self) -> bool:
        return bool(self._nodes or self._to_run)

    @property
    def driving(self) -> bool:
        return bool(self._nodes) and not self._to_run and not self.charging

    def receive_order(self, order: object) -> None:
        """Takes the order, or keeps the reason for the refusal in the state until a new order is taken."""
        try:
            self._check(order)
        except Rejected as rejected:
            self._error = rejected.error
            return
        if self._order is not None and order["orderId"] == self._order["orderId"]:
            return  # The same order once more. MQTT may deliver twice.

        self._order = order
        self._nodes = list(order["nodes"])
        self._edges = list(order["edges"])
        self._actions = [
            {"actionId": action["actionId"], "actionType": action["actionType"], "actionStatus": "WAITING"}
            for node in self._nodes
            for action in node["actions"]
        ]
        self._error = None

    def _check(self, order: object) -> None:
        order_id = order.get("orderId", "") if isinstance(order, dict) else ""
        try:
            nodes, edges = order["nodes"], order["edges"]
            first = nodes[0]["nodePosition"]
            actions = [action for part in nodes + edges for action in part["actions"]]
            update_id = order["orderUpdateId"]
            complete = (
                bool(order_id)
                and all(part["released"] for part in nodes + edges)
                and [node["sequenceId"] for node in nodes] == list(range(0, 2 * len(nodes), 2))
                and [edge["sequenceId"] for edge in edges] == list(range(1, 2 * len(nodes) - 1, 2))
                and all(math.isfinite(node["nodePosition"][axis]) for node in nodes for axis in "xy")
            )
            unsupported = [a["actionId"] for a in actions if a["actionType"] not in SUPPORTED_ACTIONS]
            unsupported += [action["actionId"] for edge in edges for action in edge["actions"]]
            distance = math.hypot(first["x"] - self.x, first["y"] - self.y)
            same_map = all(node["nodePosition"]["mapId"] == self.map_id for node in nodes)
        except (AttributeError, IndexError, KeyError, TypeError):
            raise Rejected("VALIDATION_FAILURE", "The order is not complete", orderId=order_id) from None

        if self._order is not None and order_id == self._order["orderId"]:
            if (update_id, nodes, edges) != tuple(self._order[key] for key in ("orderUpdateId", "nodes", "edges")):
                raise Rejected(
                    "SAME_ORDER_UPDATE_ID", "The order cannot be changed", orderId=order_id, orderUpdateId=update_id
                )
            return
        if not complete:
            raise Rejected("VALIDATION_FAILURE", "Nodes and edges must alternate and be released", orderId=order_id)
        if self.busy:
            raise Rejected("OTHER_ORDER_ACTIVE", "Another order is not finished", orderId=order_id)
        if unsupported:
            raise Rejected("INVALID_ORDER_ACTION", "The robot can only pick and drop on nodes", actionId=unsupported[0])
        if not same_map or distance > START_TOLERANCE:
            raise Rejected("START_NODE_OUT_OF_RANGE", "The robot is not at the first node", orderId=order_id)

    def step(self, seconds: float) -> None:
        """Works on the order for a while, or charges when the battery is low."""
        left = seconds
        while left > 1e-9:
            if self.charging:
                self.battery = min(100.0, self.battery + 1.0 * left)
                self.charging = self.battery < 90.0
                return
            if self._to_run:
                left = self._run_action(left)
            elif self._nodes:
                left = self._drive(left)
            else:
                return

    def _run_action(self, left: float) -> float:
        action = self._to_run[0]
        state = next(state for state in self._actions if state["actionId"] == action["actionId"])
        if state["actionStatus"] == "WAITING":
            state["actionStatus"] = "RUNNING"
            self._action_left = ACTION_SECONDS
        used = min(left, self._action_left)
        self._action_left -= used
        if self._action_left <= 1e-9:
            state["actionStatus"] = "FINISHED"
            self.loaded = action["actionType"] == "pick"
            self._to_run.pop(0)
        return left - used

    def _drive(self, left: float) -> float:
        node = self._nodes[0]
        target = node["nodePosition"]
        dx, dy = target["x"] - self.x, target["y"] - self.y
        distance = math.hypot(dx, dy)
        used = min(left, distance / self.speed)
        if distance > 0:
            self.theta = math.atan2(dy, dx)
        if distance > self.speed * left:
            self.x += dx / distance * self.speed * left
            self.y += dy / distance * self.speed * left
        else:
            self.x, self.y = target["x"], target["y"]
            self._nodes.pop(0)
            self._edges = [edge for edge in self._edges if edge["sequenceId"] > node["sequenceId"]]
            self._last_node = node
            self._to_run = list(node["actions"])
        self.battery = max(0.0, self.battery - 0.05 * used)
        self.charging = self.battery <= 20.0
        return left - used

    def connection(self, state: str) -> dict:
        return self._header("connection") | {"connectionState": state}

    def state(self) -> dict:
        return self._header("state") | {
            "orderId": self._order["orderId"] if self._order else "",
            "orderUpdateId": self._order["orderUpdateId"] if self._order else 0,
            "lastNodeId": self._last_node["nodeId"],
            "lastNodeSequenceId": self._last_node["sequenceId"],
            "nodeStates": [{key: node[key] for key in ("nodeId", "sequenceId", "released")} for node in self._nodes],
            "edgeStates": [{key: edge[key] for key in ("edgeId", "sequenceId", "released")} for edge in self._edges],
            "actionStates": [dict(action) for action in self._actions],
            "instantActionStates": [],
            "loads": [{"loadType": "SIMULATED"}] if self.loaded else [],
            "driving": self.driving,
            "mobileRobotPosition": {
                "x": round(self.x, 3),
                "y": round(self.y, 3),
                "theta": round(self.theta, 4),
                "mapId": self.map_id,
                "localized": True,
            },
            "powerSupply": {"stateOfCharge": round(self.battery, 1), "charging": self.charging},
            "operatingMode": "AUTOMATIC",
            "errors": [self._error] if self._error else [],
            "safetyState": {"activeEmergencyStop": "NONE", "fieldViolation": False},
        }

    def _header(self, topic: str) -> dict:
        header_id = self._header_ids.get(topic, 0)
        self._header_ids[topic] = header_id + 1
        return {
            "headerId": header_id,
            "timestamp": timestamp(),
            "version": VDA_VERSION,
            "manufacturer": self.manufacturer,
            "serialNumber": self.serial_number,
        }
