import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import RunningCoachBrand from "@/components/RunningCoachBrand";
import "./public.css";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="public-site min-h-svh">
      <header className="public-header"><RunningCoachBrand /></header>
      <main className="privacy-article">
        <h1>Page not found</h1>
        <Link className="public-action mt-6" to="/">Back to Running Coach</Link>
      </main>
    </div>
  );
};

export default NotFound;
