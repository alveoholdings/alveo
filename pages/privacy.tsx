import type { NextPage } from "next";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRecoilState } from "recoil";
import { themeState } from "@/state/theme";
import ThemeToggle from "@/components/ThemeToggle";

const sections = [
  {
    section: "1. Introduction",
    paragraphs: [
      'Welcome to Alveo Management Panel ("the Service"), a management platform developed and operated by Alveo ("we", "us", or "our").',
      "This Privacy Policy explains how information is collected, processed, stored, and protected when you access or use Alveo Management Panel.",
      "By accessing or using the Service, you acknowledge that you have read and understood this Privacy Policy.",
      "If you do not agree with this Privacy Policy, you should discontinue using the Service.",
    ],
    bullets: [],
  },
  {
    section: "2. Information We Collect",
    paragraphs: [
      "Depending on the features you use, Alveo Management Panel may collect or process the following categories of information:",
    ],
    bullets: [
      "Roblox Information: Usernames, display names, Roblox user IDs, group IDs, and publicly available group information.",
      "Account Information: Information required for account identification, authentication, and access management.",
      "Administrative Information: Staff ranks, roles, permissions, moderation actions, and administrative records.",
      "Technical Information: System logs, error reports, technical identifiers, and information necessary for platform functionality.",
      "Communication Information: Information submitted through support requests, reports, or official communication channels.",
    ],
    footerParagraphs: [
      "We aim to limit information collection to what is reasonably necessary for the operation and security of the Service.",
    ],
  },
  {
    section: "3. How We Use Your Information",
    paragraphs: [
      "Information processed through Alveo Management Panel may be used for the following purposes:",
    ],
    bullets: [
      "Providing, operating, and maintaining the Service.",
      "Verifying Roblox accounts and group permissions.",
      "Managing administrative access, staff roles, and organizational responsibilities.",
      "Monitoring system performance and maintaining platform security.",
      "Detecting unauthorized access, suspicious activity, and potential misuse.",
      "Responding to support requests and resolving technical issues.",
      "Improving existing features and developing new functionality.",
    ],
    footerParagraphs: [
      "We do not intend to use information for purposes unrelated to the operation, maintenance, or security of Alveo Management Panel.",
    ],
  },
  {
    section: "4. Data Storage and Security",
    paragraphs: [
      "Alveo takes reasonable technical and organizational measures to protect information processed through the Service.",
      "Security measures may include:",
    ],
    bullets: [
      "Access restrictions and administrative permission controls.",
      "Authentication and authorization procedures.",
      "Security monitoring and system activity logs.",
      "Measures designed to prevent unauthorized access, alteration, or disclosure.",
    ],
    footerParagraphs: [
      "Access to administrative information should be limited to authorized individuals.",
      "Although we take reasonable precautions, no online service or storage system can guarantee absolute security.",
    ],
  },
  {
    section: "5. Data Sharing and Disclosure",
    paragraphs: [
      "Alveo does not sell personal information to third parties.",
      "Information may be disclosed or shared only where reasonably necessary, including:",
    ],
    bullets: [
      "With authorized personnel responsible for operating and maintaining the Service.",
      "When required to provide requested platform functionality.",
      "When investigating security incidents, abuse, or violations of our Terms of Service.",
      "When required by applicable laws, regulations, or valid legal requests.",
      "When necessary to protect the rights, safety, and security of Alveo or its users.",
    ],
    footerParagraphs: [
      "We do not authorize the unauthorized sale, distribution, or misuse of information processed through Alveo Management Panel.",
    ],
  },
  {
    section: "6. Data Retention and Deletion",
    paragraphs: [
      "Information may be retained for as long as reasonably necessary to operate, maintain, and secure Alveo Management Panel.",
      "Retention periods may depend on:",
    ],
    bullets: [
      "The purpose for which the information was collected.",
      "Operational and administrative requirements.",
      "Security monitoring and investigation needs.",
      "Applicable legal or regulatory obligations.",
    ],
    footerParagraphs: [
      "When information is no longer required, we may delete or anonymize it where reasonably possible.",
      "Certain administrative or security records may need to be retained for legitimate operational purposes.",
    ],
  },
  {
    section: "7. User Rights and Data Requests",
    paragraphs: [
      "Depending on applicable privacy and data protection laws, users may have certain rights regarding their personal information.",
      "These rights may include:",
    ],
    bullets: [
      "Requesting access to personal information associated with them.",
      "Requesting correction of inaccurate or incomplete information.",
      "Requesting deletion of eligible personal information.",
      "Objecting to certain forms of processing where applicable.",
      "Requesting clarification about how their information is processed.",
    ],
    footerParagraphs: [
      "Requests should be submitted through official Alveo communication channels.",
      "We may request reasonable verification of identity before processing a data-related request.",
    ],
  },
  {
    section: "8. Third-Party Services",
    paragraphs: [
      "Alveo Management Panel may interact with third-party platforms, services, and integrations, including Roblox and other external providers.",
      "These third-party services operate independently and are governed by their own privacy policies, terms, and data handling practices.",
      "Alveo does not control the privacy practices, security procedures, or data processing activities of independent third-party services.",
      "Alveo is an independent project and is not affiliated with, endorsed by, or officially associated with Roblox Corporation.",
    ],
    bullets: [],
  },
  {
    section: "9. Children's Privacy",
    paragraphs: [
      "Alveo Management Panel is associated with the Roblox platform, which may be used by individuals of different ages.",
      "We do not knowingly seek to collect unnecessary personal information from children.",
      "Users should avoid submitting sensitive personal information through the Service or its communication channels.",
    ],
    bullets: [
      "Passwords and account credentials.",
      "Home addresses and precise location information.",
      "Financial information.",
      "Other sensitive or confidential personal information.",
    ],
    footerParagraphs: [
      "If you believe that personal information has been collected inappropriately, please contact the Alveo administration team.",
    ],
  },
  {
    section: "10. Cookies and Technical Information",
    paragraphs: [
      "Alveo Management Panel may use cookies, local storage, or similar technologies where necessary to provide and maintain platform functionality.",
      "Such technologies may be used for:",
    ],
    bullets: [
      "Maintaining login sessions and authentication states.",
      "Remembering user preferences and interface settings.",
      "Supporting essential platform functionality.",
      "Improving service reliability and security.",
    ],
    footerParagraphs: [
      "The use of these technologies may depend on your browser settings and the specific features available within the Service.",
    ],
  },
  {
    section: "11. Changes to This Privacy Policy",
    paragraphs: [
      "Alveo reserves the right to update, modify, or replace this Privacy Policy at any time.",
      "Changes may be introduced to reflect:",
    ],
    bullets: [
      "New platform features or functionality.",
      "Changes in data processing practices.",
      "Security and operational improvements.",
      "Changes in applicable legal requirements.",
    ],
    footerParagraphs: [
      "Updated versions become effective upon publication unless otherwise stated.",
      "Users are encouraged to review this Privacy Policy periodically.",
    ],
  },
  {
    section: "12. Contact Information",
    paragraphs: [
      "For questions, concerns, or requests regarding this Privacy Policy or the processing of personal information through Alveo Management Panel, users may contact the Alveo Administration Team through official Alveo communication channels.",
      "Please provide sufficient details regarding your inquiry so that our team can review and respond appropriately.",
    ],
    bullets: [],
  },
];

