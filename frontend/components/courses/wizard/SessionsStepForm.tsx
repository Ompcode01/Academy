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
  X,
  ExternalLink,
  ShieldCheck,
  Award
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

export default function SessionsStepForm({
  courseId,
  basicInfoTitle = "",
  onNext,
  onBack,
  onSkip,
}: SessionsStepFormProps) {
  const [loading, setLoading] = useState(false);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [hasSessionsOption, setHasSessionsOption] = useState<boolean | null>(null);

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<SessionItem | null>(null);
  const [attendanceSession, setAttendanceSession] = useState<SessionItem | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<number | string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Form Fields for Add/Edit Session
  const [sessionTitle, setSessionTitle] = useState("");
  const [sessionDesc, setSessionDesc] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [eventTime, setEventTime] = useState("10:00 AM - 11:00 AM");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Fetch existing sessions for this course if courseId is available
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
    setSessionTitle(basicInfoTitle ? `${basicInfoTitle} - Live Session` : "");
    setSessionDesc("");
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setEventDate(tomorrow.toISOString().split("T")[0]);
    setEventTime("10:00 AM - 11:30 AM");
    setMeetingUrl("");
    setIsModalOpen(true);
  };

  const openEditModal = (session: SessionItem) => {
    setEditingSession(session);
    setSessionTitle(session.title || "");
    setSessionDesc(session.description || "");
    const dStr = session.eventDate
      ? new Date(session.eventDate).toISOString().split("T")[0]
      : "";
    setEventDate(dStr);
    setEventTime(session.eventTime || "10:00 AM - 11:00 AM");
    setMeetingUrl(session.url || "");
    setIsModalOpen(true);
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionTitle.trim()) {
      toast.error("Please provide a session title");
      return;
    }
    if (!eventDate) {
      toast.error("Please pick an event date");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: sessionTitle.trim(),
        description: sessionDesc.trim(),
        eventDate: eventDate,
        eventTime: eventTime.trim(),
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
          // Store local list if course ID is not yet assigned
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
              Add interactive live webinars, online lectures, or Q&amp;A sessions to this course. You can schedule multiple sessions, set meeting links, and track attendance.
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
              Schedule webinars, live classes, or Q&amp;A sessions with meeting URLs and attendance management.
            </p>
            <span className="text-xs font-semibold text-red-600 dark:text-red-400 group-hover:underline flex items-center gap-1 mt-auto">
              Configure Live Session <Plus className="h-3.5 w-3.5" />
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
              <Plus className="h-4 w-4" /> Add Another Session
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
                + Schedule Live Session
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
                    <span className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      Attendance managed via Top Navbar &quot;Attendance&quot; tab
                    </span>

                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditModal(session)}
                        className="h-8 w-8 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                        title="Edit Session"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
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

      {/* Add / Edit Session Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-0 overflow-hidden shadow-2xl">
          <DialogHeader className="p-6 bg-gradient-to-r from-red-700 via-rose-700 to-amber-700 text-white">
            <DialogTitle className="text-xl font-bold flex items-center gap-2 text-white">
              <Video className="h-5 w-5" />
              {editingSession ? "Edit Live Session" : "Schedule Live Session for Course"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveSession} className="p-6 space-y-4">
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
                rows={3}
                className="rounded-xl border-slate-300"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                  Event Date *
                </Label>
                <Input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  required
                  className="rounded-xl border-slate-300"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">
                  Event Time
                </Label>
                <Input
                  value={eventTime}
                  onChange={(e) => setEventTime(e.target.value)}
                  placeholder="e.g. 10:00 AM - 11:30 AM"
                  className="rounded-xl border-slate-300"
                />
              </div>
            </div>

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

            <DialogFooter className="pt-4 border-t border-slate-100 dark:border-slate-800 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsModalOpen(false)}
                className="rounded-xl font-semibold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="bg-red-700 hover:bg-red-800 text-white rounded-xl font-semibold px-6"
              >
                {submitting ? "Saving..." : editingSession ? "Update Session" : "Schedule Session"}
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
