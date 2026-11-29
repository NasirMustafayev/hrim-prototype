import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "react-i18next";
import { useRoles, useCreateRole, useUpdateRole, useDeleteRole, useCompanyUsers, useUpdateUserRole, useOrganizationSettings, useCreateUser, useEmployees, useSystemRoles, useUpdateSystemRole } from "@/hooks/use-api-query";
import { useAuth } from "@/auth/AuthProvider";
import { toast } from "sonner";
import { RolePermissions } from "@/lib/api";

const basePermissions: RolePermissions = {
  manageEmployees: false,
  manageAttendance: false,
  manageRecruitment: false,
  manageOrganization: false,
  manageSettings: false,
  canEditSalary: false,
  canExport: false,
  fields: {
    employees: {
      salary: false,
      phone: false,
      status: false,
      department: false,
    },
    attendance: {
      checkInOut: false,
      editRecords: false,
    },
  },
};

const getDefaultPermissions = (): RolePermissions => JSON.parse(JSON.stringify(basePermissions));

/**
 * Fill a stored permission object out to the full shape.
 *
 * The column holds whatever was written to it, which may predate a permission
 * being added. Merging against the defaults means a missing key renders as
 * denied rather than as undefined, matching how the server reads it.
 */
function mergePermissions(stored: Partial<RolePermissions>): RolePermissions {
  const base = getDefaultPermissions();
  return {
    ...base,
    ...stored,
    fields: {
      employees: { ...base.fields!.employees, ...(stored.fields?.employees ?? {}) },
      attendance: { ...base.fields!.attendance, ...(stored.fields?.attendance ?? {}) },
    },
  };
}

type RoleFormState = {
  name: string;
  description: string;
  permissions: RolePermissions;
};

