import type { NextPage } from "next";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRecoilState } from "recoil";
import { themeState } from "@/state/theme";
import { IconArrowLeft } from "@tabler/icons-react";

const Terms: NextPage = () => {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const [theme] = useRecoilState(themeState);
	const [mounted, setMounted] = useState(false);
	const isDarkModeRef = useRef(true);

	useEffect(() => {
		setMounted(true);
	}, []);

	useEffect(() => {
		if (!mounted) return;
		isDarkModeRef.current = theme !== "light";
	}, [mounted, theme]);

	useEffect(() => {
		if (!mounted) return;

		const canvas = canvasRef.current;
		if (!canvas) return;

		const ctx = canvas.getContext("2d");
		if (!ctx) return;

		let animationId: number;
		let time = 0;

		const resize = () => {
			canvas.width = window.innerWidth;
			canvas.height = window.innerHeight;
		};

		resize();

		const animate = () => {
			const width = window.innerWidth;
			const height = window.innerHeight;
			if (canvas.width !== width || canvas.height !== height) {
				canvas.width = width;
				canvas.height = height;
			}

			time += 0.005;
			const dark = isDarkModeRef.current;

			if (dark) {
				const bgGrad = ctx.createLinearGradient(0, 0, width, height);
				bgGrad.addColorStop(0, "#0a0a0f");
				bgGrad.addColorStop(0.3, "#1a1a2e");
				bgGrad.addColorStop(0.6, "#16213e");
				bgGrad.addColorStop(1, "#0f0f1a");
				ctx.fillStyle = bgGrad;
			} else {
				const bgGrad = ctx.createLinearGradient(0, 0, width, height);
				bgGrad.addColorStop(0, "#a8edea");
				bgGrad.addColorStop(0.5, "#fed6e3");
				bgGrad.addColorStop(1, "#d299c2");
				ctx.fillStyle = bgGrad;
			}
			ctx.fillRect(0, 0, width, height);

			const waveCount = 4;
			for (let w = 0; w < waveCount; w++) {
				ctx.beginPath();

				const waveOffset = w * 0.5;
				const amplitude = 30 + w * 15;
				const frequency = 0.003 + w * 0.001;
				const yBase = height * (0.5 + w * 0.12);

				ctx.moveTo(0, height);

				for (let x = 0; x <= width; x += 5) {
					const y =
						yBase +
						Math.sin(x * frequency + time + waveOffset) * amplitude +
						Math.sin(x * frequency * 2 + time * 1.5 + waveOffset) * (amplitude * 0.5);
					ctx.lineTo(x, y);
				}

				ctx.lineTo(width, height);
				ctx.closePath();

				const waveGrad = ctx.createLinearGradient(0, yBase - amplitude, width, yBase + amplitude);
				const alpha = 0.15 - w * 0.03;

				if (dark) {
					waveGrad.addColorStop(0, `rgba(99, 102, 241, ${alpha})`);
					waveGrad.addColorStop(0.5, `rgba(139, 92, 246, ${alpha})`);
					waveGrad.addColorStop(1, `rgba(59, 130, 246, ${alpha})`);
				} else {
					waveGrad.addColorStop(0, `rgba(244, 114, 182, ${alpha + 0.1})`);
					waveGrad.addColorStop(0.5, `rgba(168, 85, 247, ${alpha + 0.1})`);
					waveGrad.addColorStop(1, `rgba(99, 102, 241, ${alpha + 0.1})`);
				}

				ctx.fillStyle = waveGrad;
				ctx.fill();
			}

			animationId = requestAnimationFrame(animate);
		};

		animate();
		window.addEventListener("resize", resize);

		return () => {
			window.removeEventListener("resize", resize);
			cancelAnimationFrame(animationId);
		};
	}, [mounted]);

	return (
		<div
			className="relative min-h-screen overflow-x-hidden"
			style={{ fontFamily: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" }}
		>
			<canvas
				ref={canvasRef}
				className="fixed inset-0 w-full h-full pointer-events-none"
				style={{ zIndex: 0 }}
			/>

			<div className="relative z-10 min-h-screen flex items-center justify-center px-4 py-10 sm:px-8">
				<div className="max-w-4xl w-full rounded-2xl bg-zinc-950/90 border border-white/15 shadow-2xl backdrop-blur-md p-6 sm:p-8 text-white">
					<div className="mb-6">
						<p className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1">
							Alveo
						</p>
						<h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
							Terms of Service
						</h1>
						<p className="text-sm text-zinc-400 mt-1">
							Last updated: November 2026 — alveo-ykuh.onrender.com
						</p>
					</div>

					<div className="overflow-x-auto rounded-xl border border-white/15">
						<table className="w-full text-left border-collapse text-sm sm:text-base text-white">
							<thead>
								<tr className="border-b border-white/15 bg-white/10">
									<th className="py-3.5 px-4 font-bold text-white w-1/3">
										Section
									</th>
									<th className="py-3.5 px-4 font-bold text-white">
										Terms
									</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-white/10">
								<tr>
									<td className="py-4 px-4 font-semibold text-white align-top">
										1. Purpose of Service
									</td>
									<td className="py-4 px-4 text-zinc-100 leading-relaxed align-top">
										Alveo is a moderation, staff management, and workspace administration dashboard for Roblox groups and communities.
									</td>
								</tr>
								<tr>
									<td className="py-4 px-4 font-semibold text-white align-top">
										2. Roblox OAuth &amp; Accounts
									</td>
									<td className="py-4 px-4 text-zinc-100 leading-relaxed align-top">
										Signing in with Roblox via OAuth 2.0 verifies basic identity information and allows authorized actions inside workspaces. Users are responsible for securing their accounts.
									</td>
								</tr>
								<tr>
									<td className="py-4 px-4 font-semibold text-white align-top">
										3. Acceptable Use
									</td>
									<td className="py-4 px-4 text-zinc-100 leading-relaxed align-top">
										Users must comply with Roblox Terms of Use and Community Standards. Abuse, unauthorized access attempts, or disruptive automation may result in access removal.
									</td>
								</tr>
								<tr>
									<td className="py-4 px-4 font-semibold text-white align-top">
										4. Availability &amp; Updates
									</td>
									<td className="py-4 px-4 text-zinc-100 leading-relaxed align-top">
										This self-hosted instance is provided as is and as available. Features, configuration, and terms may change at any time.
									</td>
								</tr>
							</tbody>
						</table>
					</div>

					<div className="mt-6 flex items-center justify-between">
						<Link
							href="/login"
							className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white font-semibold text-sm px-4 py-2.5 transition"
						>
							<IconArrowLeft size={16} />
							<span>Back to Login</span>
						</Link>
					</div>
				</div>
			</div>
		</div>
	);
};

export default Terms;
