"""The simulated robot: where it is, and the VDA 5050 messages that describe it.

Nothing here touches the network, so it can be tested without a broker.
"""

import math
from dataclasses import dataclass, field
from datetime import datetime, timezone

VDA_VERSION = "3.0.1"

Point = tuple[float, float]

# A closed patrol loop along the lanes of the demo yard, in metres (x right, y up).
# It must stay on the lanes of site SIM-A in backend/apps/hannaru-api/src/database/seed.sql.
PATROL: list[Point] = [(6, 4), (42.5, 4), (42.5, 23.5), (77.5, 23.5), (77.5, 44), (114, 44), (114, 4)]


def timestamp() -> str:
    """ISO 8601 in UTC with milliseconds, as VDA 5050 asks."""
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


@dataclass
class Robot:
    manufacturer: str
    serial_number: str
    map_id: str
    route: list[Point] = field(default_factory=lambda: list(PATROL))
    speed: float = 2.0  # m/s
    battery: float = 100.0  # percent
    charging: bool = False

    def __post_init__(self) -> None:
        self.x, self.y = self.route[0]
        self.theta = 0.0
        self._target = 1
        # VDA 5050 counts messages separately for every topic.
        self._header_ids: dict[str, int] = {}

    def topic(self, name: str) -> str:
        return f"vda5050/v3/{self.manufacturer}/{self.serial_number}/{name}"

    def step(self, seconds: float) -> None:
        """Move along the route, or charge while the battery is low."""
        if self.charging:
            self.battery = min(100.0, self.battery + 1.0 * seconds)
            self.charging = self.battery < 90.0
            return

        left = self.speed * seconds
        while left > 0:
            target_x, target_y = self.route[self._target]
            dx, dy = target_x - self.x, target_y - self.y
            distance = math.hypot(dx, dy)
            if distance > 0:
                self.theta = math.atan2(dy, dx)
            if distance > left:
                self.x += dx / distance * left
                self.y += dy / distance * left
                break
            self.x, self.y = target_x, target_y
            left -= distance
            self._target = (self._target + 1) % len(self.route)

        self.battery = max(0.0, self.battery - 0.05 * seconds)
        self.charging = self.battery <= 20.0

    def connection(self, state: str) -> dict:
        return self._header("connection") | {"connectionState": state}

    def state(self) -> dict:
        return self._header("state") | {
            # No order yet: the robot patrols by itself until missions exist (Stage 1a).
            "orderId": "",
            "orderUpdateId": 0,
            "lastNodeId": "",
            "lastNodeSequenceId": 0,
            "nodeStates": [],
            "edgeStates": [],
            "actionStates": [],
            "instantActionStates": [],
            "driving": not self.charging,
            "mobileRobotPosition": {
                "x": round(self.x, 3),
                "y": round(self.y, 3),
                "theta": round(self.theta, 4),
                "mapId": self.map_id,
                "localized": True,
            },
            "powerSupply": {"stateOfCharge": round(self.battery, 1), "charging": self.charging},
            "operatingMode": "AUTOMATIC",
            "errors": [],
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
