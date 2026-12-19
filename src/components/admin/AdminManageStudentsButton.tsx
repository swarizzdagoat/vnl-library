"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  DoorClosed,
  GraduationCap,
  Hash,
  Pencil,
  Phone,
  Search,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";

type StudentRow = {
  id: string;
  roll_number: string;
  full_name: string;
  room_number: string | null;
  education: string | null;
  phone: string | null;
  is_active: boolean;
};

export function AdminManageStudentsButton({
  onChanged,
}: {
  onChanged?: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"FORM" | "LIST">("FORM");

  // Form state
  const [rollNumber, setRollNumber] = useState("");
  const [fullName, setFullName] = useState("");
  const [roomNumber, setRoomNumber] = useState("");
  const [education, setEducation] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);

  // List / Search / Delete state
  const [searchQuery, setSearchQuery] = useState("");
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<StudentRow | null>(null);
  const [purgeSessions, setPurgeSessions] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Feedback
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadStudents = useCallback(async (q: string) => {
    setLoadingList(true);
    try {
      const res = await fetch(
        `/api/admin/students/manage${q ? `?q=${encodeURIComponent(q)}` : ""}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (res.ok && data?.ok) {
        setStudents(data.students ?? []);
      }
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    if (open && tab === "LIST") {
      loadStudents(searchQuery);
    }
  }, [open, tab, searchQuery, loadStudents]);

  const resetForm = () => {
    setRollNumber("");
    setFullName("");
    setRoomNumber("");
    setEducation("");
    setPhone("");
  };

  const openModal = () => {
    setError(null);
    setSuccess(null);
    setConfirmDelete(null);
    setPurgeSessions(false);
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const res = await fetch("/api/admin/students/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rollNumber,
          fullName,
          roomNumber,
          education,
          phone,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Could not save student.");
        return;
      }
      setSuccess(`Saved ${data.student.full_name} (${data.student.roll_number}).`);
      resetForm();
      await onChanged?.();
    } catch {
      setError("Network error while saving student.");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (s: StudentRow) => {
    setError(null);
    setSuccess(null);
    setRollNumber(s.roll_number);
    setFullName(s.full_name);
    setRoomNumber(s.room_number || "");
    setEducation(s.education || "");
    setPhone(s.phone || "");
    setTab("FORM");
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setError(null);
    setSuccess(null);
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/admin/students/manage?id=${encodeURIComponent(confirmDelete.id)}&purgeSessions=${purgeSessions ? "true" : "false"}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Could not remove student.");
        return;
      }
      setSuccess(data.message || "Student removed.");
      setConfirmDelete(null);
      setPurgeSessions(false);
      await loadStudents(searchQuery);
      await onChanged?.();
    } catch {
      setError("Network error while removing student.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
      >
        <Users className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
        Manage Students
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[2px]">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-[#f6f5f2] shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-400">
                  <Users className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Manage Students
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Add, update, or remove student records
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="grid grid-cols-2 gap-1.5 border-b border-slate-200 bg-white/70 p-2 dark:border-slate-800 dark:bg-slate-900/70">
              <button
                type="button"
                onClick={() => {
                  setTab("FORM");
                  setError(null);
                  setConfirmDelete(null);
                }}
                className={`rounded-xl py-2 text-xs font-semibold transition ${
                  tab === "FORM"
                    ? "bg-slate-900 text-white shadow-sm dark:bg-orange-600"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                }`}
              >
                Add / Edit Student
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("LIST");
                  setError(null);
                  setSuccess(null);
                }}
                className={`rounded-xl py-2 text-xs font-semibold transition ${
                  tab === "LIST"
                    ? "bg-slate-900 text-white shadow-sm dark:bg-orange-600"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                }`}
              >
                Search / Remove
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5">
              {error && (
                <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {error}
                </div>
              )}
              {success && (
                <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{success}</span>
                </div>
              )}

              {tab === "FORM" ? (
                <form
                  onSubmit={handleSave}
                  className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Roll Number *
                      </label>
                      <div className="relative">
                        <Hash className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          required
                          value={rollNumber}
                          onChange={(e) => setRollNumber(e.target.value)}
                          placeholder="e.g. 26057"
                          className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 text-sm font-medium uppercase text-slate-900 focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Room Number
                      </label>
                      <div className="relative">
                        <DoorClosed className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={roomNumber}
                          onChange={(e) => setRoomNumber(e.target.value)}
                          placeholder="e.g. 204"
                          className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 text-sm text-slate-900 focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Full Name *
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Surname Firstname Middlename"
                        className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 text-sm text-slate-900 focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Education / Course
                      </label>
                      <div className="relative">
                        <GraduationCap className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={education}
                          onChange={(e) => setEducation(e.target.value)}
                          placeholder="e.g. B.Tech CS / CA Inter"
                          className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 text-sm text-slate-900 focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Phone Number
                      </label>
                      <div className="relative">
                        <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="e.g. 9876543210"
                          className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 text-sm text-slate-900 focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    If the Roll Number already exists, this safely updates that student&apos;s details.
                  </p>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={resetForm}
                      className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      Clear
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="min-h-[42px] flex-1 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {saving ? "Saving..." : "Save Student"}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search by Roll Number or Name..."
                      className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  {confirmDelete && (
                    <div className="rounded-2xl border border-red-300 bg-red-50 p-4 dark:border-red-900/70 dark:bg-red-950/40">
                      <p className="text-xs font-bold text-red-900 dark:text-red-200">
                        Remove {confirmDelete.full_name} ({confirmDelete.roll_number})?
                      </p>
                      <label className="mt-2 flex cursor-pointer items-center gap-2 text-[11px] text-red-800 dark:text-red-300">
                        <input
                          type="checkbox"
                          checked={purgeSessions}
                          onChange={(e) => setPurgeSessions(e.target.checked)}
                          className="rounded border-red-400"
                        />
                        Also delete all past library session logs for this student
                      </label>
                      <div className="mt-3 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDelete(null);
                            setPurgeSessions(false);
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleDelete}
                          disabled={deleting}
                          className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          {deleting ? "Removing..." : "Confirm Remove"}
                        </button>
                      </div>
                    </div>
                  )}

                  {loadingList ? (
                    <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      Loading students...
                    </p>
                  ) : students.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      No matching students found.
                    </p>
                  ) : (
                    <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
                      {students.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-800/60"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                                {s.full_name}
                              </p>
                              {!s.is_active && (
                                <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                                  Inactive
                                </span>
                              )}
                            </div>
                            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                              Roll {s.roll_number}
                              {s.room_number ? ` • Room ${s.room_number}` : ""}
                              {s.education ? ` • ${s.education}` : ""}
                              {s.phone ? ` • ${s.phone}` : ""}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleEdit(s)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700"
                              title="Edit student"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDelete(s);
                                setPurgeSessions(false);
                                setError(null);
                                setSuccess(null);
                              }}
                              className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/50"
                              title="Remove student"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}