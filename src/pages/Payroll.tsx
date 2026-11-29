import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Lock, RefreshCw, Trash2, Wallet, Info } from "lucide-react";
import {
  useCreatePayrollRun,
  useDiscardPayrollRun,
  useFinalisePayrollRun,
  usePayrollPreview,
  usePayrollRuns,
} from "@/hooks/use-api-query";
import type { PayslipRow } from "@/lib/api";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

function money(value: number, currency: string) {
  return `${value.toFixed(2)} ${currency}`;
}

const Payroll = () => {
  const { t } = useTranslation();
  const now = new Date();

  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [detail, setDetail] = useState<PayslipRow | null>(null);
  const [confirmFinalise, setConfirmFinalise] = useState<string | null>(null);

  const { data: preview, isLoading } = usePayrollPreview(year, month);
  const { data: runsData } = usePayrollRuns();
  const runs = runsData?.runs ?? [];

  const createRun = useCreatePayrollRun();
  const finaliseRun = useFinalisePayrollRun();
  const discardRun = useDiscardPayrollRun();

  const existingRun = useMemo(
    () => runs.find((r) => r.year === year && r.month === month),
    [runs, year, month]
  );

  const currency = preview?.currency ?? "AZN";
  const rows = preview?.rows ?? [];

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, row) => ({
        gross: acc.gross + row.grossPay,
        deductions: acc.deductions + row.totalDeductions,
        net: acc.net + row.netPay,
        employerCost: acc.employerCost + row.employerCost,
      }),
      { gross: 0, deductions: 0, net: 0, employerCost: 0 }
    );
  }, [rows]);

  const years = useMemo(() => {
    const current = now.getFullYear();
    return [current - 2, current - 1, current, current + 1];
  }, [now]);

  function handleCreateRun() {
    createRun.mutate(
      { year, month },
      {
        onSuccess: () => toast.success(t("payroll.draftSaved")),
        onError: (error: any) => toast.error(error?.message || t("payroll.draftFailed")),
      }
    );
  }

  function handleFinalise() {
    if (!confirmFinalise) return;
    finaliseRun.mutate(confirmFinalise, {
      onSuccess: () => {
        toast.success(t("payroll.finalised"));
        setConfirmFinalise(null);
      },
      onError: (error: any) => toast.error(error?.message || t("payroll.finaliseFailed")),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("payroll.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("payroll.subtitle")}</p>
        </div>

        <div className="flex items-center gap-2">
          <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MONTHS.map((m) => (
                <SelectItem key={m} value={String(m)}>
                  {t(`months.${m}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
            <SelectTrigger className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {years.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Period summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard label={t("payroll.totalGross")} value={money(totals.gross, currency)} />
        <SummaryCard
          label={t("payroll.totalDeductions")}
          value={money(totals.deductions, currency)}
        />
        <SummaryCard
          label={t("payroll.totalNet")}
          value={money(totals.net, currency)}
          emphasis
        />
        <SummaryCard
          label={t("payroll.employerCost")}
          value={money(totals.employerCost, currency)}
          hint={t("payroll.employerCostHint")}
        />
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">
                {t("payroll.periodTitle", { month: t(`months.${month}`), year })}
              </CardTitle>
              <CardDescription>
                {preview
                  ? t("payroll.periodDescription", {
                      expected: preview.expectedDays,
                      holidays: preview.holidayDays,
                    })
                  : ""}
              </CardDescription>
            </div>

            <div className="flex items-center gap-2">
              {existingRun && (
                <Badge variant={existingRun.status === "FINALISED" ? "default" : "secondary"}>
                  {t(`payroll.status.${existingRun.status}`)}
                </Badge>
              )}

              {existingRun?.status !== "FINALISED" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCreateRun}
                  disabled={createRun.isPending || rows.length === 0}
                >
                  <RefreshCw className="h-4 w-4 mr-2" />
                  {existingRun ? t("payroll.refreshDraft") : t("payroll.createDraft")}
                </Button>
              )}

              {existingRun && existingRun.status !== "FINALISED" && (
                <>
                  <Button size="sm" onClick={() => setConfirmFinalise(existingRun.id)}>
                    <Lock className="h-4 w-4 mr-2" />
                    {t("payroll.finalise")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      discardRun.mutate(existingRun.id, {
                        onSuccess: () => toast.success(t("payroll.draftDiscarded")),
                      })
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </>
              )}
            </div>
          </div>

          {preview && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground pt-1">
              <Info className="h-3.5 w-3.5 shrink-0" />
              {t("payroll.taxTableNote", { table: preview.taxTable.label })}
            </p>
          )}
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t("common.loading")}
            </p>
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <Wallet className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">{t("payroll.empty")}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("payroll.employee")}</TableHead>
                    <TableHead className="text-right">{t("payroll.worked")}</TableHead>
                    <TableHead className="text-right">{t("payroll.gross")}</TableHead>
                    <TableHead className="text-right">{t("payroll.incomeTax")}</TableHead>
                    <TableHead className="text-right">{t("payroll.social")}</TableHead>
                    <TableHead className="text-right">{t("payroll.medical")}</TableHead>
                    <TableHead className="text-right">{t("payroll.net")}</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.employeeId}>
                      <TableCell>
                        <div className="font-medium">{row.employeeName}</div>
                        <div className="text-xs text-muted-foreground">{row.position}</div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.workedDays}/{row.expectedDays}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.grossPay.toFixed(2)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.incomeTax.toFixed(2)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.socialInsurance.toFixed(2)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.medicalInsurance.toFixed(2)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {row.netPay.toFixed(2)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => setDetail(row)}>
                          {t("payroll.breakdown")}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Past runs */}
      {runs.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">{t("payroll.history")}</CardTitle>
            <CardDescription>{t("payroll.historyDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {runs.map((run) => (
                <button
                  key={run.id}
                  onClick={() => {
                    setYear(run.year);
                    setMonth(run.month);
                  }}
                  className="rounded-md border px-3 py-2 text-sm transition-colors hover:bg-muted/60"
                >
                  <span className="font-medium">
                    {t(`months.${run.month}`)} {run.year}
                  </span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {t(`payroll.status.${run.status}`)}
                    {run._count ? ` · ${run._count.payslips}` : ""}
                  </span>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Payslip breakdown */}
      <Dialog open={!!detail} onOpenChange={(open) => !open && setDetail(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{detail?.employeeName}</DialogTitle>
            <DialogDescription>
              {t("payroll.breakdownFor", { month: t(`months.${month}`), year })}
            </DialogDescription>
          </DialogHeader>

          {detail && (
            <div className="space-y-4 text-sm">
              <Section title={t("payroll.attendance")}>
                <Line label={t("payroll.expectedDays")} value={String(detail.expectedDays)} />
                <Line label={t("payroll.workedDays")} value={String(detail.workedDays)} />
                <Line label={t("payroll.vacationDays")} value={String(detail.vacationDays)} />
                <Line label={t("payroll.leaveDays")} value={String(detail.leaveDays)} />
                <Line label={t("payroll.holidayDays")} value={String(detail.holidayDays)} />
                <Line label={t("payroll.absentDays")} value={String(detail.absentDays)} />
              </Section>

              <Section title={t("payroll.earnings")}>
                <Line
                  label={t("payroll.baseSalary")}
                  value={money(detail.baseSalary, currency)}
                />
                <Line
                  label={t("payroll.gross")}
                  value={money(detail.grossPay, currency)}
                  bold
                />
              </Section>

              <Section title={t("payroll.deductions")}>
                <Line label={t("payroll.incomeTax")} value={money(detail.incomeTax, currency)} />
                <Line
                  label={t("payroll.social")}
                  value={money(detail.socialInsurance, currency)}
                />
                <Line
                  label={t("payroll.unemployment")}
                  value={money(detail.unemploymentInsurance, currency)}
                />
                <Line
                  label={t("payroll.medical")}
                  value={money(detail.medicalInsurance, currency)}
                />
                <Line
                  label={t("payroll.totalDeductions")}
                  value={money(detail.totalDeductions, currency)}
                  bold
                />
              </Section>

              <div className="flex items-center justify-between rounded-md bg-primary/5 border border-primary/20 px-3 py-2.5">
                <span className="font-medium">{t("payroll.net")}</span>
                <span className="font-semibold tabular-nums">
                  {money(detail.netPay, currency)}
                </span>
              </div>

              <Section title={t("payroll.employerContributions")}>
                <Line
                  label={t("payroll.social")}
                  value={money(detail.employerSocialInsurance, currency)}
                />
                <Line
                  label={t("payroll.unemployment")}
                  value={money(detail.employerUnemploymentInsurance, currency)}
                />
                <Line
                  label={t("payroll.medical")}
                  value={money(detail.employerMedicalInsurance, currency)}
                />
                <Line
                  label={t("payroll.employerCost")}
                  value={money(detail.employerCost, currency)}
                  bold
                />
              </Section>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Finalise confirmation */}
      <Dialog open={!!confirmFinalise} onOpenChange={(o) => !o && setConfirmFinalise(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("payroll.finaliseTitle")}</DialogTitle>
            <DialogDescription>{t("payroll.finaliseWarning")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmFinalise(null)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={handleFinalise} disabled={finaliseRun.isPending}>
              <Lock className="h-4 w-4 mr-2" />
              {t("payroll.finalise")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

function SummaryCard({
  label,
  value,
  hint,
  emphasis,
}: {
  label: string;
  value: string;
  hint?: string;
  emphasis?: boolean;
}) {
  return (
    <Card>
      <CardContent className="pt-5">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`mt-1 text-lg font-semibold tabular-nums ${emphasis ? "text-primary" : ""}`}>
          {value}
        </p>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

function Line({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className={`tabular-nums ${bold ? "font-medium" : ""}`}>{value}</span>
    </div>
  );
}

export default Payroll;
