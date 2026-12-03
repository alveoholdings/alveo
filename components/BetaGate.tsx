import React, { useEffect, useState } from "react";
import axios from "axios";
import { useRecoilState } from "recoil";
import { loginState } from "@/state";

const ALLOWED_BETA_USER = "hrrvsz";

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
        // Brak dostępu lub brak sesji — pozostaje zablokowane dla innych użytkowników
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
  const isAuthorized = currentUsername === ALLOWED_BETA_USER;

  if (!checked) {
    return (
      <div className="fixed inset-0 z-[99999] bg-zinc-950 flex items-center justify-center">
        <span className="text-xs font-semibold tracking-[0.35em] text-zinc-400">
          BETA
        </span>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="fixed inset-0 z-[99999] bg-zinc-950 flex items-center justify-center select-none">
        <span className="text-sm font-bold tracking-[0.4em] text-white/80">
          BETA
        </span>
      </div>
    );
  }

  return <>{children}</>;
}
