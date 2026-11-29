import {
  LayoutDashboard,
  Users,
  Briefcase,
  Clock,
  Settings,
  Building2,
  ExternalLink,
  FileText,
  DollarSign,
  BookOpen,
  CalendarDays,
  Wallet,
} from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import { useOrganizationSettings } from "@/hooks/use-api-query";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useCanSeeSalary } from "@/hooks/use-permissions";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  SidebarSeparator,
} from "@/components/ui/sidebar";

const items = [
  { titleKey: "sidebar.dashboard", url: "/dashboard", icon: LayoutDashboard },
  { titleKey: "sidebar.employees", url: "/employees", icon: Users },
  { titleKey: "sidebar.recruitment", url: "/recruitment", icon: Briefcase },
  { titleKey: "sidebar.timeAttendance", url: "/attendance", icon: Clock },
  { titleKey: "sidebar.leave", url: "/leave", icon: CalendarDays },
  { titleKey: "sidebar.salaryCalculation", url: "/employees/salary", icon: DollarSign },
  { titleKey: "sidebar.organization", url: "/organization", icon: Building2 },
  { titleKey: "sidebar.settings", url: "/settings", icon: Settings },
];

// Helper function to generate slug from company name
function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function AppSidebar() {
  const { data: organizationSettings } = useOrganizationSettings();
  const { t } = useTranslation();
  // Payroll is salary data, so it is only offered to roles that may see pay.
  const canSeeSalary = useCanSeeSalary();
  const isFreePlan = organizationSettings?.planType === 'FREE';
  const isAdvancedPlan = organizationSettings?.planType === 'ADVANCED';
  
  // Generate company slug from company name
  const companySlug = useMemo(() => {
    if (!organizationSettings?.name) return null;
    return slugify(organizationSettings.name);
  }, [organizationSettings?.name]);

  const clockAppUrl = `${window.location.origin}/clock`;
  const careerPageUrl = companySlug ? `/careers/${companySlug}` : null;

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <Link to="/" className="inline-flex items-center justify-center p-4">
          <img src="/hrimlogo1.svg" alt="HRim" className="app-logo app-logo-white h-8" />
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-sidebar-foreground/80 text-xs uppercase tracking-wider">
            {t('sidebar.mainMenu')}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {[
                ...items,
                ...(canSeeSalary
                  ? [{ titleKey: "sidebar.payroll", url: "/payroll", icon: Wallet }]
                  : []),
                ...(isAdvancedPlan ? [{ titleKey: "sidebar.roles", url: "/roles", icon: Users }] : []),
                ...(isFreePlan ? [{ titleKey: "sidebar.upgrade", url: "/upgrade", icon: ExternalLink }] : []),
              ].map((item) => (
                <SidebarMenuItem key={item.titleKey}>
                  <SidebarMenuButton asChild>
                    <NavLink
                      to={item.url}
                      end
                      className={({ isActive }) =>
                        isActive
                          ? "bg-sidebar-accent text-sidebar-accent-foreground"
                          : "hover:bg-sidebar-accent/50"
                      }
                    >
                      <item.icon className="h-4 w-4" />
                      <span>{t(item.titleKey)}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild>
                  <NavLink
                    to="/quickstart"
                    end
                    className={({ isActive }) =>
                      isActive
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "hover:bg-sidebar-accent/50"
                    }
                  >
                    <BookOpen className="h-4 w-4" />
                    <span>{t('sidebar.quickstart')}</span>
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton asChild>
                  <a
                    href={clockAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:bg-sidebar-accent/50"
                  >
                    <Clock className="h-4 w-4" />
                    <span>{t('sidebar.clockApp')}</span>
                    <ExternalLink className="h-3 w-3 ml-auto" />
                  </a>
                </SidebarMenuButton>
              </SidebarMenuItem>
              {careerPageUrl && (
                <SidebarMenuItem>
                  <SidebarMenuButton asChild>
                    <a
                      href={careerPageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:bg-sidebar-accent/50"
                    >
                      <FileText className="h-4 w-4" />
                      <span>{t('sidebar.careerPage')}</span>
                      <ExternalLink className="h-3 w-3 ml-auto" />
                    </a>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarFooter>
    </Sidebar>
  );
}
