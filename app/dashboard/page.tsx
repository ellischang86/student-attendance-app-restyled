'use client';

import { useEffect, useState } from 'react';

type Student = {
  student_id: number;
  full_name: string;
  nickname: string;
  birthdate: string;
  address: string;
  active_nlk: number;
  class_id: number | null;
  class_name: string | null;
};

export default function Dashboard() {
  const [birthdayStudents, setBirthdayStudents] = useState<Student[]>([]);
  const [currentWeekBirthdays, setCurrentWeekBirthdays] = useState<Set<number>>(new Set());

  // Get students with birthdays this month
  useEffect(() => {
    const getStudentsWithBirthdays = async () => {
      try {
        const response = await fetch('/api/students');
        const students: Student[] = await response.json();

        const now = new Date();
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();

        // Filter students with birthdays in the current month
        const birthdaysThisMonth = students.filter((student) => {
          if (!student.birthdate) return false;
          const birthDate = new Date(student.birthdate);
          return birthDate.getMonth() === currentMonth;
        });

        // Sort by day of month (descending)
        birthdaysThisMonth.sort((a, b) => {
          const dayA = new Date(a.birthdate).getDate();
          const dayB = new Date(b.birthdate).getDate();
          return dayB - dayA;
        });

        // Determine current week (Monday to Sunday)
        const today = new Date();
        const day = today.getDay();
        const diff = today.getDate() - day + (day === 0 ? -6 : 1); // Adjust when day is Sunday
        const monday = new Date(today.setDate(diff));
        const sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);

        const currentWeekIds = new Set<number>();
        birthdaysThisMonth.forEach((student) => {
          const birthDate = new Date(student.birthdate);
          const birthMonth = birthDate.getMonth();
          const birthDay = birthDate.getDate();

          // Create date for this year
          const birthdayThisYear = new Date(currentYear, birthMonth, birthDay);

          if (birthdayThisYear >= monday && birthdayThisYear <= sunday) {
            currentWeekIds.add(student.student_id);
          }
        });

        setBirthdayStudents(birthdaysThisMonth);
        setCurrentWeekBirthdays(currentWeekIds);
      } catch (error) {
        console.error('Error fetching students:', error);
      }
    };

    getStudentsWithBirthdays();
  }, []);

  return (
    <>
      <div className="page-shell dashboard-page" style={{ paddingTop: 0 }}>
        <div className="container pt-0 pb-2">
          {/* Birthday Table */}
          {birthdayStudents.length > 0 && (
            <div>
              <h3 className="mb-1" style={{ fontSize: '1.3rem', marginTop: 0, paddingTop: 0 }}>🎂 Birthdays This Month</h3>
              <div className="card dashboard-birthday-table">
                <div className="table-responsive">
                  <table className="table table-hover mb-0">
                    <thead>
                      <tr style={{ backgroundColor: 'var(--bg)' }}>
                        <th style={{ borderBottom: '2px solid var(--border)', padding: '12px 16px' }}>Nickname</th>
                        <th style={{ borderBottom: '2px solid var(--border)', padding: '12px 16px' }}>Full Name</th>
                        <th style={{ borderBottom: '2px solid var(--border)', padding: '12px 16px' }}>Birthday (Age)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {birthdayStudents.map((student) => {
                        const isCurrentWeek = currentWeekBirthdays.has(student.student_id);
                        const birthDate = new Date(student.birthdate);
                        const currentYear = new Date().getFullYear();
                        const birthYear = birthDate.getFullYear();
                        const age = currentYear - birthYear;
                        const birthdayString = birthDate.toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        });

                        return (
                          <tr
                            key={student.student_id}
                            style={{
                              backgroundColor: isCurrentWeek ? 'var(--accent-light)' : 'transparent',
                              borderBottom: '1px solid var(--border)',
                              fontWeight: isCurrentWeek ? '600' : '400',
                            }}
                          >
                            <td style={{ padding: '12px 16px', color: isCurrentWeek ? 'var(--accent-dark)' : 'inherit' }}>
                              {student.nickname || '—'}
                            </td>
                            <td style={{ padding: '12px 16px', color: isCurrentWeek ? 'var(--accent-dark)' : 'inherit' }}>
                              {student.full_name}
                            </td>
                            <td style={{ padding: '12px 16px', color: isCurrentWeek ? 'var(--accent-dark)' : 'inherit' }}>
                              {birthdayString} {isCurrentWeek && '🎉'}
                              {age > 0 && <span> ({age} years)</span>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
