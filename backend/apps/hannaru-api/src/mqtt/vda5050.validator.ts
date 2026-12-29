import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ValidateFunction } from 'ajv';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { default as addFormats } from 'ajv-formats';
import type { VdaConnection, VdaInstantActions, VdaOrder, VdaState } from '../libs/types/vda5050.js';

export const VDA_VERSION = '3.0.1';

export type VdaMessage = { topic: 'state'; body: VdaState } | { topic: 'connection'; body: VdaConnection };

/** What we send to robots, by topic. */
export interface VdaCommands {
	order: VdaOrder;
	instantActions: VdaInstantActions;
}

// The commands in package.json start in backend/. A container can set another place.
const SCHEMA_DIR = resolve(process.env.VDA5050_SCHEMA_DIR ?? '../contracts/vda5050/schemas');

// `strict` is off because the official schemas carry extra keywords such as `subtopic`.
const ajv = new Ajv2020({ strict: false });
addFormats.default(ajv);

const compile = (name: string): ValidateFunction =>
	ajv.compile(JSON.parse(readFileSync(resolve(SCHEMA_DIR, `${name}.schema.json`), 'utf8')));

const validators: Record<string, ValidateFunction> = { state: compile('state'), connection: compile('connection') };

const commandValidators: Record<keyof VdaCommands, ValidateFunction> = {
	order: compile('order'),
	instantActions: compile('instantActions'),
};

/** Throws when one of our own messages is not valid VDA 5050. */
export const checkCommand = (topic: keyof VdaCommands, message: unknown): void => {
	const validate = commandValidators[topic];
	if (!validate(message)) throw new Error(ajv.errorsText(validate.errors));
};

/** Reads a message from a robot. Throws when it is not valid VDA 5050, or speaks for another robot. */
export const parseMessage = (path: string, payload: Buffer): VdaMessage => {
	const [, , manufacturer, serialNumber, topic] = path.split('/');
	const validate = validators[topic];
	if (!validate) throw new Error('unknown topic');

	const body = JSON.parse(payload.toString()) as VdaState & VdaConnection;
	if (!validate(body)) throw new Error(ajv.errorsText(validate.errors));
	if (body.manufacturer !== manufacturer || body.serialNumber !== serialNumber) {
		throw new Error('the header names another robot than the topic');
	}
	return { topic, body } as VdaMessage;
};
