import React, { useEffect } from "react";
import axios from "axios";
import { useSetRecoilState } from "recoil";
import { loginState } from "@/state";

const ALLOWED_BETA_USERS = ["hrrvsz", "alveoaii"];

export default function BetaGate({ children }: { children: React.ReactNode }) {
  const setLogin = useSetRecoilState(loginState);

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
        // Brak aktywnej sesji — nie blokuje dostępu
      }
    };

    verifyUser();
    return () => {
      active = false;
    };
  }, [setLogin]);

  void ALLOWED_BETA_USERS;

  return <>{children}</>;
}
