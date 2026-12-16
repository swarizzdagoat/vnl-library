-- ============================================================================
-- Hostel Library Seat Management System - Updated Schema (Per-Seat QR + Roll No)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. ENUMS
DO $$ BEGIN
  CREATE TYPE seat_status AS ENUM ('EMPTY', 'WORKING', 'ON_BREAK');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE session_status AS ENUM ('WORKING', 'ON_BREAK', 'COMPLETED', 'ADMIN_TERMINATED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 2. TABLES
CREATE TABLE IF NOT EXISTS public.seats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seat_number TEXT NOT NULL UNIQUE,
  display_order INT NOT NULL DEFAULT 0,
  status seat_status NOT NULL DEFAULT 'EMPTY',
  current_session_id UUID NULL,
  current_occupant_name TEXT NULL,
  current_occupant_roll TEXT NULL,
  current_session_started_at TIMESTAMPTZ NULL,
  current_break_started_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT seat_number_not_empty CHECK (char_length(trim(seat_number)) BETWEEN 1 AND 20)
);

CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  roll_number TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT student_roll_not_empty CHECK (char_length(trim(roll_number)) BETWEEN 1 AND 40),
  CONSTRAINT student_name_not_empty CHECK (char_length(trim(full_name)) BETWEEN 2 AND 100)
);

CREATE TABLE IF NOT EXISTS public.sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seat_id UUID NULL REFERENCES public.seats(id) ON DELETE SET NULL,
  seat_number_snapshot TEXT NOT NULL,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  student_roll_snapshot TEXT NOT NULL,
  student_name_snapshot TEXT NOT NULL,
  status session_status NOT NULL DEFAULT 'WORKING',
  recovery_token_hash TEXT NOT NULL UNIQUE,
  recovery_code TEXT NOT NULL,
  device_fingerprint_hash TEXT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ NULL,
  ist_start_date DATE NOT NULL DEFAULT ((NOW() AT TIME ZONE 'Asia/Kolkata')::date),
  total_session_seconds INT NOT NULL DEFAULT 0,
  total_working_seconds INT NOT NULL DEFAULT 0,
  total_break_seconds INT NOT NULL DEFAULT 0,
  break_count INT NOT NULL DEFAULT 0,
  has_overdue_break BOOLEAN NOT NULL DEFAULT false,
  ended_by TEXT NOT NULL DEFAULT 'STUDENT' CHECK (ended_by IN ('STUDENT', 'ADMIN', 'SYSTEM')),
  admin_termination_reason TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.seats
  DROP CONSTRAINT IF EXISTS fk_seats_current_session;
