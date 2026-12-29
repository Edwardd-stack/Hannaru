import { MissionFailure, MissionStatus } from '../../libs/enums/mission.enum.js';
import { type RoadNode, shortestPath } from '../../libs/road-map.js';
import type { VdaAction, VdaInstantActions, VdaOrder, VdaState } from '../../libs/types/vda5050.js';
import type { MissionEntity } from '../../schemas/Mission.entity.js';
import type { SiteEntity } from '../../schemas/Site.entity.js';

/** The VDA 5050 order for a mission: from the robot to the pickup, then to the dropoff. Undefined without a road. */
export const buildOrder = (mission: MissionEntity, site: SiteEntity, start: RoadNode): VdaOrder | undefined => {
	const toPickup = shortestPath(site.roadMap, start.id, mission.pickup);
	const toDropoff = shortestPath(site.roadMap, mission.pickup, mission.dropoff);
	if (!toPickup || !toDropoff) return undefined;

	const path = [...toPickup, ...toDropoff.slice(1)];
	const actionsAt = (index: number): VdaAction[] => {
		if (index === toPickup.length - 1) return [action(mission, 'pick', mission.pickup)];
		return index === path.length - 1 ? [action(mission, 'drop', mission.dropoff)] : [];
	};
	return {
		orderId: mission.id,
		orderUpdateId: 0,
		// Nodes and edges share one numbering: node 0, edge 1, node 2 and so on.
		nodes: path.map(({ id, x, y }, index) => ({
			nodeId: id,
			sequenceId: index * 2,
			released: true,
			nodePosition: { x, y, mapId: site.siteCode },
			actions: actionsAt(index),
		})),
		edges: path.slice(1).map(({ id }, index) => ({
			edgeId: `${path[index].id}-${id}`,
			sequenceId: index * 2 + 1,
			released: true,
			actions: [],
		})),
	};
};

/** Asks for the end of one order. The id is always the same, so asking again is harmless. */
export const buildCancel = (id: string): VdaInstantActions => ({
	actions: [
		{
			actionType: 'cancelOrder',
			actionId: actionId(id, 'cancelOrder'),
			blockingType: 'NONE',
			actionParameters: [{ key: 'orderId', value: id }],
		},
	],
});

const actionId = (missionId: string, actionType: VdaAction['actionType'] | 'cancelOrder'): string =>
	`${missionId}:${actionType}`;

const action = ({ id }: MissionEntity, actionType: VdaAction['actionType'], station: string): VdaAction => ({
	actionType,
	actionId: actionId(id, actionType),
	blockingType: 'HARD',
	actionParameters: [{ key: 'stationName', value: station }],
});

/** What the robot says about our request to stop this order, if it got one. */
export const findCancel = (id: string, state: VdaState): VdaState['instantActionStates'][number] | undefined =>
	state.instantActionStates.find((action) => action.actionId === actionId(id, 'cancelOrder'));

export interface Progress {
	missionStatus: MissionStatus;
	failureCode?: string;
}

/**
 * What the robot's own report means for its mission, or null when nothing changes. Only this moves a mission on:
 * that an order was sent proves nothing.
 */
export const readProgress = ({ id, missionStatus }: MissionEntity, state: VdaState): Progress | null => {
	const fail = (failureCode: string): Progress => ({ missionStatus: MissionStatus.FAILED, failureCode });

	const cancel = findCancel(id, state);
	const cancelled = { missionStatus: MissionStatus.CANCELLED };

	if (state.orderId !== id) {
		// The robot works on something else or on nothing, and says so: there was no such order to cancel.
		if (cancel?.actionStatus === 'FAILED') return cancelled;
		// The robot keeps the id of its order until it takes a new one, so it forgot this one, for example in a restart.
		if (missionStatus === MissionStatus.ACCEPTED) return fail(MissionFailure.ORDER_LOST);
		const own = [id, actionId(id, 'pick'), actionId(id, 'drop')];
		const rejection = state.errors.find(({ errorReferences }) =>
			errorReferences?.some(({ referenceValue }) => own.includes(referenceValue)),
		);
		return rejection ? fail(rejection.errorType) : null;
	}
	const isDone =
		!state.nodeStates.length &&
		!state.edgeStates.length &&
		state.actionStates.every(({ actionStatus }) => actionStatus === 'FINISHED');
	if (isDone) return { missionStatus: MissionStatus.COMPLETED }; // Also when the cancellation came too late.
	if (cancel?.actionStatus === 'FINISHED') return cancelled;
	// The robot reports the rest of a cancelled order as FAILED while it is still stopping.
	const isStopping = cancel && cancel.actionStatus !== 'FAILED';
	if (!isStopping && state.actionStates.some(({ actionStatus }) => actionStatus === 'FAILED')) {
		return fail(MissionFailure.ACTION_FAILED);
	}
	return missionStatus === MissionStatus.ASSIGNED ? { missionStatus: MissionStatus.ACCEPTED } : null;
};
