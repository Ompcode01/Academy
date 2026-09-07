"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  CheckCircle2,
  XCircle,
  UserCheck,
  Search,
  Upload,
  FileSpreadsheet,
  Award,
  Sparkles,
  ShieldCheck,
  Palmtree,
  ShieldAlert,
  UserX,
  UserMinus
} from "lucide-react";
import { SessionItem, saveSessionAttendance } from "@/services/api/session.service";
import toast from "react-hot-toast";
import { getEmployees } from "@/services/api/org.service";
import { getCourseLearnersProgress } from "@/services/api/course.service";

export type AttendanceStatus = "PRESENT" | "ABSENT" | "LEAVE" | "EXCUSED";

export interface StudentRecord {
  userId: number | string;
  name: string;
  code: string;
  email: string;
  status: AttendanceStatus;
  isEnrolled?: boolean;
}

const DEFAULT_EMPLOYEES: StudentRecord[] = [
  { userId: 1, name: "Priyanka Davhare", code: "EMP001", email: "priyanka.davhare@company.com", status: "ABSENT" },
  { userId: 2, name: "Omprakash Pandey", code: "EMP002", email: "omprakash.pandey@company.com", status: "ABSENT" },
  { userId: 3, name: "Rahul Sharma", code: "EMP003", email: "rahul.sharma@company.com", status: "ABSENT" },
  { userId: 4, name: "Sneha Patil", code: "EMP004", email: "sneha.patil@company.com", status: "ABSENT" },
  { userId: 5, name: "Guest Visitor", code: "EMP005", email: "guest.visitor@company.com", status: "ABSENT" },
  { userId: 6, name: "Siddharth Savant", code: "EMP006", email: "siddharth.savant@company.com", status: "ABSENT" },
  { userId: 7, name: "Parth Honkalse", code: "EMP007", email: "parth.honkalse@company.com", status: "ABSENT" },
  { userId: 8, name: "Anuja Thorat", code: "EMP008", email: "anuja.thorat@company.com", status: "ABSENT" },
  { userId: 9, name: "Diya Yadav", code: "EMP009", email: "diya.yadav@company.com", status: "ABSENT" },
  { userId: 10, name: "Tushar Dayma", code: "EMP010", email: "tushar.dayma@company.com", status: "ABSENT" },
  { userId: 11, name: "Mohit Gahlot", code: "EMP011", email: "mohit.gahlot@company.com", status: "ABSENT" },
  { userId: 12, name: "Neelkanth Aher", code: "EMP012", email: "neelkanth.aher@company.com", status: "ABSENT" },
  { userId: 13, name: "Siddharth Kshirsagar", code: "EMP013", email: "siddharth.kshirsagar@company.com", status: "ABSENT" },
  { userId: 14, name: "Karan Krishna", code: "EMP014", email: "karan.krishna@company.com", status: "ABSENT" },
  { userId: 15, name: "Deepali Deshmukh", code: "EMP015", email: "deepali.deshmukh@company.com", status: "ABSENT" },
  { userId: 16, name: "Rohan Joshi", code: "EMP016", email: "rohan.joshi@company.com", status: "ABSENT" },
  { userId: 17, name: "Pooja Sharma", code: "EMP017", email: "pooja.sharma@company.com", status: "ABSENT" },
  { userId: 18, name: "Aditya Shinde", code: "EMP018", email: "aditya.shinde@company.com", status: "ABSENT" },
  { userId: 19, name: "Neha Gupta", code: "EMP019", email: "neha.gupta@company.com", status: "ABSENT" },
  { userId: 20, name: "Amit Verma", code: "EMP020", email: "amit.verma@company.com", status: "ABSENT" },
  { userId: 21, name: "Aarav Verma", code: "EMP021", email: "aarav.verma@company.com", status: "ABSENT" },
  { userId: 22, name: "Diya Kulkarni", code: "EMP022", email: "diya.kulkarni@company.com", status: "ABSENT" },
  { userId: 23, name: "Rohan Mehta", code: "EMP023", email: "rohan.mehta@company.com", status: "ABSENT" },
  { userId: 24, name: "Ananya Singh", code: "EMP024", email: "ananya.singh@company.com", status: "ABSENT" },
  { userId: 25, name: "Vikram Nair", code: "EMP025", email: "vikram.nair@company.com", status: "ABSENT" },
];

