import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

interface InternMetrics {
  total: number
  active: number
  graduated: number
}

interface TaskStats {
  total: number
  open: number
  inProgress: number
  completed: number
}

interface SubmissionStats {
  total: number
  graded: number
  pending: number
}

export default function Dashboard() {
  const [view, setView] = useState<'interns' | 'tasks' | 'submissions'>('interns')
  const { data: interns = [] } = useQuery({
    queryKey: ['dashboard-interns'],
    queryFn: async () => {
      const { data, error } = await supabase.from('interns').select('*')
      if (error) throw error
      return data
    },
  })
  const { data: tasks = [] } = useQuery({
    queryKey: ['dashboard-tasks'],
    queryFn: async () => {
      const { data, error } = await supabase.from('tasks').select('*')
      if (error) throw error
      return data
    },
  })
  const { data: submissions = [] } = useQuery({
    queryKey: ['dashboard-submissions'],
    queryFn: async () => {
      const { data, error } = await supabase.from('submissions').select('*')
      if (error) throw error
      return data
    },
  })

  // Compute metrics
  const metrics = {
    interns: {
      total: interns.length,
      active: interns.filter((i: any) => i.status === 'active').length,
      graduated: interns.filter((i: any) => i.status === 'graduated').length,
    } as InternMetrics,

    tasks: {
      total: tasks.length,
      open: tasks.filter((t: any) => t.status === 'open').length,
      inProgress: tasks.filter((t: any) => t.status === 'in-progress').length,
      completed: tasks.filter((t: any) => t.status === 'completed').length,
    } as TaskStats,

    submissions: {
      total: submissions.length,
      graded: submissions.filter((s: any) => s.graded).length,
      pending: submissions.filter((s: any) => !s.graded).length,
    } as SubmissionStats,
  } as const

  const handleViewChange = (view: 'interns' | 'tasks' | 'submissions') => {
    setView(view)
  }

  return (
    <div className="dashboard min-h-screen bg-gray-50">
      <header className="bg-white border-b shadow">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <h1 className="text-3xl font-bold">Dashboard</h1>
          <div className="flex items-center gap-4 text-sm text-gray-600">
            <span>Welcome!</span>
            <button
              onClick={() => supabase.auth.signOut()}
              className="hidden sm:inline-block py-1 px-3 bg-red-100 text-red-800 rounded"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6">
        {/* Metrics Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
          {/* Interns Card */}
          <div className="bg-white rounded-lg p-6 shadow-sm">
            <h3 className="text-semibold">{metrics.interns.total} Interns</h3>
            <p className="text-gray-500">Active: {metrics.interns.active}</p>
            <p className="text-gray-500">Graduated: {metrics.interns.graduated}</p>
          </div>

          {/* Tasks Card */}
          <div className="bg-white rounded-lg p-6 shadow-sm">
            <h3 className="text-semibold">{metrics.tasks.total} Tasks</h3>
            <p className="text-gray-500">Open: {metrics.tasks.open}</p>
            <p className="text-gray-500">In Progress: {metrics.tasks.inProgress}</p>
            <p className="text-gray-500">Completed: {metrics.tasks.completed}</p>
          </div>

          {/* Submissions Card */}
          <div className="bg-white rounded-lg p-6 shadow-sm">
            <h3 className="text-semibold">{metrics.submissions.total} Submissions</h3>
            <p className="text-gray-500">Graded: {metrics.submissions.graded}</p>
            <p className="text-gray-500">Pending: {metrics.submissions.pending}</p>
          </div>
        </div>

        {/* View Tabs */}
        <div className="grid grid-cols-3 gap-2 mb-8">
          <button
            onClick={() => handleViewChange('interns')}
            className={`px-4 py-2 rounded ${view === 'interns' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700'}`}
          >
            Interns
          </button>
          <button
            onClick={() => handleViewChange('tasks')}
            className={`px-4 py-2 rounded ${view === 'tasks' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700'}`}
          >
            Tasks
          </button>
          <button
            onClick={() => handleViewChange('submissions')}
            className={`px-4 py-2 rounded ${view === 'submissions' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700'}`}
          >
            Submissions
          </button>
        </div>

        {/* Content based on view */}
        {view === 'interns' && (
          <div className="bg-white rounded-lg p-6 shadow-sm">
            <h2 className="text-xl font-bold mb-4">Interns Overview</h2>
            <ul className="space-y-3">
              {interns.map((intern: any) => (
                <li key={intern.id} className="flex items-center justify-between">
                  <span className="font-medium">{intern.name}</span>
                  <span className="text-sm text-gray-500">{intern.email}</span>
                </li>
              ))}
              {interns.length === 0 && <p className="text-gray-500">No interns found.</p>}
            </ul>
          </div>
        )}

        {view === 'tasks' && (
          <div className="bg-white rounded-lg p-6 shadow-sm">
            <h2 className="text-xl font-bold mb-4">Tasks Overview</h2>
            <ul className="space-y-3">
              {tasks.map((task: any) => (
                <li key={task.id} className="flex items-center justify-between">
                  <span className="font-medium">{task.title}</span>
                  <span className="text-sm text-gray-500">{task.status}</span>
                </li>
              ))}
              {tasks.length === 0 && <p className="text-gray-500">No tasks found.</p>}
            </ul>
          </div>
        )}

        {view === 'submissions' && (
          <div className="bg-white rounded-lg p-6 shadow-sm">
            <h2 className="text-xl font-bold mb-4">Submissions Overview</h2>
            <ul className="space-y-3">
              {submissions.map((submission: any) => (
                <li key={submission.id} className="flex items-center justify-between">
                  <span className="font-medium">
                    {submission.interns?.name || 'Unknown intern'}
                  </span>
                  <span className="text-sm text-gray-500">
                    {submission.graded ? 'Graded' : 'Pending'}
                  </span>
                </li>
              ))}
              {submissions.length === 0 && <p className="text-gray-500">No submissions found.</p>}
            </ul>
          </div>
        )}
      </main>
    </div>
  )
}