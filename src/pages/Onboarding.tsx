import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Check, ChevronLeft, ChevronRight, Clock, Users, Briefcase, Wallet, CalendarDays, Building2 } from "lucide-react";
import { useSubmitOnboarding, useOrganizationSettings } from "@/hooks/use-api-query";
import type { CompanySize, UsagePurpose } from "@/lib/api";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { cn } from "@/lib/utils";

const SIZES: Array<{ value: CompanySize; labelKey: string }> = [
  { value: "SIZE_1_10", labelKey: "onboarding.size.1_10" },
  { value: "SIZE_11_50", labelKey: "onboarding.size.11_50" },
  { value: "SIZE_51_200", labelKey: "onboarding.size.51_200" },
  { value: "SIZE_201_500", labelKey: "onboarding.size.201_500" },
  { value: "SIZE_500_PLUS", labelKey: "onboarding.size.500_plus" },
];

const PURPOSES: Array<{ value: UsagePurpose; labelKey: string; descKey: string; icon: typeof Clock }> = [
  { value: "ATTENDANCE", labelKey: "onboarding.purpose.attendance", descKey: "onboarding.purpose.attendanceDesc", icon: Clock },
  { value: "LEAVE", labelKey: "onboarding.purpose.leave", descKey: "onboarding.purpose.leaveDesc", icon: CalendarDays },
  { value: "PAYROLL", labelKey: "onboarding.purpose.payroll", descKey: "onboarding.purpose.payrollDesc", icon: Wallet },
  { value: "RECRUITMENT", labelKey: "onboarding.purpose.recruitment", descKey: "onboarding.purpose.recruitmentDesc", icon: Briefcase },
  { value: "ORG_DIRECTORY", labelKey: "onboarding.purpose.directory", descKey: "onboarding.purpose.directoryDesc", icon: Users },
];

const INDUSTRIES = [
  "onboarding.industries.technology",
  "onboarding.industries.retail",
  "onboarding.industries.manufacturing",
  "onboarding.industries.construction",
  "onboarding.industries.hospitality",
  "onboarding.industries.healthcare",
  "onboarding.industries.education",
  "onboarding.industries.logistics",
  "onboarding.industries.finance",
  "onboarding.industries.other",
];

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

const TOTAL_STEPS = 3;

