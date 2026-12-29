import { Field, Float, GraphQLISODateTime, ID, Int, ObjectType } from '@nestjs/graphql';
import { RobotConnection } from '../../enums/robot.enum.js';

@ObjectType()
export class Robot {
	@Field(() => ID)
	id: string;

	@Field(() => ID)
	siteId: string;

	@Field(() => String)
	robotName: string;

	@Field(() => String)
	manufacturer: string;

	@Field(() => String)
	serialNumber: string;

	@Field(() => RobotConnection)
	connection: RobotConnection;

	@Field(() => Float, { nullable: true, description: 'Metres' })
	x: number | null;

	@Field(() => Float, { nullable: true, description: 'Metres' })
	y: number | null;

	@Field(() => Float, { nullable: true, description: 'Radians, counter-clockwise from the x axis' })
	theta: number | null;

	@Field(() => Float, { nullable: true, description: 'Percent' })
	battery: number | null;

	@Field(() => Boolean)
	charging: boolean;

	@Field(() => Boolean)
	driving: boolean;

	@Field(() => GraphQLISODateTime, { nullable: true })
	stateAt: Date | null;

	@Field(() => Int, { description: 'Grows with every change' })
	version: number;
}
