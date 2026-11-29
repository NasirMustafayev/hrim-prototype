import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CalendarPlus, Check, X, CalendarDays } from "lucide-react";
import {
  useCreateLeaveRequest,
  useEmployees,
  useLeaveBalance,
  useLeaveRequests,
  useReviewLeaveRequest,
} from "@/hooks/use-api-query";
import type { LeaveStatus, LeaveType } from "@/lib/api";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { format, parseISO } from "date-fns";

const LEAVE_TYPES: LeaveType[] = ["ANNUAL", "SICK", "UNPAID", "PARENTAL", "OTHER"];

const STATUS_VARIANT: Record<LeaveStatus, "default" | "secondary" | "destructive" | "outline"> = {
  PENDING: "secondary",
  APPROVED: "default",
  REJECTED: "destructive",
  CANCELLED: "outline",
};

const Leave = () => {
  const { t } = useTranslation();
  const year = new Date().getFullYear();

  const [statusFilter, setStatusFilter] = useState<"ALL" | LeaveStatus>("ALL");
  const [createOpen, setCreateOpen] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<{ id: string; name: string } | null>(null);
  const [reviewNote, setReviewNote] = useState("");

  const [employeeId, setEmployeeId] = useState("");
  const [type, setType] = useState<LeaveType>("ANNUAL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");

  const { data: employeesData } = useEmployees({ page: 1, limit: 500 });
  const employees = employeesData?.employees ?? [];

  const { data, isLoading } = useLeaveRequests(
    statusFilter === "ALL" ? { year } : { status: statusFilter, year }
  );
  const requests = data?.requests ?? [];

  // The balance panel follows whoever is selected in the create form, so the
  // person filing the request can see what is left before choosing dates.
  const { data: balanceData } = useLeaveBalance(employeeId || undefined, year);
  const annualBalance = balanceData?.balances.find((b) => b.type === "ANNUAL");

  const createMutation = useCreateLeaveRequest();
  const reviewMutation = useReviewLeaveRequest();

  const pendingCount = useMemo(
    () => requests.filter((r) => r.status === "PENDING").length,
    [requests]
  );

  function resetForm() {
    setEmployeeId("");
    setType("ANNUAL");
    setStartDate("");
    setEndDate("");
    setReason("");
  }

  function handleCreate() {
    if (!employeeId || !startDate || !endDate) return;
    createMutation.mutate(
      { employeeId, type, startDate, endDate, reason: reason || undefined },
      {
        onSuccess: (created) => {
          toast.success(t("leave.created", { days: created.days }));
          setCreateOpen(false);
          resetForm();
        },
        onError: (error: any) => toast.error(error?.message || t("leave.createFailed")),
      }
    );
  }

  function handleReview(status: "APPROVED" | "REJECTED") {
    if (!reviewTarget) return;
    reviewMutation.mutate(
      { id: reviewTarget.id, status, reviewNote: reviewNote || undefined },
      {
        onSuccess: () => {
          toast.success(
            status === "APPROVED" ? t("leave.approved") : t("leave.rejected")
          );
          setReviewTarget(null);
          setReviewNote("");
        },
        onError: (error: any) => toast.error(error?.message || t("leave.reviewFailed")),
      }
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("leave.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("leave.subtitle")}</p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <CalendarPlus className="h-4 w-4 mr-2" />
          {t("leave.newRequest")}
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">{t("leave.requests")}</CardTitle>
              <CardDescription>
                {t("leave.pendingCount", { count: pendingCount })}
              </CardDescription>
            </div>
            <Tabs value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
              <TabsList>
                <TabsTrigger value="ALL">{t("leave.filter.all")}</TabsTrigger>
                <TabsTrigger value="PENDING">{t("leave.filter.pending")}</TabsTrigger>
                <TabsTrigger value="APPROVED">{t("leave.filter.approved")}</TabsTrigger>
                <TabsTrigger value="REJECTED">{t("leave.filter.rejected")}</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t("common.loading")}
            </p>
          ) : requests.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <CalendarDays className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">{t("leave.empty")}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("leave.employee")}</TableHead>
                    <TableHead>{t("leave.type")}</TableHead>
                    <TableHead>{t("leave.dates")}</TableHead>
                    <TableHead className="text-right">{t("leave.days")}</TableHead>
                    <TableHead>{t("leave.status")}</TableHead>
                    <TableHead className="text-right">{t("common.actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests.map((request) => (
                    <TableRow key={request.id}>
                      <TableCell>
                        <div className="font-medium">{request.employee?.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {request.employee?.position}
                        </div>
                      </TableCell>
                      <TableCell>{t(`leave.types.${request.type}`)}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        {format(parseISO(request.startDate), "d MMM")} –{" "}
                        {format(parseISO(request.endDate), "d MMM yyyy")}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{request.days}</TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANT[request.status]}>
                          {t(`leave.statuses.${request.status}`)}
                        </Badge>
                        {request.reviewedByName && (
                          <div className="mt-1 text-xs text-muted-foreground">
                            {t("leave.reviewedBy", { name: request.reviewedByName })}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {request.status === "PENDING" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setReviewTarget({
                                id: request.id,
                                name: request.employee?.name ?? "",
                              })
                            }
                          >
                            {t("leave.review")}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("leave.newRequest")}</DialogTitle>
            <DialogDescription>{t("leave.newRequestDescription")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t("leave.employee")}</Label>
              <Select value={employeeId} onValueChange={setEmployeeId}>
                <SelectTrigger>
                  <SelectValue placeholder={t("leave.selectEmployee")} />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((employee: any) => (
                    <SelectItem key={employee.id} value={employee.id}>
                      {employee.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {annualBalance && (
              <div className="rounded-md border bg-muted/40 p-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    {t("leave.remainingThisYear", { year })}
                  </span>
                  <span className="font-medium tabular-nums">
                    {annualBalance.remainingDays} / {annualBalance.entitledDays}
                  </span>
                </div>
                {annualBalance.pendingDays > 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("leave.includesPending", { days: annualBalance.pendingDays })}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label>{t("leave.type")}</Label>
              <Select value={type} onValueChange={(v) => setType(v as LeaveType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LEAVE_TYPES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {t(`leave.types.${value}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="start">{t("leave.startDate")}</Label>
                <Input
                  id="start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="end">{t("leave.endDate")}</Label>
                <Input
                  id="end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{t("leave.workingDaysHint")}</p>

            <div className="space-y-2">
              <Label htmlFor="reason">{t("leave.reason")}</Label>
              <Textarea
                id="reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleCreate}
              disabled={!employeeId || !startDate || !endDate || createMutation.isPending}
            >
              {createMutation.isPending ? t("common.saving") : t("leave.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Review */}
      <Dialog open={!!reviewTarget} onOpenChange={(open) => !open && setReviewTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("leave.reviewTitle", { name: reviewTarget?.name })}</DialogTitle>
            <DialogDescription>{t("leave.reviewDescription")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="note">{t("leave.reviewNote")}</Label>
            <Textarea
              id="note"
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              rows={3}
            />
          </div>

          <DialogFooter>
            <Button
              variant="destructive"
              onClick={() => handleReview("REJECTED")}
              disabled={reviewMutation.isPending}
            >
              <X className="h-4 w-4 mr-2" />
              {t("leave.reject")}
            </Button>
            <Button onClick={() => handleReview("APPROVED")} disabled={reviewMutation.isPending}>
              <Check className="h-4 w-4 mr-2" />
              {t("leave.approve")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Leave;