const Privacy: NextPage = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [theme] = useRecoilState(themeState);
  const [mounted, setMounted] = useState(false);
  const isDarkModeRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const isDark = theme === "dark";
    isDarkModeRef.current = isDark;
  }, [mounted, theme]);

  useEffect(() => {
    if (!mounted) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let animationId: number;
    let time = 0;

    canvas.width = width;
    canvas.height = height;

    const animate = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;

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

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };

    window.addEventListener("resize", resize);

    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(animationId);
    };
  }, [mounted]);

  return (
    <div className="relative min-h-screen overflow-hidden">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full"
        style={{ zIndex: 0 }}
      />
      <div className="flex items-center justify-center min-h-screen px-4 py-6 relative" style={{ zIndex: 1 }}>
        <div className="bg-white/90 dark:bg-zinc-800/80 backdrop-blur-md max-w-5xl w-full max-h-[86vh] flex flex-col rounded-3xl p-8 shadow-lg relative">
          <div className="absolute top-4 right-4">
            <ThemeToggle />
          </div>

          <div className="mb-5 pr-12 shrink-0">
            <h1 className="font-bold text-2xl text-white">Privacy Policy</h1>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto rounded-xl border border-zinc-700/70">
            <table className="w-full text-left border-collapse text-white">
              <thead className="sticky top-0 z-10 bg-zinc-900/95">
                <tr className="border-b border-zinc-700/70">
                  <th className="py-3 px-4 font-bold text-white w-1/3">Section</th>
                  <th className="py-3 px-4 font-bold text-white">Policy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-700/50">
                {sections.map((item) => (
                  <tr key={item.section}>
                    <td className="py-4 px-4 align-top">
                      <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-snug">
                        {item.section}
                      </h2>
                    </td>
                    <td className="py-4 px-4 text-white leading-relaxed align-top space-y-2.5 text-sm sm:text-base">
                      {item.paragraphs.map((p, idx) => (
                        <p key={idx} className="text-white">
                          {p}
                        </p>
                      ))}
                      {item.bullets.length > 0 && (
                        <ul className="list-disc list-inside space-y-1 text-white pl-1">
                          {item.bullets.map((b, idx) => (
                            <li key={idx}>{b}</li>
                          ))}
                        </ul>
                      )}
                      {item.footerParagraphs?.map((fp, idx) => (
                        <p key={idx} className="text-white">
                          {fp}
                        </p>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 pt-2 shrink-0 flex justify-end">
            <Link
              href="/login"
              className="py-2 px-5 text-sm rounded-lg bg-zinc-700 hover:bg-zinc-600 text-white font-semibold transition"
            >
              Back
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
export const getServerSideProps = async () => {
  return { props: {} };
};
export default Privacy;
