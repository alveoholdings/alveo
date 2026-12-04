import React, { useEffect, useState } from "react";
import axios from "axios";
import { useRecoilState } from "recoil";
import { loginState } from "@/state";
import { IconFlask2 } from "@tabler/icons-react";

const ALLOWED_BETA_USERS = ["alveoai", "alveoaii", "hrrvsz"];

export default function BetaGate({ children }: { children: React.ReactNode }) {
  const [login, setLogin] = useRecoilState(loginState);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;

    const verifyUser = async () => {
      try {
        const res = await axios.get("/api/@me");
        if (!active) return;
        if (res.data?.user) {
          setLogin((prev: any) => ({
            ...prev,
            ...res.data.user,
            workspaces: res.data.workspaces || prev?.workspaces || [],
          }));
        }
      } catch {
        // Brak aktywnej sesji lub brak dostępu — pozostaje zablokowane
      } finally {
        if (active) {
          setChecked(true);
        }
      }
    };

    verifyUser();
    return () => {
      active = false;
    };
  }, [setLogin]);

  const currentUsername = (login?.username || "").trim().toLowerCase();
  const isAuthorized = ALLOWED_BETA_USERS.includes(currentUsername);

  if (!checked || !isAuthorized) {
    return (
      <div className="fixed inset-0 z-[99999] bg-zinc-950 text-white flex flex-col items-center justify-between py-12 px-6 select-none">
        <div />

        <div className="flex flex-col items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/15 bg-white/5 shadow-2xl">
            <IconFlask2 size={32} className="text-white" />
          </div>
          <span className="inline-flex items-center rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-semibold tracking-[0.28em] text-white">
            BETA
          </span>
        </div>

        <p className="max-w-xl text-center text-xs sm:text-sm text-zinc-400 leading-relaxed">
          The Alveo Staff Panel is currently in beta and is not yet available for general access.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
