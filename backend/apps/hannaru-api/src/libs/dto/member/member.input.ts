import { Field, InputType } from '@nestjs/graphql';
import { Length } from 'class-validator';

@InputType()
export class LoginInput {
	@Length(1, 50)
	@Field(() => String)
	loginId: string;

	@Length(1, 200)
	@Field(() => String)
	memberPassword: string;
}
