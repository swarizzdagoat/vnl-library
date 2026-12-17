export type SeatStatus = "EMPTY" | "WORKING" | "ON_BREAK";

export type SessionStatus =
  | "WORKING"
  | "ON_BREAK"
  | "COMPLETED"
  | "ADMIN_TERMINATED";

export interface SeatRecord {
  id: string;
  seat_number: string;
  display_order: number;
  status: SeatStatus;
  current_session_id: string | null;
  current_occupant_name: string | null;
  current_occupant_roll: string | null;
  current_session_started_at: string | null;
  current_break_started_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BreakRecord {
  id: string;
  session_id: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
  is_overdue: boolean;
  overdue_at: string | null;
  created_at: string;
}

export interface SessionRecord {
  id: string;
  seat_id: string | null;
  seat_number_snapshot: string;
  student_id: string;
  student_roll_snapshot: string;
  student_name_snapshot: string;
  status: SessionStatus;
  recovery_code: string;
  started_at: string;
  ended_at: string | null;
  ist_start_date: string;
  total_session_seconds: number;
  total_working_seconds: number;
  total_break_seconds: number;
  break_count: number;
  has_overdue_break: boolean;
  ended_by: "STUDENT" | "ADMIN" | "SYSTEM";
  admin_termination_reason: string | null;
  created_at: string;
  updated_at: string;
  breaks?: BreakRecord[];
  student_profile?: {
    phone: string | null;
    education: string | null;
    room_number: string | null;
  } | null;
}

export interface AdminUserRecord {
  id: string;
  email: string;
  full_name: string;
  role: "ADMIN" | "SUPER_ADMIN";
  is_active: boolean;
}

export interface AdminActionRecord {
  id: string;
  admin_user_id: string;
  admin_email_snapshot: string;
  action_type:
    | "MANUAL_RELEASE"
    | "END_SESSION"
    | "ADD_SEAT"
    | "EDIT_SEAT"
    | "DELETE_SEAT"
    | "IMPORT_STUDENTS"
    | "ACK_NOTIFICATION";
  seat_id: string | null;
  seat_number_snapshot: string | null;
  session_id: string | null;
  reason: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface NotificationRecord {
  id: string;
  type: string;
  session_id: string;
  break_id: string | null;
  seat_id: string | null;
  seat_number_snapshot: string;
  student_name_snapshot: string;
  message: string;
  is_read: boolean;
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  email_sent: boolean;
  created_at: string;
}

export interface DailyReportPayload {
  date: string;
  libraryName: string;
  generatedAt: string;
  summary: {
    totalSeats: number;
    totalStudents: number;
    activeSessionsCount: number;
    completedSessionsCount: number;
    adminTerminatedCount: number;
    totalWorkingSeconds: number;
    totalBreakSeconds: number;
    overdueBreakCount: number;
    seatUtilizationPercent: number;
  };
  sessions: SessionRecord[];
  carriedOverSessions: SessionRecord[];
  adminActions: AdminActionRecord[];
}
