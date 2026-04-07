import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

export default function OAuthCallbackPage() {
  const [params] = useSearchParams();
  const nav = useNavigate();

  useEffect(() => {
    const token = params.get("token");
    if (token) {
      localStorage.setItem("voltshare_token", token);
    }
    nav("/", { replace: true });
  }, [nav, params]);

  return (
    <div className="page">
      <p>Completing sign-in…</p>
    </div>
  );
}
