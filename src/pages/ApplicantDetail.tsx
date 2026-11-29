import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Mail, Loader2, Download, FileText, ExternalLink } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useApplicant, useUpdateApplicantStatus } from "@/hooks/use-api-query";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { format } from "date-fns";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApplicantNotes } from "@/components/ApplicantNotes";

export default function ApplicantDetail() {
  const { t } = useTranslation();
  const params = useParams();
  const jobId = params.jobId || "";
  const applicantId = params.applicantId || "";
  
  const { data: applicant, isLoading, error } = useApplicant(jobId, applicantId);
  const updateStatusMutation = useUpdateApplicantStatus();
  const [interviewOpen, setInterviewOpen] = useState(false);
  const [interviewAt, setInterviewAt] = useState("");

  const statusMap: Record<string, string> = {
    PENDING: t('applicantDetail.pending'),
    REVIEWED: t('applicantDetail.reviewed'),
    INTERVIEWED: t('applicantDetail.interviewed'),
    REJECTED: t('applicantDetail.rejected'),
    HIRED: t('applicantDetail.hired'),
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  if (error || !applicant) {
    return (
      <div className="space-y-4">
        <p className="text-muted-foreground">{t('applicantDetail.applicantNotFound')}</p>
        <Link to={`/recruitment/${jobId}`}>
          <Button variant="outline">{t('applicantDetail.backToJob')}</Button>
        </Link>
      </div>
    );
  }


  const handleDownloadResume = () => {
    if (!applicant.resume) return;

    try {
      // Check if it's a base64 data URL
      if (applicant.resume.startsWith('data:')) {
        // Extract mime type and base64 data
        const matches = applicant.resume.match(/^data:([^;]+);base64,(.+)$/);
        if (matches) {
          const mimeType = matches[1];
          const base64Data = matches[2];
          
          // Convert base64 to blob
          const byteCharacters = atob(base64Data);
          const byteNumbers = new Array(byteCharacters.length);
          for (let i = 0; i < byteCharacters.length; i++) {
            byteNumbers[i] = byteCharacters.charCodeAt(i);
          }
          const byteArray = new Uint8Array(byteNumbers);
          const blob = new Blob([byteArray], { type: mimeType });
          
          // Determine file extension from mime type
          let extension = 'pdf';
          if (mimeType.includes('word')) extension = 'docx';
          else if (mimeType.includes('msword')) extension = 'doc';
          else if (mimeType.includes('text')) extension = 'txt';
          else if (mimeType.includes('pdf')) extension = 'pdf';
          
          // Create download link
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `${applicant.name.replace(/\s+/g, '_')}_resume.${extension}`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
          
          toast.success(t('applicantDetail.resumeDownloadedSuccess'));
        }
      } else {
        // It's a URL, open in new tab
        window.open(applicant.resume, '_blank');
      }
    } catch (error) {
      console.error("Error downloading resume:", error);
      toast.error(t('applicantDetail.failedToDownloadResume'));
    }
  };

  const handleViewResume = () => {
    if (!applicant.resume) return;

    try {
      // Check if it's a base64 data URL
      if (applicant.resume.startsWith('data:')) {
        // Open in new window
        const newWindow = window.open();
        if (newWindow) {
          newWindow.document.write(`
            <html>
              <head><title>${applicant.name} - Resume</title></head>
              <body style="margin:0;padding:0;">
                <embed src="${applicant.resume}" type="application/pdf" style="width:100%;height:100vh;" />
              </body>
            </html>
          `);
        }
      } else {
        // It's a URL, open in new tab
        window.open(applicant.resume, '_blank');
      }
    } catch (error) {
      console.error("Error viewing resume:", error);
      toast.error(t('applicantDetail.failedToViewResume'));
    }
  };

  /**
   * Moving to INTERVIEWED asks for the time first, because the applicant is
   * emailed on the way through and an invitation with no date in it is worse
   * than useful. Every other status applies immediately.
   */
  function handleStatusChange(newStatus: string) {
    if (newStatus === "INTERVIEWED") {
      setInterviewOpen(true);
      return;
    }
    applyStatus(newStatus);
  }

  function applyStatus(newStatus: string, interviewAt?: string | null) {
    updateStatusMutation.mutate(
      { jobId, applicantId, status: newStatus as any, interviewAt },
      {
        onSuccess: () => {
          toast.success(t('applicantDetail.statusUpdated'));
          setInterviewOpen(false);
          setInterviewAt("");
        },
        onError: (error: any) => {
          toast.error(error.message || t('applicantDetail.failedToUpdateStatus'));
        },
      }
    );
  }

  return (
    <div className="space-y-6">
      <Link to={`/recruitment/${jobId}`}>
        <Button variant="outline">{t('applicantDetail.back')}</Button>
      </Link>
      <Card className="bg-gradient-card w-full max-w-2xl">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>{applicant.name}</CardTitle>
            <Badge variant={applicant.status === "PENDING" ? "secondary" : "default"}>
              {statusMap[applicant.status] || applicant.status}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <div className="text-sm text-muted-foreground mb-1">{t('applicantDetail.email')}</div>
              <div className="text-sm font-medium flex items-center gap-2">
                <Mail className="h-4 w-4" />
                {applicant.email}
              </div>
            </div>
            {applicant.phone && (
              <div>
                <div className="text-sm text-muted-foreground mb-1">{t('applicantDetail.phone')}</div>
                <div className="text-sm font-medium">{applicant.phone}</div>
              </div>
            )}
            <div>
              <div className="text-sm text-muted-foreground mb-1">{t('applicantDetail.appliedDate')}</div>
              <div className="text-sm font-medium">
                {applicant.appliedDate 
                  ? format(new Date(applicant.appliedDate), "dd/MM/yyyy")
                  : "N/A"}
              </div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground mb-1">{t('applicantDetail.status')}</div>
              <Select
                value={applicant.status}
                onValueChange={handleStatusChange}
                disabled={updateStatusMutation.isPending}
              >
                <SelectTrigger className="w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PENDING">{t('applicantDetail.pending')}</SelectItem>
                  <SelectItem value="REVIEWED">{t('applicantDetail.reviewed')}</SelectItem>
                  <SelectItem value="INTERVIEWED">{t('applicantDetail.interviewed')}</SelectItem>
                  <SelectItem value="REJECTED">{t('applicantDetail.rejected')}</SelectItem>
                  <SelectItem value="HIRED">{t('applicantDetail.hired')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          
          {applicant.coverLetter && (
            <div className="pt-4 border-t">
              <div className="text-sm text-muted-foreground mb-2">{t('applicantDetail.coverLetter')}</div>
              <p className="text-sm whitespace-pre-wrap">{applicant.coverLetter}</p>
            </div>
          )}
          
          {applicant.resume && (
            <div className="pt-4 border-t">
              <div className="text-sm text-muted-foreground mb-3">{t('applicantDetail.resume')}</div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleViewResume}
                  className="gap-2"
                >
                  <FileText className="h-4 w-4" />
                  {t('applicantDetail.viewResume')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadResume}
                  className="gap-2"
                >
                  <Download className="h-4 w-4" />
                  {t('applicantDetail.download')}
                </Button>
                {!applicant.resume.startsWith('data:') && (
                  <a
                    href={applicant.resume}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-3 py-1.5 text-sm border rounded-md hover:bg-accent"
                  >
                    <ExternalLink className="h-4 w-4" />
                    {t('applicantDetail.openUrl')}
                  </a>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                {applicant.resume.startsWith('data:') 
                  ? t('applicantDetail.resumeUploadedAsFile')
                  : `${t('applicantDetail.resumeUrl')}: ${applicant.resume.substring(0, 50)}...`}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <ApplicantNotes jobId={jobId!} applicantId={applicantId!} />

      <Dialog open={interviewOpen} onOpenChange={setInterviewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('applicantDetail.scheduleInterview')}</DialogTitle>
            <DialogDescription>
              {t('applicantDetail.scheduleInterviewDescription')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="interview-at">{t('applicantDetail.interviewTime')}</Label>
            <Input
              id="interview-at"
              type="datetime-local"
              value={interviewAt}
              onChange={(e) => setInterviewAt(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setInterviewOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => applyStatus("INTERVIEWED", null)}
              disabled={updateStatusMutation.isPending}
            >
              {t('applicantDetail.interviewNoTime')}
            </Button>
            <Button
              onClick={() =>
                applyStatus("INTERVIEWED", new Date(interviewAt).toISOString())
              }
              disabled={!interviewAt || updateStatusMutation.isPending}
            >
              {t('applicantDetail.sendInvitation')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
