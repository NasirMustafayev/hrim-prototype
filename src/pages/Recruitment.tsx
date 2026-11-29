import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Users, MapPin, Loader2, Copy, Check, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useJobs, useCreateJob, useUpdateJob, useDeleteJob, useOrganizationSettings } from "@/hooks/use-api-query";
import { useDepartments } from "@/hooks/use-api-query";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";

const Recruitment = () => {
  const { t } = useTranslation();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ 
    title: "", 
    department: "", 
    location: "", 
    type: "FULL_TIME" as "FULL_TIME" | "PART_TIME" | "CONTRACT", 
    status: "OPEN" as "OPEN" | "CLOSED" | "DRAFT",
    description: "",
    requirements: "" as string,
  });

  const { data: jobsData, isLoading, error } = useJobs({ status: "OPEN" });
  const { data: departmentsData } = useDepartments();
  const { data: companySettings } = useOrganizationSettings();
  const createMutation = useCreateJob();
  const updateMutation = useUpdateJob();
  const deleteMutation = useDeleteJob();

  const jobs = jobsData || [];
  const departments = departmentsData || [];
  const [copied, setCopied] = useState(false);

  const totalApplicants = jobs.reduce((sum, job) => sum + (job.applicantCount || 0), 0);

  // Helper to slugify company name for URL
  function slugify(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  const companyName = companySettings?.name || "company";
  const companySlug = slugify(companyName);
  const careersUrl = `${window.location.origin}/careers/${companySlug}`;

  function handleCopyUrl() {
    navigator.clipboard.writeText(careersUrl).then(() => {
      setCopied(true);
      toast.success(t('recruitment.careerUrlCopied'));
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {
      toast.error(t('recruitment.copyCareerUrl'));
    });
  }

  function openCreate() {
    setEditingId(null);
    setForm({ 
      title: "", 
      department: "", 
      location: "", 
      type: "FULL_TIME", 
      status: "OPEN",
      description: "",
      requirements: "",
    });
    setIsFormOpen(true);
  }

  function openEdit(job: any) {
    setEditingId(job.id);
    setForm({ 
      title: job.title, 
      department: job.department, 
      location: job.location, 
      type: job.type, 
      status: job.status,
      description: job.description || "",
      requirements: Array.isArray(job.requirements) ? job.requirements.join('\n') : "",
    });
    setIsFormOpen(true);
  }

  function handleDelete(id: string) {
    if (confirm(t('recruitment.confirmDelete'))) {
      deleteMutation.mutate(id, {
        onSuccess: () => {
          toast.success(t('recruitment.jobDeleted'));
        },
        onError: (error: any) => {
          toast.error(mapPlanError(error.message) || t('recruitment.failedToDelete'));
        },
      });
    }
  }

  const mapPlanError = (message?: string) => {
    if (!message) return "";
    if (message.includes("Job opening limit")) {
      return t('notifications.plan.jobLimit', { defaultValue: 'Job opening limit reached for your plan. Upgrade to add more.' });
    }
    if (message.includes("Employee limit")) {
      return t('notifications.plan.employeeLimit', { defaultValue: 'Employee limit reached for your plan.' });
    }
    return message;
  };

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || !form.department.trim()) {
      toast.error(t('common.fillRequiredFields', { defaultValue: 'Please fill all required fields.' }));
      return;
    }

    const jobData = {
      title: form.title.trim(),
      department: form.department.trim(),
      location: form.location.trim(),
      type: form.type,
      status: form.status,
      description: form.description.trim(),
      requirements: form.requirements.trim() 
        ? form.requirements.split('\n').filter(r => r.trim())
        : [],
    };

    if (editingId) {
      updateMutation.mutate({ id: editingId, data: jobData }, {
        onSuccess: () => {
          toast.success(t('recruitment.jobUpdated'));
          setIsFormOpen(false);
        },
        onError: (error: any) => {
          toast.error(mapPlanError(error.message) || t('recruitment.failedToUpdate'));
        },
      });
    } else {
      createMutation.mutate(jobData, {
        onSuccess: () => {
          toast.success(t('recruitment.jobAdded'));
          setIsFormOpen(false);
        },
        onError: (error: any) => {
          toast.error(mapPlanError(error.message) || t('recruitment.failedToAdd'));
        },
      });
    }
  }

  const typeMap: Record<string, string> = {
    FULL_TIME: t('recruitment.fullTime'),
    PART_TIME: t('recruitment.partTime'),
    CONTRACT: t('recruitment.contract'),
  };

  if (error) {
    return (
      <div className="space-y-6">
        <div className="text-center py-12">
          <p className="text-destructive">Error loading jobs: {(error as Error).message}</p>
          <Button onClick={() => window.location.reload()} className="mt-4">Retry</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <h2 className="text-3xl font-bold tracking-tight">{t('recruitment.title')}</h2>
          <p className="text-muted-foreground">
            {t('recruitment.title')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {companySettings?.name && (
            <div className="flex items-center gap-2 px-3 py-1.5 bg-muted/50 rounded-md border text-sm">
              <span className="text-muted-foreground text-xs hidden sm:inline">{t('recruitment.careers')}</span>
              <span className="font-mono text-xs max-w-[200px] truncate">{careersUrl}</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleCopyUrl}
                className="h-6 w-6 p-0"
                aria-label="Copy URL"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-secondary" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </Button>
              <Link to={`/careers/${companySlug}`} target="_blank" rel="noopener noreferrer">
                <Button variant="ghost" size="sm" className="h-6 w-6 p-0" aria-label="View careers page">
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          )}
          <Button className="gap-2" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            {t('recruitment.addJob')}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="bg-gradient-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {t('recruitment.jobs')}
            </CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{isLoading ? "..." : jobs.length}</div>
            <p className="text-xs text-muted-foreground">
              Across all departments
            </p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {t('recruitment.totalApplicants')}
            </CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {isLoading ? "..." : totalApplicants}
            </div>
            <p className="text-xs text-muted-foreground">
              This month
            </p>
          </CardContent>
        </Card>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {jobs.length === 0 && (
            <Card className="bg-gradient-card">
              <CardContent className="py-12 text-center text-muted-foreground">
                {t('recruitment.noJobs')}
              </CardContent>
            </Card>
          )}
          {jobs.map((job) => (
            <Card key={job.id} className="bg-gradient-card">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <CardTitle className="text-xl">{job.title}</CardTitle>
                    <div className="flex items-center gap-4 text-sm text-muted-foreground">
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
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4 text-center">
                  <div>
                    <div className="text-2xl font-bold text-primary">
                      {job.applicantCount || 0}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {t('recruitment.applicants')}
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link to={`/recruitment/${job.id}`} className="flex-1">
                    <Button variant="outline" className="w-full">{t('recruitment.viewDetails')}</Button>
                  </Link>
                  <Button className="flex-1" onClick={() => openEdit(job)}>{t('common.edit')}</Button>
                  <Button 
                    variant="destructive" 
                    onClick={() => handleDelete(job.id)}
                  >
                    {t('common.delete')}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="sm:max-w-[540px]">
          <DialogHeader>
            <DialogTitle>{editingId == null ? t('recruitment.addJob') : t('recruitment.editJob')}</DialogTitle>
          </DialogHeader>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">{t('recruitment.jobTitle')}</Label>
              <Input 
                id="title" 
                value={form.title} 
                onChange={(e) => setForm({ ...form, title: e.target.value })} 
                required 
              />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="department">{t('employees.department')}</Label>
                <Input
                  id="department"
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  placeholder="Engineering"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="type">{t('recruitment.jobType')}</Label>
                <select
                  id="type"
                  className="w-full h-9 rounded-md border bg-background px-3 text-sm"
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value as any })}
                >
                  <option value="FULL_TIME">{t('recruitment.fullTime')}</option>
                  <option value="PART_TIME">{t('recruitment.partTime')}</option>
                  <option value="CONTRACT">{t('recruitment.contract')}</option>
                </select>
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="location">{t('recruitment.location')}</Label>
                <Input 
                  id="location" 
                  value={form.location} 
                  onChange={(e) => setForm({ ...form, location: e.target.value })} 
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="status">{t('recruitment.status')}</Label>
                <select
                  id="status"
                  className="w-full h-9 rounded-md border bg-background px-3 text-sm"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as any })}
                >
                  <option value="OPEN">{t('recruitment.open')}</option>
                  <option value="CLOSED">{t('recruitment.closed')}</option>
                  <option value="DRAFT">{t('recruitment.draft')}</option>
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">{t('recruitment.description')}</Label>
              <Textarea 
                id="description" 
                rows={5} 
                placeholder="Describe the role, responsibilities, and requirements" 
                value={form.description} 
                onChange={(e) => setForm({ ...form, description: e.target.value })} 
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="requirements">{t('recruitment.requirements')}</Label>
              <Textarea 
                id="requirements" 
                rows={3} 
                placeholder="Requirement 1&#10;Requirement 2&#10;Requirement 3" 
                value={form.requirements} 
                onChange={(e) => setForm({ ...form, requirements: e.target.value })} 
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button 
                type="submit" 
                disabled={createMutation.isPending || updateMutation.isPending}
              >
                {createMutation.isPending || updateMutation.isPending ? t('common.loading') : t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Recruitment;
