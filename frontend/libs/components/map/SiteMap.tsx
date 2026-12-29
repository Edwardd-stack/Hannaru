import { useTranslation } from 'next-i18next/pages';
import { RobotConnection } from '../../enums/robot.enum';
import { MapAreaType } from '../../enums/site.enum';
import type { Robot } from '../../types/robot/robot';
import type { Site } from '../../types/site/site';

const MARGIN = 3;
const TICK = 10;
const ORDER = [MapAreaType.WATER, MapAreaType.LANE, MapAreaType.STACK];

const steps = (length: number): number[] => Array.from({ length: Math.ceil(length / TICK) }, (_, i) => i * TICK);

interface SiteMapProps {
	site: Site;
	siteName: string;
	robots: Robot[];
}

/** The site as a chart. One SVG unit is one metre; the site counts y upwards, SVG counts it downwards. */
const SiteMap = ({ site, siteName, robots }: SiteMapProps) => {
	const { t } = useTranslation();
	const { mapWidth: width, mapHeight: height } = site;
	const areas = [...site.mapAreas].sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));

	return (
		<section className="site-map">
			<svg
				viewBox={`${-MARGIN} ${-MARGIN} ${width + 2 * MARGIN} ${height + 2 * MARGIN}`}
				role="img"
				aria-label={t('map.label', { site: siteName })}
			>
				<rect className="land" width={width} height={height} />
				{areas.map((area) => (
					<g key={`${area.type}-${area.x}-${area.y}-${area.width}`} className={area.type.toLowerCase()}>
						<rect x={area.x} y={height - area.y - area.height} width={area.width} height={area.height} />
						{(area.label || area.type === MapAreaType.WATER) && (
							<text x={area.x + area.width / 2} y={height - area.y - area.height / 2}>
								{area.label ?? t('map.water')}
							</text>
						)}
					</g>
				))}

				{/* The striped frame of a sea chart doubles as the scale: every stripe is 10 m. */}
				<g className="frame">
					<rect x={-1} y={-1} width={width + 2} height={height + 2} />
					{steps(width).map((x, i) => (
						<path key={`x${x}`} className={i % 2 ? 'odd' : ''} d={stripe(x, Math.min(x + TICK, width), height)} />
					))}
					{steps(height).map((y, i) => (
						<path
							key={`y${y}`}
							className={i % 2 ? 'odd' : ''}
							d={`M-0.5 ${height - y}V${height - Math.min(y + TICK, height)}M${width + 0.5} ${height - y}V${height - Math.min(y + TICK, height)}`}
						/>
					))}
				</g>

				{robots.map(
					(robot) =>
						robot.x !== null &&
						robot.y !== null && (
							<g
								key={robot.id}
								className={`robot ${robot.connection === RobotConnection.ONLINE ? 'online' : 'offline'}`}
								style={{ transform: `translate(${robot.x}px, ${height - robot.y}px)` }}
							>
								<circle className="halo" r={3.2} />
								<path
									d="M2.3 0L-1.5 1.6L-0.7 0L-1.5 -1.6Z"
									transform={`rotate(${(-(robot.theta ?? 0) * 180) / Math.PI})`}
								/>
								<text y={-4.2}>{robot.serialNumber}</text>
							</g>
						),
				)}
			</svg>
			<p className="scale">
				<i aria-hidden="true" />
				{t('map.scale', { metres: TICK })}
			</p>
		</section>
	);
};

const stripe = (from: number, to: number, height: number): string =>
	`M${from} -0.5H${to}M${from} ${height + 0.5}H${to}`;

export default SiteMap;
