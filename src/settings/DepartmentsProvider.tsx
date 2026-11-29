import { createContext, useContext, useMemo, useState } from "react";

type DepartmentsContextValue = {
  departments: string[];
  addDepartment: (name: string) => void;
  updateDepartment: (prevName: string, nextName: string) => void;
  removeDepartment: (name: string) => void;
};

const DepartmentsContext = createContext<DepartmentsContextValue | undefined>(undefined);

export function DepartmentsProvider({ children }: { children: React.ReactNode }) {
  const [departments, setDepartments] = useState<string[]>([
    "Engineering",
    "Product",
    "Design",
    "Sales",
    "HR",
    "Marketing",
  ]);

  function addDepartment(name: string) {
    const value = name.trim();
    if (!value) return;
    const exists = departments.some((d) => d.toLowerCase() === value.toLowerCase());
    if (exists) return;
    setDepartments((prev) => [...prev, value]);
  }

  function updateDepartment(prevName: string, nextName: string) {
    const value = nextName.trim();
    if (!value) return;
    setDepartments((prev) =>
      prev.map((d) => (d.toLowerCase() === prevName.toLowerCase() ? value : d))
    );
  }

  function removeDepartment(name: string) {
    setDepartments((prev) => prev.filter((d) => d.toLowerCase() !== name.toLowerCase()));
  }

  const value = useMemo(
    () => ({ departments, addDepartment, updateDepartment, removeDepartment }),
    [departments]
  );

  return (
    <DepartmentsContext.Provider value={value}>{children}</DepartmentsContext.Provider>
  );
}

export function useDepartments() {
  const ctx = useContext(DepartmentsContext);
  if (!ctx) throw new Error("useDepartments must be used within DepartmentsProvider");
  return ctx;
}


