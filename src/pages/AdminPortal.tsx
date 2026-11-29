import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useAdminStats, useAdminCompanies, useAdminUpdateCompanyPlan, useAdminDeleteCompany } from "@/hooks/use-api-query";
import { adminApi } from "@/lib/api";
import { toast } from "sonner";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from "recharts";

const ADMIN_TOKEN_KEY = "hrim_admin_token";
const ADMIN_ROUTE_SUFFIX = "admin-portal-8f2e86b0a1";

export default function AdminPortal() {
  const [password, setPassword] = useState("");
  const [token, setToken] = useState<string | null>(localStorage.getItem(ADMIN_TOKEN_KEY));
  const [search, setSearch] = useState("");

  const statsQuery = useAdminStats(token);
  const companiesQuery = useAdminCompanies(token, search);
  const updatePlan = useAdminUpdateCompanyPlan(token);
  const deleteCompany = useAdminDeleteCompany(token);
  const [companyEdits, setCompanyEdits] = useState<
    Record<
      string,
      {
        planType: string;
        employeeLimit: string;
        jobOpeningLimit: string;
        subscriptionDuration: "MONTH" | "YEAR";
      }
    >
  >({});

  useEffect(() => {
    // Ensure no indexing
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex,nofollow";
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  const isAuthed = Boolean(token);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await adminApi.login(password);
      localStorage.setItem(ADMIN_TOKEN_KEY, res.token);
      setToken(res.token);
      setPassword("");
      toast.success("Admin access granted");
    } catch (err: any) {
      toast.error(err.message || "Login failed");
    }
  }

  function handleLogout() {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    setToken(null);
  }

  const companies = Array.isArray(companiesQuery.data) ? companiesQuery.data : [];
  const stats = statsQuery.data || {};

  const planDistribution = useMemo(() => {
    return [
      { name: "Free", value: stats.freeCompanies || 0, color: "#8b5cf6" },
      { name: "Advanced", value: stats.advancedCompanies || 0, color: "#10b981" },
    ];
  }, [stats.freeCompanies, stats.advancedCompanies]);

  const sizeByCompany = useMemo(
    () =>
      companies.map((c: any) => ({
        name: c.name,
        employees: c._count?.employees ?? 0,
        jobs: c._count?.jobs ?? 0,
      })),
    [companies]
  );

  function handleEditChange(id: string, field: "planType" | "employeeLimit" | "jobOpeningLimit" | "subscriptionDuration", value: string) {
    setCompanyEdits((prev) => ({
      ...prev,
      [id]: {
        planType: prev[id]?.planType ?? "",
        employeeLimit: prev[id]?.employeeLimit ?? "",
        jobOpeningLimit: prev[id]?.jobOpeningLimit ?? "",
        subscriptionDuration: prev[id]?.subscriptionDuration ?? "MONTH",
        // A computed key widens the object, so TypeScript does not check this
        // against the narrowed subscriptionDuration above. The two <option>
        // values in the markup are what actually keep it honest.
        [field]: value,
      },
    }));
  }

  function handleSave(id: string, current: any) {
    const pending = companyEdits[id];
    const planType = pending?.planType || current.planType;
    const employeeLimit = pending?.employeeLimit === "" ? null : pending?.employeeLimit ?? current.employeeLimit;
    const jobOpeningLimit = pending?.jobOpeningLimit === "" ? null : pending?.jobOpeningLimit ?? current.jobOpeningLimit;
    const subscriptionDuration = pending?.subscriptionDuration || "MONTH";

    updatePlan.mutate(
      {
        id,
        data: {
          planType,
          employeeLimit: employeeLimit !== undefined && employeeLimit !== null ? Number(employeeLimit) : null,
          jobOpeningLimit: jobOpeningLimit !== undefined && jobOpeningLimit !== null ? Number(jobOpeningLimit) : null,
          subscriptionDuration,
        },
      },
      {
        onSuccess: () => {
          toast.success("Company updated");
          setCompanyEdits((prev) => {
            const copy = { ...prev };
            delete copy[id];
            return copy;
          });
        },
        onError: (err: any) => toast.error(err.message || "Failed to update"),
      }
    );
  }

  return (
    <div className="max-w-5xl mx-auto py-10 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Owner Admin Portal</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {isAuthed ? (
            <div className="flex items-center justify-between">
              <div className="text-sm text-muted-foreground">Authenticated as site owner</div>
              <Button variant="outline" onClick={handleLogout}>Logout</Button>
            </div>
          ) : (
            <form onSubmit={handleLogin} className="space-y-3">
              <div className="grid gap-2">
                <Label htmlFor="admin-password">Password</Label>
                <Input
                  id="admin-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="off"
                />
              </div>
              <Button type="submit">Login</Button>
            </form>
          )}
        </CardContent>
      </Card>

      {isAuthed && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Companies</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Input
                placeholder="Search companies..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Usage Stats</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { label: "Companies", value: stats.companies },
                  { label: "Users", value: stats.users },
                  { label: "Employees", value: stats.employees },
                  { label: "Jobs", value: stats.jobs },
                ].map((item) => (
                  <div key={item.label} className="p-3 rounded border">
                    <div className="text-xs text-muted-foreground">{item.label}</div>
                    <div className="text-lg font-semibold">{item.value ?? "-"}</div>
                  </div>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={planDistribution} dataKey="value" nameKey="name" label>
                        {planDistribution.map((entry, idx) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={sizeByCompany.slice(0, 6)}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" hide />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="employees" fill="#10b981" name="Employees" />
                      <Bar dataKey="jobs" fill="#6366f1" name="Jobs" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Companies & Plans</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {companies.map((c: any) => (
                <div key={c.id} className="p-3 border rounded-md space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold">{c.name}</div>
                      <div className="text-xs text-muted-foreground">Plan: {c.planType}</div>
                    </div>
                    <div className="text-xs text-muted-foreground">Users: {c._count?.users ?? 0}</div>
                    <div className="flex gap-2">
                      <Button asChild size="sm" variant="outline">
                        <a href={`/admin-portal-8f2e86b0a1/companies/${c.id}`}>Details</a>
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => {
                          if (!confirm("Delete this company? This will remove all related data.")) return;
                          deleteCompany.mutate(c.id, {
                            onSuccess: () => toast.success("Company deleted"),
                            onError: (err: any) => toast.error(err.message || "Failed to delete"),
                          });
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-4">
                    <div className="grid gap-1">
                      <Label>Plan</Label>
                      <select
                        className="h-9 rounded-md border bg-background px-2 text-sm"
                        value={companyEdits[c.id]?.planType || c.planType}
                        onChange={(e) => handleEditChange(c.id, "planType", e.target.value)}
                      >
                        <option value="FREE">FREE</option>
                        <option value="ADVANCED">ADVANCED</option>
                      </select>
                    </div>
                    <div className="grid gap-1">
                      <Label>Duration</Label>
                      <select
                        className="h-9 rounded-md border bg-background px-2 text-sm"
                        value={companyEdits[c.id]?.subscriptionDuration || "MONTH"}
                        onChange={(e) => handleEditChange(c.id, "subscriptionDuration", e.target.value)}
                        disabled={(companyEdits[c.id]?.planType || c.planType) !== "ADVANCED"}
                      >
                        <option value="MONTH">1 month</option>
                        <option value="YEAR">1 year</option>
                      </select>
                    </div>
                    <div className="grid gap-1">
                      <Label>Employee limit</Label>
                      <Input
                        type="number"
                        placeholder="null=unlimited"
                        value={companyEdits[c.id]?.employeeLimit ?? (c.employeeLimit ?? "")}
                        onChange={(e) => handleEditChange(c.id, "employeeLimit", e.target.value)}
                      />
                    </div>
                    <div className="grid gap-1">
                      <Label>Job limit</Label>
                      <Input
                        type="number"
                        placeholder="null=unlimited"
                        value={companyEdits[c.id]?.jobOpeningLimit ?? (c.jobOpeningLimit ?? "")}
                        onChange={(e) => handleEditChange(c.id, "jobOpeningLimit", e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {c.planExpiresAt ? `Expires: ${new Date(c.planExpiresAt).toLocaleDateString()}` : "No expiry"}
                  </div>
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      onClick={() => handleSave(c.id, c)}
                      disabled={updatePlan.isPending}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              ))}
              {companies.length === 0 && <div className="text-sm text-muted-foreground">No companies.</div>}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