ALTER TABLE public.seats
  ADD CONSTRAINT fk_seats_current_session
  FOREIGN KEY (current_session_id) REFERENCES public.sessions(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.breaks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ NULL,
  duration_seconds INT NULL,
  is_overdue BOOLEAN NOT NULL DEFAULT false,
  overdue_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.admin_users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'ADMIN' CHECK (role IN ('ADMIN', 'SUPER_ADMIN')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.admin_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL REFERENCES public.admin_users(id) ON DELETE RESTRICT,
  admin_email_snapshot TEXT NOT NULL,
  action_type TEXT NOT NULL CHECK (
    action_type IN (
      'MANUAL_RELEASE',
      'END_SESSION',
      'ADD_SEAT',
      'EDIT_SEAT',
      'DELETE_SEAT',
      'IMPORT_STUDENTS',
      'ACK_NOTIFICATION'
    )
  ),
  seat_id UUID NULL REFERENCES public.seats(id) ON DELETE SET NULL,
  seat_number_snapshot TEXT NULL,
  session_id UUID NULL REFERENCES public.sessions(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL DEFAULT 'OVERDUE_BREAK',
  session_id UUID NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  break_id UUID NULL REFERENCES public.breaks(id) ON DELETE CASCADE,
  seat_id UUID NULL REFERENCES public.seats(id) ON DELETE SET NULL,
  seat_number_snapshot TEXT NOT NULL,
  student_name_snapshot TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  acknowledged_by UUID NULL REFERENCES public.admin_users(id) ON DELETE SET NULL,
  acknowledged_at TIMESTAMPTZ NULL,
  email_sent BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. INDEXES & CONCURRENCY SAFEGUARDS
CREATE INDEX IF NOT EXISTS idx_seats_display_order ON public.seats (display_order, seat_number);
CREATE INDEX IF NOT EXISTS idx_seats_status ON public.seats (status);
CREATE INDEX IF NOT EXISTS idx_students_roll_upper ON public.students (upper(roll_number));

-- Prevent two active sessions on the same seat
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_session_per_seat
  ON public.sessions (seat_id)
  WHERE status IN ('WORKING', 'ON_BREAK') AND seat_id IS NOT NULL;

-- Prevent the same student (roll number) from occupying two seats simultaneously
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_session_per_student
  ON public.sessions (student_id)
  WHERE status IN ('WORKING', 'ON_BREAK');

-- Prevent one device/browser from holding two active seats simultaneously
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_session_per_device
  ON public.sessions (device_fingerprint_hash)
  WHERE status IN ('WORKING', 'ON_BREAK') AND device_fingerprint_hash IS NOT NULL;

-- Prevent more than one open break per session
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_open_break_per_session
  ON public.breaks (session_id)
  WHERE ended_at IS NULL;

-- Prevent duplicate overdue notifications for the same break
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_notification_per_overdue_break
  ON public.notifications (break_id, type)
  WHERE break_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sessions_ist_start_date ON public.sessions (ist_start_date DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_started_at ON public.sessions (started_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_ended_at ON public.sessions (ended_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_status ON public.sessions (status);
CREATE INDEX IF NOT EXISTS idx_breaks_session_id ON public.breaks (session_id);
CREATE INDEX IF NOT EXISTS idx_breaks_open_overdue ON public.breaks (started_at) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON public.notifications (is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_actions_created_at ON public.admin_actions (created_at DESC);

-- 4. TRIGGERS FOR updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_seats_updated_at ON public.seats;
CREATE TRIGGER trg_seats_updated_at
  BEFORE UPDATE ON public.seats
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_sessions_updated_at ON public.sessions;
CREATE TRIGGER trg_sessions_updated_at
  BEFORE UPDATE ON public.sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. HELPER FUNCTION FOR ADMIN AUTHZ
CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_users
    WHERE id = auth.uid()
      AND is_active = true
  );
$$;

-- 6. ROW LEVEL SECURITY (RLS)
ALTER TABLE public.seats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.breaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read seats" ON public.seats;
CREATE POLICY "Public can read seats"
  ON public.seats FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can insert seats" ON public.seats;
CREATE POLICY "Admins can insert seats"
  ON public.seats FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Admins can update seats" ON public.seats;
CREATE POLICY "Admins can update seats"
  ON public.seats FOR UPDATE
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Admins can delete seats" ON public.seats;
CREATE POLICY "Admins can delete seats"
  ON public.seats FOR DELETE
  TO authenticated
  USING (public.is_active_admin());

DROP POLICY IF EXISTS "Admins can read students" ON public.students;
CREATE POLICY "Admins can read students"
  ON public.students FOR SELECT
  TO authenticated
  USING (public.is_active_admin());

DROP POLICY IF EXISTS "Admins can read sessions" ON public.sessions;
CREATE POLICY "Admins can read sessions"
  ON public.sessions FOR SELECT
  TO authenticated
  USING (public.is_active_admin());

DROP POLICY IF EXISTS "Admins can read breaks" ON public.breaks;
CREATE POLICY "Admins can read breaks"
  ON public.breaks FOR SELECT
  TO authenticated
  USING (public.is_active_admin());

DROP POLICY IF EXISTS "Admins can read own admin_users row" ON public.admin_users;
CREATE POLICY "Admins can read own admin_users row"
  ON public.admin_users FOR SELECT
  TO authenticated
  USING (id = auth.uid() AND is_active = true);

DROP POLICY IF EXISTS "Admins can read admin_actions" ON public.admin_actions;
CREATE POLICY "Admins can read admin_actions"
  ON public.admin_actions FOR SELECT
  TO authenticated
  USING (public.is_active_admin());

DROP POLICY IF EXISTS "Admins can insert admin_actions" ON public.admin_actions;
CREATE POLICY "Admins can insert admin_actions"
  ON public.admin_actions FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_admin() AND admin_user_id = auth.uid());

DROP POLICY IF EXISTS "Admins can read notifications" ON public.notifications;
CREATE POLICY "Admins can read notifications"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (public.is_active_admin());

DROP POLICY IF EXISTS "Admins can update notifications" ON public.notifications;
CREATE POLICY "Admins can update notifications"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- 7. ATOMIC RPC FUNCTIONS

-- 7A. Occupy Seat Atomically using Verified Roll Number
CREATE OR REPLACE FUNCTION public.occupy_seat_atomic(
  p_seat_id UUID,
  p_roll_number TEXT,
  p_recovery_token_hash TEXT,
  p_recovery_code TEXT,
  p_device_fingerprint_hash TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seat public.seats%ROWTYPE;
  v_student public.students%ROWTYPE;
  v_session_id UUID;
  v_clean_roll TEXT;
  v_now TIMESTAMPTZ := NOW();
  v_existing_session_id UUID;
  v_existing_seat TEXT;
BEGIN
  v_clean_roll := upper(trim(p_roll_number));
  IF char_length(v_clean_roll) < 1 OR char_length(v_clean_roll) > 40 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_ROLL', 'message', 'Please enter a valid roll number.');
  END IF;

  -- Lookup student in verified roster
  SELECT * INTO v_student
  FROM public.students
  WHERE upper(roll_number) = v_clean_roll
    AND is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'ROLL_NOT_FOUND',
      'message', 'Roll number "' || v_clean_roll || '" was not found in the hostel library roster.'
    );
  END IF;

  -- Check if student already has an active session (by student_id OR device)
  SELECT id, seat_number_snapshot INTO v_existing_session_id, v_existing_seat
  FROM public.sessions
  WHERE (student_id = v_student.id OR (p_device_fingerprint_hash IS NOT NULL AND device_fingerprint_hash = p_device_fingerprint_hash))
    AND status IN ('WORKING', 'ON_BREAK')
  LIMIT 1;

  IF v_existing_session_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'ALREADY_ACTIVE_SESSION',
      'session_id', v_existing_session_id,
      'message', v_student.full_name || ' already has an active session on Seat ' || v_existing_seat || '.'
    );
  END IF;

  -- Lock the target seat row
  SELECT * INTO v_seat
  FROM public.seats
  WHERE id = p_seat_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'SEAT_NOT_FOUND', 'message', 'Seat does not exist.');
  END IF;

  IF v_seat.status <> 'EMPTY' OR v_seat.current_session_id IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'SEAT_OCCUPIED', 'message', 'Seat ' || v_seat.seat_number || ' is already occupied.');
  END IF;

  -- Create active session
  INSERT INTO public.sessions (
    seat_id,
    seat_number_snapshot,
    student_id,
    student_roll_snapshot,
    student_name_snapshot,
    status,
    recovery_token_hash,
    recovery_code,
    device_fingerprint_hash,
    started_at,
    ist_start_date
  )
  VALUES (
    v_seat.id,
    v_seat.seat_number,
    v_student.id,
    v_student.roll_number,
    v_student.full_name,
    'WORKING',
    p_recovery_token_hash,
    p_recovery_code,
    p_device_fingerprint_hash,
    v_now,
    (v_now AT TIME ZONE 'Asia/Kolkata')::date
  )
  RETURNING id INTO v_session_id;

  -- Update seat state
  UPDATE public.seats
  SET
    status = 'WORKING',
    current_session_id = v_session_id,
    current_occupant_name = v_student.full_name,
    current_occupant_roll = v_student.roll_number,
    current_session_started_at = v_now,
    current_break_started_at = NULL
  WHERE id = v_seat.id;

  RETURN jsonb_build_object(
    'ok', true,
    'session_id', v_session_id,
    'seat_number', v_seat.seat_number,
    'student_name', v_student.full_name,
    'roll_number', v_student.roll_number,
    'started_at', v_now
  );
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', false, 'error', 'CONFLICT', 'message', 'This seat, student, or device already has an active session.');
END;
$$;

-- 7B. Start Break Atomically
CREATE OR REPLACE FUNCTION public.start_break_atomic(
  p_session_id UUID,
  p_recovery_token_hash TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session public.sessions%ROWTYPE;
  v_break_id UUID;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  SELECT * INTO v_session
  FROM public.sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'SESSION_NOT_FOUND', 'message', 'Session not found.');
  END IF;

  IF v_session.recovery_token_hash <> p_recovery_token_hash THEN
    RETURN jsonb_build_object('ok', false, 'error', 'UNAUTHORIZED', 'message', 'Invalid session credentials.');
  END IF;

  IF v_session.status <> 'WORKING' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_STATE', 'message', 'You can only start a break while working.');
  END IF;

  INSERT INTO public.breaks (session_id, started_at)
  VALUES (v_session.id, v_now)
  RETURNING id INTO v_break_id;

  UPDATE public.sessions
  SET
    status = 'ON_BREAK',
    break_count = break_count + 1
  WHERE id = v_session.id;

  UPDATE public.seats
  SET
    status = 'ON_BREAK',
    current_break_started_at = v_now
  WHERE id = v_session.seat_id;

  RETURN jsonb_build_object(
    'ok', true,
    'break_id', v_break_id,
    'started_at', v_now
  );
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', false, 'error', 'BREAK_ALREADY_OPEN', 'message', 'A break is already in progress.');
END;
$$;

-- 7C. End Break Atomically
CREATE OR REPLACE FUNCTION public.end_break_atomic(
  p_session_id UUID,
  p_recovery_token_hash TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session public.sessions%ROWTYPE;
  v_break public.breaks%ROWTYPE;
  v_now TIMESTAMPTZ := NOW();
  v_duration INT;
  v_is_overdue BOOLEAN;
  v_overdue_at TIMESTAMPTZ;
BEGIN
  SELECT * INTO v_session
  FROM public.sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'SESSION_NOT_FOUND', 'message', 'Session not found.');
  END IF;

  IF v_session.recovery_token_hash <> p_recovery_token_hash THEN
    RETURN jsonb_build_object('ok', false, 'error', 'UNAUTHORIZED', 'message', 'Invalid session credentials.');
  END IF;

  IF v_session.status <> 'ON_BREAK' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_STATE', 'message', 'You are not currently on a break.');
  END IF;

  SELECT * INTO v_break
  FROM public.breaks
  WHERE session_id = v_session.id
    AND ended_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'NO_OPEN_BREAK', 'message', 'No active break found.');
  END IF;

  v_duration := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_now - v_break.started_at)))::INT);
  v_overdue_at := v_break.started_at + INTERVAL '45 minutes';
  v_is_overdue := v_now > v_overdue_at;

  UPDATE public.breaks
  SET
    ended_at = v_now,
    duration_seconds = v_duration,
    is_overdue = v_is_overdue,
    overdue_at = CASE WHEN v_is_overdue THEN COALESCE(v_break.overdue_at, v_overdue_at) ELSE NULL END
  WHERE id = v_break.id;

  UPDATE public.sessions
  SET
    status = 'WORKING',
    total_break_seconds = total_break_seconds + v_duration,
    has_overdue_break = has_overdue_break OR v_is_overdue
  WHERE id = v_session.id;

  UPDATE public.seats
  SET
    status = 'WORKING',
    current_break_started_at = NULL
  WHERE id = v_session.seat_id;

  RETURN jsonb_build_object(
    'ok', true,
    'break_id', v_break.id,
    'ended_at', v_now,
    'duration_seconds', v_duration,
    'is_overdue', v_is_overdue
  );
