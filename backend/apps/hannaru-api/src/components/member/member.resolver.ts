import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import type { Request, Response } from 'express';
import { LoginInput } from '../../libs/dto/member/member.input.js';
import { Member } from '../../libs/dto/member/member.js';
import type { MemberEntity } from '../../schemas/Member.entity.js';
import { AuthService, COOKIE_OPTIONS, TOKEN_COOKIE, TOKEN_SECONDS } from '../auth/auth.service.js';
import { AuthMember } from '../auth/decorators/authMember.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';

@Resolver(() => Member)
export class MemberResolver {
	constructor(private readonly authService: AuthService) {}

	@Public()
	@Mutation(() => Member)
	public async login(
		@Args('input') input: LoginInput,
		@Context('req') req: Request,
		@Context('res') res: Response,
	): Promise<Member> {
		const { member, token } = await this.authService.login(input, req.ip ?? '');
		res.cookie(TOKEN_COOKIE, token, { ...COOKIE_OPTIONS, maxAge: TOKEN_SECONDS * 1000 });
		return member;
	}

	@Public()
	@Mutation(() => Boolean)
	public logout(@Context('res') res: Response): boolean {
		res.clearCookie(TOKEN_COOKIE, COOKIE_OPTIONS);
		return true;
	}

	@Query(() => Member)
	public getMe(@AuthMember() member: MemberEntity): Member {
		return member;
	}
}
