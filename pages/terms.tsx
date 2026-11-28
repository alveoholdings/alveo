import type { NextPage } from "next";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRecoilState } from "recoil";
import { themeState } from "@/state/theme";
import { IconArrowLeft } from "@tabler/icons-react";

const sections = [
	{
		section: "1. Introduction",
		paragraphs: [
			'Welcome to Alveo Management Panel ("the Service"), a management platform developed and operated by Alveo ("we", "us", or "our").',
			'These Terms of Service ("Terms") govern your access to and use of Alveo Management Panel, including all related features, tools, integrations, and services.',
			"By accessing, registering for, or using the Service, you acknowledge that you have read, understood, and agreed to comply with these Terms.",
			"If you do not agree with these Terms, you must discontinue using the Service.",
		],
		bullets: [],
	},
	{
		section: "2. Eligibility and Account Registration",
		paragraphs: [
			"To use Alveo Management Panel, you must:",
		],
		bullets: [
			"Have a valid Roblox account where required.",
			"Provide accurate and truthful information during registration.",
			"Keep your account credentials confidential.",
			"Be authorized to access the relevant Roblox group or organization.",
			"Comply with Roblox's Terms of Use and Community Standards.",
		],
		footerParagraphs: [
			"You are responsible for all activities performed through your account.",
			"Sharing accounts or providing unauthorized individuals with access to administrative features is prohibited.",
		],
	},
	{
		section: "3. Acceptable Use",
		paragraphs: [
			"Users agree to use Alveo Management Panel responsibly and only for its intended purposes.",
			"You must not:",
		],
		bullets: [
			"Attempt to gain unauthorized access to the Service or its infrastructure.",
			"Exploit bugs, vulnerabilities, or security weaknesses.",
			"Interfere with the functionality or availability of the platform.",
			"Use the Service to harass, threaten, discriminate against, or harm others.",
			"Manipulate administrative records, permissions, or system data without authorization.",
			"Reverse engineer, copy, redistribute, or reproduce any part of the platform without prior written permission.",
			"Use the platform for fraudulent, illegal, or malicious activities.",
		],
		footerParagraphs: [
			"Any attempt to compromise the security or integrity of Alveo Management Panel may result in immediate account suspension.",
		],
	},
	{
		section: "4. Administrative Responsibilities",
		paragraphs: [
			"Organizations and individuals using Alveo Management Panel are responsible for managing their own staff, permissions, and administrative activities.",
			"Administrators must ensure that:",
		],
		bullets: [
			"Appropriate access permissions are assigned.",
			"Staff members use the platform in accordance with these Terms.",
			"Administrative actions are performed responsibly.",
			"Confidential information is not disclosed to unauthorized individuals.",
		],
		footerParagraphs: [
			"Alveo is not responsible for internal organizational disputes, staff misconduct, incorrect administrative decisions, or misuse of permissions by organization members.",
		],
	},
	{
		section: "5. Service Availability",
		paragraphs: [
			"We aim to maintain a stable, secure, and reliable platform.",
			"However, we do not guarantee uninterrupted availability or error-free operation.",
			"The Service may occasionally become unavailable due to:",
		],
		bullets: [
			"Scheduled maintenance.",
			"Technical difficulties.",
			"Security incidents.",
			"Third-party service interruptions.",
			"Roblox platform outages or API changes.",
		],
		footerParagraphs: [
			"We reserve the right to modify, suspend, or discontinue individual features when necessary.",
		],
	},
	{
		section: "6. Suspension and Termination",
		paragraphs: [
			"Alveo reserves the right to restrict, suspend, or terminate access to the Service if a user:",
		],
		bullets: [
			"Violates these Terms.",
			"Attempts to compromise platform security.",
			"Abuses administrative privileges.",
			"Engages in fraudulent or malicious activities.",
			"Uses the Service in a manner that negatively affects other users or the platform.",
		],
		footerParagraphs: [
			"Depending on the severity of the violation, restrictions may be imposed without prior notice.",
			"Users may discontinue using the Service at any time.",
		],
	},
	{
		section: "7. Intellectual Property",
		paragraphs: [
			"All rights, titles, and interests relating to Alveo Management Panel, including its branding, interface, design, software, documentation, and original materials, belong to Alveo or their respective rights holders.",
			"You may not reproduce, distribute, modify, sell, or commercially exploit any part of the Service without obtaining prior written authorization.",
			"Unauthorized use of Alveo branding or intellectual property is prohibited.",
		],
		bullets: [],
	},
	{
		section: "8. Third-Party Services",
		paragraphs: [
			"Alveo Management Panel may interact with third-party platforms and services, including Roblox and other external integrations.",
			"These services are operated independently and are subject to their own terms, policies, and privacy practices.",
			"Alveo does not control and is not responsible for the availability, functionality, or policies of third-party services.",
			"Alveo is an independent project and is not affiliated with, endorsed by, or officially associated with Roblox Corporation.",
		],
		bullets: [],
	},
	{
		section: "9. Limitation of Liability",
		paragraphs: [
			"To the maximum extent permitted by applicable law, Alveo shall not be liable for:",
		],
		bullets: [
			"Loss of administrative data or records.",
			"Unauthorized actions performed by users with legitimate access.",
			"Temporary service interruptions.",
			"Third-party service failures.",
			"Indirect, incidental, or consequential damages resulting from the use of the Service.",
		],
		footerParagraphs: [
			'The Service is provided on an "AS IS" and "AS AVAILABLE" basis.',
			"Nothing in these Terms excludes liability that cannot legally be excluded under applicable law.",
		],
	},
	{
		section: "10. Privacy and Data",
		paragraphs: [
			"We aim to handle user information responsibly and only use information where necessary to operate, maintain, and improve the Service.",
			"Users must not upload, share, or process personal or confidential information without appropriate authorization.",
			"Additional information about data collection, storage, processing, and user rights may be provided in a separate Privacy Policy.",
		],
		bullets: [],
	},
	{
		section: "11. Changes to These Terms",
		paragraphs: [
			"Alveo reserves the right to update or modify these Terms at any time.",
			"Changes become effective upon publication unless otherwise stated.",
			"Continued use of Alveo Management Panel after updated Terms have been published constitutes acceptance of the revised Terms, to the extent permitted by applicable law.",
		],
		bullets: [],
	},
	{
		section: "12. Contact Information",
		paragraphs: [
			"For questions, concerns, or inquiries regarding these Terms of Service, users may contact the Alveo administration team through the official Alveo communication channels.",
		],
		bullets: [],
	},
];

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
			className="relative min-h-screen overflow-hidden"
			style={{ fontFamily: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" }}
		>
			<canvas
				ref={canvasRef}
				className="fixed inset-0 w-full h-full pointer-events-none"
				style={{ zIndex: 0 }}
			/>

			<div className="relative z-10 min-h-screen flex items-center justify-center px-4 py-6 sm:px-8">
				<div className="max-w-5xl w-full max-h-[88vh] flex flex-col rounded-2xl bg-zinc-950/90 border border-white/15 shadow-2xl backdrop-blur-md p-6 sm:p-8 text-white">
					<div className="mb-5 shrink-0">
						<p className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1">
							Alveo Management Panel
						</p>
						<h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
							Terms of Service
						</h1>
					</div>

					<div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto rounded-xl border border-white/15 pr-1">
						<table className="w-full text-left border-collapse text-sm sm:text-base text-white">
							<thead className="sticky top-0 z-10 bg-zinc-900">
								<tr className="border-b border-white/15">
									<th className="py-3.5 px-4 font-bold text-white w-1/3">
										Section
									</th>
									<th className="py-3.5 px-4 font-bold text-white">
										Terms
									</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-white/10">
								{sections.map((item) => (
									<tr key={item.section}>
										<td className="py-4 px-4 align-top">
											<h2 className="text-xl sm:text-2xl font-extrabold text-white leading-snug tracking-tight">
												{item.section}
											</h2>
										</td>
										<td className="py-4 px-4 text-zinc-100 leading-relaxed align-top space-y-2.5">
											{item.paragraphs.map((p, idx) => (
												<p key={idx} className="text-zinc-100">
													{p}
												</p>
											))}
											{item.bullets.length > 0 && (
												<ul className="list-disc list-inside space-y-1 text-zinc-100 pl-1">
													{item.bullets.map((b, idx) => (
														<li key={idx}>{b}</li>
													))}
												</ul>
											)}
											{item.footerParagraphs?.map((fp, idx) => (
												<p key={idx} className="text-zinc-100">
													{fp}
												</p>
											))}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>

					<div className="mt-5 pt-2 shrink-0 flex items-center justify-between">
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
