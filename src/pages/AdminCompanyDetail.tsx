import { useParams, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { useAdminCompany, useAdminUpdateCompanyPlan, useAdminUpdateUser, useAdminDeleteUser } from "@/hooks/use-api-query";
import { toast } from "sonner";

const ADMIN_TOKEN_KEY = "hrim_admin_token";

export default function AdminCompanyDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const token = localStorage.getItem(ADMIN_TOKEN_KEY);
  const { data: company, isLoading } = useAdminCompany(token, id || null);
  const updatePlan = useAdminUpdateCompanyPlan(token);
  const updateUser = useAdminUpdateUser(token);
  const deleteUser = useAdminDeleteUser(token);

  const [planType, setPlanType] = useState<string | null>(null);
  const [employeeLimit, setEmployeeLimit] = useState<string | null>(null);
  const [jobLimit, setJobLimit] = useState<string | null>(null);
  const [subscriptionDuration, setSubscriptionDuration] = useState<"MONTH" | "YEAR">("MONTH");

  if (isLoading) {
    return <div className="p-4 text-sm text-muted-foreground">Loading...</div>;
  }

  if (!company) {
    return (
      <div className="p-4 space-y-3">
        <div className="text-sm text-muted-foreground">Company not found.</div>
        <Button variant="outline" onClick={() => navigate(-1)}>Back</Button>
      </div>
    );
  }

  function savePlan() {
    updatePlan.mutate(
      {
        id: company.id,
        data: {
          planType: (planType || company.planType) as any,
          employeeLimit: employeeLimit === null ? company.employeeLimit : employeeLimit === "" ? null : Number(employeeLimit),
          jobOpeningLimit: jobLimit === null ? company.jobOpeningLimit : jobLimit === "" ? null : Number(jobLimit),
          subscriptionDuration,
        },
      },
      {
        onSuccess: () => toast.success("Plan updated"),
        onError: (err: any) => toast.error(err.message || "Failed to update"),
      }
    );
  }

  return (
    <div className="max-w-5xl mx-auto py-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{company.name}</h1>
          <p className="text-sm text-muted-foreground">Slug: {company.slug}</p>
        </div>
        <Button variant="outline" onClick={() => navigate(-1)}>Back</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Plan & Limits</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <div className="grid gap-1">
            <Label>Plan</Label>
            <select
              className="h-9 rounded-md border bg-background px-2 text-sm"
              value={planType ?? company.planType}
              onChange={(e) => setPlanType(e.target.value)}
            >
              <option value="FREE">FREE</option>
              <option value="ADVANCED">ADVANCED</option>
            </select>
          </div>
          <div className="grid gap-1">
            <Label>Duration</Label>
            <select
              className="h-9 rounded-md border bg-background px-2 text-sm"
              value={subscriptionDuration}
              // The two <option> values below are the only things this can be.
              onChange={(e) => setSubscriptionDuration(e.target.value as "MONTH" | "YEAR")}
              disabled={(planType ?? company.planType) !== 'ADVANCED'}
            >
              <option value="MONTH">1 month</option>
              <option value="YEAR">1 year</option>
            </select>
          </div>
          <div className="grid gap-1">
            <Label>Employee limit</Label>
            <Input
              value={employeeLimit ?? (company.employeeLimit ?? "")}
              onChange={(e) => setEmployeeLimit(e.target.value)}
              placeholder="null=unlimited"
            />
          </div>
          <div className="grid gap-1">
            <Label>Job limit</Label>
            <Input
              value={jobLimit ?? (company.jobOpeningLimit ?? "")}
              onChange={(e) => setJobLimit(e.target.value)}
              placeholder="null=unlimited"
            />
          </div>
          <div className="text-xs text-muted-foreground sm:col-span-3">
            {company.planExpiresAt ? `Expires: ${new Date(company.planExpiresAt).toLocaleDateString()}` : "No expiry"}
          </div>
          <div className="sm:col-span-3 flex justify-end">
            <Button onClick={savePlan} disabled={updatePlan.isPending}>Save</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Users</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {company.users.map((u: any) => (
            <div key={u.id} className="p-3 border rounded-md flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
              <div>
                <div className="font-semibold">{u.name}</div>
                <div className="text-xs text-muted-foreground">{u.email}</div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  className="h-9 rounded-md border bg-background px-2 text-sm"
                  value={u.role}
                  onChange={(e) =>
                    updateUser.mutate(
                      { id: u.id, data: { role: e.target.value } },
                      { onError: (err: any) => toast.error(err.message || "Failed to update") }
                    )
                  }
                >
                  <option value="ADMIN">ADMIN</option>
                  <option value="HR_MANAGER">HR_MANAGER</option>
                  <option value="MANAGER">MANAGER</option>
                  <option value="USER">USER</option>
                </select>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    if (!confirm("Delete this user?")) return;
                    deleteUser.mutate(u.id, {
                      onSuccess: () => toast.success("User deleted"),
                      onError: (err: any) => toast.error(err.message || "Failed to delete"),
                    });
                  }}
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
          {company.users.length === 0 && <div className="text-sm text-muted-foreground">No users.</div>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Employees</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {company.employees?.map((e: any) => (
            <div key={e.id} className="p-3 border rounded-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="font-semibold">{e.name}</div>
                <div className="text-xs text-muted-foreground">{e.email}</div>
                <div className="text-xs text-muted-foreground">
                  {e.position} • {e.department?.name || 'No Department'} • {e.status}
                </div>
              </div>
              <div className="text-xs text-muted-foreground">Created: {new Date(e.createdAt).toLocaleDateString()}</div>
            </div>
          ))}
          {(!company.employees || company.employees.length === 0) && (
            <div className="text-sm text-muted-foreground">No employees.</div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Jobs</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {company.jobs?.map((j: any) => (
            <div key={j.id} className="p-3 border rounded-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="font-semibold">{j.title}</div>
                <div className="text-xs text-muted-foreground">Status: {j.status}</div>
              </div>
              <div className="text-xs text-muted-foreground">
                Posted: {j.postedDate ? new Date(j.postedDate).toLocaleDateString() : '—'}
              </div>
            </div>
          ))}
          {(!company.jobs || company.jobs.length === 0) && (
            <div className="text-sm text-muted-foreground">No jobs.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
