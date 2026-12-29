import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from '@nestjs/common';
import { type GqlContextType, GqlExecutionContext } from '@nestjs/graphql';
import type { GraphQLResolveInfo } from 'graphql';
import { lastValueFrom, type Observable, of } from 'rxjs';
import { AuditService } from './audit.service.js';

/**
 * Records every mutation of a logged-in member, so a new one cannot be forgotten. AuthGuard runs earlier and records
 * the commands that it refuses because of the role.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
	constructor(private readonly auditService: AuditService) {}

	public async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
		if (context.getType<GqlContextType>() !== 'graphql') return next.handle();
		const graphql = GqlExecutionContext.create(context);
		const { parentType, fieldName } = graphql.getInfo<GraphQLResolveInfo>();
		const { member } = graphql.getContext().req;
		if (parentType.name !== 'Mutation' || !member) return next.handle();

		const id = await this.auditService.begin(member, fieldName, graphql.getArgs().input);
		try {
			const answer = await lastValueFrom(next.handle());
			await this.auditService.end(id, undefined, fieldName === 'createMission' ? answer.id : undefined);
			return of(answer);
		} catch (error) {
			await this.auditService.end(id, error);
			throw error;
		}
	}
}
