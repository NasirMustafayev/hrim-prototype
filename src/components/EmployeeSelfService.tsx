import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CalendarDays, Wallet, ChevronDown } from "lucide-react";
import { useSelfAttendanceHistory, useSelfPayslips } from "@/hooks/use-api-query";
import { useTranslation } from "react-i18next";
import { format, parseISO } from "date-fns";
import { formatHours } from "@/lib/duration";

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  PRESENT: "default",
  LATE: "secondary",
  ABSENT: "destructive",
  ON_LEAVE: "outline",
  ON_VACATION: "outline",
};

function num(value: string | number): number {
  return typeof value === "number" ? value : parseFloat(value);
}

/**
 * What the employee can see about themselves from the clock app.
 *
 * Authorised by the device token, which names one employee, so nothing here can
 * be pointed at a colleague. Until now an employee could see whether they were
 * clocked in today and nothing else — not the rest of the month the company had
 * recorded against them, and not what they were actually paid.
 */
export function EmployeeSelfService({ clockToken }: { clockToken: string | null }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState<string | null>(null);

  const { data: history, isLoading: historyLoading } = useSelfAttendanceHistory(clockToken, 30);
  const { data: payslipData } = useSelfPayslips(clockToken);

  const records = history?.records ?? [];
  const payslips = payslipData?.payslips ?? [];

  if (!clockToken) return null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{t("selfService.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="attendance">
          <TabsList className="w-full">
            <TabsTrigger value="attendance" className="flex-1">
              <CalendarDays className="h-4 w-4 mr-2" />
              {t("selfService.attendance")}
            </TabsTrigger>
            <TabsTrigger value="payslips" className="flex-1">
              <Wallet className="h-4 w-4 mr-2" />
              {t("selfService.payslips")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="attendance" className="mt-4">
            {historyLoading ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t("common.loading")}
              </p>
            ) : records.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t("selfService.noAttendance")}
              </p>
            ) : (
              <div className="space-y-1.5">
                {records.map((record) => (
                  <div
                    key={record.id}
                    className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3 rounded-md border px-3 py-2 text-sm"
                  >
                    <span className="whitespace-nowrap font-medium">
                      {format(parseISO(record.date), "EEE d MMM")}
                    </span>
                    {/* A fixed date column keeps the times aligned down the list, and
                        nowrap stops a narrow row breaking the range in half. */}
                    <span className="truncate whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                      {record.checkIn ? format(parseISO(record.checkIn), "HH:mm") : "—"}
                      {" – "}
                      {record.checkOut ? format(parseISO(record.checkOut), "HH:mm") : "—"}
                      {record.hours != null ? ` · ${formatHours(record.hours, t)}` : ""}
                    </span>
                    <Badge variant={STATUS_VARIANT[record.status] ?? "outline"} className="whitespace-nowrap">
                      {t(`attendanceStatus.${record.status}`, { defaultValue: record.status })}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="payslips" className="mt-4">
            {payslips.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t("selfService.noPayslips")}
              </p>
            ) : (
              <div className="space-y-2">
                {payslips.map((payslip) => {
                  const currency = payslip.payrollRun.currency;
                  const open = expanded === payslip.id;
                  return (
                    <div key={payslip.id} className="rounded-md border">
                      <button
                        className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm"
                        onClick={() => setExpanded(open ? null : payslip.id)}
                      >
                        <span className="font-medium">
                          {t(`months.${payslip.payrollRun.month}`)} {payslip.payrollRun.year}
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="font-semibold tabular-nums">
                            {num(payslip.netPay).toFixed(2)} {currency}
                          </span>
                          <ChevronDown
                            className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
                          />
                        </span>
                      </button>

                      {open && (
                        <div className="space-y-1 border-t px-3 py-2.5 text-sm">
                          <Row
                            label={t("payroll.gross")}
                            value={`${num(payslip.grossPay).toFixed(2)} ${currency}`}
                          />
                          <Row
                            label={t("payroll.incomeTax")}
                            value={`−${num(payslip.incomeTax).toFixed(2)}`}
                          />
                          <Row
                            label={t("payroll.social")}
                            value={`−${num(payslip.socialInsurance).toFixed(2)}`}
                          />
                          <Row
                            label={t("payroll.unemployment")}
                            value={`−${num(payslip.unemploymentInsurance).toFixed(2)}`}
                          />
                          <Row
                            label={t("payroll.medical")}
                            value={`−${num(payslip.medicalInsurance).toFixed(2)}`}
                          />
                          <div className="mt-1.5 flex items-center justify-between border-t pt-1.5 font-medium">
                            <span>{t("payroll.net")}</span>
                            <span className="tabular-nums">
                              {num(payslip.netPay).toFixed(2)} {currency}
                            </span>
                          </div>
                          <p className="pt-1 text-xs text-muted-foreground">
                            {t("selfService.daysWorked", {
                              worked: payslip.workedDays,
                              expected: payslip.expectedDays,
                            })}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