END;
$$;

-- 7D. End Session Atomically
CREATE OR REPLACE FUNCTION public.end_session_atomic(
  p_session_id UUID,
  p_recovery_token_hash TEXT,
  p_ended_by TEXT DEFAULT 'STUDENT',
  p_admin_user_id UUID DEFAULT NULL,
  p_admin_email TEXT DEFAULT NULL,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session public.sessions%ROWTYPE;
  v_open_break public.breaks%ROWTYPE;
  v_now TIMESTAMPTZ := NOW();
  v_extra_break_seconds INT := 0;
  v_total_break INT;
  v_total_session INT;
  v_total_working INT;
  v_is_overdue BOOLEAN := false;
  v_overdue_at TIMESTAMPTZ;
  v_final_status session_status;
BEGIN
  SELECT * INTO v_session
  FROM public.sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'SESSION_NOT_FOUND', 'message', 'Session not found.');
  END IF;

  IF p_ended_by = 'STUDENT' THEN
    IF p_recovery_token_hash IS NULL OR v_session.recovery_token_hash <> p_recovery_token_hash THEN
      RETURN jsonb_build_object('ok', false, 'error', 'UNAUTHORIZED', 'message', 'Invalid session credentials.');
    END IF;
  ELSIF p_ended_by = 'ADMIN' THEN
    IF p_admin_user_id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'error', 'UNAUTHORIZED', 'message', 'Admin identity required.');
    END IF;
    IF p_reason IS NULL OR char_length(trim(p_reason)) < 3 THEN
      RETURN jsonb_build_object('ok', false, 'error', 'REASON_REQUIRED', 'message', 'A reason (min 3 characters) is required when an administrator ends a session.');
    END IF;
  END IF;

  IF v_session.status IN ('COMPLETED', 'ADMIN_TERMINATED') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'ALREADY_ENDED', 'message', 'This session has already ended.');
  END IF;

  SELECT * INTO v_open_break
  FROM public.breaks
  WHERE session_id = v_session.id
    AND ended_at IS NULL
  FOR UPDATE;

  IF FOUND THEN
    v_extra_break_seconds := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_now - v_open_break.started_at)))::INT);
    v_overdue_at := v_open_break.started_at + INTERVAL '45 minutes';
    v_is_overdue := v_now > v_overdue_at;

    UPDATE public.breaks
    SET
      ended_at = v_now,
      duration_seconds = v_extra_break_seconds,
      is_overdue = v_is_overdue,
      overdue_at = CASE WHEN v_is_overdue THEN COALESCE(v_open_break.overdue_at, v_overdue_at) ELSE NULL END
    WHERE id = v_open_break.id;
  END IF;

  v_total_break := v_session.total_break_seconds + v_extra_break_seconds;
  v_total_session := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_now - v_session.started_at)))::INT);
  v_total_working := GREATEST(0, v_total_session - v_total_break);
  v_final_status := CASE WHEN p_ended_by = 'ADMIN' THEN 'ADMIN_TERMINATED' ELSE 'COMPLETED' END;

  UPDATE public.sessions
  SET
    status = v_final_status,
    ended_at = v_now,
    total_session_seconds = v_total_session,
    total_working_seconds = v_total_working,
    total_break_seconds = v_total_break,
    has_overdue_break = has_overdue_break OR v_is_overdue,
    ended_by = p_ended_by,
    admin_termination_reason = CASE WHEN p_ended_by = 'ADMIN' THEN trim(p_reason) ELSE NULL END
  WHERE id = v_session.id;

  IF v_session.seat_id IS NOT NULL THEN
    UPDATE public.seats
    SET
      status = 'EMPTY',
      current_session_id = NULL,
      current_occupant_name = NULL,
      current_occupant_roll = NULL,
      current_session_started_at = NULL,
      current_break_started_at = NULL
    WHERE id = v_session.seat_id;
  END IF;

  IF p_ended_by = 'ADMIN' THEN
    INSERT INTO public.admin_actions (
      admin_user_id,
      admin_email_snapshot,
      action_type,
      seat_id,
      seat_number_snapshot,
      session_id,
      reason,
      metadata
    ) VALUES (
      p_admin_user_id,
      COALESCE(p_admin_email, 'unknown'),
      'END_SESSION',
      v_session.seat_id,
      v_session.seat_number_snapshot,
      v_session.id,
      trim(p_reason),
      jsonb_build_object(
        'student_name', v_session.student_name_snapshot,
        'roll_number', v_session.student_roll_snapshot,
        'total_working_seconds', v_total_working,
        'total_break_seconds', v_total_break
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'session_id', v_session.id,
    'student_name', v_session.student_name_snapshot,
    'roll_number', v_session.student_roll_snapshot,
    'seat_number', v_session.seat_number_snapshot,
    'started_at', v_session.started_at,
    'ended_at', v_now,
    'total_session_seconds', v_total_session,
    'total_working_seconds', v_total_working,
    'total_break_seconds', v_total_break,
    'break_count', v_session.break_count,
    'status', v_final_status
  );
END;
$$;

-- 7E. Server-Side Overdue Break Detection
CREATE OR REPLACE FUNCTION public.detect_overdue_breaks()
RETURNS TABLE (
  notification_id UUID,
  session_id UUID,
  seat_number TEXT,
  student_name TEXT,
  started_at TIMESTAMPTZ,
  overdue_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec RECORD;
  v_notif_id UUID;
BEGIN
  FOR v_rec IN
    SELECT
      b.id AS break_id,
      b.session_id,
      b.started_at,
      b.started_at + INTERVAL '45 minutes' AS threshold_at,
      s.seat_id,
      s.seat_number_snapshot,
      s.student_name_snapshot
    FROM public.breaks b
    JOIN public.sessions s ON s.id = b.session_id
    WHERE b.ended_at IS NULL
      AND s.status = 'ON_BREAK'
      AND NOW() > (b.started_at + INTERVAL '45 minutes')
      AND b.is_overdue = false
  LOOP
    UPDATE public.breaks
    SET
      is_overdue = true,
      overdue_at = v_rec.threshold_at
    WHERE id = v_rec.break_id;

    UPDATE public.sessions
    SET has_overdue_break = true
    WHERE id = v_rec.session_id;

    INSERT INTO public.notifications (
      type,
      session_id,
      break_id,
      seat_id,
      seat_number_snapshot,
      student_name_snapshot,
      message
    )
    VALUES (
      'OVERDUE_BREAK',
      v_rec.session_id,
      v_rec.break_id,
      v_rec.seat_id,
      v_rec.seat_number_snapshot,
      v_rec.student_name_snapshot,
      v_rec.student_name_snapshot || ' (Seat ' || v_rec.seat_number_snapshot || ') exceeded the 45-minute break limit.'
    )
    ON CONFLICT (break_id, type) WHERE break_id IS NOT NULL DO NOTHING
    RETURNING id INTO v_notif_id;

    IF v_notif_id IS NOT NULL THEN
      notification_id := v_notif_id;
      session_id := v_rec.session_id;
      seat_number := v_rec.seat_number_snapshot;
      student_name := v_rec.student_name_snapshot;
      started_at := v_rec.started_at;
      overdue_at := v_rec.threshold_at;
      RETURN NEXT;
    END IF;
  END LOOP;
END;
$$;

-- 8. REALTIME PUBLICATION
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'seats'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.seats;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END $$;

-- 9. SEED 57 SEATS FROM FLOOR PLAN (601 - 657)
INSERT INTO public.seats (seat_number, display_order)
SELECT gs::text, gs - 600
FROM generate_series(601, 657) AS gs
ON CONFLICT (seat_number) DO NOTHING;
