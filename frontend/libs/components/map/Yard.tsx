import { Fragment, memo } from 'react';
import { MapAreaType } from '../../enums/site.enum';
import { type Ground, rectangle, type Tower } from '../../tower';
import type { MapArea, Site } from '../../types/site/site';

const CONTAINER = { length: 14, width: 3, height: 1.7 };
const PAINTS = 5;
const RIBS = [1, 2, 3, 4, 5, 6, 7];

interface BodyProps {
	tower: Tower;
	base: Ground[];
	from?: number;
	to: number;
	className?: string;
	origin?: readonly [number, number];
}

/** A solid body. Its colour is `--paint`; the style sheet darkens the sides. */
export const Body = ({ tower, base, from = 0, to, className, origin }: BodyProps) => {
	const { sides, top } = tower.solid(base, from, to, origin);
	return (
		<g className={className}>
			{sides.map(({ d, isFront }) => (
				<path key={d} className={isFront ? 'front' : 'side'} d={d} />
			))}
			<path d={top} />
		</g>
	);
};

/** Containers on a stack. Their number and colours are scenery: the platform does not know the stock. */
const Stack = ({ tower, area, index }: { tower: Tower; area: MapArea; index: number }) => {
	const columns = Math.max(1, Math.round(area.width / CONTAINER.length));
	const rows = Math.max(1, Math.round(area.height / CONTAINER.width));
	const [length, width] = [area.width / columns, area.height / rows];
	const middle = tower.middle[0];
	const cells = Array.from({ length: rows * columns }, (_, i) => {
		const [row, column] = [rows - 1 - Math.floor(i / columns), i % columns];
		return { row, column, x: area.x + column * length + 0.25, y: area.y + row * width + 0.15 };
	}).sort((a, b) => b.row - a.row || Math.abs(b.x + length / 2 - middle) - Math.abs(a.x + length / 2 - middle));

	return cells.map(({ row, column, x, y }) =>
		Array.from({ length: (index * 5 + row * 3 + column * 2) % 4 === 0 ? 1 : 2 }, (_, level) => {
			const [from, to] = [level * CONTAINER.height, (level + 1) * CONTAINER.height];
			const [boxLength, boxWidth] = [length - 0.5, width - 0.35];
			const paint = (index * 2 + row * 3 + column * 2 + level) % PAINTS;
			const ribs = RIBS.map((rib) => {
				const at = x + (rib * boxLength) / (RIBS.length + 1);
				return `M${tower.place([at, y], from + 0.3).join(' ')}L${tower.place([at, y], to - 0.3).join(' ')}`;
			});
			return (
				<Fragment key={`${row}-${column}-${level}`}>
					<Body
						tower={tower}
						base={rectangle(x, y, boxLength, boxWidth)}
						from={from}
						to={to}
						className={`paint-${paint}`}
					/>
					<path className="ribs" d={ribs.join('')} />
				</Fragment>
			);
		}),
	);
};

const Crane = ({ tower, x, y }: { tower: Tower; x: number; y: number }) => (
	<g className="crane">
		{[
			[0, 5],
			[9, 5],
			[0, 0],
			[9, 0],
		].map(([right, back]) => (
			<Body key={`${right}-${back}`} tower={tower} base={rectangle(x + right, y + back, 1, 1)} to={15} />
		))}
		<Body tower={tower} base={rectangle(x - 0.5, y, 1.6, 6)} from={14} to={15.4} />
		<Body tower={tower} base={rectangle(x + 8.9, y, 1.6, 6)} from={14} to={15.4} />
		<Body tower={tower} base={rectangle(x + 3.8, y - 3, 2.4, 17)} from={15.4} to={17} />
		<Body tower={tower} base={rectangle(x + 3.2, y + 0.5, 3.6, 4)} from={17} to={19.5} />
	</g>
);

/** A ship at the quay, only as scenery. */
const Ship = ({ tower, x, y }: { tower: Tower; x: number; y: number }) => {
	const hull: Ground[] = [
		[x, y],
		[x + 74, y],
		[x + 85, y + 6],
		[x + 74, y + 12],
		[x, y + 12],
	];
	return (
		<g>
			<Body tower={tower} base={hull} to={5} className="hull" />
			<Body tower={tower} base={rectangle(x + 2, y + 2, 7, 8)} from={5} to={15} className="paint-0" />
			{[2, 1, 0].map((row) =>
				[0, 1, 2, 3, 4].map((bay) => (
					<Body
						key={`${row}-${bay}`}
						tower={tower}
						base={rectangle(x + 12 + bay * 12, y + 1 + row * 3.4, 11, 3)}
						from={5}
						to={(bay + row) % 3 ? 10.2 : 7.6}
						className={`paint-${(bay * 2 + row) % 4}`}
					/>
				)),
			)}
		</g>
	);
};

/** Everything that stands still: ground, roads, stacks and, on the waterfront, the quay. */
const Yard = ({ site, tower }: { site: Site; tower: Tower }) => {
	const { mapWidth: width, mapHeight: height, mapAreas } = site;
	const areasOf = (type: MapAreaType): MapArea[] => mapAreas.filter((area) => area.type === type);
	const shore = areasOf(MapAreaType.WATER).at(0)?.y;
	const lanes = areasOf(MapAreaType.LANE);
	const stacks = areasOf(MapAreaType.STACK).sort((a, b) => b.y - a.y);

	return (
		<g className="yard">
			{shore !== undefined && width >= 100 && <Ship tower={tower} x={width / 2 - 44} y={shore + 4} />}
			<Body
				tower={tower}
				base={rectangle(-2, -3, width + 4, (shore ?? height + 1) + 3)}
				from={-4}
				to={0}
				className="ground"
			/>
			{shore !== undefined && <path className="quay" d={tower.flat(rectangle(-2, shore - 1.4, width + 4, 1.4))} />}
			{lanes.map(({ x, y, width: across, height: deep }) => (
				<path key={`${x}-${y}-${across}`} className="lane" d={tower.flat(rectangle(x, y, across, deep))} />
			))}
			{lanes
				.filter((lane) => lane.width > lane.height)
				.map(({ x, y, width: across, height: deep }) => (
					<path
						key={y}
						className="line"
						d={`M${tower.place([x + 3, y + deep / 2]).join(' ')}L${tower.place([x + across - 3, y + deep / 2]).join(' ')}`}
					/>
				))}
			{shore !== undefined &&
				width >= 100 &&
				[width / 2 - 26, width / 2 + 6].map((x) => <Crane key={x} tower={tower} x={x} y={shore - 3.4} />)}
			{stacks.map((area, index) => (
				<Stack key={area.label} tower={tower} area={area} index={index} />
			))}
			{stacks.map(({ label, x, y, width: across, height: deep }) => {
				const [left, top] = tower.place([x + across / 2, y + deep / 2], 2 * CONTAINER.height);
				return (
					<g
						key={label}
						className="plate"
						transform={`translate(${left} ${top}) scale(${tower.hasWords ? 1 : tower.label * 0.85})`}
					>
						<rect x={-20} y={-13.5} width={40} height={27} rx={5} />
						<text>{label}</text>
					</g>
				);
			})}
		</g>
	);
};

export default memo(Yard);
