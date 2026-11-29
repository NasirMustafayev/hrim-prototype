import { Link, useParams } from "react-router-dom";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { BookOpen, Building2, Users, Clock3, Briefcase, Shield } from "lucide-react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useAuth } from "@/auth/AuthProvider";
import { useTheme } from "@/theme/ThemeProvider";

type SectionConfig = {
  slug: string;
  icon: any;
  title: string;
  subtitle: string;
  steps: string[];
  highlights: string[];
  extraBlocks?: React.ReactNode;
  visuals?: string[];
};

const QuickstartSection = () => {
  const { t } = useTranslation();
  const { slug } = useParams<{ slug: string }>();
  const { isAuthenticated } = useAuth();
  const { theme } = useTheme();

  const sections: SectionConfig[] = useMemo(
    () => [
      {
        slug: "company-setup",
        icon: Building2,
        title: t("quickstart.sections.companySetup.title"),
        subtitle: t("quickstart.sections.companySetup.subtitle"),
        steps: [
          t("quickstart.sections.companySetup.steps.1"),
          t("quickstart.sections.companySetup.steps.2"),
          t("quickstart.sections.companySetup.steps.3"),
          t("quickstart.sections.companySetup.steps.4"),
        ],
        highlights: [
          t("quickstart.sections.companySetup.highlights.1"),
          t("quickstart.sections.companySetup.highlights.2"),
          t("quickstart.sections.companySetup.highlights.3"),
        ],
      },
      {
        slug: "employee-management",
        icon: Users,
        title: t("quickstart.sections.employees.title"),
        subtitle: t("quickstart.sections.employees.subtitle"),
        steps: [
          t("quickstart.sections.employees.steps.1"),
          t("quickstart.sections.employees.steps.2"),
          t("quickstart.sections.employees.steps.3"),
          t("quickstart.sections.employees.steps.4"),
        ],
        highlights: [
          t("quickstart.sections.employees.highlights.1"),
          t("quickstart.sections.employees.highlights.2"),
          t("quickstart.sections.employees.highlights.3"),
        ],
      },
      {
        slug: "attendance-tracking",
        icon: Clock3,
        title: t("quickstart.sections.attendance.title"),
        subtitle: t("quickstart.sections.attendance.subtitle"),
        steps: [
          t("quickstart.sections.attendance.steps.1"),
          t("quickstart.sections.attendance.steps.2"),
          t("quickstart.sections.attendance.steps.3"),
          t("quickstart.sections.attendance.steps.4"),
        ],
        highlights: [
          t("quickstart.sections.attendance.highlights.1"),
          t("quickstart.sections.attendance.highlights.2"),
          t("quickstart.sections.attendance.highlights.3"),
        ],
        extraBlocks: (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-primary font-semibold">
                {t("quickstart.sections.attendance.clockBadge")}
                <span className="text-muted-foreground">•</span>
                <span>{t("quickstart.howto.stepByStep", { defaultValue: "Step-by-step" })}</span>
              </div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Clock3 className="h-5 w-5 text-primary" />
                {t("quickstart.sections.attendance.clockTitle")}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-[1.3fr_1fr] items-start">
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  {t("quickstart.sections.attendance.clockDesc")}
                </p>
                <ol className="space-y-2 text-sm">
                  <li className="flex gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-semibold">1</span>
                    <span className="leading-relaxed">
                      {t("quickstart.sections.attendance.clockSteps.1")}
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-semibold">2</span>
                    <span className="leading-relaxed">
                      {t("quickstart.sections.attendance.clockSteps.2")}
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-semibold">3</span>
                    <span className="leading-relaxed">
                      {t("quickstart.sections.attendance.clockSteps.3")}
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-semibold">4</span>
                    <span className="leading-relaxed">
                      {t("quickstart.sections.attendance.clockSteps.4")}
                    </span>
                  </li>
                </ol>
              </div>
              <div className="relative overflow-hidden rounded-lg border bg-gradient-to-br from-primary/10 via-background to-secondary/10 aspect-video flex items-center justify-center">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(99,102,241,0.12),_transparent_45%)]" />
                <div className="relative flex items-center justify-center text-center text-sm font-medium text-muted-foreground px-6">
                  {t("quickstart.sections.attendance.clockImage")}
                </div>
              </div>
            </CardContent>
          </Card>
        ),
      },
      {
        slug: "attendance-clock",
        icon: Clock3,
        title: t("quickstart.sections.clockApp.title"),
        subtitle: t("quickstart.sections.clockApp.subtitle"),
        steps: [
          t("quickstart.sections.clockApp.steps.1"),
          t("quickstart.sections.clockApp.steps.2"),
          t("quickstart.sections.clockApp.steps.3"),
          t("quickstart.sections.clockApp.steps.4"),
        ],
        highlights: [
          t("quickstart.sections.clockApp.highlights.1"),
          t("quickstart.sections.clockApp.highlights.2"),
          t("quickstart.sections.clockApp.highlights.3"),
        ],
        visuals: [
          t("quickstart.sections.clockApp.visuals.credentials"),
          t("quickstart.sections.clockApp.visuals.login"),
        ],
      },
      {
        slug: "roles",
        icon: Shield,
        title: t("quickstart.sections.roles.title"),
        subtitle: t("quickstart.sections.roles.subtitle"),
        steps: [
          t("quickstart.sections.roles.steps.1"),
          t("quickstart.sections.roles.steps.2"),
          t("quickstart.sections.roles.steps.3"),
          t("quickstart.sections.roles.steps.4"),
        ],
        highlights: [
          t("quickstart.sections.roles.highlights.1"),
          t("quickstart.sections.roles.highlights.2"),
          t("quickstart.sections.roles.highlights.3"),
        ],
      },
      {
        slug: "recruitment",
        icon: Briefcase,
        title: t("quickstart.sections.recruitment.title"),
        subtitle: t("quickstart.sections.recruitment.subtitle"),
        steps: [
          t("quickstart.sections.recruitment.steps.1"),
          t("quickstart.sections.recruitment.steps.2"),
          t("quickstart.sections.recruitment.steps.3"),
          t("quickstart.sections.recruitment.steps.4"),
        ],
        highlights: [
          t("quickstart.sections.recruitment.highlights.1"),
          t("quickstart.sections.recruitment.highlights.2"),
          t("quickstart.sections.recruitment.highlights.3"),
        ],
        extraBlocks: (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-primary font-semibold">
                {t("quickstart.sections.recruitment.careerBadge")}
                <span className="text-muted-foreground">•</span>
                <span>{t("quickstart.howto.stepByStep", { defaultValue: "Step-by-step" })}</span>
              </div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Briefcase className="h-5 w-5 text-primary" />
                {t("quickstart.sections.recruitment.careerTitle")}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-[1.3fr_1fr] items-start">
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  {t("quickstart.sections.recruitment.careerDesc")}
                </p>
                <ol className="space-y-2 text-sm">
                  {[1,2,3].map((num) => (
                    <li key={num} className="flex gap-3">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-semibold">
                        {num}
                      </span>
                      <span className="leading-relaxed">
                        {t(`quickstart.sections.recruitment.careerSteps.${num}` as const)}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="relative overflow-hidden rounded-lg border bg-gradient-to-br from-primary/10 via-background to-secondary/10 aspect-video flex items-center justify-center">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(99,102,241,0.12),_transparent_45%)]" />
                <div className="relative flex items-center justify-center text-center text-sm font-medium text-muted-foreground px-6">
                  {t("quickstart.sections.recruitment.careerImage")}
                </div>
              </div>
            </CardContent>
          </Card>
        ),
      },
    ],
    [t]
  );

  const section = sections.find((s) => s.slug === slug) || sections[0];
  const Icon = section.icon || BookOpen;

  const isCompany = section.slug === "company-setup";
  const isWorkTimes = section.slug === "company-setup";
  const isDepartments = section.slug === "employee-management" || section.slug === "company-setup";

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
              <Button size="sm" asChild>
                <Link to="/dashboard">{t("auth.goToDashboard")}</Link>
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
              {sections.map((item) => {
                const isSub = item.slug.startsWith("attendance-") && item.slug !== "attendance-tracking";
                return (
                  <Link
                    key={item.slug}
                    to={`/quickstart/${item.slug}`}
                    className={`block rounded px-2 py-1 hover:bg-muted ${
                      item.slug === section.slug ? "bg-muted font-semibold" : ""
                    } ${isSub ? "ml-3 border-l pl-2 text-muted-foreground" : ""}`}
                  >
                    {item.title}
                  </Link>
                );
              })}
            </nav>
          </div>
        </aside>

        <ScrollArea className="flex-1 h-[calc(100vh-72px)]">
          <div className="max-w-5xl mx-auto p-6 space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-primary font-semibold">
                <Icon className="h-4 w-4" />
                {t("quickstart.sections.badge")}
              </div>
              <h1 className="text-3xl font-bold tracking-tight">{section.title}</h1>
              <p className="text-muted-foreground max-w-3xl">{section.subtitle}</p>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link to="/quickstart">{t("quickstart.backToOverview")}</Link>
            </Button>
          </div>

          {isCompany && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-primary font-semibold">
                  {t("quickstart.howto.badgeCompany")}
                  <span className="text-muted-foreground">•</span>
                  <span>{t("quickstart.howto.stepByStep", { defaultValue: "Step-by-step" })}</span>
                </div>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Building2 className="h-5 w-5 text-primary" />
                  {t("quickstart.howto.setupCompany.title")}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-[1.3fr_1fr] items-start">
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    {t("quickstart.howto.setupCompany.desc")}
                  </p>
                  <ol className="space-y-2 text-sm">
                    {[1,2,3].map((num) => (
                      <li key={num} className="flex gap-3">
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-semibold">
                          {num}
                        </span>
                        <span className="leading-relaxed">
                          {t(`quickstart.howto.setupCompany.steps.${num}` as const)}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
                <div className="relative overflow-hidden rounded-lg border bg-gradient-to-br from-primary/10 via-background to-secondary/10 aspect-video flex items-center justify-center">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(99,102,241,0.12),_transparent_45%)]" />
                  <div className="relative flex items-center justify-center text-center text-sm font-medium text-muted-foreground px-6">
                    {t("quickstart.howto.setupCompany.image")}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {isWorkTimes && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-primary font-semibold">
                  {t("quickstart.howto.badgeSchedule")}
                  <span className="text-muted-foreground">•</span>
                  <span>{t("quickstart.howto.stepByStep", { defaultValue: "Step-by-step" })}</span>
                </div>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Clock3 className="h-5 w-5 text-primary" />
                  {t("quickstart.howto.workTimes.title")}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-[1.3fr_1fr] items-start">
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    {t("quickstart.howto.workTimes.desc")}
                  </p>
                  <ol className="space-y-2 text-sm">
                    {[1,2,3].map((num) => (
                      <li key={num} className="flex gap-3">
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-semibold">
                          {num}
                        </span>
                        <span className="leading-relaxed">
                          {t(`quickstart.howto.workTimes.steps.${num}` as const)}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
                <div className="relative overflow-hidden rounded-lg border bg-gradient-to-br from-primary/10 via-background to-secondary/10 aspect-video flex items-center justify-center">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(99,102,241,0.12),_transparent_45%)]" />
                  <div className="relative flex items-center justify-center text-center text-sm font-medium text-muted-foreground px-6">
                    {t("quickstart.howto.workTimes.image")}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {isDepartments && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-primary font-semibold">
                  {t("quickstart.howto.badgeTeams")}
                  <span className="text-muted-foreground">•</span>
                  <span>{t("quickstart.howto.stepByStep", { defaultValue: "Step-by-step" })}</span>
                </div>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Building2 className="h-5 w-5 text-primary" />
                  {t("quickstart.howto.departments.title")}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-[1.3fr_1fr] items-start">
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    {t("quickstart.howto.departments.desc")}
                  </p>
                  <ol className="space-y-2 text-sm">
                    {[1,2,3].map((num) => (
                      <li key={num} className="flex gap-3">
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-semibold">
                          {num}
                        </span>
                        <span className="leading-relaxed">
                          {t(`quickstart.howto.departments.steps.${num}` as const)}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
                <div className="relative overflow-hidden rounded-lg border bg-gradient-to-br from-primary/10 via-background to-secondary/10 aspect-video flex items-center justify-center">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(99,102,241,0.12),_transparent_45%)]" />
                  <div className="relative flex items-center justify-center text-center text-sm font-medium text-muted-foreground px-6">
                    {t("quickstart.howto.departments.image")}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {section.slug !== "company-setup" && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-primary font-semibold">
                  {t("quickstart.sections.badge")}
                  <span className="text-muted-foreground">•</span>
                  <span>{t("quickstart.sections.stepsTitle")}</span>
                </div>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <section.icon className="h-5 w-5 text-primary" />
                  {section.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-[1.3fr_1fr] items-start">
                <ol className="space-y-3 text-sm">
                  {section.steps.map((step, idx) => (
                    <li key={step} className="flex gap-3">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-semibold">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>
                <div className="relative overflow-hidden rounded-lg border bg-gradient-to-br from-primary/10 via-background to-secondary/10 aspect-video flex items-center justify-center">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(99,102,241,0.12),_transparent_45%)]" />
                  <div className="relative flex items-center justify-center text-center text-sm font-medium text-muted-foreground px-6">
                    {t("quickstart.sections.visualPlaceholder")}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CheckBullet />
                {t("quickstart.sections.highlightsTitle")}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-2">
              {section.highlights.map((item) => (
                <div key={item} className="rounded-lg border bg-card/60 p-3 text-sm flex gap-2">
                  <CheckBullet />
                  <span className="leading-relaxed">{item}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          {section.visuals && section.visuals.length > 1 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <section.icon className="h-5 w-5 text-primary" />
                  {t("quickstart.sections.clockApp.visualsTitle")}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-2">
                {section.visuals.map((visual) => (
                  <div key={visual} className="relative overflow-hidden rounded-lg border bg-gradient-to-br from-primary/10 via-background to-secondary/10 aspect-video flex items-center justify-center">
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(99,102,241,0.12),_transparent_45%)]" />
                    <div className="relative flex items-center justify-center text-center text-sm font-medium text-muted-foreground px-6">
                      {visual}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {section.extraBlocks}

          <Separator />

          <div className="flex flex-wrap gap-2 justify-between">
            <Button asChild variant="secondary">
              <Link to="/dashboard">{t("quickstart.goToDashboard")}</Link>
            </Button>
            <Button asChild>
              <Link to="/register">{t("quickstart.createCompany")}</Link>
            </Button>
          </div>
        </div>
      </ScrollArea>
      </div>
    </div>
  );
};

const CheckBullet = () => (
  <span className="mt-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground text-[10px]">
    ✓
  </span>
);

export default QuickstartSection;