interface TakeAttendanceModalProps {
  session: SessionItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function TakeAttendanceModal({ session, isOpen, onClose, onSuccess }: TakeAttendanceModalProps) {
  const [students, setStudents] = useState<StudentRecord[]>(DEFAULT_EMPLOYEES);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusTab, setStatusTab] = useState<"ALL" | "PRESENT" | "ABSENT" | "LEAVE" | "EXCUSED">("ALL");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    async function loadSessionAttendance() {
      if (!session) return;
      setLoading(true);

      try {
        // 1. Fetch all active organization employees
        const res = await getEmployees();
        const rawEmps = Array.isArray(res) ? res : res?.data || [];
        let baseList: StudentRecord[] = (rawEmps.length > 0 ? rawEmps : DEFAULT_EMPLOYEES).map(
          (emp: any, idx: number) => ({
            userId: emp.id || idx + 1,
            name: `${emp.firstName || ""} ${emp.lastName || ""}`.trim() || `User #${emp.id}`,
            code: emp.employeeCode || `EMP${String(idx + 1).padStart(3, "0")}`,
            email: emp.officialEmail || `user${emp.id}@company.com`,
            status: "ABSENT",
          })
        );

        // 2. Fetch course-enrolled learners IDs if available
        let enrolledUserIdsSet = new Set<string>();
        if (session.courseId) {
          try {
            const courseLearnersRes = await getCourseLearnersProgress(Number(session.courseId));
            const rawLearners = courseLearnersRes?.data || (Array.isArray(courseLearnersRes) ? courseLearnersRes : []);
            if (Array.isArray(rawLearners)) {
              rawLearners.forEach((item: any) => {
                const uId = item.user?.id || item.userId || item.id;
                if (uId) enrolledUserIdsSet.add(String(uId));
              });
            }
          } catch (err) {
            console.warn("Could not load course learners set:", err);
          }
        }

        // 3. Overlay previously saved attendance status (PRESENT, ABSENT, LEAVE, EXCUSED)
        let savedMap: Record<string, AttendanceStatus> = {};
        if (session.attendanceData) {
          try {
            const parsed = JSON.parse(session.attendanceData);
            if (Array.isArray(parsed)) {
              parsed.forEach((item: any) => {
                if (item.userId && item.status) {
                  savedMap[String(item.userId)] = item.status as AttendanceStatus;
                }
              });
            }
          } catch (e) {
            console.error("Failed to parse attendance data:", e);
          }
        }

        // 4. Combine into complete attendance roster
        const finalRoster = baseList.map((student) => {
          const sId = String(student.userId);
          const status = savedMap[sId] || student.status || "ABSENT";
          const isEnrolled = enrolledUserIdsSet.size === 0 || enrolledUserIdsSet.has(sId);
          return {
            ...student,
            status,
            isEnrolled,
          };
        });

        setStudents(finalRoster);
      } catch (err) {
        console.error("Failed to load session attendance roster:", err);
        setStudents(DEFAULT_EMPLOYEES);
      } finally {
        setLoading(false);
      }
    }

