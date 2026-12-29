import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import type { MemberEntity } from '../../../schemas/Member.entity.js';

/** The logged-in member, as AuthGuard found it. */
export const AuthMember = createParamDecorator(
	(_: unknown, context: ExecutionContext): MemberEntity => GqlExecutionContext.create(context).getContext().req.member,
);
