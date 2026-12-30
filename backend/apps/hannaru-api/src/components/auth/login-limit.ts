import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

const MAX_FAILURES = 10;
const WINDOW_SECONDS = 15 * 60;

/**
 * Stops one address from guessing passwords. Counted per address and not per member, because otherwise anybody could lock
 * a member out by typing wrong passwords. Kept in memory: there is one API, and a restart may forget the failures.
 */
@Injectable()
export class LoginLimit {
	private readonly failures = new Map<string, { count: number; endsAt: number }>();

	/** Counts the attempt as failed before the password is checked, so that many at the same moment do not slip through. */
	public begin(address: string): void {
		const now = Date.now();
		for (const [key, { endsAt }] of this.failures) if (endsAt <= now) this.failures.delete(key);
		const entry = this.failures.get(address) ?? { count: 0, endsAt: now + WINDOW_SECONDS * 1000 };
		if (entry.count >= MAX_FAILURES) {
			throw new HttpException(
				{ code: 'TOO_MANY_ATTEMPTS', message: 'Too many failed logins from this address' },
				HttpStatus.TOO_MANY_REQUESTS,
			);
		}
		entry.count += 1;
		this.failures.set(address, entry);
	}

	/** Takes back only this attempt. Earlier failures stay, or one known password would allow endless guessing. */
	public succeed(address: string): void {
		const entry = this.failures.get(address);
		if (entry) entry.count -= 1;
	}
}
