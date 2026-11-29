# HRim Backend API

Node.js/Express backend with PostgreSQL database using Prisma ORM.

## 🚀 Quick Start

### Prerequisites

- Node.js 18+ and npm
- PostgreSQL 12+
- Git

### Installation

1. **Navigate to server directory:**
   ```bash
   cd server
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Set up PostgreSQL database:**
   
   Create a PostgreSQL database:
   ```sql
   CREATE DATABASE hrim_db;
   ```

   Or using psql command line:
   ```bash
   createdb hrim_db
   ```

4. **Configure environment variables:**
   
   Copy the example env file:
   ```bash
   # Windows (PowerShell)
   Copy-Item .env.example .env
   
   # macOS/Linux
   cp .env.example .env
   ```
   
   **Note:** If `.env.example` doesn't exist, create a `.env` file manually with the content shown below.
   
   Edit `.env` and update:
   ```env
   DATABASE_URL="postgresql://username:password@localhost:5432/hrim_db?schema=public"
   JWT_SECRET="generate-a-random-secret-key-here"
   FRONTEND_URL="http://localhost:8000"
   ```

5. **Generate Prisma Client:**
   ```bash
   npm run db:generate
   ```

6. **Run database migrations:**
   ```bash
   npm run db:migrate
   ```

7. **Start the development server:**
   ```bash
   npm run dev
   ```

The API will be available at `http://localhost:3000/api`

## 📁 Project Structure

```
server/
├── prisma/
│   └── schema.prisma       # Database schema
├── src/
│   ├── index.ts            # Express app entry point
│   ├── middleware/
│   │   ├── auth.middleware.ts    # JWT authentication
│   │   └── errorHandler.ts       # Error handling
│   └── routes/
│       ├── auth.routes.ts         # Authentication routes
│       ├── employees.routes.ts    # Employee management
│       ├── recruitment.routes.ts  # Job & applicant management
│       ├── attendance.routes.ts   # Attendance tracking
│       └── organization.routes.ts # Departments & settings
├── package.json
└── tsconfig.json
```

## 🗄️ Database Schema

The database includes:

- **Users** - Authentication and user management
- **Companies** - Multi-tenant company data
- **Employees** - Employee records
- **Departments** - Organizational structure
- **Jobs** - Job postings
- **Applicants** - Job applicants
- **AttendanceRecords** - Time tracking

See `prisma/schema.prisma` for full schema definition.

## 🔌 API Endpoints

### Authentication
- `POST /api/auth/login` - Login
- `POST /api/auth/register` - Register new company & admin
- `GET /api/auth/me` - Get current user (protected)
- `POST /api/auth/logout` - Logout (protected)

### Employees
- `GET /api/employees` - List employees (with pagination)
- `GET /api/employees/:id` - Get employee details
- `POST /api/employees` - Create employee
- `PUT /api/employees/:id` - Update employee
- `DELETE /api/employees/:id` - Delete employee

### Recruitment
- `GET /api/recruitment/jobs` - List jobs
- `GET /api/recruitment/jobs/:id` - Get job details
- `POST /api/recruitment/jobs` - Create job posting
- `PATCH /api/recruitment/jobs/:id` - Update job
- `DELETE /api/recruitment/jobs/:id` - Delete job
- `GET /api/recruitment/jobs/:jobId/applicants` - Get applicants
- `GET /api/recruitment/jobs/:jobId/applicants/:applicantId` - Get applicant
- `PATCH /api/recruitment/jobs/:jobId/applicants/:applicantId` - Update applicant status

### Attendance
- `GET /api/attendance` - Get attendance records
- `POST /api/attendance/check-in` - Employee check-in
- `POST /api/attendance/check-out` - Employee check-out

### Organization
- `GET /api/organization/departments` - List departments
- `POST /api/organization/departments` - Create department
- `PATCH /api/organization/departments/:id` - Update department
- `DELETE /api/organization/departments/:id` - Delete department
- `GET /api/organization/settings` - Get company settings
- `PUT /api/organization/settings` - Update company settings

All routes except `/api/auth/login` and `/api/auth/register` require authentication (Bearer token).

## 🔐 Authentication

The API uses JWT (JSON Web Tokens) for authentication.

1. User logs in via `POST /api/auth/login`
2. Server returns a JWT token
3. Client includes token in requests: `Authorization: Bearer <token>`
4. Server validates token on protected routes

Token expires after 7 days.

## 🛠️ Development Commands

```bash
# Run development server with hot reload
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Database commands
npm run db:migrate      # Run migrations
npm run db:generate     # Generate Prisma Client
npm run db:studio       # Open Prisma Studio (GUI)
npm run db:seed         # Seed database (if seed script exists)
```

## 🔧 Prisma Commands

```bash
# Create a new migration
npx prisma migrate dev --name migration_name

# Reset database (⚠️ deletes all data)
npx prisma migrate reset

# View database in Prisma Studio
npx prisma studio

# Generate Prisma Client after schema changes
npx prisma generate
```

## 🌐 Connecting Frontend

Update your frontend `.env` file:

```env
VITE_API_BASE_URL=http://localhost:3000/api
```

## 📝 Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@localhost:5432/hrim_db` |
| `JWT_SECRET` | Secret key for JWT signing | Random string (32+ chars) |
| `PORT` | Server port | `3000` |
| `NODE_ENV` | Environment | `development` or `production` |
| `FRONTEND_URL` | Frontend URL for CORS | `http://localhost:8000` |

## 🚨 Production Checklist

- [ ] Change `JWT_SECRET` to a strong random string
- [ ] Use environment-specific database URLs
- [ ] Enable HTTPS
- [ ] Set up proper CORS origins
- [ ] Add rate limiting
- [ ] Set up logging
- [ ] Configure error monitoring
- [ ] Set up database backups
- [ ] Use connection pooling
- [ ] Add input validation/sanitization
- [ ] Set up CI/CD pipeline

## 📚 Resources

- [Prisma Documentation](https://www.prisma.io/docs)
- [Express.js Documentation](https://expressjs.com/)
- [PostgreSQL Documentation](https://www.postgresql.org/docs/)

## 🐛 Troubleshooting

### Database Connection Issues
- Verify PostgreSQL is running: `pg_isready`
- Check DATABASE_URL in `.env` file
- Ensure database exists: `psql -l`

### Port Already in Use
- Change PORT in `.env` file
- Or kill process using port 3000

### Prisma Client Not Generated
- Run `npm run db:generate` after schema changes
- Ensure `node_modules/.prisma/client` exists

## 📄 License

This project is private and proprietary.

