"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
function findFiles(dir, pattern) {
    const results = [];
    if (!fs_1.default.existsSync(dir))
        return results;
    try {
        const list = fs_1.default.readdirSync(dir, { withFileTypes: true });
        for (const item of list) {
            const fullPath = path_1.default.join(dir, item.name);
            if (item.isDirectory()) {
                results.push(...findFiles(fullPath, pattern));
            }
            else if (item.name.toLowerCase().includes(pattern.toLowerCase())) {
                results.push(fullPath);
            }
        }
    }
    catch { }
    return results;
}
console.log("=== SEARCHING DISK FOR TALENTSENSE FILES ===");
const matches = findFiles("d:\\Harbinger Training\\LMS\\LMS\\Academy", "TalentSense");
console.log("Found matches:", matches);
