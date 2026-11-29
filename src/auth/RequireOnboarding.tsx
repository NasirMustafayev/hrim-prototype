import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useOrganizationSettings } from "@/hooks/use-api-query";
import { useAuth } from "./AuthProvider";

/**
 * Sends a brand-new company through the setup wizard before it reaches the app.
 *
 * Only an admin is redirected. The wizard writes company-wide settings, so a
 * plain USER cannot complete it — bouncing them into a form they are not allowed
 * to submit would lock them out of a company they have every right to use.
 *
 * Companies that existed before onboarding was added were backfilled as
 * complete by the migration, so this only ever catches genuinely new signups.
 */
export default function RequireOnboarding() {
  const location = useLocation();
  const { user } = useAuth();
  const { data: settings, isLoading, isError } = useOrganizationSettings();

  // Never hold the app hostage to this check. While it loads, or if it fails,
  // the app renders normally — a missed redirect is a far smaller problem than a
  // blank screen behind a failing request.
  if (isLoading || isError || !settings) return <Outlet />;

  const needsOnboarding = settings.onboardingComplete === false;
  const canComplete = user?.role === "ADMIN";

  if (needsOnboarding && canComplete && location.pathname !== "/onboarding") {
    return <Navigate to="/onboarding" replace />;
  }

  return <Outlet />;
}