const Onboarding = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { data: settings } = useOrganizationSettings();

  const [step, setStep] = useState(0);
  const [industry, setIndustry] = useState("");
  const [purposes, setPurposes] = useState<UsagePurpose[]>([]);
  const [size, setSize] = useState<CompanySize | null>(null);
  const [workingDays, setWorkingDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [shiftStart, setShiftStart] = useState("09:00");
  const [shiftEnd, setShiftEnd] = useState("18:00");

  const mutation = useSubmitOnboarding();

  const canAdvance = useMemo(() => {
    if (step === 0) return industry.trim().length >= 2;
    if (step === 1) return purposes.length > 0;
    return size !== null && workingDays.length > 0;
  }, [step, industry, purposes, size, workingDays]);

  function togglePurpose(value: UsagePurpose) {
    setPurposes((prev) =>
      prev.includes(value) ? prev.filter((p) => p !== value) : [...prev, value]
    );
  }

  function toggleDay(day: number) {
    setWorkingDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  }

  function handleFinish() {
    if (!size) return;
    mutation.mutate(
      {
        industry: industry.trim(),
        size,
        usagePurposes: purposes,
        workingDays,
        shiftStartTime: shiftStart,
        shiftEndTime: shiftEnd,
      },
      {
        onSuccess: (data: any) => {
          // The statutory holiday calendar is seeded as part of finishing, so
          // absence and payroll are right from the first month.
          if (data?.holidaysSeeded) {
            toast.success(t("onboarding.finishedWithHolidays", { count: data.holidaysSeeded }));
          } else {
            toast.success(t("onboarding.finished"));
          }
          navigate("/dashboard", { replace: true });
        },
        onError: (error: any) => toast.error(error?.message || t("onboarding.failed")),
      }
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center px-6 py-10 gap-8">
      <div className="fixed top-4 right-4">
        <LanguageSwitcher />
      </div>

      <div className="flex flex-col items-center gap-3">
        <img src="/hrimlogo1.svg" alt="HRim" className="app-logo h-9" />
        <p className="text-sm text-muted-foreground">
          {t("onboarding.welcome", { company: settings?.name ?? "" })}
        </p>
      </div>

      {/* Progress */}
      <div className="flex items-center gap-2 w-full max-w-2xl">
        {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
          <div
            key={i}
            className={cn(
              "h-1.5 flex-1 rounded-full transition-colors",
              i <= step ? "bg-primary" : "bg-muted"
            )}
          />
        ))}
      </div>

      <Card className="w-full max-w-2xl">
        <CardHeader>
          <CardTitle>{t(`onboarding.step${step + 1}Title`)}</CardTitle>
          <CardDescription>{t(`onboarding.step${step + 1}Description`)}</CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {step === 0 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="industry">{t("onboarding.industryLabel")}</Label>
                <Input
                  id="industry"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder={t("onboarding.industryPlaceholder")}
                  autoFocus
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {INDUSTRIES.map((key) => {
                  const label = t(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setIndustry(label)}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-sm transition-colors",
                        industry === label
                          ? "bg-primary text-primary-foreground border-primary"
                          : "hover:bg-muted"
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {PURPOSES.map((purpose) => {
                const selected = purposes.includes(purpose.value);
                const Icon = purpose.icon;
                return (
                  <button
                    key={purpose.value}
                    type="button"
                    onClick={() => togglePurpose(purpose.value)}
                    className={cn(
                      "flex items-start gap-3 rounded-lg border p-4 text-left transition-colors",
                      selected ? "border-primary bg-primary/5" : "hover:bg-muted/50"
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md",
                        selected ? "bg-primary text-primary-foreground" : "bg-muted"
                      )}
                    >
                      {selected ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-medium">{t(purpose.labelKey)}</span>
                      <span className="block text-sm text-muted-foreground">
                        {t(purpose.descKey)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="space-y-3">
                <Label>{t("onboarding.sizeLabel")}</Label>
                <div className="grid gap-2 sm:grid-cols-3">
                  {SIZES.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setSize(option.value)}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border p-3 text-sm transition-colors",
                        size === option.value
                          ? "border-primary bg-primary/5 font-medium"
                          : "hover:bg-muted/50"
                      )}
                    >
                      <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                      {t(option.labelKey)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <Label>{t("onboarding.workingDaysLabel")}</Label>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAYS.map((day) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={cn(
                        "h-10 w-14 rounded-md border text-sm transition-colors",
                        workingDays.includes(day)
                          ? "bg-primary text-primary-foreground border-primary"
                          : "hover:bg-muted"
                      )}
                    >
                      {t(`onboarding.weekday.${day}`)}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("onboarding.workingDaysHint")}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="shift-start">{t("onboarding.shiftStart")}</Label>
                  <Input
                    id="shift-start"
                    type="time"
                    value={shiftStart}
                    onChange={(e) => setShiftStart(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="shift-end">{t("onboarding.shiftEnd")}</Label>
                  <Input
                    id="shift-end"
                    type="time"
                    value={shiftEnd}
                    onChange={(e) => setShiftEnd(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <Button
              variant="ghost"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0 || mutation.isPending}
            >
              <ChevronLeft className="h-4 w-4 mr-1" />
              {t("common.back")}
            </Button>

            {step < TOTAL_STEPS - 1 ? (
              <Button onClick={() => setStep((s) => s + 1)} disabled={!canAdvance}>
                {t("common.next")}
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            ) : (
              <Button onClick={handleFinish} disabled={!canAdvance || mutation.isPending}>
                {mutation.isPending ? t("common.saving") : t("onboarding.finish")}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Onboarding;
