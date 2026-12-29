const REQUIRED = [
	'POSTGRES_HOST',
	'POSTGRES_PORT',
	'POSTGRES_USER',
	'POSTGRES_PASSWORD',
	'POSTGRES_DB',
	'MQTT_URL',
	'WEB_ORIGIN',
];

/** Stops the start with one clear message instead of failing later on the first query. */
export const validateEnv = (env: Record<string, unknown>): Record<string, unknown> => {
	const missing = REQUIRED.filter((name) => !env[name]);
	if (missing.length) throw new Error(`Missing in .env: ${missing.join(', ')}. See .env.example.`);
	return env;
};
