import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { googleCallback } from "@/lib/auth-destination";
import { startAuth } from "@/lib/auth-session";

export default function AuthProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [callback] = useState(() => googleCallback(location));
  useEffect(() => startAuth(callback), [callback]);
  return children;
}
