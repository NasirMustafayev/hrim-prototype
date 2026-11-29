import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Compass,
  Users,
  Clock3,
  Briefcase,
  Shield,
  LayoutDashboard,
  BookOpen,
  CheckCircle,
} from "lucide-react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useAuth } from "@/auth/AuthProvider";
import { useTheme } from "@/theme/ThemeProvider";
import { useNavigate } from "react-router-dom";

const Quickstart = () => {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const { theme } = useTheme();
  const navigate = useNavigate();

  const nav = [
    { id: "intro", label: t("quickstart.nav.intro") },
    { id: "steps", label: t("quickstart.nav.steps") },
    { id: "guides", label: t("quickstart.nav.guides", { defaultValue: "Guides" }) },
    { id: "modules", label: t("quickstart.nav.modules") },
    { id: "tips", label: t("quickstart.nav.tips") },
  ];

  const steps = [
    { icon: Compass, id: "setup", title: t("quickstart.steps.setupTitle"), desc: t("quickstart.steps.setupDesc") },
    { icon: Users, id: "team", title: t("quickstart.steps.teamTitle"), desc: t("quickstart.steps.teamDesc") },
    { icon: Clock3, id: "attendance", title: t("quickstart.steps.attendanceTitle"), desc: t("quickstart.steps.attendanceDesc") },
    { icon: Briefcase, id: "jobs", title: t("quickstart.steps.jobsTitle"), desc: t("quickstart.steps.jobsDesc") },
    { icon: Shield, id: "roles", title: t("quickstart.steps.rolesTitle"), desc: t("quickstart.steps.rolesDesc") },
  ];

  const modules = [
    { icon: LayoutDashboard, title: t("quickstart.modules.dashboardTitle"), desc: t("quickstart.modules.dashboardDesc") },
    { icon: Users, title: t("quickstart.modules.employeesTitle"), desc: t("quickstart.modules.employeesDesc") },
    { icon: Clock3, title: t("quickstart.modules.attendanceTitle"), desc: t("quickstart.modules.attendanceDesc") },
    { icon: Briefcase, title: t("quickstart.modules.recruitmentTitle"), desc: t("quickstart.modules.recruitmentDesc") },
  ];

  const deepGuides = [
    {
      slug: "company-setup",
      icon: Compass,
      title: t("quickstart.sections.companySetup.title"),
      desc: t("quickstart.sections.companySetup.subtitle"),
    },
    {
      slug: "employee-management",
      icon: Users,
      title: t("quickstart.sections.employees.title"),
      desc: t("quickstart.sections.employees.subtitle"),
    },
    {
      slug: "attendance-tracking",
      icon: Clock3,
      title: t("quickstart.sections.attendance.title"),
      desc: t("quickstart.sections.attendance.subtitle"),
    },
    {
      slug: "attendance-clock",
      icon: Clock3,
      title: t("quickstart.sections.clockApp.title"),
      desc: t("quickstart.sections.clockApp.subtitle"),
    },
    {
      slug: "recruitment",
      icon: Briefcase,
      title: t("quickstart.sections.recruitment.title"),
      desc: t("quickstart.sections.recruitment.subtitle"),
    },
    {
      slug: "roles",
      icon: Shield,
      title: t("quickstart.sections.roles.title"),
      desc: t("quickstart.sections.roles.subtitle"),
    },
  ];


  return (
    <div className="min-h-screen bg-muted/40 flex flex-col">
      <header className="w-full border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <Link to="/" className="inline-flex" aria-label="Go to landing">
              <img
                src="/hrimlogo1.svg"
                alt="HRim"
                className={`h-8 sm:h-9 app-logo ${theme === "dark" ? "app-logo-white" : "app-logo-oxford-blue"}`}
              />
            </Link>
            <span className="sr-only">HRim</span>
          </div>
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            {isAuthenticated ? (
              <Button size="sm" onClick={() => navigate("/dashboard")}>
                {t("auth.goToDashboard")}
              </Button>
            ) : (
              <Button size="sm" asChild>
                <Link to="/login">{t("auth.signIn")}</Link>
              </Button>
            )}
          </div>
        </div>
      </header>
      <div className="flex flex-1">
        <aside className="hidden md:block w-64 border-r bg-card/60">
          <div className="p-4">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
              {t("quickstart.nav.title")}
            </h2>
            <nav className="mt-4 space-y-2 text-sm">
              {nav.map((item) => (
                <a key={item.id} href={`#${item.id}`} className="block rounded px-2 py-1 hover:bg-muted">
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="mt-6">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                {t("quickstart.sectionsTitle", { defaultValue: "Deep guides" })}
              </p>
              <div className="space-y-1 text-sm">
                {deepGuides.map((guide) => (
                  <Link
                    key={guide.slug}
                    to={`/quickstart/${guide.slug}`}
                    className="block rounded px-2 py-1 hover:bg-muted"
                  >
                    {guide.title}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </aside>

        <ScrollArea className="flex-1 h-[calc(100vh-72px)]">
          <div className="max-w-5xl mx-auto p-6 space-y-6">
          <section id="intro" className="space-y-3">
            <h1 className="text-3xl font-bold tracking-tight">{t("quickstart.title")}</h1>
            <p className="text-muted-foreground max-w-3xl">
              {t("quickstart.subtitle")}
            </p>
            <div className="flex gap-3">
              <Button asChild>
                <Link to="/dashboard">{t("quickstart.goToDashboard")}</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/register">{t("quickstart.createCompany")}</Link>
              </Button>
            </div>
          </section>

          <Separator />

          <section>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-primary" />
                  {t("quickstart.sectionsTitle", { defaultValue: "Deep guides" })}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-2">
                {deepGuides.map((guide) => {
                  const Icon = guide.icon;
                  return (
                    <Link
                      key={guide.slug}
                      to={`/quickstart/${guide.slug}`}
                      className="rounded-lg border p-4 bg-card/60 hover:bg-muted transition"
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <Icon className="h-5 w-5 text-primary" />
                        <h3 className="font-semibold">{guide.title}</h3>
                      </div>
                      <p className="text-sm text-muted-foreground">{guide.desc}</p>
                      <div className="mt-3 text-xs font-semibold text-primary uppercase tracking-wide">
                        {t("quickstart.sections.cta", { defaultValue: "Open guide" })}
                      </div>
                    </Link>
                  );
                })}
              </CardContent>
            </Card>
          </section>

          <Separator />

          <section id="steps">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CheckCircle className="h-5 w-5 text-primary" />
                  {t("quickstart.stepsTitle")}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {steps.map((step) => {
                  const Icon = step.icon;
                  return (
                    <div key={step.id} className="flex gap-3 rounded-lg border p-4 bg-card/60">
                      <div className="h-10 w-10 flex items-center justify-center rounded-full bg-primary/10 text-primary">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="font-semibold">{step.title}</h3>
                        <p className="text-sm text-muted-foreground">{step.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </section>

          <section id="modules">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-primary" />
                  {t("quickstart.modulesTitle")}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-2">
                {modules.map((mod) => {
                  const Icon = mod.icon;
                  return (
                    <div key={mod.title} className="rounded-lg border p-4 bg-card/60">
                      <div className="flex items-center gap-2 mb-2">
                        <Icon className="h-5 w-5 text-primary" />
                        <h3 className="font-semibold">{mod.title}</h3>
                      </div>
                      <p className="text-sm text-muted-foreground">{mod.desc}</p>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </section>

          <section id="tips">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5 text-primary" />
                  {t("quickstart.tipsTitle")}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-muted-foreground">
                <p>{t("quickstart.tipData")}</p>
                <p>{t("quickstart.tipRoles")}</p>
                <p>{t("quickstart.tipSupport")}</p>
              </CardContent>
            </Card>
          </section>
        </div>
        </ScrollArea>
      </div>
    </div>
  );
};

export default Quickstart;
