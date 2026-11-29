import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import Employees from "./pages/Employees";
import Recruitment from "./pages/Recruitment";
import Attendance from "./pages/Attendance";
import MonthlyReport from "./pages/MonthlyReport";
import SalaryCalculation from "./pages/SalaryCalculation";
import Settings from "./pages/Settings";
import NotFound from "./pages/NotFound";
import Login from "./pages/Login";
import Landing from "./pages/Landing";
import Register from "./pages/Register";
import EmployeeDetail from "./pages/EmployeeDetail";
import JobDetail from "./pages/JobDetail";
import Organization from "./pages/Organization";
import ApplicantDetail from "./pages/ApplicantDetail";
import Careers from "./pages/Careers";
import CareerJobDetail from "./pages/CareerJobDetail";
import ClockInOut from "./pages/ClockInOut";
import Upgrade from "./pages/Upgrade";
import Roles from "./pages/Roles";
import AdminPortal from "./pages/AdminPortal";
import AdminCompanyDetail from "./pages/AdminCompanyDetail";
import Quickstart from "./pages/Quickstart";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Onboarding from "./pages/Onboarding";
import Leave from "./pages/Leave";
import Payroll from "./pages/Payroll";
import QuickstartSection from "./pages/QuickstartSection";
import { AuthProvider } from "./auth/AuthProvider";
import RequireAuth from "./auth/RequireAuth";
import RequireOnboarding from "./auth/RequireOnboarding";
import { ThemeProvider } from "./theme/ThemeProvider";
import { DepartmentsProvider } from "./settings/DepartmentsProvider";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
          <ThemeProvider>
            <DepartmentsProvider>
              <AuthProvider>
              <Routes>
            {/* Public routes */}
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/quickstart" element={<Quickstart />} />
            <Route path="/quickstart/:slug" element={<QuickstartSection />} />
            <Route path="/careers/:companyName" element={<Careers />} />
            <Route path="/careers/:companyName/jobs/:jobId" element={<CareerJobDetail />} />
            {/* Clock-in app - public, no auth required */}
            <Route path="/clock" element={<ClockInOut />} />
            <Route path="/attendance/clock" element={<Navigate to="/clock" replace />} />
            <Route path="/admin-portal-8f2e86b0a1" element={<AdminPortal />} />
            <Route path="/admin-portal-8f2e86b0a1/companies/:id" element={<AdminCompanyDetail />} />
            
            {/* Protected routes */}
            <Route element={<RequireAuth />}>
              {/* Outside the Layout: the wizard is the whole screen. */}
              <Route path="/onboarding" element={<Onboarding />} />
              <Route element={<RequireOnboarding />}>
              <Route element={<Layout />}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/employees" element={<Employees />} />
                  <Route path="/employees/:id" element={<EmployeeDetail />} />
                  <Route path="/recruitment" element={<Recruitment />} />
                  <Route path="/recruitment/:id" element={<JobDetail />} />
                  <Route path="/recruitment/:jobId/applicants/:applicantId" element={<ApplicantDetail />} />
                <Route path="/attendance" element={<Attendance />} />
                <Route path="/attendance/monthly-report" element={<MonthlyReport />} />
                <Route path="/leave" element={<Leave />} />
                <Route path="/employees/salary" element={<SalaryCalculation />} />
                <Route path="/payroll" element={<Payroll />} />
                <Route path="/organization" element={<Organization />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/roles" element={<Roles />} />
                <Route path="/upgrade" element={<Upgrade />} />
                {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                <Route path="*" element={<NotFound />} />
              </Route>
              </Route>
              </Route>
              </Routes>
            </AuthProvider>
            </DepartmentsProvider>
          </ThemeProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
