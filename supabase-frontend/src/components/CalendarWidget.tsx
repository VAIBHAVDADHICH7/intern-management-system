import { useMemo, useState } from 'react'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DoubleArrowLeftIcon,
  DoubleArrowRightIcon,
} from '@radix-ui/react-icons'
import type { Task } from '../types/database'

interface CalendarWidgetProps {
  tasks: Task[]
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

function toDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function CalendarWidget({ tasks }: CalendarWidgetProps) {
  const [today] = useState(() => new Date())
  const [cursorMonth, setCursorMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  )
  const [selectedDate, setSelectedDate] = useState<Date>(today)

  const dueMap = useMemo(() => {
    const map = new Map<string, Task[]>()
    for (const task of tasks) {
      if (!task.due_date) continue
      const key = task.due_date.slice(0, 10)
      const list = map.get(key) ?? []
      list.push(task)
      map.set(key, list)
    }
    return map
  }, [tasks])

  const cells = useMemo(() => {
    const year = cursorMonth.getFullYear()
    const month = cursorMonth.getMonth()
    const firstOfMonth = new Date(year, month, 1)
    // Monday-first offset: Sun (0) -> 6, Mon (1) -> 0 ... Sat (6) -> 5
    const startOffset = (firstOfMonth.getDay() + 6) % 7
    const gridStart = new Date(year, month, 1 - startOffset)

    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + index
      )
      return {
        date,
        key: toDateKey(date),
        isCurrentMonth: date.getMonth() === month,
      }
    })
  }, [cursorMonth])

  const todayKey = toDateKey(today)
  const selectedKey = toDateKey(selectedDate)
  const selectedDueTasks = dueMap.get(selectedKey) ?? []

  const monthHeading = cursorMonth.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  })

  const selectedLabel = selectedDate.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const shiftMonth = (delta: number) => {
    setCursorMonth(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1)
    )
  }

  return (
    <section className="calendar-card" aria-label="Program calendar">
      <div className="cal-header">
        <div className="cal-nav-group">
          <button
            type="button"
            className="cal-nav-btn"
            onClick={() => shiftMonth(-12)}
            aria-label="Previous year"
            title="Previous year"
          >
            <DoubleArrowLeftIcon />
          </button>
          <button
            type="button"
            className="cal-nav-btn"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            title="Previous month"
          >
            <ChevronLeftIcon />
          </button>
        </div>

        <h2 className="cal-month-title">{monthHeading}</h2>

        <div className="cal-nav-group">
          <button
            type="button"
            className="cal-nav-btn"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            title="Next month"
          >
            <ChevronRightIcon />
          </button>
          <button
            type="button"
            className="cal-nav-btn"
            onClick={() => shiftMonth(12)}
            aria-label="Next year"
            title="Next year"
          >
            <DoubleArrowRightIcon />
          </button>
        </div>
      </div>

      <div className="cal-weekdays" aria-hidden="true">
        {WEEKDAYS.map((day, idx) => (
          <div key={idx} className="cal-weekday">
            {day}
          </div>
        ))}
      </div>

      <div className="cal-grid" role="grid" aria-label={monthHeading}>
        {cells.map((cell) => {
          const isToday = cell.key === todayKey
          const isSelected = cell.key === selectedKey
          const hasDue = (dueMap.get(cell.key)?.length ?? 0) > 0

          const classes = [
            'cal-day',
            !cell.isCurrentMonth ? 'is-outside' : '',
            isToday ? 'is-today' : '',
            isSelected ? 'is-selected' : '',
          ]
            .filter(Boolean)
            .join(' ')

          return (
            <button
              key={cell.key}
              type="button"
              className={classes}
              onClick={() => setSelectedDate(cell.date)}
              aria-label={cell.date.toDateString()}
              aria-pressed={isSelected}
            >
              <span>{cell.date.getDate()}</span>
              {hasDue && <span className="cal-due-dot" aria-hidden="true" />}
            </button>
          )
        })}
      </div>

      <div className="cal-footer">
        <span className="cal-selected-date">{selectedLabel}</span>
        <span
          className={`cal-due-pill ${selectedDueTasks.length > 0 ? 'has-tasks' : ''}`}
        >
          {selectedDueTasks.length > 0
            ? `${selectedDueTasks.length} task${selectedDueTasks.length === 1 ? '' : 's'} due`
            : 'No deadlines'}
        </span>
      </div>
    </section>
  )
}
