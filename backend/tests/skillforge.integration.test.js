const { describe, it, before, after, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");

// Set minimal required env vars before importing app/config modules
process.env.DATABASE_URL = process.env.DATABASE_URL || "mysql://root:root@127.0.0.1:3306/academy_lms";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test_jwt_secret";

const app = require("../dist/src/app").default;
const prisma = require("../dist/src/config/prisma").default;
const courseService = require("../dist/src/modules/course/course.service").default;
const notificationService = require("../dist/src/modules/notification/notification.service").default;

let server;
let baseUrl;

const originalFns = {};

function stubMethod(target, key, impl) {
  if (!originalFns[key]) {
    originalFns[key] = { target, key, orig: target[key] };
  }
  target[key] = impl;
}

function restoreAllStubs() {
  for (const entry of Object.values(originalFns)) {
    entry.target[entry.key] = entry.orig;
  }
  for (const k of Object.keys(originalFns)) {
    delete originalFns[k];
  }
}

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  restoreAllStubs();
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  process.env.SKILLFORGE_API_TOKEN = "sf-test-secret-token";
  process.env.FRONTEND_URL = "https://saksham.example.com/";
});

afterEach(() => {
  restoreAllStubs();
  delete process.env.SKILLFORGE_API_TOKEN;
  delete process.env.FRONTEND_URL;
});

describe("SkillForge Integration Auth Middleware", () => {
  it("returns 503 when SKILLFORGE_API_TOKEN is not configured", async () => {
    delete process.env.SKILLFORGE_API_TOKEN;
    const res = await fetch(`${baseUrl}/api/integrations/skillforge/courses`, {
      headers: { "x-api-key": "anything" },
    });
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.errorCode, "INTEGRATION_NOT_CONFIGURED");
  });

  it("returns 401 when token header is missing", async () => {
    const res = await fetch(`${baseUrl}/api/integrations/skillforge/courses`);
    assert.equal(res.status, 401);
    const body = await res.json();
    assert.equal(body.success, false);
  });

  it("returns 401 when token is only passed in query string", async () => {
    const res = await fetch(
      `${baseUrl}/api/integrations/skillforge/courses?token=sf-test-secret-token`
    );
    assert.equal(res.status, 401);
  });

  it("returns 401 when token header is invalid", async () => {
    const res = await fetch(`${baseUrl}/api/integrations/skillforge/courses`, {
      headers: { Authorization: "Bearer wrong-token" },
    });
    assert.equal(res.status, 401);
  });

  it("accepts Authorization: Bearer token and x-api-key header", async () => {
    stubMethod(prisma.course, "findMany", async () => []);

    const bearerRes = await fetch(`${baseUrl}/api/integrations/skillforge/courses`, {
      headers: { Authorization: "Bearer sf-test-secret-token" },
    });
    assert.equal(bearerRes.status, 200);

    const apiKeyRes = await fetch(`${baseUrl}/api/integrations/skillforge/courses`, {
      headers: { "x-api-key": "sf-test-secret-token" },
    });
    assert.equal(apiKeyRes.status, 200);
  });
});

describe("GET /api/integrations/skillforge/courses", () => {
  it("queries strictly PUBLISHED & active courses, preserves clean titles, and formats response", async () => {
    let capturedWhere = null;
    stubMethod(prisma.course, "findMany", async (args) => {
      capturedWhere = args.where;
      return [
        {
          id: 9n,
          courseCode: "AI-101",
          shortName: null,
          title: "Agentic AI",
          shortDescription: "Intro to agents",
          description: "Full description",
          duration: 60,
          targetDurationMinutes: null,
          exactDurationSeconds: 5400, // 90 min -> 1.5h
          createdAt: new Date("2026-08-01T10:00:00.000Z"),
          updatedAt: new Date("2026-08-05T12:30:00.000Z"),
        },
      ];
    });

    const res = await fetch(
      `${baseUrl}/api/integrations/skillforge/courses?search=Agentic&updatedSince=2026-08-01T00:00:00.000Z`,
      { headers: { "x-api-key": "sf-test-secret-token" } }
    );
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(capturedWhere.status, "PUBLISHED");
    assert.equal(capturedWhere.isActive, true);
    assert.ok(capturedWhere.updatedAt.gte instanceof Date);
    assert.ok(Array.isArray(capturedWhere.AND));

    assert.deepEqual(body, {
      success: true,
      source: "SAKSHAM",
      total: 1,
      courses: [
        {
          id: 9,
          source: "SAKSHAM",
          courseCode: "AI-101",
          shortName: "Agentic AI",
          title: "Agentic AI",
          shortDescription: "Intro to agents",
          description: "Full description",
          durationMinutes: 90,
          durationHours: 1.5,
          status: "PUBLISHED",
          isActive: true,
          visible: true,
          courseUrl: "https://saksham.example.com/courses/9/preview",
          createdAt: "2026-08-01T10:00:00.000Z",
          updatedAt: "2026-08-05T12:30:00.000Z",
        },
      ],
    });
  });

  it("returns 400 on invalid updatedSince query parameter", async () => {
    const res = await fetch(
      `${baseUrl}/api/integrations/skillforge/courses?updatedSince=not-a-date`,
      { headers: { Authorization: "Bearer sf-test-secret-token" } }
    );
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.errorCode, "VALIDATION_ERROR");
  });
});

