import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useParams, Link } from "react-router-dom";
import { useEmployee, useDepartments, useUpdateEmployee } from "@/hooks/use-api-query";
import { Loader2 } from "lucide-react";
import { format } from "date-fns";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { EmployeeDocuments } from "@/components/EmployeeDocuments";

export default function EmployeeDetail() {
  const { t } = useTranslation();
  const params = useParams();
  const id = params.id || "";
  const { data: employee, isLoading, error } = useEmployee(id);
  const { data: departmentsData } = useDepartments();
  const updateMutation = useUpdateEmployee();

  const departments = departmentsData || [];

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [name, setName] = useState("");
  const [position, setPosition] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [hireDate, setHireDate] = useState("");
  const [salary, setSalary] = useState("");

  useEffect(() => {
    if (employee) {
      setName(employee.name || "");
      setPosition(employee.position || "");
      setDepartmentId(employee.departmentId || employee.department?.id || "");
      setEmail(employee.email || "");
      setPhone(employee.phone || "");
      setHireDate(employee.hireDate ? new Date(employee.hireDate).toISOString().split("T")[0] : "");
      setSalary(employee.salary != null ? String(employee.salary) : "");
    }
  }, [employee]);

  function openEdit() {
    setIsEditOpen(true);
  }

  function handleUpdateEmployee(e: React.FormEvent) {
    e.preventDefault();
    if (!id) return;

    if (!name.trim() || !position.trim() || !departmentId || !email.trim()) {
      toast.error(t('employees.fillRequiredFields'));
      return;
    }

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
      id,
      data: updateData,
    }, {
      onSuccess: () => {
        toast.success(t('employees.employeeUpdated'));
        setIsEditOpen(false);
        setPassword("");
      },
      onError: (err: any) => {
        toast.error(err.message || t('employees.failedToUpdate'));
      },
    });
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  if (error || !employee) {
    return (
      <div className="space-y-4">
        <p className="text-muted-foreground">{t('employees.employeeNotFound', { defaultValue: 'Employee not found.' })}</p>
        <Link to="/employees">
          <Button variant="outline">{t('employees.backToList', { defaultValue: 'Back to Employees' })}</Button>
        </Link>
      </div>
    );
  }

  const initials = employee.name.split(" ").map((n) => n[0]).join("");
  const statusMap: Record<string, string> = {
    ACTIVE: t('employees.active'),
    INACTIVE: t('employees.inactive'),
    ON_LEAVE: t('employees.onLeave'),
  };

  return (
    <div className="space-y-6">
      <Link to="/employees">
        <Button variant="outline">{t('common.back')}</Button>
      </Link>
      <Card className="bg-gradient-card">
        <CardHeader>
          <div className="flex items-center gap-4">
            <Avatar className="h-14 w-14">
              <AvatarFallback className="bg-primary text-primary-foreground">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div>
              <CardTitle className="text-2xl">{employee.name}</CardTitle>
              <div className="text-sm text-muted-foreground">{employee.position}</div>
            </div>
            <div className="ml-auto flex gap-2">
              <Badge>{employee.department?.name || t('employees.noDepartment', { defaultValue: 'No Department' })}</Badge>
              <Badge variant={employee.status === "ACTIVE" ? "default" : "secondary"}>
                {statusMap[employee.status] || employee.status}
              </Badge>
              <Button variant="outline" onClick={openEdit}>
                {t('common.edit')}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <div className="text-sm text-muted-foreground mb-1">{t('common.email')}</div>
              <div className="text-sm font-medium">{employee.email}</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground mb-1">{t('common.phone')}</div>
              <div className="text-sm font-medium">{employee.phone || t('common.noData')}</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground mb-1">{t('employees.department')}</div>
              <div className="text-sm font-medium">{employee.department?.name || t('employees.noDepartment', { defaultValue: 'No Department' })}</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground mb-1">{t('employees.hireDate')}</div>
              <div className="text-sm font-medium">
                {employee.hireDate ? format(new Date(employee.hireDate), "dd/MM/yyyy") : t('common.noData')}
              </div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground mb-1">{t('employees.monthlySalary')}</div>
              <div className="text-sm font-medium">{employee.salary != null ? employee.salary : t('common.noData')}</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground mb-1">{t('employees.employeeId', { defaultValue: 'Employee ID' })}</div>
              <div className="text-sm font-medium">{employee.id}</div>
            </div>
          </div>
        </CardContent>
      </Card>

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
                {t('employees.passwordHint', { defaultValue: "Only fill this if you want to change the employee's Clock app password for check-in/out" })}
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
                {t('employees.salaryHint', { defaultValue: "Employee's monthly salary (used for salary calculations)" })}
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

      <EmployeeDocuments employeeId={employee.id} />
    </div>
  );
}
