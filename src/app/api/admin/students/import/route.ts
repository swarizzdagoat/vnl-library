import { NextResponse } from "next/server";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { rollNumberSchema, sanitizeText, studentNameSchema } from "@/lib/security";

interface RawStudentEntry {
  roll_number?: string;
  rollNumber?: string;
  roll?: string;
  name?: string;
  full_name?: string;
  fullName?: string;
}

export async function POST(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const list: RawStudentEntry[] = Array.isArray(body)
      ? body
      : Array.isArray(body?.students)
        ? body.students
        : [];

    if (list.length === 0) {
      return NextResponse.json(
        { error: "Provide a JSON array of students with roll_number and name." },
        { status: 400 }
      );
    }

    const validRows: {
      roll_number: string;
      full_name: string;
      normalized_name: string;
      is_active: boolean;
    }[] = [];

    for (const item of list) {
      const rawRoll = item.roll_number ?? item.rollNumber ?? item.roll ?? "";
      const rawName = item.name ?? item.full_name ?? item.fullName ?? "";

      const parsedRoll = rollNumberSchema.safeParse(String(rawRoll));
      const parsedName = studentNameSchema.safeParse(sanitizeText(String(rawName)));
      if (!parsedRoll.success || !parsedName.success) continue;

      validRows.push({
        roll_number: parsedRoll.data.toUpperCase(),
        full_name: parsedName.data,
        normalized_name: parsedName.data.toLowerCase(),
        is_active: true,
      });
    }

    if (validRows.length === 0) {
      return NextResponse.json(
        { error: "No valid student entries found in JSON." },
        { status: 400 }
      );
    }

    const service = createServiceRoleClient();
    const { error } = await service
      .from("students")
      .upsert(validRows, { onConflict: "roll_number" });

    if (error) {
      return NextResponse.json(
        { error: `Failed to import students: ${error.message}` },
        { status: 500 }
      );
    }

    await service.from("admin_actions").insert({
      admin_user_id: auth.admin.id,
      admin_email_snapshot: auth.admin.email,
      action_type: "IMPORT_STUDENTS",
      reason: `Imported/updated ${validRows.length} student roll-number records via JSON.`,
      metadata: { count: validRows.length },
    });

    return NextResponse.json({
      ok: true,
      importedCount: validRows.length,
    });
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }
}