    loadSessionAttendance();
  }, [session]);

  const setStudentStatus = (userId: number | string, newStatus: AttendanceStatus) => {
    setStudents((prev) =>
      prev.map((s) => (s.userId === userId ? { ...s, status: newStatus } : s))
    );
  };

  const markAll = (status: AttendanceStatus) => {
    setStudents((prev) => prev.map((s) => ({ ...s, status })));
  };

  // CSV Attendance Report Upload Handler
  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) return;

      const lowerText = text.toLowerCase();
      let matchedCount = 0;

      setStudents((prev) =>
        prev.map((student) => {
          const studentEmail = (student.email || "").toLowerCase();
          const studentName = student.name.toLowerCase();
          const firstName = studentName.split(" ")[0];
          const studentCode = (student.code || "").toLowerCase();

          let isPresent = false;
          if (studentEmail && lowerText.includes(studentEmail)) {
            isPresent = true;
          } else if (studentCode && lowerText.includes(studentCode)) {
            isPresent = true;
          } else if (studentName && lowerText.includes(studentName)) {
            isPresent = true;
          } else if (firstName && firstName.length > 2 && lowerText.includes(firstName)) {
            isPresent = true;
          }

          if (isPresent) {
            matchedCount++;
            return { ...student, status: "PRESENT" };
          }
          // Non-matching students retain their existing status (ABSENT, LEAVE, or EXCUSED)
          return student;
        })
      );

      toast.success(`CSV Processed! ${matchedCount} employee(s) matched & marked PRESENT. You can manually assign On Leave or Excused for remaining employees.`);
      if (fileInputRef.current) fileInputRef.current.value = "";
    };

    reader.readAsText(file);
  };

  const handleSave = async () => {
    if (!session) return;
    setLoading(true);
    try {
      await saveSessionAttendance(session.id, students);
      toast.success(`Attendance saved! Eligible learners (Present & Excused) can download certificates.`);
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Failed to save attendance:", err);
      toast.error(err?.response?.data?.message || "Failed to save attendance");
    } finally {
      setLoading(false);
    }
  };

  if (!session) return null;

  // Filter by Search & Status Tab
  const filtered = students.filter((s) => {
    // Status Tab Filter
    if (statusTab !== "ALL" && s.status !== statusTab) return false;

    // Text Search Filter
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        (s.email && s.email.toLowerCase().includes(q)) ||
        (s.code && s.code.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const presentCount = students.filter((s) => s.status === "PRESENT").length;
  const absentCount = students.filter((s) => s.status === "ABSENT").length;
  const leaveCount = students.filter((s) => s.status === "LEAVE").length;
  const excusedCount = students.filter((s) => s.status === "EXCUSED").length;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-6xl w-full max-w-[96vw] h-[92vh] max-h-[92vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-0 flex flex-col overflow-hidden">
        {/* Header */}
        <DialogHeader className="p-6 bg-slate-900 text-white flex flex-row items-center justify-between border-b border-slate-800 shrink-0">
          <div>
            <DialogTitle className="text-xl font-bold flex items-center gap-2 text-white">
              <UserCheck className="h-6 w-6 text-red-500" />
              <span>Session Attendance &amp; Certificate Eligibility Roster</span>
            </DialogTitle>
            <p className="text-xs text-slate-400 mt-1">
              Session: <strong className="text-white">{session.title}</strong> ({session.eventTime || "Scheduled"}) &bull; Total Eligible Employees: <strong className="text-emerald-400">{students.length}</strong>
            </p>
          </div>
        </DialogHeader>

        {/* Scrollable Content Body */}
        <div className="p-6 space-y-5 flex-1 overflow-y-auto">
          {/* CSV File Upload Banner */}
          <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-extrabold text-red-900 dark:text-red-300">
                <FileSpreadsheet className="h-4 w-4 text-red-600" />
                <span>Upload MS Teams / Zoom CSV Attendance Report</span>
              </div>
              <p className="text-[11px] text-red-700 dark:text-red-400">
                Upload participant CSV report. Matching attendees will be automatically marked <strong>PRESENT</strong>. You can manually adjust remaining employees as <strong>ON LEAVE</strong> or <strong>EXCUSED</strong>.
              </p>
            </div>

            <div className="shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={handleCsvUpload}
                className="hidden"
                id="csvAttendanceInput"
              />
              <Button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-xs gap-2 h-9 px-4 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload CSV Attendance
              </Button>
            </div>
          </div>

          {/* Quick Stat Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-3 rounded-xl flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block">Present</span>
                <span className="text-xl font-extrabold text-emerald-900 dark:text-emerald-200">{presentCount}</span>
              </div>
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            </div>

            <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 p-3 rounded-xl flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-red-700 dark:text-red-400 block">Absent</span>
                <span className="text-xl font-extrabold text-red-900 dark:text-red-200">{absentCount}</span>
              </div>
              <XCircle className="h-5 w-5 text-red-600" />
            </div>

            <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 p-3 rounded-xl flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400 block">On Leave</span>
                <span className="text-xl font-extrabold text-blue-900 dark:text-blue-200">{leaveCount}</span>
              </div>
              <Palmtree className="h-5 w-5 text-blue-600" />
            </div>

            <div className="bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900 p-3 rounded-xl flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-400 block">Excused</span>
                <span className="text-xl font-extrabold text-purple-900 dark:text-purple-200">{excusedCount}</span>
              </div>
              <ShieldCheck className="h-5 w-5 text-purple-600" />
            </div>
          </div>

          {/* 4 Status Category Tabs & Search Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
            {/* 4 Separate Category Tabs */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setStatusTab("ALL")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  statusTab === "ALL"
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                All Learners ({students.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusTab("PRESENT")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                  statusTab === "PRESENT"
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-950/50"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Present ({presentCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusTab("ABSENT")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                  statusTab === "ABSENT"
                    ? "bg-red-600 text-white shadow-sm"
                    : "text-red-700 hover:bg-red-100 dark:hover:bg-red-950/50"
                }`}
              >
                <XCircle className="h-3.5 w-3.5" /> Absent ({absentCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusTab("LEAVE")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                  statusTab === "LEAVE"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-blue-700 hover:bg-blue-100 dark:hover:bg-blue-950/50"
                }`}
              >
                <Palmtree className="h-3.5 w-3.5" /> On Leave ({leaveCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusTab("EXCUSED")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                  statusTab === "EXCUSED"
                    ? "bg-purple-600 text-white shadow-sm"
                    : "text-purple-700 hover:bg-purple-100 dark:hover:bg-purple-950/50"
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" /> Excused ({excusedCount})
              </button>
            </div>

            {/* Batch Actions */}
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => markAll("PRESENT")}
                className="text-[11px] h-7 text-emerald-700 dark:text-emerald-300 font-bold border-emerald-300 hover:bg-emerald-50 cursor-pointer"
              >
                Mark All Present
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => markAll("ABSENT")}
                className="text-[11px] h-7 text-red-700 dark:text-red-300 font-bold border-red-300 hover:bg-red-50 cursor-pointer"
              >
                Mark All Absent
              </Button>
            </div>
          </div>

          {/* Search Input */}
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search learner name, email ID, or employee code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium"
            />
          </div>

          {/* Roster Table */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden min-h-[300px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 uppercase font-bold text-[10px] sticky top-0 z-10">
                <tr>
                  <th className="p-3">Employee Name / Code</th>
                  <th className="p-3">Email Address</th>
                  <th className="p-3 text-center">Set Attendance Status</th>
                  <th className="p-3 text-center">Current Status</th>
                  <th className="p-3 text-center">Certificate Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400">
                      No learners match the selected category ({statusTab}) or search criteria.
                    </td>
                  </tr>
                ) : (
                  filtered.map((s) => (
                    <tr key={s.userId} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                      {/* Name & Code */}
                      <td className="p-3 font-semibold text-slate-900 dark:text-white">
                        <div className="flex items-center gap-2">
                          <div className="h-8 w-8 rounded-full bg-red-600/10 text-red-600 flex items-center justify-center font-bold text-xs uppercase shrink-0">
                            {s.name.charAt(0)}
                          </div>
                          <div>
                            <div className="font-bold">{s.name}</div>
                            <div className="text-[10px] text-muted-foreground font-mono">{s.code}</div>
                          </div>
                        </div>
                      </td>

                      {/* Email */}
                      <td className="p-3 text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                        {s.email}
                      </td>

                      {/* Status Action Selector: 4 Buttons */}
                      <td className="p-3 text-center">
                        <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                          <button
                            type="button"
                            onClick={() => setStudentStatus(s.userId, "PRESENT")}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                              s.status === "PRESENT"
                                ? "bg-emerald-600 text-white shadow-xs"
                                : "text-slate-600 hover:text-emerald-700"
                            }`}
                            title="Mark Present"
                          >
                            ✓ Present
                          </button>
                          <button
                            type="button"
                            onClick={() => setStudentStatus(s.userId, "ABSENT")}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                              s.status === "ABSENT"
                                ? "bg-red-600 text-white shadow-xs"
                                : "text-slate-600 hover:text-red-700"
                            }`}
                            title="Mark Absent"
                          >
                            ✕ Absent
                          </button>
                          <button
                            type="button"
                            onClick={() => setStudentStatus(s.userId, "LEAVE")}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                              s.status === "LEAVE"
                                ? "bg-blue-600 text-white shadow-xs"
                                : "text-slate-600 hover:text-blue-700"
                            }`}
                            title="Mark On Leave"
                          >
                            🌴 Leave
                          </button>
                          <button
                            type="button"
                            onClick={() => setStudentStatus(s.userId, "EXCUSED")}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                              s.status === "EXCUSED"
                                ? "bg-purple-600 text-white shadow-xs"
                                : "text-slate-600 hover:text-purple-700"
                            }`}
                            title="Mark Excused"
                          >
                            🛡️ Excused
                          </button>
                        </div>
                      </td>

                      {/* Current Status Badge */}
                      <td className="p-3 text-center">
                        {s.status === "PRESENT" && (
                          <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold text-[10px]">
                            <CheckCircle2 className="h-3 w-3 mr-1" /> Present
                          </Badge>
                        )}
                        {s.status === "ABSENT" && (
                          <Badge className="bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 font-bold text-[10px]">
                            <XCircle className="h-3 w-3 mr-1" /> Absent
                          </Badge>
                        )}
                        {s.status === "LEAVE" && (
                          <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 font-bold text-[10px]">
                            <Palmtree className="h-3 w-3 mr-1" /> On Leave
                          </Badge>
                        )}
                        {s.status === "EXCUSED" && (
                          <Badge className="bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 font-bold text-[10px]">
                            <ShieldCheck className="h-3 w-3 mr-1" /> Excused
                          </Badge>
                        )}
                      </td>

                      {/* Certificate Status */}
                      <td className="p-3 text-center">
                        {s.status === "PRESENT" || s.status === "EXCUSED" ? (
                          <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-300 font-bold text-[10px]">
                            <Award className="h-3 w-3 mr-1 text-amber-500" /> Certificate Unlocked
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-slate-400 border-slate-300 text-[10px] font-semibold">
                            Locked ({s.status === "LEAVE" ? "On Leave" : "Absent"})
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Certificate Download Rule Banner */}
          <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-600 shrink-0" />
            <span>
              <strong>Certificate Policy:</strong> Marking an employee as <strong className="text-emerald-700 dark:text-emerald-300">PRESENT</strong> or <strong className="text-purple-700 dark:text-purple-300">EXCUSED</strong> grants certificate download eligibility. Employees on <strong className="text-blue-700 dark:text-blue-300">LEAVE</strong> or <strong className="text-red-700 dark:text-red-300">ABSENT</strong> remain locked until updated by Admin/Teacher.
            </span>
          </div>

          {/* Footer Actions */}
          <div className="flex justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 shrink-0">
            <Button type="button" variant="outline" onClick={onClose} className="rounded-xl font-semibold">
              Cancel
            </Button>
            <Button
              type="button"
              disabled={loading}
              onClick={handleSave}
              className="bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl shadow-md px-6 cursor-pointer"
            >
              {loading ? "Saving..." : "Save & Declare Certificate Eligibility"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
