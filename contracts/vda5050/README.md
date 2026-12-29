# VDA 5050 schemas

`schemas/` holds the official JSON schemas of VDA 5050 **3.0.1**, copied unchanged from
https://github.com/VDA5050/VDA5050/tree/3.0.1/json_schemas (MIT licence, see `LICENSE.txt`).

Do not edit them. The API validates every incoming message and every command it sends against
them, and the simulator's tests validate every message it sends. Topics: `vda5050/v3/{manufacturer}/{serialNumber}/{topic}`.