describe("POST /api/integrations/skillforge/enroll", () => {
  it("returns 400 when courseId or employee identifier is missing", async () => {
    const res1 = await fetch(`${baseUrl}/api/integrations/skillforge/enroll`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": "sf-test-secret-token",
      },
      body: JSON.stringify({ employeeEmail: "a@company.com" }),
    });
    assert.equal(res1.status, 400);

    const res2 = await fetch(`${baseUrl}/api/integrations/skillforge/enroll`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": "sf-test-secret-token",
      },
      body: JSON.stringify({ courseId: 9 }),
    });
    assert.equal(res2.status, 400);
  });

  it("returns 404 when course does not exist or is inactive", async () => {
    stubMethod(prisma.course, "findUnique", async () => null);

    const res = await fetch(`${baseUrl}/api/integrations/skillforge/enroll`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": "sf-test-secret-token",
      },
      body: JSON.stringify({ courseId: 999, employeeEmail: "priyanka.davhare@company.com" }),
    });
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.errorCode, "COURSE_NOT_FOUND");
  });

  it("returns 400 when course is DRAFT or ARCHIVED", async () => {
    stubMethod(prisma.course, "findUnique", async () => ({
      id: 9n,
      title: "Draft Course",
      status: "DRAFT",
      isActive: true,
    }));

    const res = await fetch(`${baseUrl}/api/integrations/skillforge/enroll`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": "sf-test-secret-token",
      },
      body: JSON.stringify({ courseId: 9, employeeEmail: "priyanka.davhare@company.com" }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.errorCode, "COURSE_NOT_PUBLISHED");
  });

  it("returns 404 when employee is not found by email or employeeCode", async () => {
    stubMethod(prisma.course, "findUnique", async () => ({
      id: 9n,
      title: "Agentic AI",
      status: "PUBLISHED",
      isActive: true,
    }));
    stubMethod(prisma.userAccount, "findFirst", async () => null);
    stubMethod(prisma.employee, "findFirst", async () => null);

    const res = await fetch(`${baseUrl}/api/integrations/skillforge/enroll`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": "sf-test-secret-token",
      },
      body: JSON.stringify({
        courseId: 9,
        employeeEmail: "missing@company.com",
        employeeCode: "EMP999",
      }),
    });
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.errorCode, "EMPLOYEE_NOT_FOUND");
  });

  it("enrolls learner via fallback employeeCode and triggers notification + audit log", async () => {
    stubMethod(prisma.course, "findUnique", async () => ({
      id: 9n,
      title: "Agentic AI",
      status: "PUBLISHED",
      isActive: true,
    }));

    let userAccountCalls = 0;
    stubMethod(prisma.userAccount, "findFirst", async () => {
      userAccountCalls++;
      if (userAccountCalls === 1) return null; // email miss
      return {
        id: 6n,
        employeeId: 6n,
        username: "siddharth",
        isActive: true,
        employee: {
          id: 6n,
          employeeCode: "EMP006",
          firstName: "Siddharth",
          lastName: "Savant",
          officialEmail: "siddharth.savant@company.com",
          employmentStatus: "ACTIVE",
        },
      };
    });

    stubMethod(courseService, "adminEnrollUser", async (courseId, identifier) => {
      assert.equal(courseId, 9n);
      assert.equal(identifier, "EMP006");
      return {
        alreadyEnrolled: false,
        enrollment: {
          id: 101n,
          userId: 6n,
          courseId: 9n,
          status: "IN_PROGRESS",
          progress: 0,
          enrolledAt: new Date("2026-12-03T10:00:00.000Z"),
          dueDate: null,
        },
        message: "Enrolled",
      };
    });

    stubMethod(prisma.enrollment, "update", async ({ data }) => ({
      id: 101n,
      userId: 6n,
      courseId: 9n,
      status: "IN_PROGRESS",
      progress: 0,
      enrolledAt: new Date("2026-12-03T10:00:00.000Z"),
      dueDate: data.dueDate,
    }));

    let notified = false;
    stubMethod(notificationService, "notifyEnrollment", async () => {
      notified = true;
    });
    stubMethod(prisma.auditLog, "create", async () => ({}));

    const res = await fetch(`${baseUrl}/api/integrations/skillforge/enroll`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer sf-test-secret-token",
      },
      body: JSON.stringify({
        courseId: "9",
        employeeEmail: "old.alias@company.com",
        employeeCode: "EMP006",
        assignedBy: "Satyabaji Sahu",
        dueDate: "2026-12-31T00:00:00.000Z",
      }),
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.alreadyEnrolled, false);
    assert.equal(body.enrollment.courseId, 9);
    assert.equal(body.enrollment.employeeEmail, "siddharth.savant@company.com");
    assert.equal(body.enrollment.dueDate, "2026-12-31T00:00:00.000Z");
    assert.equal(notified, true);
  });

  it("is idempotent: returns 200 OK with alreadyEnrolled=true when already enrolled", async () => {
    stubMethod(prisma.course, "findUnique", async () => ({
      id: 9n,
      title: "Agentic AI",
      status: "PUBLISHED",
      isActive: true,
    }));
    stubMethod(prisma.userAccount, "findFirst", async () => ({
      id: 6n,
      employeeId: 6n,
      username: "siddharth",
      isActive: true,
      employee: {
        id: 6n,
        employeeCode: "EMP006",
        firstName: "Siddharth",
        lastName: "Savant",
        officialEmail: "siddharth.savant@company.com",
        employmentStatus: "ACTIVE",
      },
    }));
    stubMethod(courseService, "adminEnrollUser", async () => ({
      alreadyEnrolled: true,
      message: "User is already enrolled.",
    }));
    stubMethod(prisma.enrollment, "findUnique", async () => ({
      id: 101n,
      userId: 6n,
      courseId: 9n,
      status: "IN_PROGRESS",
      progress: 45,
      enrolledAt: new Date("2026-12-01T08:00:00.000Z"),
      dueDate: null,
    }));

    const res = await fetch(`${baseUrl}/api/integrations/skillforge/enroll`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": "sf-test-secret-token",
      },
      body: JSON.stringify({
        courseId: 9,
        employeeEmail: "siddharth.savant@company.com",
      }),
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.alreadyEnrolled, true);
    assert.equal(body.enrollment.progress, 45);
  });
});

