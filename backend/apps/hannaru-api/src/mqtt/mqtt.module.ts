import { Module } from '@nestjs/common';
import { RobotModule } from '../components/robot/robot.module.js';
import { SocketModule } from '../socket/socket.module.js';
import { MqttService } from './mqtt.service.js';

@Module({ imports: [RobotModule, SocketModule], providers: [MqttService] })
export class MqttModule {}
