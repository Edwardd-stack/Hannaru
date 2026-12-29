/** The parts of the VDA 5050 messages that Hannaru uses. The official schemas check the rest. */
export interface VdaHeader {
	headerId: number;
	timestamp: string;
	version: string;
	manufacturer: string;
	serialNumber: string;
}

export interface VdaConnection extends VdaHeader {
	connectionState: 'ONLINE' | 'OFFLINE' | 'HIBERNATING' | 'CONNECTION_BROKEN';
}

export interface VdaState extends VdaHeader {
	/** The current order, or the last finished one. Empty when the robot has had none. */
	orderId: string;
	/** What is left of the order. */
	nodeStates: unknown[];
	edgeStates: unknown[];
	actionStates: { actionId: string; actionStatus: string }[];
	/** Actions outside the order, such as `cancelOrder`. The robot keeps them until it restarts. */
	instantActionStates: { actionId: string; actionStatus: string }[];
	errors: { errorType: string; errorReferences?: { referenceKey: string; referenceValue: string }[] }[];
	driving: boolean;
	mobileRobotPosition?: { x: number; y: number; theta: number; mapId: string; localized: boolean };
	powerSupply: { stateOfCharge: number; charging: boolean };
}

export interface VdaAction {
	actionType: 'pick' | 'drop';
	actionId: string;
	blockingType: 'HARD';
	actionParameters: { key: string; value: string }[];
}

export interface VdaOrder {
	orderId: string;
	orderUpdateId: number;
	nodes: {
		nodeId: string;
		sequenceId: number;
		released: boolean;
		nodePosition: { x: number; y: number; mapId: string };
		actions: VdaAction[];
	}[];
	edges: { edgeId: string; sequenceId: number; released: boolean; actions: VdaAction[] }[];
}

export interface VdaInstantActions {
	actions: {
		actionType: 'cancelOrder';
		actionId: string;
		blockingType: 'NONE';
		actionParameters: { key: string; value: string }[];
	}[];
}
