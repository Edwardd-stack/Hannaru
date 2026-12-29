import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { ServerOptions } from 'socket.io';

/** Socket.IO checks the browser's origin itself, so it needs the same rule as HTTP. */
class SocketAdapter extends IoAdapter {
	constructor(
		app: INestApplication,
		private readonly origin: string,
	) {
		super(app);
	}

	createIOServer(port: number, options?: ServerOptions) {
		return super.createIOServer(port, { ...options, cors: { origin: this.origin } } as ServerOptions);
	}
}

/** Everything `main.ts` and the end-to-end tests must set up in the same way. */
export const setupApp = (app: INestApplication): void => {
	const origin = app.get(ConfigService).getOrThrow<string>('WEB_ORIGIN');
	app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
	app.enableCors({ origin });
	app.useWebSocketAdapter(new SocketAdapter(app, origin));
	app.enableShutdownHooks();
};
