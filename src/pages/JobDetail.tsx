import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MapPin, Mail, Loader2 } from "lucide-react";
import { useParams, Link } from "react-router-dom";
import { useJob, useApplicants } from "@/hooks/use-api-query";
import { useTranslation } from "react-i18next";

export default function JobDetail() {
  const { t } = useTranslation();
  const params = useParams();
  const id = params.id || "";
  const { data: job, isLoading: jobLoading, error: jobError } = useJob(id);
  const { data: applicants, isLoading: applicantsLoading } = useApplicants(id);

  const typeMap: Record<string, string> = {
    FULL_TIME: t('careers.fullTime'),
    PART_TIME: t('careers.partTime'),
    CONTRACT: t('careers.contract'),
  };

  const statusMap: Record<string, string> = {
    PENDING: t('applicantDetail.pending'),
    REVIEWED: t('applicantDetail.reviewed'),
    INTERVIEWED: t('applicantDetail.interviewed'),
    REJECTED: t('applicantDetail.rejected'),
    HIRED: t('applicantDetail.hired'),
  };

  if (jobLoading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  if (jobError) {
    console.error('Job fetch error:', jobError);
    return (
      <div className="space-y-4">
        <p className="text-muted-foreground">
          {jobError instanceof Error ? jobError.message : t('recruitment.jobNotFound')}
        </p>
        <Link to="/recruitment">
          <Button variant="outline">{t('recruitment.backToRecruitment')}</Button>
        </Link>
      </div>
    );
  }

  if (!job) {
    return (
      <div className="space-y-4">
        <p className="text-muted-foreground">{t('recruitment.jobNotFound')}</p>
        <Link to="/recruitment">
          <Button variant="outline">{t('recruitment.backToRecruitment')}</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link to="/recruitment">
        <Button variant="outline">{t('common.back')}</Button>
      </Link>
      <Card className="bg-gradient-card">
        <CardHeader>
          <div className="flex items-start justify-between">
            <div>
              <CardTitle className="text-2xl">{job.title}</CardTitle>
              <div className="flex items-center gap-4 text-sm text-muted-foreground mt-1">
                <span className="flex items-center gap-1">
                  <MapPin className="h-4 w-4" />
                  {job.location}
                </span>
              </div>
            </div>
            <div className="flex gap-2">
              <Badge className="text-xs px-2 py-0.5">{job.department}</Badge>
              <Badge variant="outline" className="text-xs px-2 py-0.5">
                {typeMap[job.type] || job.type}
              </Badge>
              <Badge variant={job.status === 'OPEN' ? 'default' : 'secondary'} className="text-xs px-2 py-0.5">
                {job.status}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <h3 className="font-semibold mb-2">{t('careerJobDetail.jobDescription')}</h3>
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{job.description}</p>
          </div>
          {job.requirements && job.requirements.length > 0 && (
            <div>
              <h3 className="font-semibold mb-2">{t('careerJobDetail.requirements')}</h3>
              <ul className="list-disc list-inside text-sm text-muted-foreground space-y-1">
                {job.requirements.map((req, idx) => (
                  <li key={idx}>{req}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="pt-4 border-t">
            <div className="text-sm text-muted-foreground mb-3">{t('recruitment.applicants')} ({applicants?.length || 0})</div>
            {applicantsLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <div className="space-y-3">
                {applicants && applicants.length > 0 ? (
                  applicants.map((applicant) => (
                    <Link 
                      to={`/recruitment/${job.id}/applicants/${applicant.id}`} 
                      key={applicant.id} 
                      className="p-3 border rounded-md flex items-center justify-between hover:bg-muted/50 transition-colors"
                    >
                      <div>
                        <div className="font-medium">{applicant.name}</div>
                        <div className="text-sm text-muted-foreground flex items-center gap-1">
                          <Mail className="h-3.5 w-3.5" /> {applicant.email}
                        </div>
                      </div>
                      <Badge variant={applicant.status === "PENDING" ? "secondary" : "default"}>
                        {statusMap[applicant.status] || applicant.status}
                      </Badge>
                    </Link>
                  ))
                ) : (
                  <div className="text-sm text-muted-foreground">{t('recruitment.noApplicants')}</div>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
