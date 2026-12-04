"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Video,
  Plus,
  Calendar as CalendarIcon,
  Clock,
  Link2,
  Trash2,
  Pencil,
  Users,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  ExternalLink,
  Repeat,
  Layers,
  CalendarDays,
  Check,
  ListChecks,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from "@/components/ui/dialog";
import {
  SessionItem,
  getSessions,
  createSession,
  updateSession,
  deleteSession
} from "@/services/api/session.service";
import TakeAttendanceModal from "@/components/sessions/TakeAttendanceModal";
import HarbingerConfirmModal from "@/components/common/HarbingerConfirmModal";
import toast from "react-hot-toast";

interface SessionsStepFormProps {
  courseId?: string | null;
  basicInfoTitle?: string;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function format24To12(time24: string): string {
  if (!time24) return "";
  const parts = time24.split(":");
  if (parts.length < 2) return time24;
  let h = parseInt(parts[0], 10);
  const m = parts[1];
  if (isNaN(h)) return time24;
  const ampm = h >= 12 ? "PM" : "AM";
  if (h > 12) h -= 12;
  if (h === 0) h = 12;
  return `${String(h).padStart(2, "0")}:${m} ${ampm}`;
}

function parse12To24(time12: string): string {
  if (!time12) return "10:00";
  const match = time12.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return "10:00";
  let h = parseInt(match[1], 10);
  const m = match[2];
  const ampm = (match[3] || "").toUpperCase();
  if (ampm === "PM" && h < 12) h += 12;
  if (ampm === "AM" && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${m}`;
}

function isPastDateTime(dateStr: string, time24Str: string): boolean {
  if (!dateStr) return false;
  const selectedDateObj = new Date(dateStr);
  if (isNaN(selectedDateObj.getTime())) return false;
  
  const now = new Date();
  const selectedDay = new Date(selectedDateObj.getFullYear(), selectedDateObj.getMonth(), selectedDateObj.getDate()).getTime();
  const todayDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  if (selectedDay < todayDay) return true;
  if (selectedDay === todayDay && time24Str) {
    const parts = time24Str.split(":");
    if (parts.length === 2) {
      const startH = parseInt(parts[0], 10);
      const startM = parseInt(parts[1], 10);
      const nowH = now.getHours();
      const nowM = now.getMinutes();
      if (startH < nowH || (startH === nowH && startM < nowM)) {
        return true;
      }
    }
  }
  return false;
}

export default function SessionsStepForm({
  courseId,
  basicInfoTitle = "",
  onNext,
  onBack,
  onSkip,
}: SessionsStepFormProps) {
  const todayStr = new Date().toISOString().split("T")[0];

  const [loading, setLoading] = useState(false);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [hasSessionsOption, setHasSessionsOption] = useState<boolean | null>(null);

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<SessionItem | null>(null);
  const [attendanceSession, setAttendanceSession] = useState<SessionItem | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<number | string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Single Session Mode Fields
  const [scheduleTab, setScheduleTab] = useState<"SINGLE" | "MULTIPLE">("SINGLE");
  const [sessionTitle, setSessionTitle] = useState("");
  const [sessionDesc, setSessionDesc] = useState("");
  const [eventDate, setEventDate] = useState("");

  // Clean Native Time Inputs (Start & End Time)
  const [startTime24, setStartTime24] = useState("10:00");
  const [endTime24, setEndTime24] = useState("11:30");
  const [eventTime, setEventTime] = useState("10:00 AM - 11:30 AM");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Multiple / Bulk Session Generator Fields
  const [bulkPattern, setBulkPattern] = useState<"SAME_DAY" | "WEEKLY" | "MONTHLY">("SAME_DAY");
  const [bulkTitleBase, setBulkTitleBase] = useState("");
  const [bulkDesc, setBulkDesc] = useState("");
  const [bulkMeetingUrl, setBulkMeetingUrl] = useState("");
  const [bulkStartDate, setBulkStartDate] = useState("");
  const [bulkEventTime, setBulkEventTime] = useState("10:00 AM - 11:30 AM");

  // Pattern Specific State
  const [sameDayCount, setSameDayCount] = useState(3);
  const [sameDayTimeSlots, setSameDayTimeSlots] = useState<string[]>([
    "09:00 AM - 10:30 AM",
    "11:30 AM - 01:00 PM",
    "02:30 PM - 04:00 PM",
    "04:30 PM - 06:00 PM",
  ]);

  const [bulkWeekdays, setBulkWeekdays] = useState<string[]>(["Monday"]);
  const [bulkCount, setBulkCount] = useState(4);
  const [monthlyDayChoice, setMonthlyDayChoice] = useState<"1ST" | "SAME_DATE">("1ST");

  // Fetch existing sessions for this course
  const fetchCourseSessions = useCallback(async () => {
    if (!courseId) return;
    setLoading(true);
    try {
      const all = await getSessions();
      const courseSessions = (all || []).filter(
        (s) => String(s.courseId) === String(courseId)
      );
      setSessions(courseSessions);
      if (courseSessions.length > 0 && hasSessionsOption === null) {
        setHasSessionsOption(true);
      }
    } catch (err) {
      console.error("Failed to fetch sessions for course:", err);
    } finally {
      setLoading(false);
    }
  }, [courseId, hasSessionsOption]);

  useEffect(() => {
    fetchCourseSessions();
  }, [fetchCourseSessions]);

  const openCreateModal = () => {
    setEditingSession(null);
    setScheduleTab("SINGLE");
    setSessionTitle(basicInfoTitle ? `${basicInfoTitle} - Live Session` : "");
    setSessionDesc("");
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split("T")[0];
    setEventDate(tomorrowStr);

    setStartTime24("10:00");
    setEndTime24("11:30");
    setEventTime("10:00 AM - 11:30 AM");
    setMeetingUrl("");

    // Reset Bulk State
    setBulkTitleBase(basicInfoTitle ? `${basicInfoTitle} - Session` : "Live Session");
    setBulkDesc("");
    setBulkMeetingUrl("");
    setBulkStartDate(tomorrowStr);
    setBulkEventTime("10:00 AM - 11:30 AM");
    setSameDayCount(3);
    setBulkWeekdays(["Monday"]);
    setBulkCount(4);

    setIsModalOpen(true);
  };

  const openEditModal = (session: SessionItem) => {
    setEditingSession(session);
    setScheduleTab("SINGLE");
    setSessionTitle(session.title || "");
    setSessionDesc(session.description || "");
    const dStr = session.eventDate
      ? new Date(session.eventDate).toISOString().split("T")[0]
      : "";
    setEventDate(dStr);
    setEventTime(session.eventTime || "10:00 AM - 11:30 AM");

    if (session.eventTime) {
      const parts = session.eventTime.split("-").map((p) => p.trim());
      if (parts[0]) setStartTime24(parse12To24(parts[0]));
      if (parts[1]) setEndTime24(parse12To24(parts[1]));
    } else {
      setStartTime24("10:00");
      setEndTime24("11:30");
    }

    // Pre-fill bulk generator state from edited session
    setBulkTitleBase(session.title || basicInfoTitle || "Live Session");
    setBulkDesc(session.description || "");
    setBulkMeetingUrl(session.url || "");
    setBulkStartDate(dStr || todayStr);

    setMeetingUrl(session.url || "");
    setIsModalOpen(true);
  };

  const toggleWeekday = (day: string) => {
    setBulkWeekdays((prev) =>
      prev.includes(day)
        ? prev.length > 1 ? prev.filter((d) => d !== day) : prev
        : [...prev, day]
    );
  };

  const updateSameDaySlot = (index: number, val: string) => {
    setSameDayTimeSlots((prev) => {
      const next = [...prev];
      next[index] = val;
      return next;
    });
  };

  // Generate preview items dynamically for bulk mode
  const generateBulkSessionsPreview = (): Array<{
    title: string;
    description: string;
    eventDate: string;
    eventTime: string;
    url?: string;
  }> => {
    const list: Array<{
      title: string;
      description: string;
      eventDate: string;
      eventTime: string;
      url?: string;
    }> = [];

    const baseTitle = bulkTitleBase.trim() || basicInfoTitle || "Live Session";
    const desc = bulkDesc.trim();
    const link = bulkMeetingUrl.trim() || undefined;

    if (bulkPattern === "SAME_DAY") {
      const dateStr = bulkStartDate || todayStr;
      const count = Math.max(1, Math.min(10, sameDayCount));
      const defaultSlots = [
        "09:00 AM - 10:30 AM",
        "11:30 AM - 01:00 PM",
        "02:30 PM - 04:00 PM",
        "04:30 PM - 06:00 PM",
        "07:00 PM - 08:30 PM",
      ];

      for (let i = 0; i < count; i++) {
        const slotTime = sameDayTimeSlots[i] || defaultSlots[i % defaultSlots.length];
        let itemTitle = `${baseTitle} ${i + 1}`;
        if (count === 3) {
          if (i === 0) itemTitle = `${baseTitle} 1 (Morning Session)`;
          else if (i === 1) itemTitle = `${baseTitle} 2 (Afternoon Session)`;
          else if (i === 2) itemTitle = `${baseTitle} 3 (Evening Session)`;
        }
        list.push({
          title: itemTitle,
          description: desc,
          eventDate: dateStr,
          eventTime: slotTime,
          url: link,
        });
      }
    } else if (bulkPattern === "WEEKLY") {
      const startDt = bulkStartDate ? new Date(bulkStartDate) : new Date();
      const count = Math.max(1, Math.min(50, bulkCount));
      const targetDays = bulkWeekdays.length > 0 ? bulkWeekdays : ["Monday"];
      let curr = new Date(startDt);
      let added = 0;

      for (let dayOffset = 0; dayOffset < 365 && added < count; dayOffset++) {
        const dayName = WEEKDAYS[curr.getDay()];
        if (targetDays.includes(dayName)) {
          added++;
          list.push({
            title: `${baseTitle} ${added}`,
            description: desc,
            eventDate: curr.toISOString().split("T")[0],
            eventTime: bulkEventTime.trim() || "10:00 AM - 11:30 AM",
            url: link,
          });
        }
        curr.setDate(curr.getDate() + 1);
      }
    } else if (bulkPattern === "MONTHLY") {
      const startDt = bulkStartDate ? new Date(bulkStartDate) : new Date();
      const count = Math.max(1, Math.min(24, bulkCount));

      for (let i = 0; i < count; i++) {
        const dt = new Date(startDt);
        dt.setMonth(dt.getMonth() + i);
        if (monthlyDayChoice === "1ST") {
          dt.setDate(1);
        }
        list.push({
          title: `${baseTitle} ${i + 1} (Month ${i + 1})`,
          description: desc,
          eventDate: dt.toISOString().split("T")[0],
          eventTime: bulkEventTime.trim() || "10:00 AM - 11:30 AM",
          url: link,
        });
      }
    }

    return list;
  };

  const bulkPreviewList = generateBulkSessionsPreview();

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();

    if (scheduleTab === "SINGLE") {
      if (!sessionTitle.trim()) {
        toast.error("Please provide a session title");
        return;
      }
      if (!eventDate) {
        toast.error("Please pick an event date");
        return;
      }

      // Past Date & Time Validation
      const selectedDateObj = new Date(eventDate);
      const now = new Date();
      const selectedDay = new Date(selectedDateObj.getFullYear(), selectedDateObj.getMonth(), selectedDateObj.getDate()).getTime();
      const todayDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

      if (selectedDay < todayDay) {
        toast.error("Cannot schedule a session on a past date. Please pick today or a future date.");
        return;
      }

      if (selectedDay === todayDay && startTime24) {
        const parts = startTime24.split(":");
        if (parts.length === 2) {
          const startH = parseInt(parts[0], 10);
          const startM = parseInt(parts[1], 10);
          const nowH = now.getHours();
          const nowM = now.getMinutes();

          if (startH < nowH || (startH === nowH && startM < nowM)) {
            toast.error("Selected start time has already passed today. Please choose a future time.");
            return;
          }
        }
      }

      if (startTime24 && endTime24) {
        const sParts = startTime24.split(":");
        const eParts = endTime24.split(":");
        if (sParts.length === 2 && eParts.length === 2) {
          const sMins = parseInt(sParts[0], 10) * 60 + parseInt(sParts[1], 10);
          const eMins = parseInt(eParts[0], 10) * 60 + parseInt(eParts[1], 10);
          if (eMins <= sMins) {
            toast.error("End time must be after start time.");
            return;
          }
        }
      }

      setSubmitting(true);
      try {
        const computedTime = `${format24To12(startTime24)} - ${format24To12(endTime24)}`;
        const payload = {
          title: sessionTitle.trim(),
          description: sessionDesc.trim(),
          eventDate: eventDate,
          eventTime: computedTime,
          url: meetingUrl.trim() || undefined,
          eventType: "course",
          courseId: courseId ? Number(courseId) : undefined,
        };

        if (editingSession) {
          await updateSession(editingSession.id, payload);
          toast.success("Live session updated successfully!");
        } else {
          const res = await createSession(payload);
          toast.success("Live session scheduled for course!");
          if (res?.data && !courseId) {
            setSessions((prev) => [...prev, res.data]);
          }
        }

        setIsModalOpen(false);
        fetchCourseSessions();
      } catch (err: any) {
        console.error("Failed to save session:", err);
        toast.error(err?.response?.data?.message || "Failed to save live session");
      } finally {
        setSubmitting(false);
      }
    } else {
      // Multiple Sessions / Add More Days Mode
      if (bulkPreviewList.length === 0) {
        toast.error("No valid sessions to schedule");
        return;
      }

      // Past Date Validation for Bulk Start Date
      if (bulkStartDate) {
        const selectedDateObj = new Date(bulkStartDate);
        const now = new Date();
        const selectedDay = new Date(selectedDateObj.getFullYear(), selectedDateObj.getMonth(), selectedDateObj.getDate()).getTime();
        const todayDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        if (selectedDay < todayDay) {
          toast.error("Cannot schedule bulk sessions starting on a past date.");
          return;
        }
      }

      setSubmitting(true);
      try {
        const computedTime = `${format24To12(startTime24)} - ${format24To12(endTime24)}`;

        // If editing an existing single session, also update its details
        if (editingSession) {
          await updateSession(editingSession.id, {
            title: sessionTitle.trim() || editingSession.title,
            description: sessionDesc.trim() || editingSession.description,
            eventDate: eventDate || editingSession.eventDate,
            eventTime: computedTime || editingSession.eventTime,
            url: meetingUrl.trim() || editingSession.url,
          });
        }

        const createdItems: SessionItem[] = [];
        for (const item of bulkPreviewList) {
          const payload = {
            title: item.title,
            description: item.description,
            eventDate: item.eventDate,
            eventTime: item.eventTime,
            url: item.url,
            eventType: "course",
            courseId: courseId ? Number(courseId) : undefined,
          };
          const res = await createSession(payload);
          if (res?.data && !courseId) {
            createdItems.push(res.data);
          }
        }

        if (!courseId && createdItems.length > 0) {
          setSessions((prev) => [...prev, ...createdItems]);
        }

        toast.success(
          editingSession
            ? `Updated session & scheduled ${bulkPreviewList.length} additional session days!`
            : `Successfully scheduled ${bulkPreviewList.length} live sessions!`
        );
        setIsModalOpen(false);
        fetchCourseSessions();
      } catch (err: any) {
        console.error("Failed to save bulk sessions:", err);
        toast.error("Failed to schedule additional live sessions");
      } finally {
        setSubmitting(false);
      }
    }
  };

  const handleDeleteSession = async () => {
    if (!deleteTargetId) return;
    setDeleting(true);
    try {
      await deleteSession(deleteTargetId);
      toast.success("Live session removed");
      setSessions((prev) => prev.filter((s) => String(s.id) !== String(deleteTargetId)));
    } catch (err: any) {
      toast.error("Failed to delete live session");
    } finally {
      setDeleting(false);
      setDeleteTargetId(null);
    }
  };

  const handleContinue = () => {
    onNext();
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      {/* Top Banner / Card */}
      <div className="bg-gradient-to-r from-red-900/10 via-amber-900/5 to-transparent p-6 rounded-2xl border border-red-200/50 dark:border-red-900/30">
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-2 bg-red-600 text-white rounded-xl shadow-md">
                <Video className="h-5 w-5" />
              </span>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                Live Interactive Sessions (Optional)
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 pl-11">
              Add single or multiple scheduled live webinars (e.g. 3 sessions on Monday, weekly, or 1st of month) to this course.
            </p>
          </div>
          <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 font-medium">
            Step 3 of 8
          </Badge>
        </div>
      </div>

      {/* Decision Cards: Add Live Session vs Self-Paced */}
      {hasSessionsOption === null && sessions.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          {/* Option A: Self-paced only */}
          <button
            type="button"
            onClick={() => {
              setHasSessionsOption(false);
              onSkip();
            }}
            className="flex flex-col items-start p-6 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600 bg-white dark:bg-slate-900 text-left transition-all hover:shadow-lg group cursor-pointer"
          >
            <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-xl text-slate-600 dark:text-slate-300 group-hover:scale-110 transition-transform mb-4">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">
              No Live Sessions (Self-Paced Only)
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
              This course consists entirely of recorded videos, quizzes, and reading content. Skip to Assessments.
            </p>
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 group-hover:underline flex items-center gap-1 mt-auto">
              Skip Live Sessions <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>

          {/* Option B: Include Live Sessions */}
          <button
            type="button"
            onClick={() => {
              setHasSessionsOption(true);
              openCreateModal();
            }}
            className="flex flex-col items-start p-6 rounded-2xl border-2 border-red-500/40 dark:border-red-500/30 bg-gradient-to-br from-red-50/50 via-white to-amber-50/30 dark:from-red-950/20 dark:via-slate-900 dark:to-amber-950/10 text-left transition-all hover:shadow-xl hover:border-red-600 group cursor-pointer"
          >
            <div className="p-3 bg-red-600 text-white rounded-xl shadow-md group-hover:scale-110 transition-transform mb-4">
              <Video className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-2">
              Add Live Interactive Sessions <Sparkles className="h-4 w-4 text-amber-500 animate-pulse" />
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
              Schedule single or multiple live classes (e.g. 3 sessions on Monday, weekly, or 1st of month) with meeting URLs.
            </p>
            <span className="text-xs font-semibold text-red-600 dark:text-red-400 group-hover:underline flex items-center gap-1 mt-auto">
              Configure Live Sessions <Plus className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>
      ) : (
        /* Sessions Scheduled Section */
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Video className="h-5 w-5 text-red-600" />
              Scheduled Live Sessions ({sessions.length})
            </h3>
            <Button
              type="button"
              onClick={openCreateModal}
              className="bg-red-700 hover:bg-red-800 text-white rounded-xl gap-2 font-semibold shadow-md"
            >
              <Plus className="h-4 w-4" /> Add / Bulk Schedule Sessions
            </Button>
          </div>

          {sessions.length === 0 ? (
            <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 space-y-3">
              <Video className="h-10 w-10 text-slate-400 mx-auto" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                No live sessions scheduled yet for this course.
              </p>
              <Button
                type="button"
                onClick={openCreateModal}
                variant="outline"
                className="rounded-xl font-semibold border-red-200 text-red-700 hover:bg-red-50"
              >
                + Schedule Live Sessions
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {sessions.map((session) => (
                <div
                  key={session.id}
                  className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-bold text-slate-900 dark:text-white text-base leading-snug">
                        {session.title}
                      </h4>
                      <Badge className="bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 shrink-0">
                        Live Session
                      </Badge>
                    </div>

                    {session.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                        {session.description}
                      </p>
                    )}

                    <div className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400 pt-1">
                      <div className="flex items-center gap-2">
                        <CalendarIcon className="h-3.5 w-3.5 text-red-500" />
                        <span>
                          {session.eventDate
                            ? new Date(session.eventDate).toLocaleDateString("en-US", {
                                weekday: "short",
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })
                            : "Date TBD"}
                        </span>
                      </div>

                      {session.eventTime && (
                        <div className="flex items-center gap-2">
                          <Clock className="h-3.5 w-3.5 text-amber-500" />
                          <span>{session.eventTime}</span>
                        </div>
                      )}

                      {session.url && (
                        <div className="flex items-center gap-2">
                          <Link2 className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                          <a
                            href={session.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:underline truncate max-w-xs flex items-center gap-1 font-mono text-[11px]"
                          >
                            {session.url} <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 mt-4 flex items-center justify-between">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openEditModal(session)}
                      className="rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 gap-1.5"
                    >
                      <Pencil className="h-3.5 w-3.5 text-red-600" /> Edit Session
                    </Button>

                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleteTargetId(session.id)}
                        className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40"
                        title="Delete Session"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit / Bulk Schedule Session Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-0 overflow-hidden shadow-2xl">
          {/* Fixed Modal Header */}
          <DialogHeader className="p-5 bg-gradient-to-r from-red-700 via-rose-700 to-amber-700 text-white shrink-0">
            <DialogTitle className="text-xl font-bold flex items-center gap-2 text-white">
              <Video className="h-5 w-5" />
              {editingSession ? "Edit Session" : "Schedule Live Sessions for Course"}
            </DialogTitle>
          </DialogHeader>

          {/* Fixed Mode Switcher Tabs */}
          <div className="px-6 pt-3 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 shrink-0 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setScheduleTab("SINGLE")}
              className={`px-4 py-2 rounded-t-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                scheduleTab === "SINGLE"
                  ? "bg-white dark:bg-slate-900 text-red-600 border-t-2 border-red-600 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              }`}
            >
              <Video className="h-4 w-4" />
              {editingSession ? "Edit Current Session" : "Single Session"}
            </button>

            <button
              type="button"
              onClick={() => {
                setScheduleTab("MULTIPLE");
                if (editingSession) {
                  setBulkTitleBase(editingSession.title || basicInfoTitle || "Live Session");
                  setBulkDesc(editingSession.description || "");
                  setBulkMeetingUrl(editingSession.url || "");
                }
              }}
              className={`px-4 py-2 rounded-t-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                scheduleTab === "MULTIPLE"
                  ? "bg-white dark:bg-slate-900 text-red-600 border-t-2 border-red-600 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              }`}
            >
              <Repeat className="h-4 w-4 text-amber-500" />
              Bulk Schedule
            </button>
          </div>

          {/* Form Container with Fixed Footer */}
          <form onSubmit={handleSaveSession} className="flex flex-col flex-1 overflow-hidden min-h-0">
            {/* Scrollable Form Body */}
            <div className="p-6 space-y-5 flex-1 overflow-y-auto min-h-0">
              {scheduleTab === "SINGLE" ? (
                /* SINGLE SESSION / EDIT SINGLE SESSION FORM */
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                      Session Title *
                    </Label>
                    <Input
                      value={sessionTitle}
                      onChange={(e) => setSessionTitle(e.target.value)}
                      placeholder="e.g. Kickoff & Live Interactive Q&A"
                      required
                      className="rounded-xl border-slate-300"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                      Description / Objectives
                    </Label>
                    <Textarea
                      value={sessionDesc}
                      onChange={(e) => setSessionDesc(e.target.value)}
                      placeholder="Agenda, prerequisites, or topics covered during this session..."
                      rows={2}
                      className="rounded-xl border-slate-300"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                        Event Date *
                      </Label>
                      <Input
                        type="date"
                        min={todayStr}
                        value={eventDate}
                        onChange={(e) => setEventDate(e.target.value)}
                        required
                        className="rounded-xl border-slate-300 text-xs font-medium"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                        Start Time *
                      </Label>
                      <Input
                        type="time"
                        value={startTime24}
                        onChange={(e) => {
                          const val = e.target.value;
                          setStartTime24(val);
                          setEventTime(`${format24To12(val)} - ${format24To12(endTime24)}`);
                        }}
                        required
                        className="rounded-xl border-slate-300 text-xs bg-white dark:bg-slate-900 font-semibold"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                        End Time *
                      </Label>
                      <Input
                        type="time"
                        value={endTime24}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEndTime24(val);
                          setEventTime(`${format24To12(startTime24)} - ${format24To12(val)}`);
                        }}
                        required
                        className="rounded-xl border-slate-300 text-xs bg-white dark:bg-slate-900 font-semibold"
                      />
                    </div>
                  </div>

                  {isPastDateTime(eventDate, startTime24) && (
                    <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-xs font-bold flex items-center gap-2">
                      <Sparkles className="h-4 w-4 shrink-0 text-red-600" />
                      <span>Cannot schedule session in the past. Please select today or a future date & time.</span>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                      Meeting Link / URL (Teams / Zoom / Google Meet)
                    </Label>
                    <Input
                      type="url"
                      value={meetingUrl}
                      onChange={(e) => setMeetingUrl(e.target.value)}
                      placeholder="https://teams.microsoft.com/l/meetup-join/..."
                      className="rounded-xl border-slate-300 font-mono text-xs"
                    />
                  </div>
                </div>
              ) : (
                /* MULTIPLE / BULK SESSIONS FORM (ADD MORE DAYS) */
                <div className="space-y-5">
                  {/* Pattern Selection Cards */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                      Schedule Pattern *
                    </Label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <button
                        type="button"
                        onClick={() => setBulkPattern("SAME_DAY")}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                          bulkPattern === "SAME_DAY"
                            ? "bg-red-50/60 dark:bg-red-950/30 border-red-500 text-red-900 dark:text-red-200 ring-2 ring-red-500/20"
                            : "bg-card border-slate-200 dark:border-slate-800 hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <Layers className="h-4 w-4 text-red-600" />
                          {bulkPattern === "SAME_DAY" && <Check className="h-3.5 w-3.5 text-red-600" />}
                        </div>
                        <div>
                          <div className="font-bold text-xs">Same Day (Multiple)</div>
                          <div className="text-[10px] text-slate-500 mt-0.5">e.g. 3 sessions on Monday</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setBulkPattern("WEEKLY")}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                          bulkPattern === "WEEKLY"
                            ? "bg-red-50/60 dark:bg-red-950/30 border-red-500 text-red-900 dark:text-red-200 ring-2 ring-red-500/20"
                            : "bg-card border-slate-200 dark:border-slate-800 hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <CalendarDays className="h-4 w-4 text-amber-600" />
                          {bulkPattern === "WEEKLY" && <Check className="h-3.5 w-3.5 text-red-600" />}
                        </div>
                        <div>
                          <div className="font-bold text-xs">Weekly Schedule</div>
                          <div className="text-[10px] text-slate-500 mt-0.5">e.g. every Monday across weeks</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setBulkPattern("MONTHLY")}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                          bulkPattern === "MONTHLY"
                            ? "bg-red-50/60 dark:bg-red-950/30 border-red-500 text-red-900 dark:text-red-200 ring-2 ring-red-500/20"
                            : "bg-card border-slate-200 dark:border-slate-800 hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <Repeat className="h-4 w-4 text-blue-600" />
                          {bulkPattern === "MONTHLY" && <Check className="h-3.5 w-3.5 text-red-600" />}
                        </div>
                        <div>
                          <div className="font-bold text-xs">Monthly Schedule</div>
                          <div className="text-[10px] text-slate-500 mt-0.5">e.g. 1st of every month</div>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Base Title & Description */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                        Session Base Title *
                      </Label>
                      <Input
                        value={bulkTitleBase}
                        onChange={(e) => setBulkTitleBase(e.target.value)}
                        placeholder="e.g. AI Engineer Live Session"
                        required
                        className="rounded-xl border-slate-300 text-xs"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                        Meeting Link / URL
                      </Label>
                      <Input
                        type="url"
                        value={bulkMeetingUrl}
                        onChange={(e) => setBulkMeetingUrl(e.target.value)}
                        placeholder="https://teams.microsoft.com/..."
                        className="rounded-xl border-slate-300 font-mono text-xs"
                      />
                    </div>
                  </div>

                  {/* PATTERN CONFIGURATION */}

                  {/* 1. SAME DAY PATTERN CONFIG */}
                  {bulkPattern === "SAME_DAY" && (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                            Selected Day / Date *
                          </Label>
                          <Input
                            type="date"
                            min={todayStr}
                            value={bulkStartDate}
                            onChange={(e) => setBulkStartDate(e.target.value)}
                            required
                            className="rounded-xl border-slate-300 text-xs"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                            Number of Sessions on this Day
                          </Label>
                          <select
                            value={sameDayCount}
                            onChange={(e) => setSameDayCount(Number(e.target.value))}
                            className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium"
                          >
                            <option value={2}>2 Sessions</option>
                            <option value={3}>3 Sessions (e.g. Monday Morning, Afternoon, Evening)</option>
                            <option value={4}>4 Sessions</option>
                            <option value={5}>5 Sessions</option>
                          </select>
                        </div>
                      </div>

                      {/* Time Slots for Each Session */}
                      <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                        <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                          Session Times for this Day
                        </Label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {Array.from({ length: sameDayCount }).map((_, idx) => (
                            <div key={idx} className="space-y-1">
                              <span className="text-[10px] font-bold text-slate-500">Session {idx + 1} Slot</span>
                              <Input
                                value={sameDayTimeSlots[idx] || ""}
                                onChange={(e) => updateSameDaySlot(idx, e.target.value)}
                                placeholder="10:00 AM - 11:30 AM"
                                className="rounded-lg text-xs bg-white dark:bg-slate-900 border-slate-300"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 2. WEEKLY PATTERN CONFIG */}
                  {bulkPattern === "WEEKLY" && (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-4">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                          Repeat Weekday(s)
                        </Label>
                        <div className="flex flex-wrap items-center gap-2">
                          {WEEKDAYS.map((w) => {
                            const active = bulkWeekdays.includes(w);
                            return (
                              <button
                                key={w}
                                type="button"
                                onClick={() => toggleWeekday(w)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                  active
                                    ? "bg-red-600 text-white shadow-xs"
                                    : "bg-card border border-slate-200 text-slate-600 hover:bg-slate-100"
                                }`}
                              >
                                {w.substring(0, 3)}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                            Start Date *
                          </Label>
                          <Input
                            type="date"
                            min={todayStr}
                            value={bulkStartDate}
                            onChange={(e) => setBulkStartDate(e.target.value)}
                            required
                            className="rounded-xl border-slate-300 text-xs"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                            Total Sessions Count
                          </Label>
                          <Input
                            type="number"
                            min={1}
                            max={50}
                            value={bulkCount}
                            onChange={(e) => setBulkCount(Number(e.target.value))}
                            className="rounded-xl border-slate-300 text-xs"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                            Session Time
                          </Label>
                          <Input
                            value={bulkEventTime}
                            onChange={(e) => setBulkEventTime(e.target.value)}
                            placeholder="10:00 AM - 11:30 AM"
                            className="rounded-xl border-slate-300 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 3. MONTHLY PATTERN CONFIG */}
                  {bulkPattern === "MONTHLY" && (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                            Day Choice
                          </Label>
                          <select
                            value={monthlyDayChoice}
                            onChange={(e) => setMonthlyDayChoice(e.target.value as any)}
                            className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium"
                          >
                            <option value="1ST">1st of Every Month</option>
                            <option value="SAME_DATE">Same Date Each Month</option>
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                            Start Date *
                          </Label>
                          <Input
                            type="date"
                            min={todayStr}
                            value={bulkStartDate}
                            onChange={(e) => setBulkStartDate(e.target.value)}
                            required
                            className="rounded-xl border-slate-300 text-xs"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                            Number of Months
                          </Label>
                          <Input
                            type="number"
                            min={1}
                            max={24}
                            value={bulkCount}
                            onChange={(e) => setBulkCount(Number(e.target.value))}
                            className="rounded-xl border-slate-300 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* LIVE PREVIEW OF GENERATED SESSIONS */}
                  <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <ListChecks className="h-4 w-4 text-emerald-600" />
                        Generated Sessions Preview ({bulkPreviewList.length})
                      </Label>
                      <span className="text-[11px] text-slate-500 font-semibold">
                        Will be created on confirm
                      </span>
                    </div>

                    <div className="max-h-40 overflow-y-auto space-y-2 p-3 bg-slate-900 dark:bg-slate-950 text-slate-100 rounded-xl font-mono text-xs border border-slate-800">
                      {bulkPreviewList.map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between border-b border-slate-800/80 pb-1.5 last:border-0 last:pb-0">
                          <div className="flex items-center gap-2 truncate">
                            <span className="px-1.5 py-0.5 rounded bg-red-500/20 text-red-300 text-[10px] font-bold">
                              #{idx + 1}
                            </span>
                            <span className="font-bold text-amber-300 truncate">{item.title}</span>
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-slate-400 shrink-0">
                            <span>📅 {item.eventDate}</span>
                            <span>⏰ {item.eventTime}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Fixed Footer Buttons */}
            <DialogFooter className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 shrink-0 gap-2 flex items-center justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsModalOpen(false)}
                className="rounded-xl font-semibold text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="bg-red-700 hover:bg-red-800 text-white rounded-xl font-semibold px-6 text-xs gap-2"
              >
                {submitting ? (
                  "Scheduling..."
                ) : scheduleTab === "SINGLE" ? (
                  editingSession ? "Update Session" : "Schedule Session"
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                    {editingSession ? `Update & Add ${bulkPreviewList.length} Session Days` : `Schedule All ${bulkPreviewList.length} Sessions`}
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Attendance Modal */}
      {attendanceSession && (
        <TakeAttendanceModal
          session={attendanceSession}
          isOpen={!!attendanceSession}
          onClose={() => setAttendanceSession(null)}
          onSuccess={() => {
            setAttendanceSession(null);
            fetchCourseSessions();
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      <HarbingerConfirmModal
        open={!!deleteTargetId}
        onOpenChange={(open) => {
          if (!open) setDeleteTargetId(null);
        }}
        onConfirm={handleDeleteSession}
        title="Delete Live Session"
        description="Are you sure you want to remove this scheduled session from the course?"
        confirmLabel={deleting ? "Deleting..." : "Delete Session"}
        variant="danger"
      />

      {/* Wizard Footer Navigation */}
      <div className="flex items-center justify-between pt-6 border-t border-slate-200 dark:border-slate-800">
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          className="rounded-xl font-semibold gap-2"
        >
          <ArrowLeft className="h-4 w-4" /> Back (Content)
        </Button>

        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            onClick={onSkip}
            className="rounded-xl font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400"
          >
            Skip Live Sessions
          </Button>

          <Button
            type="button"
            onClick={handleContinue}
            className="bg-red-700 hover:bg-red-800 text-white rounded-xl font-semibold px-6 gap-2 shadow-md"
          >
            Continue to Assessments <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
