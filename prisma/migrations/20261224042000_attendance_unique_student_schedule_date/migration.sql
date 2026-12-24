-- Prevent duplicate attendance rows when concurrent requests check in the same student.
CREATE UNIQUE INDEX "attendance_student_id_schedule_attendance_date_key"
ON "attendance"("student_id", "schedule", "attendance_date");
