import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/hooks/useTheme";
import LandingPage from "./pages/LandingPage";
import PrivacyPage from "./pages/PrivacyPage";
import LoginPage from "./pages/LoginPage";
import PortalPage from "./pages/PortalPage";
import NotFound from "./pages/NotFound";
import { lazy, Suspense } from "react";

const PerformancePreviewPage = import.meta.env.DEV
  ? lazy(() => import("./pages/PerformancePreviewPage"))
  : null;

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/portal" element={<PortalPage />} />
            {PerformancePreviewPage && (
              <Route
                path="/preview/performance"
                element={
                  <Suspense
                    fallback={
                      <p className="p-6 text-sm" role="status">
                        Loading performance preview…
                      </p>
                    }
                  >
                    <PerformancePreviewPage />
                  </Suspense>
                }
              />
            )}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
