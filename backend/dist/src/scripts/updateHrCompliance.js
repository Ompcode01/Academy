"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
async function main() {
    const hrCourse = await prisma.course.findFirst({
        where: {
            title: { contains: "HR Compliance" },
        },
    });
    if (hrCourse) {
        console.log(`Updating Course ID ${hrCourse.id} "${hrCourse.title}" updatedAt to NOW...`);
        await prisma.course.update({
            where: { id: hrCourse.id },
            data: {
                updatedAt: new Date(),
            },
        });
        console.log("✓ Updated HR Compliance Basics timestamp to current time.");
    }
    else {
        console.log("HR Compliance course not found.");
    }
}
main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
