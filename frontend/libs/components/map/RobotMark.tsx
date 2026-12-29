import { markOf, stateOf } from '../../robot';
import type { Robot } from '../../types/robot/robot';

/** The number and the colour that the robot has on the map. */
const RobotMark = ({ robot }: { robot: Robot }) => (
	<span
		className="robot-mark"
		data-state={stateOf(robot)}
		role="img"
		aria-label={robot.robotName}
		title={robot.robotName}
	>
		{markOf(robot)}
	</span>
);

export default RobotMark;
