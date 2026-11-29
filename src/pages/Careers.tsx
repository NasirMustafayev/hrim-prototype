import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MapPin, Briefcase, ArrowRight, Loader2, Building2 } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { usePublicCompany, usePublicCompanyJobs } from "@/hooks/use-api-query";
import { useTheme } from "@/theme/ThemeProvider";
import { useTranslation } from "react-i18next";
import { getCompanyAvatar } from "@/lib/avatar";

export default function Careers() {
  const { t } = useTranslation();
  const { companyName } = useParams<{ companyName: string }>();
  const { theme } = useTheme();
  const { data: company, isLoading: companyLoading, error: companyError } = usePublicCompany(companyName || "");
  const { data: jobs, isLoading: jobsLoading, error: jobsError } = usePublicCompanyJobs(companyName || "");

  const typeMap: Record<string, string> = {
    FULL_TIME: t('careers.fullTime'),
    PART_TIME: t('careers.partTime'),
    CONTRACT: t('careers.contract'),
  };

  if (companyLoading || jobsLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (companyError || !company) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Card className="w-full max-w-md">
          <CardContent className="pt-6 text-center">
            <h2 className="text-2xl font-bold mb-2">{t('careers.companyNotFound')}</h2>
            <p className="text-muted-foreground mb-4">
              {t('careers.companyNotFoundMessage')}
            </p>
            <Link to="/">
              <Button>{t('careers.goHome')}</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-3">
            <img
              src="/hrimlogo1.svg"
              alt="HRim"
              className={`h-8 app-logo ${theme === "dark" ? "app-logo-white" : "app-logo-oxford-blue"}`}
            />
            <img
              src={getCompanyAvatar(company)}
              alt={company.name}
              className="w-8 h-8 rounded object-cover"
            />
            <span className="text-lg font-semibold">{company.name}</span>
          </Link>
          <Link to="/">
            <Button variant="outline" size="sm">
              {t('careers.backToHome')}
            </Button>
          </Link>
        </div>
      </header>

      {/* Hero Section */}
      <section className="border-b bg-gradient-to-b from-card to-background py-12">
        <div className="container mx-auto px-6">
          <div className="flex items-center gap-3 mb-4">
            <Building2 className="h-6 w-6 text-primary" />
            <h1 className="text-4xl font-bold">{t('careers.joinCompany', { name: company.name })}</h1>
          </div>
          <p className="text-lg text-muted-foreground max-w-2xl">
            {company.industry && `${company.industry} • `}
            {company.address || ""}
          </p>
        </div>
      </section>

      {/* Jobs Listing */}
      <main className="container mx-auto px-6 py-8">
        <div className="mb-6">
          <h2 className="text-2xl font-bold mb-2">{t('careers.openPositions')}</h2>
          <p className="text-muted-foreground">
            {jobs?.length || 0} {jobs?.length === 1 ? t('careers.position') : t('careers.positions')} {t('careers.available')}
          </p>
        </div>

        {jobsError ? (
          <Card>
            <CardContent className="pt-6 text-center text-destructive">
              <p>{t('careers.errorLoadingJobs')}</p>
            </CardContent>
          </Card>
        ) : jobs && jobs.length > 0 ? (
          <div className="grid gap-4">
            {jobs.map((job) => (
              <Card key={job.id} className="bg-gradient-card hover:shadow-md transition-shadow">
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="space-y-2 flex-1">
                      <CardTitle className="text-xl">{job.title}</CardTitle>
                      <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                        <span className="flex items-center gap-1">
                          <MapPin className="h-4 w-4" />
                          {job.location}
                        </span>
                        <span className="flex items-center gap-1">
                          <Briefcase className="h-4 w-4" />
                          {typeMap[job.type] || job.type}
                        </span>
                        <span className="text-muted-foreground">{t('careers.department')}: {job.department}</span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Badge variant="outline" className="text-xs px-2 py-0.5">
                        {typeMap[job.type] || job.type}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground line-clamp-2 mb-4">
                    {job.description}
                  </p>
                  <Link to={`/careers/${company.slug}/jobs/${job.id}`}>
                    <Button className="gap-2">
                      {t('careers.viewDetails')}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="pt-6 text-center">
              <p className="text-muted-foreground mb-4">
                {t('careers.noOpenPositions')}
              </p>
              <p className="text-sm text-muted-foreground">
                {t('careers.checkBackSoon', { email: company.email || t('careers.contactUs') })}
              </p>
            </CardContent>
          </Card>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t mt-12 py-6">
        <div className="container mx-auto px-6 text-center text-sm text-muted-foreground">
          <p>© {new Date().getFullYear()} {company.name}. {t('careers.allRightsReserved')}.</p>
          {company.address && <p className="mt-1">{company.address}</p>}
          {company.email && <p className="mt-1">{t('careers.contact')}: {company.email}</p>}
        </div>
      </footer>
    </div>
  );
}