describe("GET /api/integrations/skillforge/progress", () => {
  it("returns formatted progress records and passes filters cleanly", async () => {
    let capturedWhere = null;
    stubMethod(prisma.enrollment, "findMany", async (args) => {
      capturedWhere = args.where;
      return [
        {
          courseId: 9n,
          progress: 100,
          status: "COMPLETED",
          completedAt: new Date("2026-12-02T15:00:00.000Z"),
          timeSpentSeconds: 3200,
          user: { officialEmail: "siddharth.savant@company.com" },
        },
      ];
    });

    const res = await fetch(
      `${baseUrl}/api/integrations/skillforge/progress?courseId=9&email=siddharth.savant@company.com&updatedSince=2026-12-01T00:00:00.000Z`,
      { headers: { Authorization: "Bearer sf-test-secret-token" } }
    );

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(capturedWhere.courseId, 9n);
    assert.equal(capturedWhere.user.officialEmail.equals, "siddharth.savant@company.com");
    assert.ok(Array.isArray(capturedWhere.OR));

    assert.deepEqual(body, {
      success: true,
      source: "SAKSHAM",
      total: 1,
      records: [
        {
          email: "siddharth.savant@company.com",
          courseId: 9,
          progress: 100,
          status: "COMPLETED",
          completedAt: "2026-12-02T15:00:00.000Z",
          timeSpentSeconds: 3200,
        },
      ],
    });
  });

  it("returns 400 for invalid courseId or updatedSince", async () => {
    const res = await fetch(
      `${baseUrl}/api/integrations/skillforge/progress?courseId=abc`,
      { headers: { "x-api-key": "sf-test-secret-token" } }
    );
    assert.equal(res.status, 400);
  });
});
