# Load measurements

`npm --prefix backend run load -- [robots] [seconds] [browsers]` starts the built API with an empty database of its own,
simulated robots that get a new mission as soon as one ends, and Socket.IO clients in place of browsers. It removes
everything at the end. Stop the development API and simulator first, because the broker is shared.

## 2026-12-30

A laptop (Intel i9-9880H, macOS, Docker Desktop) ran everything at once: robots, broker, database, API and clients. The
figures compare one state of the code with another. They say nothing about a server or about real robots and networks.

Every robot reports twice a second. Three clients watched the same site.

| | 10 robots, 60 s | 50 robots, 30 s | 100 robots, 30 s |
|---|---|---|---|
| Reports a second | 20 | 100 | 200 |
| Reports that did not reach a client | 0 of 3,597 | 0 of 8,994 | 0 of 17,991 |
| Broker to client, median | 5.1 ms | 3.8 ms | 10.8 ms |
| Broker to client, 95 % | 6.9 ms | 20.4 ms | 33.3 ms |
| Broker to client, slowest | 9.8 ms | 95.9 ms | 132.9 ms |
| Create or assign a mission, 95 % | 112 ms | 291 ms | 580 ms |
| API, of one processor core | 6 % | 13 % | 19 % |
| API, memory | 162 MB | 203 MB | 235 MB |
| PostgreSQL, of one processor core | 3 % | 12 % | 25 % |

- "Broker to client" is the time from the moment the script gets a report from the broker to the moment a client gets it
  from the API. Drawing it in the browser is not included.
- Most missions are created and assigned in the first second, for all robots at once, so the times of the commands show a
  peak and not everyday use.

## The limit

| | 125 robots, 15 s | 150 robots, 15 s |
|---|---|---|
| Reports a second | 250 | 299 |
| Reports that did not reach a client within 3 s | 0 of 11,250 | 426 of 13,479 |
| Broker to client, median | 11.5 ms | 3,110 ms |
| Broker to client, 95 % | 61.5 ms | 3,503 ms |
| API and PostgreSQL, of one processor core | 21 % and 26 % | 23 % and 26 % |

So the limit on this laptop lies between 125 and 150 robots. Above it the API falls further and further behind. With 300
robots (600 reports a second) it saved about 250 reports a second, and the measurement stopped because not every robot
came online in time. The API used about 20 % of a core and PostgreSQL 34 %, so the processor is not what holds it back.
The likely cause is in the code: the API handles one message at a time and waits for the database each time, which keeps
the messages of a robot in order.

Messages of different robots could be handled side by side, as long as those of one robot stay in order. That is work for
stage 2b, where 100 robots are the goal. Ten robots use less than a tenth of the limit.
