import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useState, useEffect } from "react";
import { 
  useDepartments, 
  useCreateDepartment, 
  useUpdateDepartment, 
  useDeleteDepartment,
  useOrganizationSettings,
  useUpdateOrganizationSettings,
  useUploadLogo,
  useDeleteLogo,
  useEmployees,
} from "@/hooks/use-api-query";
import { toast } from "sonner";
import { Loader2, Upload, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { getCompanyAvatar } from "@/lib/avatar";

const Organization = () => {
  const { t } = useTranslation();
  const [newDepartment, setNewDepartment] = useState("");
  const [editingDept, setEditingDept] = useState<string | null>(null);
  const [editingDeptValue, setEditingDeptValue] = useState("");
  // Department.managerId has been in the schema and accepted by the API all
  // along; nothing ever set it, so every department read back with no head.
  const [editingDeptManager, setEditingDeptManager] = useState<string>("");
  const [companyName, setCompanyName] = useState("");
  const [logo, setLogo] = useState<string | null>(null);
  const [industry, setIndustry] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [workingDays, setWorkingDays] = useState<number[]>([1, 2, 3, 4, 5]); // Default: Mon-Fri
  const [shiftStartTime, setShiftStartTime] = useState("09:00");
  const [shiftEndTime, setShiftEndTime] = useState("17:00");
  const [shiftStartHour, setShiftStartHour] = useState("09");
  const [shiftStartMinute, setShiftStartMinute] = useState("00");
  const [shiftEndHour, setShiftEndHour] = useState("17");
  const [shiftEndMinute, setShiftEndMinute] = useState("00");

  const { data: departmentsData, isLoading: deptLoading } = useDepartments();
  const { data: settingsData, isLoading: settingsLoading } = useOrganizationSettings();
  // Heads of department are chosen from the employee list.
  const { data: employeesData } = useEmployees({ page: 1, limit: 500 });
  
  const createDeptMutation = useCreateDepartment();
  const updateDeptMutation = useUpdateDepartment();
  const deleteDeptMutation = useDeleteDepartment();
  const updateSettingsMutation = useUpdateOrganizationSettings();
  const uploadLogoMutation = useUploadLogo();
  const deleteLogoMutation = useDeleteLogo();

  const departments = departmentsData || [];

  // Load settings into form
  useEffect(() => {
    if (settingsData) {
      setCompanyName(settingsData.name || "");
      setLogo(settingsData.logo || null);
      setIndustry(settingsData.industry || "");
      setAddress(settingsData.address || "");
      setPhone(settingsData.phone || "");
      setEmail(settingsData.email || "");
      setWorkingDays(settingsData.workingDays || [1, 2, 3, 4, 5]);
      // Parse HH:mm:ss to separate hours and minutes
      if (settingsData.shiftStartTime) {
        const [hour, minute] = settingsData.shiftStartTime.split(':');
        setShiftStartHour(hour || "09");
        setShiftStartMinute(minute || "00");
        setShiftStartTime(`${hour || "09"}:${minute || "00"}`);
      } else {
        setShiftStartHour("09");
        setShiftStartMinute("00");
        setShiftStartTime("09:00");
      }
      if (settingsData.shiftEndTime) {
        const [hour, minute] = settingsData.shiftEndTime.split(':');
        setShiftEndHour(hour || "17");
        setShiftEndMinute(minute || "00");
        setShiftEndTime(`${hour || "17"}:${minute || "00"}`);
      } else {
        setShiftEndHour("17");
        setShiftEndMinute("00");
        setShiftEndTime("17:00");
      }
    }
  }, [settingsData]);

  function handleAddDepartment(e: React.FormEvent) {
    e.preventDefault();
    const value = newDepartment.trim();
    if (!value) {
      toast.error(t('organization.departmentNameRequired', { defaultValue: 'Department name is required' }));
      return;
    }

    createDeptMutation.mutate({ name: value }, {
      onSuccess: () => {
        toast.success(t('organization.departmentAdded', { defaultValue: 'Department added successfully!' }));
        setNewDepartment("");
      },
      onError: (error: any) => {
        toast.error(error.message || t('organization.departmentAddFailed', { defaultValue: 'Failed to add department' }));
      },
    });
  }

  function startEditDept(dept: any) {
    setEditingDept(dept.id);
    setEditingDeptValue(dept.name);
    setEditingDeptManager(dept.managerId ?? "");
  }

  function saveEditDept() {
    if (!editingDept) return;
    const next = editingDeptValue.trim();
    if (!next) {
      toast.error(t('organization.departmentNameRequired', { defaultValue: 'Department name is required' }));
      return;
    }

    updateDeptMutation.mutate({
      id: editingDept,
      // An empty selection clears the head rather than leaving the old one.
      data: { name: next, managerId: editingDeptManager || null },
    }, {
      onSuccess: () => {
        toast.success(t('organization.departmentUpdated', { defaultValue: 'Department updated successfully!' }));
        setEditingDept(null);
        setEditingDeptValue("");
      },
      onError: (error: any) => {
        toast.error(error.message || t('organization.departmentUpdateFailed', { defaultValue: 'Failed to update department' }));
      },
    });
  }

  function cancelEditDept() {
    setEditingDept(null);
    setEditingDeptValue("");
  }

  function handleDeleteDept(id: string) {
    if (confirm(t('organization.confirmDeleteDept', { defaultValue: 'Are you sure you want to delete this department?' }))) {
      deleteDeptMutation.mutate(id, {
        onSuccess: () => {
          toast.success(t('organization.departmentDeleted', { defaultValue: 'Department deleted successfully!' }));
        },
        onError: (error: any) => {
          toast.error(error.message || t('organization.departmentDeleteFailed', { defaultValue: 'Failed to delete department' }));
        },
      });
    }
  }

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
      const maxSize = 2 * 1024 * 1024; // 2MB
      
      if (!allowedTypes.includes(file.type)) {
        toast.error(t('organization.invalidLogoType', { defaultValue: 'Please upload a valid image file (JPEG, PNG, GIF, or WebP)' }));
        e.target.value = "";
        return;
      }
      
      if (file.size > maxSize) {
        toast.error(t('organization.logoSizeLimit', { defaultValue: 'Logo file size must be less than 2MB' }));
        e.target.value = "";
        return;
      }
      
      // Upload file immediately
      uploadLogoMutation.mutate(file, {
        onSuccess: (data) => {
          setLogo(data.logo || null);
          toast.success(t('organization.settingsUpdated'));
        },
        onError: (error: any) => {
          toast.error(error.message || t('organization.logoUploadFailed', { defaultValue: 'Failed to upload logo file' }));
        },
      });
    }
  };

  const handleRemoveLogo = () => {
    deleteLogoMutation.mutate(undefined, {
      onSuccess: (data) => {
        setLogo(data.logo || null);
        toast.success(t('organization.settingsUpdated'));
      },
      onError: (error: any) => {
        toast.error(error.message || t('organization.settingsUpdateFailed'));
      },
    });
  };

  function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    
    updateSettingsMutation.mutate({
      companyName: companyName.trim(), // Backend expects 'companyName' in request
      industry: industry.trim() || undefined,
      address: address.trim() || undefined,
      phone: phone.trim() || undefined,
      email: email.trim() || undefined,
      workingDays: workingDays,
      shiftStartTime: shiftStartTime ? `${shiftStartTime}:00` : undefined,
      shiftEndTime: shiftEndTime ? `${shiftEndTime}:00` : undefined,
    }, {
      onSuccess: () => {
        toast.success(t('organization.settingsUpdated'));
      },
      onError: (error: any) => {
        toast.error(error.message || t('organization.settingsUpdateFailed'));
      },
    });
  }

  function toggleWorkingDay(day: number) {
    setWorkingDays(prev => {
      if (prev.includes(day)) {
        return prev.filter(d => d !== day);
      } else {
        return [...prev, day].sort();
      }
    });
  }

  const weekdays = [
    { value: 1, label: t('organization.monday') },
    { value: 2, label: t('organization.tuesday') },
    { value: 3, label: t('organization.wednesday') },
    { value: 4, label: t('organization.thursday') },
    { value: 5, label: t('organization.friday') },
    { value: 6, label: t('organization.saturday') },
    { value: 7, label: t('organization.sunday') },
  ];

  if (deptLoading || settingsLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">{t('organization.title')}</h2>
        <p className="text-muted-foreground">{t('organization.title')}</p>
      </div>

      <Card className="bg-gradient-card">
        <CardHeader>
          <CardTitle>{t('organization.companyInfo')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSaveSettings} className="space-y-4">
            {/* Logo Upload Section */}
            <div className="space-y-2">
              <Label>{t('organization.companyLogo', { defaultValue: 'Company Logo' })}</Label>
              <div className="flex items-center gap-4">
                <div className="flex-shrink-0">
                  {logo ? (
                    <div className="relative">
                      <img
                        src={getCompanyAvatar({ name: companyName || 'Company', logo })}
                        alt={t('organization.companyLogo', { defaultValue: 'Company Logo' })}
                        className="w-20 h-20 rounded-lg object-cover border-2 border-border"
                      />
                      <button
                        type="button"
                        onClick={handleRemoveLogo}
                        className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-1 hover:bg-destructive/90 transition-colors"
                        aria-label={t('common.delete', { defaultValue: 'Delete' })}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="w-20 h-20 rounded-lg border-2 border-dashed border-muted-foreground/30 flex items-center justify-center bg-muted/30 overflow-hidden">
                      <img
                        src={getCompanyAvatar({ name: companyName || 'Company' })}
                        alt="Company Avatar"
                        className="w-full h-full object-cover rounded-lg"
                      />
                    </div>
                  )}
                </div>
                <div className="flex-1">
                  <Input
                    id="logo-upload"
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/gif,image/webp"
                    onChange={handleLogoChange}
                    className="hidden"
                  />
                  <Label
                    htmlFor="logo-upload"
                    className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 border border-input bg-background hover:bg-accent hover:text-accent-foreground rounded-md transition-colors"
                  >
                    <Upload className="h-4 w-4" />
                    <span>{logo ? t('organization.changeLogo', { defaultValue: 'Change Logo' }) : t('organization.uploadLogo', { defaultValue: 'Upload Logo' })}</span>
                  </Label>
                  <p className="text-xs text-muted-foreground mt-1">
                    {t('organization.logoHint', { defaultValue: 'Recommended: Square image, max 2MB (JPEG, PNG, GIF, or WebP)' })}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="company-name">{t('organization.companyName')}</Label>
                <Input 
                  id="company-name" 
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="industry">{t('organization.industry')}</Label>
                <Input 
                  id="industry" 
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="address">{t('organization.address')}</Label>
              <Input 
                id="address" 
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="phone">{t('organization.phone')}</Label>
                <Input 
                  id="phone" 
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">{t('organization.email')}</Label>
                <Input 
                  id="email" 
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>
            <Button 
              type="submit" 
              disabled={updateSettingsMutation.isPending}
            >
              {updateSettingsMutation.isPending ? t('common.loading') : t('common.save')}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="bg-gradient-card">
        <CardHeader>
          <CardTitle>{t('organization.workingDays')} & {t('organization.shiftTimes')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="space-y-2">
              <Label>{t('organization.workingDays')}</Label>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {weekdays.map((day) => (
                  <div key={day.value} className="flex items-center space-x-2">
                    <Checkbox
                      id={`day-${day.value}`}
                      checked={workingDays.includes(day.value)}
                      onCheckedChange={() => toggleWorkingDay(day.value)}
                    />
                    <Label
                      htmlFor={`day-${day.value}`}
                      className="text-sm font-normal cursor-pointer"
                    >
                      {day.label}
                    </Label>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {t('organization.selectWorkingDays')}
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>{t('organization.shiftStartTime')}</Label>
                <div className="flex gap-2">
                  <Select
                    value={shiftStartHour}
                    onValueChange={(value) => {
                      setShiftStartHour(value);
                      setShiftStartTime(`${value}:${shiftStartMinute}`);
                    }}
                  >
                    <SelectTrigger className="w-[120px]">
                      <SelectValue placeholder={t('common.time')} />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 24 }, (_, i) => {
                        const hour = String(i).padStart(2, '0');
                        return (
                          <SelectItem key={hour} value={hour}>
                            {hour}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  <span className="flex items-center text-lg font-semibold">:</span>
                  <Select
                    value={shiftStartMinute}
                    onValueChange={(value) => {
                      setShiftStartMinute(value);
                      setShiftStartTime(`${shiftStartHour}:${value}`);
                    }}
                  >
                    <SelectTrigger className="w-[120px]">
                      <SelectValue placeholder="Minute" />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 60 }, (_, i) => {
                        const minute = String(i).padStart(2, '0');
                        return (
                          <SelectItem key={minute} value={minute}>
                            {minute}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t('organization.shiftEndTime')}</Label>
                <div className="flex gap-2">
                  <Select
                    value={shiftEndHour}
                    onValueChange={(value) => {
                      setShiftEndHour(value);
                      setShiftEndTime(`${value}:${shiftEndMinute}`);
                    }}
                  >
                    <SelectTrigger className="w-[120px]">
                      <SelectValue placeholder={t('common.time')} />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 24 }, (_, i) => {
                        const hour = String(i).padStart(2, '0');
                        return (
                          <SelectItem key={hour} value={hour}>
                            {hour}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  <span className="flex items-center text-lg font-semibold">:</span>
                  <Select
                    value={shiftEndMinute}
                    onValueChange={(value) => {
                      setShiftEndMinute(value);
                      setShiftEndTime(`${shiftEndHour}:${value}`);
                    }}
                  >
                    <SelectTrigger className="w-[120px]">
                      <SelectValue placeholder="Minute" />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 60 }, (_, i) => {
                        const minute = String(i).padStart(2, '0');
                        return (
                          <SelectItem key={minute} value={minute}>
                            {minute}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <Button
              type="submit"
              disabled={updateSettingsMutation.isPending}
            >
              {updateSettingsMutation.isPending ? t('common.loading') : t('common.save')}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="bg-gradient-card">
        <CardHeader>
          <CardTitle>{t('organization.departments', { defaultValue: 'Departments' })}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            {departments.length === 0 && (
              <p className="text-sm text-muted-foreground">{t('organization.noDepartments', { defaultValue: 'No departments yet.' })}</p>
            )}
            {departments.map((dept) => (
              <div key={dept.id} className="flex items-center gap-2 border rounded-md px-3 py-2">
                {editingDept === dept.id ? (
                  <>
                    <Input
                      className="flex-1"
                      value={editingDeptValue}
                      onChange={(e) => setEditingDeptValue(e.target.value)}
                    />
                    <Select
                      value={editingDeptManager || "__none__"}
                      onValueChange={(v) => setEditingDeptManager(v === "__none__" ? "" : v)}
                    >
                      <SelectTrigger className="w-48">
                        <SelectValue placeholder={t('organization.selectHead')} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">
                          {t('organization.noHead')}
                        </SelectItem>
                        {(employeesData?.employees ?? []).map((employee: any) => (
                          <SelectItem key={employee.id} value={employee.id}>
                            {employee.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button size="sm" variant="outline" onClick={saveEditDept}>
                      {t('common.save')}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={cancelEditDept}>
                      {t('common.cancel')}
                    </Button>
                  </>
                ) : (
                  <>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm">{dept.name}</div>
                      {dept.managerId && (
                        <div className="text-xs text-muted-foreground truncate">
                          {t('organization.headOfDepartment', {
                            name:
                              (employeesData?.employees ?? []).find(
                                (e: any) => e.id === dept.managerId
                              )?.name ?? t('organization.unknownHead'),
                          })}
                        </div>
                      )}
                    </div>
                    {dept.employeeCount !== undefined && (
                      <span className="text-xs text-muted-foreground">
                        {dept.employeeCount} employees
                      </span>
                    )}
                    <Button size="sm" variant="outline" onClick={() => startEditDept(dept)}>
                      {t('common.edit')}
                    </Button>
                    <Button 
                      size="sm" 
                      variant="destructive" 
                      onClick={() => handleDeleteDept(dept.id)}
                    >
                      {t('common.delete')}
                    </Button>
                  </>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleAddDepartment} className="grid gap-2 sm:flex sm:items-center sm:gap-2">
            <div className="sm:flex-1">
              <Label htmlFor="new-department">{t('organization.addNewDepartment', { defaultValue: 'Add new department' })}</Label>
              <Input
                id="new-department"
                placeholder="e.g., Customer Support"
                value={newDepartment}
                onChange={(e) => setNewDepartment(e.target.value)}
                required
              />
            </div>
            <Button 
              type="submit" 
              className="mt-2 sm:mt-[22px]"
              disabled={createDeptMutation.isPending}
            >
              {createDeptMutation.isPending ? t('common.loading') : t('common.create')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default Organization;
