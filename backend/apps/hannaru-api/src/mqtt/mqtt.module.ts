import { Module } from '@nestjs/common';
import { MissionModule } from '../components/mission/mission.module.js';
import { RobotModule } from '../components/robot/robot.module.js';
import { SocketModule } from '../socket/socket.module.js';
import { MqttConnectionModule } from './mqtt-connection.module.js';
import { MqttService } from './mqtt.service.js';

@Module({ imports: [MqttConnectionModule, RobotModule, MissionModule, SocketModule], providers: [MqttService] })
export class MqttModule {}
