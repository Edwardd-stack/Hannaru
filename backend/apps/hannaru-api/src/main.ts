import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { setupApp } from './app.setup.js';

const app = await NestFactory.create(AppModule);
setupApp(app);
// Only this machine can reach the API unless API_HOST says otherwise.
await app.listen(process.env.API_PORT ?? 3007, process.env.API_HOST ?? '127.0.0.1');
