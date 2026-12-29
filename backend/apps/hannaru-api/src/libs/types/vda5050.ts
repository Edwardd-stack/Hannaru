/** The parts of the VDA 5050 messages that Hannaru reads. The official schemas check the rest. */
interface VdaHeader {
	headerId: number;
	timestamp: string;
	manufacturer: string;
	serialNumber: string;
}

export interface VdaConnection extends VdaHeader {
	connectionState: 'ONLINE' | 'OFFLINE' | 'HIBERNATING' | 'CONNECTION_BROKEN';
}

export interface VdaState extends VdaHeader {
	driving: boolean;
	mobileRobotPosition?: { x: number; y: number; theta: number; mapId: string; localized: boolean };
	powerSupply: { stateOfCharge: number; charging: boolean };
}
