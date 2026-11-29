import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MapPin, Briefcase, ArrowLeft, Loader2, Building2, CheckCircle2 } from "lucide-react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { usePublicJob, useApplyToJob } from "@/hooks/use-api-query";
import { useTheme } from "@/theme/ThemeProvider";
import { useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { TurnstileWidget } from "@/components/TurnstileWidget";

export default function CareerJobDetail() {
  const { t } = useTranslation();
  const { companyName, jobId } = useParams<{ companyName: string; jobId: string }>();
  const navigate = useNavigate();
  const { theme } = useTheme();

  const typeMap: Record<string, string> = {
    FULL_TIME: t('careers.fullTime'),
    PART_TIME: t('careers.partTime'),
    CONTRACT: t('careers.contract'),
  };
  
  
  const { data: job, isLoading, error } = usePublicJob(jobId ?? '');
  const applyMutation = useApplyToJob();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [coverLetter, setCoverLetter] = useState("");
  const [resume, setResume] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeFileName, setResumeFileName] = useState("");
  const [showSuccess, setShowSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const hasTurnstile = !!import.meta.env.VITE_TURNSTILE_SITE_KEY;

  // Ensure jobId is available
  if (!jobId) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Card className="w-full max-w-md">
          <CardContent className="pt-6 text-center">
            <h2 className="text-2xl font-bold mb-2">{t('careerJobDetail.invalidJobId')}</h2>
            <p className="text-muted-foreground mb-4">
              {t('careerJobDetail.noJobIdProvided')}
            </p>
            {companyName && (
              <Link to={`/careers/${companyName}`}>
                <Button>{t('careerJobDetail.backToCareers')}</Button>
              </Link>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      const allowedTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'];
      const maxSize = 5 * 1024 * 1024; // 5MB
      
      if (!allowedTypes.includes(file.type)) {
        toast.error(t('careerJobDetail.pleaseUploadValidFile'));
        e.target.value = "";
        return;
      }
      
      if (file.size > maxSize) {
        toast.error(t('careerJobDetail.fileSizeLimit'));
        e.target.value = "";
        return;
      }
      
      setResumeFile(file);
      setResumeFileName(file.name);
      setResume(""); // Clear URL field if file is selected
    }
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      toast.error(t('careerJobDetail.fillRequiredFields'));
      return;
    }

    setIsSubmitting(true);

    try {
      // Use file upload if file is selected, otherwise use URL
      const resumeUrl = resume.trim() || undefined;

      applyMutation.mutate(
        {
          jobId: jobId!,
          data: {
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim() || undefined,
            coverLetter: coverLetter.trim() || undefined,
            resume: resumeUrl, // For URL-based resumes (legacy support)
            turnstileToken: turnstileToken || undefined,
          },
          resumeFile: resumeFile || undefined, // File upload takes precedence
        },
        {
          onSuccess: () => {
            toast.success(t('careerJobDetail.applicationSubmittedSuccess'));
            setShowSuccess(true);
            // Reset form
            setName("");
            setEmail("");
            setPhone("");
            setCoverLetter("");
            setResume("");
            setResumeFile(null);
            setResumeFileName("");
          },
          onError: (error: any) => {
            toast.error(error.message || t('careerJobDetail.unexpectedError'));
          },
          onSettled: () => {
            setIsSubmitting(false);
          },
        }
      );
    } catch (error) {
      console.error("Form submission error:", error);
      toast.error(t('careerJobDetail.unexpectedError'));
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    const errorMessage = error instanceof Error ? error.message : 'This job posting is no longer available or doesn\'t exist.';
    const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
    const expectedUrl = `${apiBaseUrl}/public/jobs/${jobId}`;
    
    // Check if it's a network error
    const isNetworkError = errorMessage.toLowerCase().includes('network') || 
                          errorMessage.toLowerCase().includes('fetch') ||
                          errorMessage.toLowerCase().includes('timeout');
    
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Card className="w-full max-w-md">
          <CardContent className="pt-6 text-center space-y-4">
            <h2 className="text-2xl font-bold">{isNetworkError ? t('careerJobDetail.connectionError') : t('careerJobDetail.jobNotFound')}</h2>
            <p className="text-muted-foreground">{errorMessage}</p>
            {isNetworkError && (
              <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-md p-3 text-left text-xs">
                <p className="font-semibold mb-1">{t('careerJobDetail.troubleshooting')}</p>
                <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                  <li>{t('careerJobDetail.ensureBackendRunning')}</li>
                  <li>{t('careerJobDetail.checkApiAccessible', { url: apiBaseUrl })}</li>
                  <li>{t('careerJobDetail.verifyCorsSettings')}</li>
                  <li>{t('careerJobDetail.checkBrowserConsole')}</li>
                </ul>
              </div>
            )}
            <div className="text-xs text-muted-foreground font-mono bg-muted p-2 rounded text-left space-y-1">
              <div><strong>{t('careerJobDetail.jobId')}:</strong> {jobId || 'N/A'}</div>
              <div><strong>{t('careers.company')}:</strong> {companyName || 'N/A'}</div>
              <div className="pt-2 border-t mt-2">
                <div><strong>{t('careerJobDetail.expectedApiUrl')}:</strong></div>
                <div className="break-all text-[10px]">{expectedUrl}</div>
              </div>
            </div>
            {companyName && (
              <Link to={`/careers/${companyName}`}>
                <Button>{t('careerJobDetail.backToCareers')}</Button>
              </Link>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!isLoading && !job) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Card className="w-full max-w-md">
          <CardContent className="pt-6 text-center space-y-4">
            <h2 className="text-2xl font-bold">{t('careerJobDetail.jobNotFound')}</h2>
            <p className="text-muted-foreground">
              {t('careerJobDetail.jobNotAvailable')}
            </p>
            <div className="text-xs text-muted-foreground font-mono bg-muted p-2 rounded">
              {t('careerJobDetail.jobId')}: {jobId || 'N/A'}<br />
              {t('careers.company')}: {companyName || 'N/A'}<br />
              {t('careerJobDetail.status')}: {isLoading ? t('careerJobDetail.loading') : t('careerJobDetail.loadedButNoData')}
            </div>
            {companyName && (
              <Link to={`/careers/${companyName}`}>
                <Button>{t('careerJobDetail.backToCareers')}</Button>
              </Link>
            )}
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
            <span className="text-lg font-semibold">{job.company?.name || "Careers"}</span>
          </Link>
          <Link to={`/careers/${companyName || job.company?.slug}`}>
            <Button variant="outline" size="sm" className="gap-2">
              <ArrowLeft className="h-4 w-4" />
              {t('careerJobDetail.backToJobs')}
            </Button>
          </Link>
        </div>
      </header>

      <main className="container mx-auto px-6 py-8">
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Job Details */}
          <div className="lg:col-span-2 space-y-6">
            <Card className="bg-gradient-card">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="space-y-2">
                    <CardTitle className="text-3xl">{job.title}</CardTitle>
                    <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                      <span className="flex items-center gap-1">
                        <Building2 className="h-4 w-4" />
                        {job.company?.name}
                      </span>
                      <span className="flex items-center gap-1">
                        <MapPin className="h-4 w-4" />
                        {job.location}
                      </span>
                      <span className="flex items-center gap-1">
                        <Briefcase className="h-4 w-4" />
                        {typeMap[job.type] || job.type}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Badge variant="outline" className="text-xs px-2 py-0.5">
                      {typeMap[job.type] || job.type}
                    </Badge>
                    <Badge className="text-xs px-2 py-0.5">{job.department}</Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <h3 className="font-semibold mb-2">{t('careerJobDetail.jobDescription')}</h3>
                  <div className="text-sm text-muted-foreground whitespace-pre-wrap">{job.description}</div>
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
                  <p className="text-sm text-muted-foreground">
                    {t('careerJobDetail.posted')}: {new Date(job.postedDate).toLocaleDateString()}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Application Form */}
          <div className="lg:col-span-1">
            <Card className="bg-gradient-card sticky top-4">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>{t('careerJobDetail.applyForPosition')}</CardTitle>
                  {hasTurnstile && (
                    <Badge variant="outline" className="text-xs">
                      {t('careerJobDetail.protected')}
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {showSuccess ? (
                  <div className="text-center py-6 space-y-4">
                    <CheckCircle2 className="h-12 w-12 text-secondary mx-auto" />
                    <div>
                      <h3 className="font-semibold mb-2">{t('careerJobDetail.applicationSubmitted')}</h3>
                      <p className="text-sm text-muted-foreground mb-4">
                        {t('careerJobDetail.thankYouMessage')}
                      </p>
                      <Button
                        onClick={() => {
                          setShowSuccess(false);
                          navigate(`/careers/${companyName || job.company?.slug}`);
                        }}
                        className="w-full"
                      >
                        {t('careerJobDetail.viewOtherPositions')}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleApply} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="app-name">{t('careerJobDetail.fullName')} *</Label>
                      <Input
                        id="app-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        placeholder="John Doe"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="app-email">{t('common.email')} *</Label>
                      <Input
                        id="app-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        placeholder="john@example.com"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="app-phone">{t('careerJobDetail.phone')}</Label>
                      <Input
                        id="app-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+1 (555) 123-4567"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="app-resume-file">{t('careerJobDetail.resumeOptional')}</Label>
                      <Input
                        id="app-resume-file"
                        type="file"
                        accept=".pdf,.doc,.docx,.txt"
                        onChange={handleFileChange}
                        className="cursor-pointer"
                      />
                      {resumeFileName && (
                        <p className="text-xs text-muted-foreground flex items-center gap-2">
                          <span className="text-secondary">✓</span>
                          {resumeFileName}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {t('careerJobDetail.uploadResume')}
                      </p>
                      <div className="pt-2 border-t">
                        <Label htmlFor="app-resume-url" className="text-xs text-muted-foreground">{t('careerJobDetail.orPasteResumeUrl')}</Label>
                        <Input
                          id="app-resume-url"
                          type="url"
                          value={resume}
                          onChange={(e) => {
                            setResume(e.target.value);
                            if (e.target.value) {
                              setResumeFile(null);
                              setResumeFileName("");
                            }
                          }}
                          placeholder="https://..."
                          className="mt-1"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="app-cover">{t('careerJobDetail.coverLetterOptional')}</Label>
                      <Textarea
                        id="app-cover"
                        rows={4}
                        value={coverLetter}
                        onChange={(e) => setCoverLetter(e.target.value)}
                        placeholder={t('careerJobDetail.coverLetterPlaceholder')}
                      />
                    </div>

                    {hasTurnstile && (
                      <div className="space-y-2">
                        <Label>{t('auth.verification', { defaultValue: 'Verification' })}</Label>
                        <TurnstileWidget onVerify={setTurnstileToken} action="job_application" />
                      </div>
                    )}

                    <Button
                      type="submit"
                      className="w-full"
                      disabled={applyMutation.isPending || isSubmitting || (hasTurnstile && !turnstileToken)}
                    >
                      {applyMutation.isPending || isSubmitting ? t('careerJobDetail.submitting') : t('careerJobDetail.submitApplication')}
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t mt-12 py-6">
        <div className="container mx-auto px-6 text-center text-sm text-muted-foreground">
          <p>© {new Date().getFullYear()} {job.company?.name || "HRim"}. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}

