import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { ServerOptions } from 'socket.io';

/**
 * CORS does not cover WebSocket, so the origin is checked here. Without this, a page of another origin on the same
 * site could open a connection with the member's cookie. Programs outside a browser send no origin.
 */
class SocketAdapter extends IoAdapter {
	constructor(
		app: INestApplication,
		private readonly origin: string,
	) {
		super(app);
	}

	createIOServer(port: number, options?: ServerOptions) {
		return super.createIOServer(port, {
			...options,
			allowRequest: ({ headers }, decide) => decide(null, !headers.origin || headers.origin === this.origin),
		} as ServerOptions);
	}
}

/** Everything `main.ts` and the end-to-end tests must set up in the same way. */
export const setupApp = (app: INestApplication): void => {
	const config = app.get(ConfigService);
	const origin = config.getOrThrow<string>('WEB_ORIGIN');
	// Behind a proxy the address of the visitor is in a header. Without a proxy anybody could write that header.
	app
		.getHttpAdapter()
		.getInstance()
		.set('trust proxy', Number(config.get('PROXY_HOPS') ?? 0));
	app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
	app.enableCors({ origin, credentials: true });
	app.useWebSocketAdapter(new SocketAdapter(app, origin));
	app.enableShutdownHooks();
};
