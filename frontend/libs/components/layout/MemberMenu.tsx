import { useRouter } from 'next/router';
import { useMutation } from '@apollo/client/react';
import Button from '@mui/material/Button';
import { useTranslation } from 'next-i18next/pages';
import { LOGOUT } from '../../../apollo/user/mutation';
import type { Member } from '../../types/member/member';

const MemberMenu = ({ member }: { member: Member }) => {
	const { t } = useTranslation();
	const router = useRouter();
	const [logout, { client, loading }] = useMutation(LOGOUT);

	const leave = async (): Promise<void> => {
		try {
			await logout();
		} catch {
			return; // Still logged in. The live status already shows that the server is away.
		}
		await router.push('/login');
		await client.clearStore();
	};

	return (
		<p className="member">
			{member.memberName} <span>{t(`role.${member.memberRole}`)}</span>
			<Button size="small" onClick={() => void leave()} disabled={loading}>
				{t('login.logout')}
			</Button>
		</p>
	);
};

export default MemberMenu;
