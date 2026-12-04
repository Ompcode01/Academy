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
  RefreshCw,
  Clock3,
  CheckCircle,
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
  const [coursesList, setCoursesList] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedCourseId, setSelectedCourseId] = useState<string>("ALL");
  const [filterTab, setFilterTab] = useState<"ALL" | "NEEDS_ATTENDANCE" | "RECORDED" | "PAST" | "UPCOMING">("ALL");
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
      setCoursesList(courseList);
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

  // Session completion status evaluator
  const getSessionTimeInfo = (s: SessionItem) => {
    const sDate = new Date(s.eventDate);
    const now = new Date();
    const sDay = new Date(sDate.getFullYear(), sDate.getMonth(), sDate.getDate()).getTime();
    const nowDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    const isMarked = !!s.attendanceData;
    const isPast = sDay < nowDay;
    const isToday = sDay === nowDay;

    let completionStatus: { label: string; badgeClass: string; isActionable: boolean } = {
      label: "Upcoming",
      badgeClass: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200",
      isActionable: false,
    };

    if (isMarked) {
      completionStatus = {
        label: "✓ Attendance Recorded",
        badgeClass: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300",
        isActionable: true,
      };
    } else if (isPast || isToday) {
      completionStatus = {
        label: isPast ? "Completed (Needs Attendance)" : "Live Today (Needs Attendance)",
        badgeClass: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300 animate-pulse",
        isActionable: true,
      };
    }

    return { sDay, nowDay, isMarked, isPast, isToday, completionStatus };
  };

  // Filter sessions
  const now = new Date();
  const nowDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  const filteredSessions = sessions.filter((s) => {
    const { sDay, isMarked, isPast, isToday } = getSessionTimeInfo(s);

    // Filter Tab Logic
    if (filterTab === "NEEDS_ATTENDANCE" && (! (isPast || isToday) || isMarked)) return false;
    if (filterTab === "RECORDED" && !isMarked) return false;
    if (filterTab === "PAST" && sDay > nowDay && !isMarked) return false;
    if (filterTab === "UPCOMING" && (sDay <= nowDay || isMarked)) return false;

    // Course Dropdown Filter
    if (selectedCourseId !== "ALL") {
      if (String(s.courseId) !== String(selectedCourseId)) return false;
    }

    // Search filter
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
        const presentCount = parsed.filter((p: any) => p.status === "PRESENT" || p.status === "EXCUSED").length;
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

  // Stats calculation
  const totalSessionsCount = sessions.length;
  const recordedCount = sessions.filter((s) => s.attendanceData).length;
  const pendingCount = sessions.filter((s) => {
    const sDate = new Date(s.eventDate);
    const sDay = new Date(sDate.getFullYear(), sDate.getMonth(), sDate.getDate()).getTime();
    return sDay <= nowDay && !s.attendanceData;
  }).length;
  const upcomingCount = sessions.filter((s) => {
    const sDate = new Date(s.eventDate);
    const sDay = new Date(sDate.getFullYear(), sDate.getMonth(), sDate.getDate()).getTime();
    return sDay > nowDay && !s.attendanceData;
  }).length;
  const pastCount = sessions.filter((s) => {
    const sDate = new Date(s.eventDate);
    const sDay = new Date(sDate.getFullYear(), sDate.getMonth(), sDate.getDate()).getTime();
    return sDay <= nowDay;
  }).length;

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
              All live interactive sessions appear here as they complete for instructors and admins to mark attendance.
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
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-4 shadow-xs">
            <div className="p-3 bg-red-100 dark:bg-red-950 text-red-600 rounded-xl">
              <Video className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total Sessions
              </p>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
                {totalSessionsCount}
              </h3>
            </div>
          </Card>

          <Card className="p-4 rounded-2xl border border-amber-200/60 dark:border-amber-900/30 bg-amber-50/40 dark:bg-amber-950/20 flex items-center gap-4 shadow-xs">
            <div className="p-3 bg-amber-500 text-white rounded-xl shadow-sm">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                Needs Attendance
              </p>
              <h3 className="text-2xl font-bold text-amber-900 dark:text-amber-100">
                {pendingCount}
              </h3>
            </div>
          </Card>

          <Card className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-4 shadow-xs">
            <div className="p-3 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 rounded-xl">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Recorded Attendance
              </p>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
                {recordedCount}
              </h3>
            </div>
          </Card>

          <Card className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-4 shadow-xs">
            <div className="p-3 bg-blue-100 dark:bg-blue-950 text-blue-600 rounded-xl">
              <Clock3 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Upcoming Sessions
              </p>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
                {upcomingCount}
              </h3>
            </div>
          </Card>
        </div>

        {/* Big Card Box containing Tabs & Search Controls (No Scroller) */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          {/* Top Section: 5 Tab Buttons across a Grid (No horizontal scrolling) */}
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-2.5">
              <Filter className="h-3.5 w-3.5 text-red-600" /> Filter Sessions By Status:
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 w-full">
              {(
                [
                  { id: "ALL", label: "All Sessions", count: totalSessionsCount },
                  { id: "NEEDS_ATTENDANCE", label: "Needs Attendance", count: pendingCount },
                  { id: "RECORDED", label: "Attendance Marked", count: recordedCount },
                  { id: "PAST", label: "Completed / Past", count: pastCount },
                  { id: "UPCOMING", label: "Upcoming", count: upcomingCount },
                ] as const
              ).map((tab) => {
                const isActive = filterTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterTab(tab.id as any)}
                    className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer border ${
                      isActive
                        ? "bg-red-700 text-white border-red-700 shadow-sm font-extrabold"
                        : "bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className="truncate">{tab.label}</span>
                    {tab.count !== undefined && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                          isActive
                            ? "bg-white/20 text-white"
                            : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom Section: Course Dropdown & Search Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="w-full sm:w-72">
              <select
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-red-500 cursor-pointer shadow-xs"
              >
                <option value="ALL">All Courses ({coursesList.length})</option>
                {coursesList.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search session or course..."
                className="pl-9 h-9 rounded-xl border-slate-300 dark:border-slate-700 text-xs bg-slate-50 dark:bg-slate-800 shadow-xs"
              />
            </div>
          </div>
        </div>

        {/* Sessions Grid */}
        {loading ? (
          <div className="text-center py-16 text-slate-400 font-medium">
            Loading live sessions and attendance rosters...
          </div>
        ) : filteredSessions.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 space-y-3">
            <UserCheck className="h-12 w-12 text-slate-400 mx-auto" />
            <h3 className="text-base font-bold text-slate-700 dark:text-slate-300">
              No live sessions found matching filter criteria
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Live sessions scheduled inside courses will automatically appear here as they complete to mark attendance.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredSessions.map((session) => {
              const summary = getAttendanceSummary(session);
              const { completionStatus, isPast, isToday } = getSessionTimeInfo(session);
              const courseTitle = session.courseId ? coursesMap[String(session.courseId)] || `Course #${session.courseId}` : "Site Wide Event";

              return (
                <div
                  key={session.id}
                  className={`bg-white dark:bg-slate-900 rounded-2xl border ${
                    !summary.isMarked && (isPast || isToday)
                      ? "border-amber-300 dark:border-amber-800/80 shadow-md ring-1 ring-amber-400/30"
                      : "border-slate-200 dark:border-slate-800 shadow-sm"
                  } p-5 hover:shadow-md transition-all flex flex-col justify-between`}
                >
                  <div className="space-y-3">
                    {/* Header Badges */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <Badge className="bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 font-semibold text-[10px]">
                        Live Session
                      </Badge>
                      <Badge className={`text-[10px] font-bold ${completionStatus.badgeClass}`}>
                        {completionStatus.label}
                      </Badge>
                    </div>

                    {/* Session Title */}
                    <h3 className="font-bold text-slate-900 dark:text-white text-base leading-snug">
                      {session.title}
                    </h3>

                    {/* Course Title Badge */}
                    <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 font-semibold bg-slate-100 dark:bg-slate-800/70 p-2 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
                      <GraduationCap className="h-4 w-4 text-red-600 shrink-0" />
                      <span className="truncate">{courseTitle}</span>
                    </div>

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
                          <ExternalLink className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                          <a
                            href={session.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:underline truncate max-w-xs font-mono text-[11px]"
                          >
                            Meeting URL Link
                          </a>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions & Roster Status */}
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 mt-4 flex items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        Attendance Status
                      </span>
                      <span className={`text-xs font-extrabold ${summary.isMarked ? "text-emerald-600" : "text-amber-600 flex items-center gap-1"}`}>
                        {summary.isMarked ? summary.text : "⚠️ Pending Roster"}
                      </span>
                    </div>

                    <Button
                      onClick={() => setAttendanceSession(session)}
                      className={`rounded-xl text-xs gap-1.5 font-bold shadow-md transition-all ${
                        !summary.isMarked
                          ? "bg-gradient-to-r from-amber-600 to-red-600 hover:from-amber-700 hover:to-red-700 text-white animate-bounce-subtle"
                          : "bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white"
                      }`}
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      {summary.isMarked ? "View / Edit" : "Mark Attendance"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Attendance Roster Modal */}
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
