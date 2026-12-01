import type { ComponentProps } from "react";
import { Link } from "react-router-dom";

export default function RunningCoachBrand({
  className = "running-coach-brand",
  ...props
}: Omit<ComponentProps<typeof Link>, "to" | "children">) {
  return (
    <Link to="/" className={className} aria-label="Running Coach home" {...props}>
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path d="M7 25V14a7 7 0 0 1 14 0v11M12 25V14a2 2 0 0 1 4 0v11M26 25V14A12 12 0 0 0 14 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span>Running Coach</span>
    </Link>
  );
}
