/**
 * Demo Helper - Provides demo-aware database operations
 * Automatically routes to in-memory storage for demo accounts
 */

import { PrismaClient } from '@prisma/client';
import { 
  isDemoCompany, 
  demoQuery, 
  demoMutation 
} from '../middleware/demo.middleware.js';

const prisma = new PrismaClient();

/**
 * Get demo-aware employee operations
 */
export function getEmployeeOps(companyId: string) {
  return {
    async findMany(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'employee', 'findMany', args);
      }
      return prisma.employee.findMany(args);
    },

    async findUnique(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'employee', 'findUnique', args);
      }
      return prisma.employee.findUnique(args);
    },

    async findFirst(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'employee', 'findFirst', args);
      }
      return prisma.employee.findFirst(args);
    },

    async count(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'employee', 'count', args);
      }
      return prisma.employee.count(args);
    },

    async create(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoMutation(companyId, 'employee', 'create', args);
      }
      return prisma.employee.create(args);
    },

    async update(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoMutation(companyId, 'employee', 'update', args);
      }
      return prisma.employee.update(args);
    },

    async delete(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoMutation(companyId, 'employee', 'delete', args);
      }
      return prisma.employee.delete(args);
    },
  };
}

/**
 * Get demo-aware attendance operations
 */
export function getAttendanceOps(companyId: string) {
  return {
    async findMany(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'attendance', 'findMany', args);
      }
      return prisma.attendanceRecord.findMany(args);
    },

    async findUnique(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'attendance', 'findUnique', args);
      }
      return prisma.attendanceRecord.findUnique(args);
    },

    async findFirst(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'attendance', 'findFirst', args);
      }
      return prisma.attendanceRecord.findFirst(args);
    },

    async count(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'attendance', 'count', args);
      }
      return prisma.attendanceRecord.count(args);
    },

    async create(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoMutation(companyId, 'attendance', 'create', args);
      }
      return prisma.attendanceRecord.create(args);
    },

    async update(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoMutation(companyId, 'attendance', 'update', args);
      }
      return prisma.attendanceRecord.update(args);
    },

    async delete(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoMutation(companyId, 'attendance', 'delete', args);
      }
      return prisma.attendanceRecord.delete(args);
    },

    async upsert(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoMutation(companyId, 'attendance', 'upsert', args);
      }
      return prisma.attendanceRecord.upsert(args);
    },
  };
}

/**
 * Get demo-aware job operations
 */
export function getJobOps(companyId: string) {
  return {
    async findMany(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'job', 'findMany', args);
      }
      return prisma.job.findMany(args);
    },

    async findUnique(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'job', 'findUnique', args);
      }
      return prisma.job.findUnique(args);
    },

    async findFirst(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'job', 'findFirst', args);
      }
      return prisma.job.findFirst(args);
    },

    async count(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'job', 'count', args);
      }
      return prisma.job.count(args);
    },

    async create(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoMutation(companyId, 'job', 'create', args);
      }
      return prisma.job.create(args);
    },

    async update(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoMutation(companyId, 'job', 'update', args);
      }
      return prisma.job.update(args);
    },

    async delete(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoMutation(companyId, 'job', 'delete', args);
      }
      return prisma.job.delete(args);
    },
  };
}

/**
 * Get demo-aware applicant operations
 */
export function getApplicantOps(companyId: string) {
  return {
    async findMany(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'applicant', 'findMany', args);
      }
      return prisma.applicant.findMany(args);
    },

    async findUnique(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'applicant', 'findUnique', args);
      }
      return prisma.applicant.findUnique(args);
    },

    async findFirst(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'applicant', 'findFirst', args);
      }
      return prisma.applicant.findFirst(args);
    },

    async count(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'applicant', 'count', args);
      }
      return prisma.applicant.count(args);
    },

    async create(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoMutation(companyId, 'applicant', 'create', args);
      }
      return prisma.applicant.create(args);
    },

    async update(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoMutation(companyId, 'applicant', 'update', args);
      }
      return prisma.applicant.update(args);
    },

    async delete(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoMutation(companyId, 'applicant', 'delete', args);
      }
      return prisma.applicant.delete(args);
    },
  };
}

/**
 * Get demo-aware department operations
 */
export function getDepartmentOps(companyId: string) {
  return {
    async findMany(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'department', 'findMany', args);
      }
      return prisma.department.findMany(args);
    },

    async findUnique(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'department', 'findUnique', args);
      }
      return prisma.department.findUnique(args);
    },

    async findFirst(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'department', 'findFirst', args);
      }
      return prisma.department.findFirst(args);
    },

    async count(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoQuery(prisma, companyId, 'department', 'count', args);
      }
      return prisma.department.count(args);
    },

    async create(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoMutation(companyId, 'department', 'create', args);
      }
      return prisma.department.create(args);
    },

    async update(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoMutation(companyId, 'department', 'update', args);
      }
      return prisma.department.update(args);
    },

    async delete(args: any) {
      const isDemo = await isDemoCompany(prisma, companyId);
      if (isDemo) {
        return demoMutation(companyId, 'department', 'delete', args);
      }
      return prisma.department.delete(args);
    },
  };
}

// Export prisma for non-demo operations (Company, User, etc.)
export { prisma };
