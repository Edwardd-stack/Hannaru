import { useState } from 'react';
import { useRouter } from 'next/router';
import { useQuery } from '@apollo/client/react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import { useTranslation } from 'next-i18next/pages';
import { GET_AUDIT_LOGS } from '../../../apollo/user/query';
import { codeOf } from '../../errors';
import type { AuditLog } from '../../types/audit/audit-log';

/** The API sends this many records at a time. */
const PAGE = 50;

/** The commands of members at one site, newest first. */
const AuditTable = ({ siteId }: { siteId: string }) => {
	const { t } = useTranslation();
	const { locale } = useRouter();
	const [isComplete, setIsComplete] = useState(false);
	const { data, error, loading, fetchMore } = useQuery(GET_AUDIT_LOGS, {
		variables: { input: { siteId }, robots: { siteId } },
		fetchPolicy: 'network-only',
		nextFetchPolicy: 'cache-first',
		notifyOnNetworkStatusChange: true,
	});
	const logs = data?.getAuditLogs ?? [];

	const showOlder = async (): Promise<void> => {
		const input = { siteId, before: logs.at(-1)?.id };
		await fetchMore({
			variables: { input },
			updateQuery: (shown, { fetchMoreResult }) => {
				if (fetchMoreResult.getAuditLogs.length < PAGE) setIsComplete(true);
				return { ...shown, getAuditLogs: [...shown.getAuditLogs, ...fetchMoreResult.getAuditLogs] };
			},
		}).catch(() => undefined); // The button stays, so the member can try again.
	};

	const targetOf = ({ mission, input }: AuditLog): string => {
		const { pickup, dropoff } = mission ?? input;
		const robot = data?.getRobots.find(({ id }) => id === input.robotId)?.robotName;
		return [pickup && `${pickup} → ${dropoff}`, robot].filter(Boolean).join(' · ');
	};

	const resultOf = ({ result }: AuditLog): string => {
		if (result === null) return t('audit.unknown');
		return result === 'OK' ? t('audit.ok') : t([`refusal.${result}`, 'audit.refused'], { code: result });
	};

	if (error)
		return <Alert severity="error">{t(codeOf(error) === 'FORBIDDEN' ? 'refusal.FORBIDDEN' : 'empty.error')}</Alert>;
	return (
		<div className="audit-table" aria-busy={loading}>
			<table>
				<thead>
					<tr>
						<th>{t('audit.time')}</th>
						<th>{t('audit.member')}</th>
						<th>{t('audit.command')}</th>
						<th>{t('audit.target')}</th>
						<th>{t('audit.result')}</th>
						<th>{t('audit.missionNow')}</th>
					</tr>
				</thead>
				<tbody>
					{logs.map((log) => (
						<tr key={log.id} className={log.result === 'OK' ? undefined : 'refused'}>
							<td>
								<time dateTime={log.createdAt}>{new Date(log.createdAt).toLocaleString(locale)}</time>
							</td>
							<td>
								{log.member.memberName} <span>{log.member.loginId}</span>
							</td>
							<td>{t([`audit.commands.${log.command}`, log.command])}</td>
							<td>{targetOf(log)}</td>
							<td className="result">{resultOf(log)}</td>
							<td>{log.mission && t(`mission.status.${log.mission.missionStatus}`)}</td>
						</tr>
					))}
				</tbody>
			</table>
			{data && logs.length === 0 && <p>{t('audit.empty')}</p>}
			{logs.length >= PAGE && !isComplete && (
				<Button size="small" disabled={loading} onClick={() => void showOlder()}>
					{t('audit.older')}
				</Button>
			)}
		</div>
	);
};

export default AuditTable;
