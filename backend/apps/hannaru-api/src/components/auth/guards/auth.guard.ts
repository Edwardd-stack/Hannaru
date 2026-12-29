import {
	type CanActivate,
	type ExecutionContext,
	ForbiddenException,
	Injectable,
	UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GqlExecutionContext } from '@nestjs/graphql';
import type { GraphQLResolveInfo } from 'graphql';
import type { MemberRole } from '../../../libs/enums/member.enum.js';
import { AuditService } from '../../audit/audit.service.js';
import { AuthService } from '../auth.service.js';
import { IS_PUBLIC } from '../decorators/public.decorator.js';
import { ROLES } from '../decorators/roles.decorator.js';

/** Runs before every query and mutation, so a new one is closed unless it is marked @Public(). */
@Injectable()
export class AuthGuard implements CanActivate {
	constructor(
		private readonly reflector: Reflector,
		private readonly authService: AuthService,
		private readonly auditService: AuditService,
	) {}

	public async canActivate(context: ExecutionContext): Promise<boolean> {
		// SocketGateway lets only logged-in members connect, and checks the site itself.
		if (context.getType() === 'ws') return true;
		if (this.reflector.get<boolean>(IS_PUBLIC, context.getHandler())) return true;
		const graphql = GqlExecutionContext.create(context);
		const { req } = graphql.getContext();
		const session = await this.authService.authenticate(req.headers.cookie);
		if (!session) throw new UnauthorizedException('Log in first');
		const roles = this.reflector.get<MemberRole[] | undefined>(ROLES, context.getHandler());
		if (roles && !roles.includes(session.member.memberRole)) {
			const refusal = new ForbiddenException('Not allowed for this role');
			const { parentType, fieldName } = graphql.getInfo<GraphQLResolveInfo>();
			// A refused guard never reaches AuditInterceptor.
			if (parentType.name === 'Mutation') {
				await this.auditService.end(
					await this.auditService.begin(session.member, fieldName, graphql.getArgs().input),
					refusal,
				);
			}
			throw refusal;
		}
		req.member = session.member;
		return true;
	}
}
