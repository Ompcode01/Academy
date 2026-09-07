"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  UserCheck,
  Video,
  Calendar as CalendarIcon,
  Clock,
  Search,
  ExternalLink,
  Users,
  CheckCircle2,
  AlertCircle,
  GraduationCap,
  Filter,
  RefreshCw
} from "lucide-react";
import { useAuthStore } from "@/store/auth.store";
import { ROLES } from "@/lib/rbac";
import RoleGate from "@/components/auth/RoleGate";
import { getSessions, SessionItem } from "@/services/api/session.service";
import { getCourses, Course } from "@/services/api/course.service";
import TakeAttendanceModal from "@/components/sessions/TakeAttendanceModal";
import toast from "react-hot-toast";

function formatDateDisplay(dateStr: string): string {
  if (!dateStr) return "N/A";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];
  return `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

export default function AttendancePage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [coursesMap, setCoursesMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterTab, setFilterTab] = useState<"ALL" | "UPCOMING" | "PAST">("ALL");
  const [attendanceSession, setAttendanceSession] = useState<SessionItem | null>(null);

  const loadAttendanceData = useCallback(async () => {
    setLoading(true);
    try {
      const [sessionsRes, coursesRes] = await Promise.all([
        getSessions(),
        getCourses({ limit: 200 }),
      ]);

      const sessionList = sessionsRes || [];
      setSessions(sessionList);

      const cMap: Record<string, string> = {};
      const courseList: Course[] = coursesRes?.data?.courses || coursesRes?.courses || [];
      courseList.forEach((c) => {
        cMap[String(c.id)] = c.title;
      });
      setCoursesMap(cMap);
    } catch (err) {
      console.error("Failed to load attendance page sessions:", err);
      toast.error("Failed to load sessions for attendance tracking");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAttendanceData();
  }, [loadAttendanceData]);

  // Filter sessions
  const now = new Date();
  const filteredSessions = sessions.filter((s) => {
    const sDate = new Date(s.eventDate);
    if (filterTab === "UPCOMING" && sDate < now) return false;
    if (filterTab === "PAST" && sDate >= now) return false;

    if (search.trim()) {
      const q = search.toLowerCase();
      const courseName = (s.courseId ? coursesMap[String(s.courseId)] : "") || "";
      const matchTitle = s.title.toLowerCase().includes(q);
      const matchDesc = (s.description || "").toLowerCase().includes(q);
      const matchCourse = courseName.toLowerCase().includes(q);
      return matchTitle || matchDesc || matchCourse;
    }
    return true;
  });

  const getAttendanceSummary = (s: SessionItem) => {
    if (!s.attendanceData) return { text: "Pending", isMarked: false, count: 0 };
    try {
      const parsed = JSON.parse(s.attendanceData);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const presentCount = parsed.filter((p: any) => p.status === "PRESENT").length;
        return {
          text: `${presentCount}/${parsed.length} Present`,
          isMarked: true,
          count: presentCount,
          total: parsed.length,
        };
      }
    } catch (e) {}
    return { text: "Pending", isMarked: false, count: 0 };
  };

  return (
    <RoleGate allowed={["ADMIN", "SUPER_ADMIN", "TEACHER"]}>
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        {/* Top Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 bg-red-600 text-white rounded-xl shadow-md">
                <UserCheck className="h-6 w-6" />
              </span>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                Live Session Attendance Management
              </h1>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 pl-12">
              Track, view, and update attendance rosters for course live interactive sessions. Learners assigned to each course are automatically enrolled in the session roster.
            </p>
          </div>

          <Button
            onClick={loadAttendanceData}
            variant="outline"
            className="gap-2 rounded-xl border-slate-300 font-semibold shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>

        {/* Overview Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-4">
            <div className="p-3 bg-red-100 dark:bg-red-950 text-red-600 rounded-xl">
              <Video className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Total Live Sessions
              </p>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
                {sessions.length}
              </h3>
            </div>
          </Card>

          <Card className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-4">
            <div className="p-3 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 rounded-xl">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Attendance Recorded
              </p>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
                {sessions.filter((s) => s.attendanceData).length}
              </h3>
            </div>
          </Card>

          <Card className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-4">
            <div className="p-3 bg-amber-100 dark:bg-amber-950 text-amber-600 rounded-xl">
              <AlertCircle className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Pending Attendance
              </p>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
                {sessions.filter((s) => !s.attendanceData).length}
              </h3>
            </div>
          </Card>
        </div>

        {/* Filter Controls & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          {/* Tabs */}
          <div className="flex items-center gap-2">
            {(["ALL", "UPCOMING", "PAST"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilterTab(tab)}
                className={`px-4 py-2 text-xs font-bold rounded-xl transition-all ${
                  filterTab === tab
                    ? "bg-red-700 text-white shadow-md"
                    : "text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {tab === "ALL" ? "All Sessions" : tab === "UPCOMING" ? "Upcoming Sessions" : "Past Sessions"}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search session or course title..."
              className="pl-9 rounded-xl border-slate-300 text-xs"
            />
          </div>
        </div>

        {/* Sessions List */}
        {loading ? (
          <div className="text-center py-16 text-slate-400 font-medium">
            Loading session attendance rosters...
          </div>
        ) : filteredSessions.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 space-y-3">
            <UserCheck className="h-12 w-12 text-slate-400 mx-auto" />
            <h3 className="text-base font-bold text-slate-700 dark:text-slate-300">
              No sessions found
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Live sessions scheduled inside courses will automatically appear here for tracking attendance.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredSessions.map((session) => {
              const summary = getAttendanceSummary(session);
              const courseTitle = session.courseId ? coursesMap[String(session.courseId)] || `Course #${session.courseId}` : null;

              return (
                <div
                  key={session.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    {/* Header Badge */}
                    <div className="flex items-center justify-between gap-2">
                      <Badge className="bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 font-semibold">
                        Live Session
                      </Badge>
                      <Badge
                        className={
                          summary.isMarked
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                        }
                      >
                        {summary.isMarked ? `✓ ${summary.text}` : "Pending Attendance"}
                      </Badge>
                    </div>

                    {/* Title */}
                    <h3 className="font-bold text-slate-900 dark:text-white text-base leading-snug">
                      {session.title}
                    </h3>

                    {/* Course Association */}
                    {courseTitle && (
                      <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 font-medium">
                        <GraduationCap className="h-4 w-4 text-red-600 shrink-0" />
                        <span className="truncate">{courseTitle}</span>
                      </div>
                    )}

                    {session.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                        {session.description}
                      </p>
                    )}

                    {/* Schedule & Link */}
                    <div className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <CalendarIcon className="h-3.5 w-3.5 text-red-500" />
                        <span>{formatDateDisplay(session.eventDate)}</span>
                      </div>

                      {session.eventTime && (
                        <div className="flex items-center gap-2">
                          <Clock className="h-3.5 w-3.5 text-amber-500" />
                          <span>{session.eventTime}</span>
                        </div>
                      )}

                      {session.url && (
                        <div className="flex items-center gap-2">
                          <ExternalLink className="h-3.5 w-3.5 text-blue-500" />
                          <a
                            href={session.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:underline truncate max-w-xs font-mono text-[11px]"
                          >
                            Launch Meeting Link
                          </a>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 mt-4 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" /> Enrolled Learners
                    </span>

                    <Button
                      onClick={() => setAttendanceSession(session)}
                      className="bg-red-700 hover:bg-red-800 text-white rounded-xl text-xs gap-1.5 font-semibold shadow-sm"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      {summary.isMarked ? "View / Edit Attendance" : "Mark Attendance"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Attendance Modal */}
        {attendanceSession && (
          <TakeAttendanceModal
            session={attendanceSession}
            isOpen={!!attendanceSession}
            onClose={() => setAttendanceSession(null)}
            onSuccess={() => {
              setAttendanceSession(null);
              loadAttendanceData();
            }}
          />
        )}
      </div>
    </RoleGate>
  );
}
