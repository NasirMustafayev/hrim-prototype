import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useEffect, useState } from "react";
import { Check, Crown, Mail, Phone, MessageSquare, CheckCircle2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useOrganizationSettings, useRequestUpgrade, useUpgradeRequest } from "@/hooks/use-api-query";
import { useAuth } from "@/auth/AuthProvider";
import { toast } from "sonner";

const benefits = {
  common: ["featureAttendance", "featureEmployees", "featureRecruitment"],
  advanced: ["featureCustomLimits", "featurePrioritySupport", "featureBranding"],
};

export default function Upgrade() {
  const { t } = useTranslation();
  const { data: organizationSettings } = useOrganizationSettings();
  const { user } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);

  // The dialog used to be a dead end: it showed a phone number and two buttons
  // that both simply closed it, so a customer who wanted to pay had no way to
  // say so. It now files a request the operator actually receives.
  const { data: existing } = useUpgradeRequest();
  const requestUpgrade = useRequestUpgrade();
  const openRequest = (existing as any)?.request;
  const alreadyRequested = openRequest?.status === "OPEN";

  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    // Prefill with the signed-in address; it is almost always the right one.
    if (user?.email && !contactEmail) setContactEmail(user.email);
  }, [user?.email, contactEmail]);

  function submitRequest() {
    if (!contactEmail.trim()) return;
    requestUpgrade.mutate(
      {
        contactEmail: contactEmail.trim(),
        contactPhone: contactPhone.trim() || undefined,
        message: message.trim() || undefined,
      },
      {
        onSuccess: (data: any) => {
          toast.success(data?.message || t("upgrade.requestSent"));
          setDialogOpen(false);
        },
        onError: (error: any) => toast.error(error?.message || t("upgrade.requestFailed")),
      }
    );
  }

  const isFreePlan = organizationSettings?.planType === "FREE";
  const freeEmployeeLimit =
    typeof organizationSettings?.employeeLimit === "number" && organizationSettings.employeeLimit > 0
      ? organizationSettings.employeeLimit
      : 10;
  const freeJobLimit =
    typeof organizationSettings?.jobOpeningLimit === "number" && organizationSettings.jobOpeningLimit > 0
      ? organizationSettings.jobOpeningLimit
      : 1;

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight">{t("upgrade.title")}</h1>
        <p className="text-muted-foreground max-w-2xl">{t("upgrade.subtitle")}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className={isFreePlan ? "border-primary/50 shadow-sm" : ""}>
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <Badge variant="secondary" className="mb-2">{t("upgrade.freeTitle")}</Badge>
              <CardTitle className="text-xl">{t("upgrade.freeHeading")}</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">{t("upgrade.freeDescription")}</p>
            </div>
            {isFreePlan && (
              <Badge variant="outline" className="text-xs">{t("upgrade.currentPlan")}</Badge>
            )}
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 text-green-600" />
              <span>{t("upgrade.limitEmployees", { count: freeEmployeeLimit })}</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 text-green-600" />
              <span>{t("upgrade.limitJobs", { count: freeJobLimit })}</span>
            </div>
            {benefits.common.map((key) => (
              <div key={key} className="flex items-center gap-2">
                <Check className="h-4 w-4 text-green-600" />
                <span>{t(`upgrade.${key}`)}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="border-primary shadow-md">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <Badge
                variant="default"
                className="mb-2 gap-1 bg-blue-100 text-blue-800 border-blue-200"
              >
                <Crown className="h-3 w-3" />
                {t("upgrade.advancedTitle")}
              </Badge>
              <CardTitle className="text-xl">{t("upgrade.advancedHeading")}</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">{t("upgrade.advancedDescription")}</p>
            </div>
            {!isFreePlan && (
              <Badge variant="outline" className="text-xs">{t("upgrade.currentPlan")}</Badge>
            )}
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 text-green-600" />
              <span>{t("upgrade.limitEmployeesAdvanced")}</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 text-green-600" />
              <span>{t("upgrade.limitJobsAdvanced")}</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 text-green-600" />
              <span>{t("upgrade.advancedRoles")}</span>
            </div>
            {benefits.common.map((key) => (
              <div key={key} className="flex items-center gap-2">
                <Check className="h-4 w-4 text-green-600" />
                <span>{t(`upgrade.${key}`)}</span>
              </div>
            ))}
            {benefits.advanced.map((key) => (
              <div key={key} className="flex items-center gap-2">
                <Check className="h-4 w-4 text-green-600" />
                <span>{t(`upgrade.${key}`)}</span>
              </div>
            ))}
            <div className="pt-2">
              {alreadyRequested ? (
                <div className="flex items-start gap-2 rounded-md border bg-muted/40 p-3 text-sm">
                  <CheckCircle2 className="h-4 w-4 mt-0.5 text-green-600 shrink-0" />
                  <span className="text-muted-foreground">
                    {t("upgrade.requestPending")}
                  </span>
                </div>
              ) : (
                <Button className="w-full" onClick={() => setDialogOpen(true)}>
                  {t("upgrade.upgradeCta")}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("upgrade.contactTitle")}</DialogTitle>
            <DialogDescription>{t("upgrade.contactDescription")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="contact-email">{t("upgrade.contactEmail")}</Label>
              <Input
                id="contact-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="contact-phone">{t("upgrade.contactPhone")}</Label>
              <Input
                id="contact-phone"
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="contact-message">{t("upgrade.contactMessage")}</Label>
              <Textarea
                id="contact-message"
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t("upgrade.contactMessagePlaceholder")}
              />
            </div>

            <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-sm">
              <p className="text-muted-foreground">{t("upgrade.orReachUs")}</p>
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-primary shrink-0" />
                <span>nasir.mustafayev@gmail.com</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-primary shrink-0" />
                <span>+994 51 6458488</span>
              </div>
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-primary shrink-0" />
                <span>{t("upgrade.contactNote")}</span>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setDialogOpen(false)} variant="outline">
              {t("button.close")}
            </Button>
            <Button
              onClick={submitRequest}
              disabled={!contactEmail.trim() || requestUpgrade.isPending}
            >
              {requestUpgrade.isPending ? t("common.sending") : t("upgrade.requestCall")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
