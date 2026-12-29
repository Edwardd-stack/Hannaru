const REQUIRED = [
	'POSTGRES_HOST',
	'POSTGRES_PORT',
	'POSTGRES_USER',
	'POSTGRES_PASSWORD',
	'POSTGRES_DB',
	'MQTT_URL',
	'WEB_ORIGIN',
	'JWT_SECRET',
];

/** Stops the start with one clear message instead of failing later on the first query. */
export const validateEnv = (env: Record<string, unknown>): Record<string, unknown> => {
	const missing = REQUIRED.filter((name) => !env[name]);
	if (missing.length) throw new Error(`Missing in .env: ${missing.join(', ')}. See .env.example.`);
	if (String(env.JWT_SECRET).length < 32) throw new Error('JWT_SECRET in .env must have at least 32 characters.');
	return env;
};
