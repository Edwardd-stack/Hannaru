import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { compare } from 'bcryptjs';
import { parseCookie } from 'cookie';
import type { CookieOptions } from 'express';
import { Repository } from 'typeorm';
import type { LoginInput } from '../../libs/dto/member/member.input.js';
import { MemberStatus } from '../../libs/enums/member.enum.js';
import { MemberEntity } from '../../schemas/Member.entity.js';
import { LoginLimit } from './login-limit.js';

export const TOKEN_COOKIE = 'hannaru_token';
/** One long shift. */
export const TOKEN_SECONDS = 12 * 60 * 60;

/** Page scripts cannot read the cookie, and other sites cannot make the browser send it. */
export const COOKIE_OPTIONS: CookieOptions = {
	httpOnly: true,
	sameSite: 'strict',
	secure: process.env.NODE_ENV === 'production',
};

// Compared when the login ID is unknown, so that the answer takes as long as for a wrong password.
const NO_MEMBER_HASH = '$2b$10$GQxz2PozZsXHjOrv5O4AVuhOJYSHf5nWYosD9P4b4TaxvYmQpO/IS';

export interface Session {
	member: MemberEntity;
	expiresAt: Date;
}

@Injectable()
export class AuthService {
	constructor(
		@InjectRepository(MemberEntity) private readonly memberRepository: Repository<MemberEntity>,
		private readonly jwtService: JwtService,
		private readonly loginLimit: LoginLimit,
	) {}

	/** Unknown ID, wrong password and blocked member get the same answer, so nobody can find out which IDs exist. */
	public async login(
		{ loginId, memberPassword }: LoginInput,
		address: string,
	): Promise<{ member: MemberEntity; token: string }> {
		this.loginLimit.begin(address);
		const found = await this.memberRepository.findOne({
			where: { loginId, memberStatus: MemberStatus.ACTIVE },
			select: { id: true, memberPassword: true },
		});
		const isCorrect = await compare(memberPassword, found?.memberPassword ?? NO_MEMBER_HASH);
		if (!found || !isCorrect) throw new UnauthorizedException('Wrong ID or password');
		this.loginLimit.succeed(address);

		const member = await this.memberRepository.findOneByOrFail({ id: found.id });
		return { member, token: await this.jwtService.signAsync({ sub: member.id }) };
	}

	/**
	 * Who sent this cookie header, or null. HTTP and Socket.IO both ask here. The token only names the member;
	 * role and status come from the database each time, so a blocked member is out at once.
	 */
	public async authenticate(cookieHeader: string | undefined): Promise<Session | null> {
		const token = parseCookie(cookieHeader ?? '')[TOKEN_COOKIE];
		if (!token) return null;
		const payload = await this.jwtService.verifyAsync<{ sub: string; exp: number }>(token).catch(() => null);
		if (!payload) return null;
		const member = await this.memberRepository.findOneBy({ id: payload.sub, memberStatus: MemberStatus.ACTIVE });
		return member && { member, expiresAt: new Date(payload.exp * 1000) };
	}
}