export default function Roles() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data: orgSettings } = useOrganizationSettings();
  const isAdvanced = orgSettings?.planType === "ADVANCED";
  const isAdmin = user?.role === "ADMIN";
  const { data: roles = [] } = useRoles({ enabled: isAdvanced && isAdmin });
  const { data: users = [] } = useCompanyUsers({ enabled: isAdvanced && isAdmin });
  const { data: employeesData } = useEmployees();
  const createRole = useCreateRole();
  const updateRole = useUpdateRole();
  const deleteRole = useDeleteRole();
  const updateUserRole = useUpdateUserRole();
  const createUser = useCreateUser();

  // Per-company overrides for the four built-in roles. The table, the endpoints
  // and these hooks all existed already; the page just never called them, so the
  // roles rendered as an unchangeable list.
  const { data: systemRoleData } = useSystemRoles({ enabled: isAdvanced && isAdmin });
  const updateSystemRole = useUpdateSystemRole();
  const [editingSystemRole, setEditingSystemRole] = useState<string | null>(null);
  const [systemForm, setSystemForm] = useState<RolePermissions>(getDefaultPermissions());

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<RoleFormState>({
    name: "",
    description: "",
    permissions: getDefaultPermissions(),
  });
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [newUser, setNewUser] = useState({ name: "", email: "", password: "", role: "USER", companyRoleId: "" });

  useEffect(() => {
    if (!isDialogOpen) {
      setEditingId(null);
      setForm({ name: "", description: "", permissions: getDefaultPermissions() });
    }
  }, [isDialogOpen]);

  const permissionOptions = useMemo(
    () => [
      { key: "manageEmployees", label: t("roles.perm.manageEmployees") },
      { key: "manageAttendance", label: t("roles.perm.manageAttendance") },
      { key: "manageRecruitment", label: t("roles.perm.manageRecruitment") },
      { key: "manageOrganization", label: t("roles.perm.manageOrganization") },
      { key: "manageSettings", label: t("roles.perm.manageSettings") },
      { key: "canEditSalary", label: t("roles.perm.canEditSalary") },
      { key: "canExport", label: t("roles.perm.canExport") },
    ],
    [t]
  );

  const systemRoles = [
    { id: "ADMIN", name: t("roles.systemRoles.admin") },
    { id: "HR_MANAGER", name: t("roles.systemRoles.hrManager") },
    { id: "MANAGER", name: t("roles.systemRoles.manager") },
    { id: "USER", name: t("roles.systemRoles.user") },
  ];

  /** The stored override for a role, or null when it still uses the defaults. */
  function overrideFor(role: string): RolePermissions | null {
    const row = (systemRoleData as any[] | undefined)?.find((r) => r.role === role);
    if (!row?.permissions || Object.keys(row.permissions).length === 0) return null;
    return row.permissions as RolePermissions;
  }

  function openSystemRole(role: string) {
    const existing = overrideFor(role);
    setSystemForm(existing ? mergePermissions(existing) : getDefaultPermissions());
    setEditingSystemRole(role);
  }

  function saveSystemRole() {
    if (!editingSystemRole) return;
    updateSystemRole.mutate(
      { role: editingSystemRole, data: { permissions: systemForm } },
      {
        onSuccess: () => {
          toast.success(t("roles.systemRoles.saved"));
          setEditingSystemRole(null);
        },
        onError: (error: any) =>
          toast.error(error?.message || t("roles.systemRoles.saveFailed")),
      }
    );
  }

  function openNew() {
    setEditingId(null);
    setForm({ name: "", description: "", permissions: getDefaultPermissions() });
    setIsDialogOpen(true);
  }

  function openCreateUser() {
    setSelectedEmployeeId("");
    setNewUser({ name: "", email: "", password: "", role: "USER", companyRoleId: "" });
    setCreateUserOpen(true);
  }

  const employeeList = Array.isArray((employeesData as any)?.employees)
    ? (employeesData as any).employees
    : Array.isArray(employeesData)
    ? (employeesData as any)
    : [];

  function handleEmployeeChange(id: string) {
    setSelectedEmployeeId(id);
    const emp = employeeList.find((e: any) => e.id === id);
    if (emp) {
      setNewUser((prev) => ({ ...prev, name: emp.name || prev.name, email: emp.email || prev.email }));
    }
  }

  function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (!newUser.name.trim() || !newUser.email.trim() || !newUser.password.trim()) {
      toast.error(t("roles.userFillFields"));
      return;
    }
    if (newUser.password.length < 6) {
      toast.error(t("roles.passwordTooShort"));
      return;
    }

    createUser.mutate(
      {
        name: newUser.name.trim(),
        email: newUser.email.trim(),
        password: newUser.password,
        role: newUser.role,
        companyRoleId: newUser.companyRoleId || null,
      },
      {
        onSuccess: () => {
          toast.success(t("roles.userCreated"));
          setCreateUserOpen(false);
        },
        onError: (err: any) => {
          toast.error(err.message || t("roles.failedToCreateUser"));
        },
      }
    );
  }

  function openEdit(role: any) {
    setEditingId(role.id);
    setForm({
      name: role.name,
      description: role.description || "",
      permissions: { ...getDefaultPermissions(), ...role.permissions },
    });
    setIsDialogOpen(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error(t("roles.fillName"));
      return;
    }

    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      permissions: form.permissions,
    };

    if (editingId) {
      updateRole.mutate(
        { id: editingId, data: payload },
        {
          onSuccess: () => {
            toast.success(t("roles.roleUpdated"));
            setIsDialogOpen(false);
          },
          onError: (err: any) => {
            toast.error(err.message || t("roles.failedToUpdate"));
          },
        }
      );
    } else {
      createRole.mutate(payload, {
        onSuccess: () => {
          toast.success(t("roles.roleCreated"));
          setIsDialogOpen(false);
        },
        onError: (err: any) => {
          toast.error(err.message || t("roles.failedToCreate"));
        },
      });
    }
  }

  function handleDelete(id: string) {
    if (!confirm(t("roles.confirmDelete"))) return;
    deleteRole.mutate(id, {
      onSuccess: () => toast.success(t("roles.roleDeleted")),
      onError: (err: any) => toast.error(err.message || t("roles.failedToDelete")),
    });
  }

  function togglePermission(key: keyof RolePermissions) {
    setForm((prev) => ({
      ...prev,
      permissions: { ...prev.permissions, [key]: !prev.permissions[key] },
    }));
  }

  function toggleField(path: ["employees" | "attendance", string]) {
    setForm((prev) => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        fields: {
          ...prev.permissions.fields,
          [path[0]]: {
            ...(prev.permissions.fields?.[path[0]] || {}),
            [path[1]]: !(prev.permissions.fields?.[path[0]] || {})[path[1]],
          },
        },
      },
    }));
  }

  function handleAssign(userId: string, companyRoleId: string | null) {
    updateUserRole.mutate(
      { userId, data: { companyRoleId } },
      {
        onSuccess: () => toast.success(t("roles.userUpdated")),
        onError: (err: any) => toast.error(err.message || t("roles.failedToUpdateUser")),
      }
    );
  }

  const employeeFieldPerms = form.permissions.fields?.employees || {};
  const attendanceFieldPerms = form.permissions.fields?.attendance || {};

  if (!isAdvanced) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("roles.advancedOnlyTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">{t("roles.advancedOnlyCopy")}</p>
        </CardContent>
      </Card>
    );
  }

  if (!isAdmin) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("roles.adminOnlyTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">{t("roles.adminOnlyCopy")}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t("roles.title")}</h1>
          <p className="text-muted-foreground text-sm">{t("roles.subtitle")}</p>
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={openCreateUser}>{t("roles.createUser")}</Button>
            <Button onClick={openNew}>{t("roles.createRole")}</Button>
          </div>
        )}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>{t("roles.roleList")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            {roles.map((role: any) => (
              <div key={role.id} className="border rounded-md p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold">{role.name}</div>
                    {role.description && <p className="text-sm text-muted-foreground">{role.description}</p>}
                  </div>
                  {isAdmin && (
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => openEdit(role)}>
                        {t("common.edit")}
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => handleDelete(role.id)}>
                        {t("common.delete")}
                      </Button>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {permissionOptions
                    .filter((opt) => role.permissions?.[opt.key])
                    .map((opt) => (
                      <Badge key={opt.key} variant="outline">
                        {opt.label}
                      </Badge>
                    ))}
                </div>
              </div>
            ))}
            {roles.length === 0 && (
              <div className="text-sm text-muted-foreground">{t("roles.noRoles")}</div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("roles.systemRoles.title")}</CardTitle>
            <p className="text-sm text-muted-foreground">
              {t("roles.systemRoles.description")}
            </p>
          </CardHeader>
          <CardContent className="grid gap-3">
            {systemRoles.map((r) => {
              const customised = overrideFor(r.id) !== null;
              // An admin who saved a restrictive override for their own role
              // would lock every administrator out with no way back, so the
              // server refuses to store one and the button is not offered.
              const editable = r.id !== "ADMIN";
              return (
                <div key={r.id} className="border rounded-md p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold">{r.name}</div>
                    <div className="text-xs text-muted-foreground">{r.id}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant={customised ? "default" : "outline"}>
                      {customised
                        ? t("roles.systemRoles.customised")
                        : t("roles.systemRoles.badge")}
                    </Badge>
                    {editable && (
                      <Button variant="outline" size="sm" onClick={() => openSystemRole(r.id)}>
                        {t("common.edit")}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Built-in role override editor */}
      <Dialog open={!!editingSystemRole} onOpenChange={(o) => !o && setEditingSystemRole(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {t("roles.systemRoles.editTitle", {
                role: systemRoles.find((r) => r.id === editingSystemRole)?.name ?? "",
              })}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("roles.systemRoles.editDescription")}
            </p>

            <div className="grid gap-2 sm:grid-cols-2">
              {permissionOptions.map((opt) => (
                <label key={opt.key} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={Boolean(systemForm[opt.key as keyof RolePermissions])}
                    onCheckedChange={() =>
                      setSystemForm((prev) => ({
                        ...prev,
                        [opt.key]: !prev[opt.key as keyof RolePermissions],
                      }))
                    }
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>

            <div className="space-y-2">
              <div className="text-xs uppercase text-muted-foreground">
                {t("roles.employeeFields")}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {["salary", "phone", "status", "department"].map((key) => (
                  <label key={key} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={Boolean((systemForm.fields?.employees as any)?.[key])}
                      onCheckedChange={() =>
                        setSystemForm((prev) => ({
                          ...prev,
                          fields: {
                            ...prev.fields,
                            employees: {
                              ...prev.fields?.employees,
                              [key]: !(prev.fields?.employees as any)?.[key],
                            },
                          },
                        }))
                      }
                    />
                    <span>{t(`roles.fields.employees.${key}`)}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs uppercase text-muted-foreground">
                {t("roles.attendanceFields")}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {["checkInOut", "editRecords"].map((key) => (
                  <label key={key} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={Boolean((systemForm.fields?.attendance as any)?.[key])}
                      onCheckedChange={() =>
                        setSystemForm((prev) => ({
                          ...prev,
                          fields: {
                            ...prev.fields,
                            attendance: {
                              ...prev.fields?.attendance,
                              [key]: !(prev.fields?.attendance as any)?.[key],
                            },
                          },
                        }))
                      }
                    />
                    <span>{t(`roles.fields.attendance.${key}`)}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingSystemRole(null)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={saveSystemRole} disabled={updateSystemRole.isPending}>
              {updateSystemRole.isPending ? t("common.saving") : t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Card>
        <CardHeader>
          <CardTitle>{t("roles.userAssignments")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {users.map((u: any) => (
            <div key={u.id} className="flex items-center gap-3 border rounded-md p-3">
              <div className="flex-1">
                <div className="font-medium">{u.name}</div>
                <div className="text-xs text-muted-foreground">{u.email}</div>
              </div>
              <div className="text-xs text-muted-foreground mr-2">{u.role}</div>
              <select
                className="h-9 rounded-md border bg-background px-3 text-sm"
                value={u.companyRoleId || ""}
                onChange={(e) => handleAssign(u.id, e.target.value || null)}
                disabled={!isAdmin}
              >
                <option value="">{t("roles.noCustomRole")}</option>
                {roles.map((r: any) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
          {users.length === 0 && <div className="text-sm text-muted-foreground">{t("roles.noUsers")}</div>}
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingId ? t("roles.editRole") : t("roles.createRole")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-2">
              <Label htmlFor="role-name">{t("roles.roleName")}</Label>
              <Input
                id="role-name"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="role-description">{t("roles.roleDescription")}</Label>
              <Textarea
                id="role-description"
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                rows={3}
              />
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-sm font-medium">{t("roles.permissions")}</div>
                {permissionOptions.map((opt) => (
                  <label key={opt.key} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={Boolean(form.permissions[opt.key as keyof RolePermissions])}
                      onCheckedChange={() => togglePermission(opt.key as keyof RolePermissions)}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
              <div className="space-y-2">
                <div className="text-sm font-medium">{t("roles.fieldLevel")}</div>
                <div className="space-y-1">
                  <div className="text-xs uppercase text-muted-foreground">{t("roles.employeeFields")}</div>
                  {["salary", "phone", "status", "department"].map((key) => (
                    <label key={key} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={Boolean(employeeFieldPerms[key as keyof typeof employeeFieldPerms])}
                        onCheckedChange={() => toggleField(["employees", key])}
                      />
                      <span>{t(`roles.fields.employees.${key}`)}</span>
                    </label>
                  ))}
                </div>
                <div className="space-y-1">
                  <div className="text-xs uppercase text-muted-foreground">{t("roles.attendanceFields")}</div>
                  {["checkInOut", "editRecords"].map((key) => (
                    <label key={key} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={Boolean(attendanceFieldPerms[key as keyof typeof attendanceFieldPerms])}
                        onCheckedChange={() => toggleField(["attendance", key])}
                      />
                      <span>{t(`roles.fields.attendance.${key}`)}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={createRole.isPending || updateRole.isPending}>
                {t("common.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={createUserOpen} onOpenChange={setCreateUserOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{t("roles.createUser")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateUser} className="space-y-4">
            <div className="grid gap-2">
              <Label htmlFor="assign-employee">{t("roles.chooseEmployee")}</Label>
              <select
                id="assign-employee"
                className="h-9 rounded-md border bg-background px-3 text-sm"
                value={selectedEmployeeId}
                onChange={(e) => handleEmployeeChange(e.target.value)}
              >
                <option value="">{t("roles.selectEmployeePlaceholder")}</option>
                {employeeList.map((emp: any) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.email})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="new-name">{t("common.name")}</Label>
              <Input
                id="new-name"
                value={newUser.name}
                onChange={(e) => setNewUser((prev) => ({ ...prev, name: e.target.value }))}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="new-email">{t("common.email")}</Label>
              <Input
                id="new-email"
                type="email"
                value={newUser.email}
                onChange={(e) => setNewUser((prev) => ({ ...prev, email: e.target.value }))}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="new-password">{t("common.password")}</Label>
              <Input
                id="new-password"
                type="password"
                value={newUser.password}
                onChange={(e) => setNewUser((prev) => ({ ...prev, password: e.target.value }))}
                required
                minLength={6}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="new-system-role">{t("roles.systemRole")}</Label>
              <select
                id="new-system-role"
                className="h-9 rounded-md border bg-background px-3 text-sm"
                value={newUser.role}
                onChange={(e) => setNewUser((prev) => ({ ...prev, role: e.target.value }))}
              >
                <option value="USER">USER</option>
                <option value="MANAGER">MANAGER</option>
                <option value="HR_MANAGER">HR_MANAGER</option>
                <option value="ADMIN">ADMIN</option>
              </select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="new-company-role">{t("roles.customRoleAssign")}</Label>
              <select
                id="new-company-role"
                className="h-9 rounded-md border bg-background px-3 text-sm"
                value={newUser.companyRoleId}
                onChange={(e) => setNewUser((prev) => ({ ...prev, companyRoleId: e.target.value }))}
              >
                <option value="">{t("roles.noCustomRole")}</option>
                {roles.map((r: any) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateUserOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={createUser.isPending}>
                {createUser.isPending ? t("common.loading") : t("roles.createUser")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
