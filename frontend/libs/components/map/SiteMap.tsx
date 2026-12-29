import { useMemo } from 'react';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTranslation } from 'next-i18next/pages';
import { MapAreaType } from '../../enums/site.enum';
import { goalOf, markOf, stateOf, stateTextOf } from '../../robot';
import { type Ground, NARROW, rectangle, type Tower, towerOver, turned, WIDE } from '../../tower';
import type { Mission } from '../../types/mission/mission';
import type { Robot } from '../../types/robot/robot';
import type { Site } from '../../types/site/site';
import Yard, { Body } from './Yard';

/** Radius of the number above a robot. */
const MARK = 12.5;

interface SiteMapProps {
	site: Site;
	siteName: string;
	robots: Robot[];
	missions: Mission[];
}

/** The site as it looks from a control tower. The ship, the cranes and the containers are scenery. */
const SiteMap = ({ site, siteName, robots, missions }: SiteMapProps) => {
	const { t } = useTranslation();
	const isNarrow = useMediaQuery('(max-width: 900px)', { noSsr: true }); // $mobile
	const tower = useMemo(() => towerOver(site, isNarrow ? NARROW : WIDE), [site, isNarrow]);
	const isPort = site.mapAreas.some(({ type }) => type === MapAreaType.WATER);

	const top = tower.place([0, site.mapHeight + (isPort ? 6 : 1)], isPort ? 15 : 0)[1] - 20 * tower.label;
	const bottom = tower.place([0, -3], isNarrow ? -4 : 0)[1] + (isNarrow ? 20 : 0);

	return (
		<section className="site-map">
			<svg
				viewBox={`${-tower.width / 2} ${top} ${tower.width} ${bottom - top}`}
				role="img"
				aria-label={t('map.label', { site: siteName })}
			>
				<Yard site={site} tower={tower} />
				{robots.map(
					(robot) =>
						robot.x !== null &&
						robot.y !== null && (
							<RobotMarker
								key={robot.id}
								robot={robot}
								at={[robot.x, robot.y]}
								goal={goalOf(robot, missions)}
								tower={tower}
							/>
						),
				)}
			</svg>
		</section>
	);
};

interface RobotMarkerProps {
	robot: Robot;
	at: Ground;
	goal?: string;
	tower: Tower;
}

/** A robot, drawn two and a half times its size so that it can be seen, with its number above it. */
const RobotMarker = ({ robot, at, goal, tower }: RobotMarkerProps) => {
	const { t } = useTranslation();
	const state = stateOf(robot);
	const origin = tower.place(at);
	const corners = (length: number, width: number): Ground[] =>
		turned(at, robot.theta ?? 0, rectangle(-length, -width, 2 * length, 2 * width));
	const arrow: Ground[] = [
		[2.2, 0],
		[0.2, 1],
		[0.2, -1],
	];

	const isWorthWords = state !== 'idle' && state !== 'driving';
	const words = tower.hasWords ? (isWorthWords ? t(stateTextOf(robot)) : goal && `→ ${goal}`) : undefined;
	const [left, roof] = tower.place(at, 2, origin);
	const lift = tower.hasWords ? roof - 13 - MARK : 0;

	return (
		<g className="robot" data-state={state} style={{ transform: `translate(${origin[0]}px, ${origin[1]}px)` }}>
			<title>{`${robot.robotName} · ${robot.serialNumber}`}</title>
			<path className="shadow" d={tower.flat(corners(3.7, 2.2), 0, origin)} />
			<Body tower={tower} base={corners(3.2, 1.7)} from={0.3} to={1.5} origin={origin} className="chassis" />
			<path className="deck" d={tower.flat(corners(2.7, 1.3), 1.6, origin)} />
			<path className="arrow" d={tower.flat(turned(at, robot.theta ?? 0, arrow), 1.6, origin)} />
			<g className="mark" transform={`translate(${left} ${lift}) scale(${tower.label})`}>
				{tower.hasWords && <path className="stem" d={`M0 ${MARK}v13`} />}
				{words && <rect x={-MARK} y={-MARK} width={2 * MARK + widthOf(words) + 14} height={2 * MARK} rx={MARK} />}
				<circle r={MARK} />
				<text>{markOf(robot)}</text>
				{words && (
					<text className="words" x={MARK + 5}>
						{words}
					</text>
				)}
			</g>
		</g>
	);
};

/** About how wide a bold text of 14 px is. SVG draws no box around a text by itself. */
const widthOf = (text: string): number =>
	[...text].reduce((sum, letter) => sum + (letter === ' ' ? 4 : /[가-힣→]/.test(letter) ? 13.4 : 6.8), 0);

export default SiteMap;
