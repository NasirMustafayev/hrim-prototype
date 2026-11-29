import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Search, Plus, Mail, Phone, Loader2, DollarSign, Filter } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useEmployees, useCreateEmployee, useUpdateEmployee, useDeleteEmployee } from "@/hooks/use-api-query";
import { useDepartments } from "@/hooks/use-api-query";
import { toast } from "sonner";

const Employees = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [position, setPosition] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [hireDate, setHireDate] = useState("");
  const [salary, setSalary] = useState("");
  const [sort, setSort] = useState<"az" | "za">("az");
  const [filterDept, setFilterDept] = useState<string>("");
  const [filterPosition, setFilterPosition] = useState<string>("");

  // Fetch data from API
  const { data: employeesData, isLoading, error } = useEmployees({ 
    page: 1, 
    limit: 100,
    search: query || undefined,
    sort: sort === "az" ? "name:asc" : "name:desc",
    departmentId: filterDept || undefined,
    position: filterPosition || undefined,
  });
  const { data: departmentsData } = useDepartments();
  
  const createMutation = useCreateEmployee();
  const updateMutation = useUpdateEmployee();
  const deleteMutation = useDeleteEmployee();

  const employees = employeesData?.employees || [];
  const departments = departmentsData || [];

  function resetForm() {
    setName("");
    setPosition("");
    setDepartmentId("");
    setEmail("");
    setPassword("");
    setPhone("");
    setHireDate("");
    setSalary("");
  }

  const mapPlanError = (message?: string) => {
    if (!message) return "";
    if (message.includes("Employee limit")) {
      return t('notifications.plan.employeeLimit', { defaultValue: 'Employee limit reached for your plan. Upgrade to add more.' });
    }
    if (message.includes("Job opening limit")) {
      return t('notifications.plan.jobLimit', { defaultValue: 'Job opening limit reached for your plan. Upgrade to add more.' });
    }
    return message;
  };

  function handleAddEmployee(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !position.trim() || !departmentId || !email.trim()) {
      toast.error(t('employees.fillRequiredFields'));
      return;
    }

    if (!password.trim() || password.length < 6) {
      toast.error(t('employees.passwordMinLength'));
      return;
    }

    createMutation.mutate({
      name: name.trim(),
      position: position.trim(),
      departmentId,
      email: email.trim(),
      password: password.trim(),
      phone: phone.trim() || undefined,
      hireDate: hireDate || new Date().toISOString().split('T')[0],
      salary: salary.trim() || undefined,
    }, {
      onSuccess: () => {
        toast.success(t('employees.employeeAdded'));
        setIsAddOpen(false);
        resetForm();
      },
      onError: (error: any) => {
        toast.error(mapPlanError(error.message) || t('employees.failedToAdd'));
      },
    });
  }

  function openEdit(employee: any) {
    setEditingId(employee.id);
    setName(employee.name);
    setPosition(employee.position);
    setDepartmentId(employee.departmentId || employee.department?.id || "");
    setEmail(employee.email);
    setPhone(employee.phone || "");
    setHireDate(employee.hireDate ? new Date(employee.hireDate).toISOString().split('T')[0] : "");
    setSalary(employee.salary ? employee.salary.toString() : "");
    setIsEditOpen(true);
  }

  function handleUpdateEmployee(e: React.FormEvent) {
    e.preventDefault();
    if (!editingId) return;
    if (!name.trim() || !position.trim() || !departmentId || !email.trim()) {
      toast.error(t('employees.fillRequiredFields'));
      return;
    }

    // Only include password if it was changed (not empty)
    const updateData: any = {
      name: name.trim(),
      position: position.trim(),
      departmentId,
      email: email.trim(),
      phone: phone.trim() || undefined,
      hireDate: hireDate || new Date().toISOString().split('T')[0],
      salary: salary.trim() || undefined,
    };

    if (password.trim() && password.length >= 6) {
      updateData.password = password.trim();
    }

    updateMutation.mutate({
      id: editingId,
      data: updateData,
    }, {
      onSuccess: () => {
        toast.success(t('employees.employeeUpdated'));
        setIsEditOpen(false);
        resetForm();
        setEditingId(null);
      },
      onError: (error: any) => {
        toast.error(error.message || t('employees.failedToUpdate'));
      },
    });
  }

  function handleDelete(id: string) {
    if (confirm(t('employees.confirmDelete'))) {
      deleteMutation.mutate(id, {
        onSuccess: () => {
          toast.success(t('employees.employeeDeleted'));
        },
        onError: (error: any) => {
          toast.error(error.message || t('employees.failedToDelete'));
        },
      });
    }
  }

  const statusMap: Record<string, string> = {
    ACTIVE: t('employees.active'),
    INACTIVE: t('employees.inactive'),
    ON_LEAVE: t('employees.onLeave'),
  };

  if (error) {
    return (
      <div className="space-y-6">
        <div className="text-center py-12">
          <p className="text-destructive">Error loading employees: {(error as Error).message}</p>
          <Button onClick={() => window.location.reload()} className="mt-4">{t('common.retry', { defaultValue: 'Retry' })}</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">{t('employees.title')}</h2>
          <p className="text-muted-foreground">
            Manage your workforce directory
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <div className="flex items-center gap-2 border rounded-md px-2 py-1 bg-card">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <select
              className="bg-transparent text-sm"
              value={sort}
              onChange={(e) => setSort(e.target.value as "az" | "za")}
            >
              <option value="az">{t('employees.sortAZ', { defaultValue: 'A-Z' })}</option>
              <option value="za">{t('employees.sortZA', { defaultValue: 'Z-A' })}</option>
            </select>
            <select
              className="bg-transparent text-sm"
              value={filterDept}
              onChange={(e) => setFilterDept(e.target.value)}
            >
              <option value="">{t('employees.allDepartments')}</option>
              {departments.map((dept: any) => (
                <option key={dept.id} value={dept.id}>{dept.name}</option>
              ))}
            </select>
            <Input
              className="h-8 w-36"
              placeholder={t('employees.filterPosition', { defaultValue: 'Position' })}
              value={filterPosition}
              onChange={(e) => setFilterPosition(e.target.value)}
            />
          </div>
          <Button variant="outline" asChild>
            <Link to="/employees/salary">
              <DollarSign className="h-4 w-4 mr-2" />
              {t('salaryCalculation.title')}
            </Link>
          </Button>
          <Button className="gap-2" onClick={() => setIsAddOpen(true)}>
            <Plus className="h-4 w-4" />
            {t('employees.addEmployee')}
          </Button>
        </div>
      </div>

      <Card className="bg-gradient-card">
        <CardHeader>
          <div className="flex items-center gap-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder={t('employees.searchEmployees')}
                className="pl-10"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoFocus
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="space-y-4">
              {employees.length === 0 && (
                <div className="text-sm text-muted-foreground text-center py-8">
                  {query ? t('employees.noEmployees') : t('employees.noEmployees')}
                </div>
              )}
              {employees.map((employee) => (
                <div
                  key={employee.id}
                  className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer"
                  role="button"
                  onClick={() => navigate(`/employees/${employee.id}`)}
                >
                  <div className="flex items-center gap-4">
                    <div className="relative">
                    <Avatar className="h-12 w-12">
                      <AvatarFallback className="bg-primary text-primary-foreground">
                        {employee.name
                          .split(" ")
                          .map((n) => n[0])
                          .join("")}
                      </AvatarFallback>
                    </Avatar>
                      {/* New Hire Red Dot */}
                      {(() => {
                        const hireDate = employee.hireDate ? new Date(employee.hireDate) : null;
                        const isNewHire = hireDate && (Date.now() - hireDate.getTime()) < 30 * 24 * 60 * 60 * 1000; // 30 days
                        return isNewHire ? (
                          <div className="absolute -top-1 -right-1 h-3 w-3 bg-red-500 rounded-full border-2 border-background" />
                        ) : null;
                      })()}
                    </div>
                    <div>
                      <h3 className="font-semibold">
                        <Link to={`/employees/${employee.id}`} className="hover:underline" onClick={(e) => e.stopPropagation()}>
                          {employee.name}
                        </Link>
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        {employee.position}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-6">
                    <div className="hidden md:block">
                      <Badge variant="outline">
                        {employee.department?.name || t('dashboard.noDepartment')}
                      </Badge>
                    </div>
                    <div className="hidden lg:flex items-center gap-2 text-sm text-muted-foreground">
                      <Mail className="h-4 w-4" />
                      {employee.email}
                    </div>
                    <div className="hidden xl:flex items-center gap-2 text-sm text-muted-foreground">
                      <Phone className="h-4 w-4" />
                      {employee.phone || "N/A"}
                    </div>
                    <Badge
                      variant={
                        employee.status === "ACTIVE" ? "default" : "secondary"
                      }
                    >
                      {statusMap[employee.status] || employee.status}
                    </Badge>
                    <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); openEdit(employee); }}>
                      {t('common.edit')}
                    </Button>
                    <Button 
                      variant="destructive" 
                      size="sm" 
                      onClick={(e) => { e.stopPropagation(); handleDelete(employee.id); }}
                    >
                      {t('common.delete')}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{t('employees.addEmployee')}</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleAddEmployee} className="space-y-4">
            <div className="grid gap-2">
              <Label htmlFor="name">{t('employees.employeeName')}</Label>
              <Input
                id="name"
                placeholder="Jane Doe"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="position">{t('employees.position')}</Label>
              <Input
                id="position"
                placeholder="Software Engineer"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="department">{t('employees.department')}</Label>
              <select
                id="department"
                className="h-9 rounded-md border bg-background px-3 text-sm"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                required
              >
                <option value="">{t('employees.filterByDepartment')}</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="email">{t('common.email')}</Label>
              <Input
                id="email"
                type="email"
                placeholder="jane.doe@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password">{t('common.password')}</Label>
              <Input
                id="password"
                type="password"
                placeholder="Minimum 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
              />
              <p className="text-xs text-muted-foreground">
                Password for employee to access the Clock app for check-in/out
              </p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="phone">{t('common.phone')}</Label>
              <Input
                id="phone"
                placeholder="+1 (555) 000-0000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="hireDate">{t('employees.hireDate')}</Label>
              <Input
                id="hireDate"
                type="date"
                value={hireDate}
                onChange={(e) => setHireDate(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="salary">{t('employees.monthlySalary')}</Label>
              <Input
                id="salary"
                type="number"
                step="0.01"
                min="0"
                placeholder="5000.00"
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Employee's monthly salary (used for salary calculations)
              </p>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? t('common.loading') : t('common.create')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{t('employees.editEmployee')}</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleUpdateEmployee} className="space-y-4">
            <div className="grid gap-2">
              <Label htmlFor="edit-name">{t('employees.employeeName')}</Label>
              <Input
                id="edit-name"
                placeholder="Jane Doe"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-position">{t('employees.position')}</Label>
              <Input
                id="edit-position"
                placeholder="Software Engineer"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-department">{t('employees.department')}</Label>
              <select
                id="edit-department"
                className="h-9 rounded-md border bg-background px-3 text-sm"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                required
              >
                <option value="">{t('employees.filterByDepartment')}</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-email">{t('common.email')}</Label>
              <Input
                id="edit-email"
                type="email"
                placeholder="jane.doe@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-password">{t('common.password')} ({t('common.optional')})</Label>
              <Input
                id="edit-password"
                type="password"
                placeholder="Enter new password (min 6 characters)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
              />
              <p className="text-xs text-muted-foreground">
                Only fill this if you want to change the employee's Clock app password for check-in/out
              </p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-phone">{t('common.phone')}</Label>
              <Input
                id="edit-phone"
                placeholder="+1 (555) 000-0000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-hireDate">{t('employees.hireDate')}</Label>
              <Input
                id="edit-hireDate"
                type="date"
                value={hireDate}
                onChange={(e) => setHireDate(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-salary">{t('employees.monthlySalary')}</Label>
              <Input
                id="edit-salary"
                type="number"
                step="0.01"
                min="0"
                placeholder="5000.00"
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Employee's monthly salary (used for salary calculations)
              </p>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsEditOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? t('common.loading') : t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Employees;
