import type { Member } from '../member/member';
import type { Mission } from '../mission/mission';

export interface AuditLog {
	id: string;
	member: Pick<Member, 'id' | 'memberName' | 'loginId'>;
	/** The name of the mutation. */
	command: string;
	/** What the member asked for, as it was sent. */
	input: { robotId: string | null; pickup: string | null; dropoff: string | null };
	/** As it is now. */
	mission: Pick<Mission, 'id' | 'pickup' | 'dropoff' | 'missionStatus'> | null;
	/** OK or the code of the refusal. Null when the end is not known. */
	result: string | null;
	createdAt: string;
}
