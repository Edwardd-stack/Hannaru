import { ApolloDriver, type ApolloDriverConfig } from '@nestjs/apollo';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GraphQLModule } from '@nestjs/graphql';
import { ComponentsModule } from './components/components.module.js';
import { DatabaseModule } from './database/database.module.js';
import { validateEnv } from './libs/env.js';
import { MqttModule } from './mqtt/mqtt.module.js';
import { SocketModule } from './socket/socket.module.js';

@Module({
	imports: [
		// One .env for the whole repository, shared with docker compose.
		ConfigModule.forRoot({ isGlobal: true, envFilePath: '../.env', validate: validateEnv }),
		GraphQLModule.forRoot<ApolloDriverConfig>({
			driver: ApolloDriver,
			autoSchemaFile: true,
			graphiql: process.env.NODE_ENV !== 'production',
		}),
		DatabaseModule,
		ComponentsModule,
		SocketModule,
		MqttModule,
	],
})
export class AppModule {}
