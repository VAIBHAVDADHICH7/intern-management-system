import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCircledIcon, ClockIcon, ReloadIcon } from '@radix-ui/react-icons'
import { supabase } from '../lib/supabase'
import { attendanceNoteSchema } from '../lib/validation'
import type { AttendanceLog, Intern } from '../types/database'
import { StatusBadge } from './StatusBadge'

interface ShiftCheckInCardProps {
  intern: Intern
  activeShift: AttendanceLog | null
  onStatusChange?: (message: string, variant?: 'success' | 'error') => void
}

function formatDurationSince(isoStart: string, nowMs: number): string {
  const diffMs = Math.max(0, nowMs - new Date(isoStart).getTime())
  const totalMinutes = Math.floor(diffMs / 60000)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) return `${minutes}m`
  return `${hours}h ${minutes}m`
}

export function ShiftCheckInCard({
  intern,
  activeShift,
  onStatusChange,
}: ShiftCheckInCardProps) {
  const queryClient = useQueryClient()
  const [note, setNote] = useState('')
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (!activeShift) return
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 30000)
    return () => window.clearInterval(timer)
  }, [activeShift])

  const checkInMutation = useMutation({
    mutationFn: async (checkInNote: string | null) => {
      const todayDate = new Date().toISOString().slice(0, 10)
      const { error } = await supabase.from('attendance_logs').insert([
        {
          intern_id: intern.id,
          work_date: todayDate,
          checked_in_at: new Date().toISOString(),
          check_in_note: checkInNote,
          status: 'checked-in',
        },
      ])
      if (error) throw error
    },
    onSuccess: () => {
      setNote('')
      void queryClient.invalidateQueries({ queryKey: ['intern-attendance'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-attendance'] })
      onStatusChange?.('Checked in successfully. Have a productive shift!', 'success')
    },
    onError: (err) => {
      onStatusChange?.(
        err instanceof Error ? err.message : 'Check-in failed.',
        'error'
      )
    },
  })

  const checkOutMutation = useMutation({
    mutationFn: async (payload: { shiftId: string; checkOutNote: string | null }) => {
      const { error } = await supabase
        .from('attendance_logs')
        .update({
          checked_out_at: new Date().toISOString(),
          check_out_note: payload.checkOutNote,
          status: 'checked-out',
        })
        .eq('id', payload.shiftId)
      if (error) throw error
    },
    onSuccess: () => {
      setNote('')
      void queryClient.invalidateQueries({ queryKey: ['intern-attendance'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-attendance'] })
      onStatusChange?.('Checked off for the day. Shift logged!', 'success')
    },
    onError: (err) => {
      onStatusChange?.(
        err instanceof Error ? err.message : 'Check-off failed.',
        'error'
      )
    },
  })

  const handleAction = () => {
    const parsed = attendanceNoteSchema.safeParse({ note: note || undefined })
    if (!parsed.success) {
      onStatusChange?.(
        parsed.error.issues[0]?.message ?? 'Invalid note.',
        'error'
      )
      return
    }

    const cleanNote = parsed.data.note || null
    if (activeShift) {
      checkOutMutation.mutate({ shiftId: activeShift.id, checkOutNote: cleanNote })
    } else {
      checkInMutation.mutate(cleanNote)
    }
  }

  const isBusy = checkInMutation.isPending || checkOutMutation.isPending

  return (
    <div className="shift-card">
      <div className="shift-card-top">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className={`kpi-emblem ${activeShift ? 'is-emerald' : 'is-teal'}`}>
            <ClockIcon width={20} height={20} />
          </span>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="card-title">Daily Attendance</span>
              <StatusBadge value={activeShift ? 'checked-in' : 'checked-out'} />
            </div>
            <p className="card-subtitle">
              {activeShift
                ? `Checked in at ${new Date(activeShift.checked_in_at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })} · Elapsed ${formatDurationSince(activeShift.checked_in_at, nowMs)}`
                : 'Check in when you start your shift and check off when wrapping up'}
            </p>
          </div>
        </div>
      </div>

      {activeShift?.check_in_note && (
        <div className="shift-note-preview">
          <strong>Check-in plan:</strong> {activeShift.check_in_note}
        </div>
      )}

      <div className="shift-controls">
        <input
          type="text"
          className="input"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={
            activeShift
              ? 'Optional wrap-up note (what you completed or blockers)...'
              : "Optional standup note (today's focus)..."
          }
          aria-label="Attendance shift note"
        />
        <button
          type="button"
          disabled={isBusy}
          onClick={handleAction}
          className={`btn ${activeShift ? 'btn-danger-outline' : 'btn-primary'}`}
        >
          {isBusy ? (
            <>
              <ReloadIcon className="spin" /> Updating...
            </>
          ) : activeShift ? (
            <>
              <CheckCircledIcon /> Check Off
            </>
          ) : (
            <>
              <ClockIcon /> Check In
            </>
          )}
        </button>
      </div>
    </div>
  )
}
