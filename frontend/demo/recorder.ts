import { execFile } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import type { Locator, Page } from '@playwright/test';

const run = promisify(execFile);
const STRIP = 88; // Pixels under the page for the explanation, so that it never covers the application.

const CARD_STYLE = `<style>
	html, body { margin: 0; height: 100%; }
	body { display: grid; align-content: center; background: #10303b; color: #fff; padding: 0 48px; word-break: keep-all; }
	body.card { justify-items: center; text-align: center; gap: 28px; background: #a9dbe6; color: #10303b; }
	h1 { margin: 0; font-size: 104px; letter-spacing: -0.02em; }
	p { margin: 0; font-size: 40px; font-weight: 500; line-height: 1.5; }
	small { font-size: 30px; font-weight: 600; background: #ffe9b3; color: #5c4300; padding: 8px 28px; border-radius: 99px; }
	.strip { font-size: 33px; font-weight: 600; line-height: 1; }
	.strip b { color: #ffd166; margin-right: 18px; }
</style>`;

/** Films the page with a visible pointer and puts the explanations under it. */
export class Recorder {
	private readonly frames: { file: string; time: number }[] = [];
	private readonly captions: { file: string; time: number }[] = [];
	private readonly writer: Page;
	private x = 720;
	private y = 700;

	private constructor(
		private readonly page: Page,
		private readonly folder: string,
		writer: Page,
	) {
		this.writer = writer;
	}

	static async start(page: Page, folder: string): Promise<Recorder> {
		mkdirSync(folder, { recursive: true });
		const browser = page.context().browser()!;
		// Drawn on a page of the application, because that has the font.
		const writer = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
		await writer.goto('http://localhost:3000/login');
		const recorder = new Recorder(page, folder, writer);

		await page.addInitScript(() => {
			document.addEventListener('DOMContentLoaded', () => {
				const pointer = document.createElement('div');
				pointer.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;pointer-events:none;translate:-99px';
				pointer.innerHTML =
					'<svg width="30" height="38" viewBox="0 0 15 19"><path d="M1 1v14l3.6-3.3 2.4 5.6 2.4-1-2.4-5.5H12z" fill="#111" stroke="#fff" stroke-width="1.3"/></svg>';
				document.documentElement.append(pointer);
				document.addEventListener('mousemove', ({ clientX, clientY }) => {
					pointer.style.translate = `${clientX}px ${clientY}px`;
				});
				document.addEventListener('mousedown', () => pointer.animate([{ scale: 0.7 }, { scale: 1 }], 350));
			});
		});
		return recorder;
	}

	/** Chrome sends a picture whenever the page changes, with the time at which it was shown. Skipping some loses the last. */
	async film(): Promise<void> {
		const session = await this.page.context().newCDPSession(this.page);
		session.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
			const file = `${this.folder}/frame-${String(this.frames.length).padStart(5, '0')}.jpg`;
			writeFileSync(file, Buffer.from(data, 'base64'));
			this.frames.push({ file, time: metadata.timestamp! });
			void session.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
		});
		await session.send('Page.startScreencast', { format: 'jpeg', quality: 92 });
	}

	private async draw(name: string, className: string, html: string, height: number): Promise<string> {
		await this.writer.setViewportSize({ width: 1920, height });
		await this.writer.evaluate(
			([style, className, html]) => {
				document.body.className = className;
				document.body.innerHTML = style + html;
			},
			[CARD_STYLE, className, html] as const,
		);
		await this.writer.evaluate(() => document.fonts.ready.then(() => undefined));
		const file = `${this.folder}/${name}.png`;
		await this.writer.screenshot({ path: file });
		return file;
	}

	card(name: string, html: string): Promise<string> {
		return this.draw(name, 'card', html, 1080);
	}

	/** Shows the text from now on, and waits as long as a reader needs. */
	async say(text: string, seconds = 0): Promise<void> {
		const number = this.captions.length + 1;
		const file = await this.draw(`caption-${number}`, '', `<p class="strip"><b>${number}</b>${text}</p>`, STRIP);
		this.captions.push({ file, time: Date.now() / 1000 });
		await this.page.waitForTimeout(seconds * 1000);
	}

	async pointAt(target: Locator): Promise<void> {
		await target.scrollIntoViewIfNeeded();
		const box = (await target.boundingBox())!;
		const [fromX, fromY] = [this.x, this.y];
		this.x = box.x + box.width / 2;
		this.y = box.y + box.height / 2;
		const steps = 22;
		for (let step = 1; step <= steps; step++) {
			const part = 0.5 - Math.cos((Math.PI * step) / steps) / 2;
			await this.page.mouse.move(fromX + (this.x - fromX) * part, fromY + (this.y - fromY) * part);
			await this.page.waitForTimeout(16);
		}
		await this.page.waitForTimeout(150);
	}

	async click(target: Locator): Promise<void> {
		await this.pointAt(target);
		await target.click();
	}

	async type(target: Locator, text: string): Promise<void> {
		await this.click(target);
		await target.pressSequentially(text, { delay: 60 });
	}

	async select(target: Locator, option: string): Promise<void> {
		await this.pointAt(target);
		await target.selectOption(option);
		await this.page.waitForTimeout(300);
	}

	/** Seconds since the first picture. */
	get now(): number {
		return Date.now() / 1000 - this.frames[0]!.time;
	}

	/** Joins the title, the film with its captions, and the end. Returns the length of the film in seconds. */
	async save(video: string, title: string, ending: string): Promise<number> {
		const start = this.frames[0]!.time;
		const end = Date.now() / 1000;
		await this.writer.close();
		const list = (name: string, pictures: { file: string; time: number }[]): string => {
			const lines = pictures.map(({ file, time }, index) => {
				const from = index === 0 ? start : time;
				return `file '${file}'\nduration ${Math.max((pictures[index + 1]?.time ?? end) - from, 0.001).toFixed(4)}`;
			});
			// ffmpeg shows the last picture for its time only when another one follows. `trim` cuts that one off.
			writeFileSync(`${this.folder}/${name}.txt`, [...lines, `file '${pictures.at(-1)!.file}'`].join('\n'));
			return `${this.folder}/${name}.txt`;
		};
		const pictures = (file: string): string[] => ['-f', 'concat', '-safe', '0', '-i', file];
		const still = (file: string, seconds: number): string[] => ['-loop', '1', '-t', String(seconds), '-i', file];
		const same = 'fps=30,setsar=1,scale=out_range=tv,format=yuv420p';
		await run('ffmpeg', [
			...['-y', '-loglevel', 'error'],
			...still(title, 5),
			...pictures(list('frames', this.frames)),
			...pictures(list('captions', this.captions)),
			...still(ending, 6),
			'-filter_complex',
			`[0]${same}[title];[1]fps=30,scale=1920:${1080 - STRIP}[page];[2]fps=30,scale=1920:${STRIP}[strip];` +
				`[page][strip]vstack,trim=duration=${end - start},${same}[film];[3]${same}[ending];[title][film][ending]concat=n=3[all]`,
			...['-map', '[all]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-movflags', '+faststart', video],
		]);
		return end - start;
	}
}

/** A short silent loop for the README, which GitHub plays by itself. */
export const makePreview = (video: string, preview: string, from: number, seconds: number): Promise<unknown> =>
	run('ffmpeg', [
		...['-y', '-loglevel', 'error', '-ss', String(from), '-t', String(seconds), '-i', video],
		...['-vf', 'fps=10,scale=1100:-1:flags=lanczos', '-c:v', 'libwebp_anim', '-quality', '62', '-loop', '0', preview],
	]);
