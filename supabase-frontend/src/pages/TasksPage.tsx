import { useState, useEffect } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

export default function TasksPage({
  navigate,
}: {
  navigate: any
}) {
  const [tasks, setTasks] = useState<any[]>([])
  const { user } = useAuthState()
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [selectedIntern, setSelectedIntern] = useState<any>(null)
  const [internName, setInternName] = useState('')
  const [internEmail, setInternEmail] = useState('')
  const [interns, setInterns] = useState<any[]>([])

  // Fetch tasks and interns
  const { data: tasksData, refetch } = useQuery({
    queryKey: ['tasks'],
    queryFn: async () => {
      const { data, error } = await supabase.from('tasks').select('*')
      if (error) throw error
      return data as any[]
    },
  })

  useEffect(() => {
    setTasks(tasksData || [])
  }, [tasksData])

  // Fetch interns
  useEffect(() => {
    fetchInterns()
  }, [])

  const fetchInterns = async () => {
    const { data, error } = await supabase.from('interns').select('*')
    if (error) throw error
    setInterns(data as any[])
  }

  // Create task mutation
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    const { error } = await supabase
      .from('tasks')
      .insert([{ title, description, assigned_to: user, due_date: null, status: 'open' }])
    if (error) throw error
    refetch()
    setTitle('')
    setDescription('')

    // Send welcome email to the selected intern
    if (selectedIntern && internEmail && internName) {
      try {
        await sendAssignmentEmail({
          internEmail,
          internName,
          taskTitle: title,
          taskDescription: description,
          dueDate: ''
        })
      } catch (err) {
        console.error('Failed to send assignment email:', err)
      }
    }
  }

  // Update task status
  const handleUpdateStatus = async (taskId: string, newStatus: string) => {
    const { error } = await supabase
      .from('tasks')
      .update({ status: newStatus })
      .eq('id', taskId)
    if (error) throw error
    refetch()
  }

  // Delete task
  const handleDelete = async (taskId: string) => {
    const { error } = await supabase.from('tasks').delete().eq('id', taskId)
    if (error) throw error
    refetch()
  }

  // Send task assignment email mutation
  const { mutate: sendAssignmentEmail, isPending: isSendingEmail } = useMutation({
    mutationFn: async ({ internEmail, internName, taskTitle, taskDescription, dueDate }: {
      internEmail: string
      internName: string
      taskTitle: string
      taskDescription: string
      dueDate: string
    }) => {
      const { data, error } = await supabase.functions.invoke('send-task-assignment-email', {
        body: { internEmail, internName, taskTitle, taskDescription, dueDate }
      })
      if (error) throw error
      return data
    }
  })

  return (
    <div className="tasks-page min-h-screen">
      <div className="max-w-7xl mx-auto p-6">
        <header className="mb-8">
          <h1 className="text-3xl font-bold">Manage Tasks</h1>
          <p className="text-gray-600 mt-2">Assign and track tasks for interns</p>
        </header>

        {/* Add Task Form */}
        <div className="bg-white rounded-lg p-6 shadow mb-8">
          <h2 className="text-lg font-medium mb-4">Assign New Task</h2>
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2">Title</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full p-2 border rounded"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Description</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full p-2 border rounded resize-y"
                rows={3}
              ></textarea>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Assigned Intern</label>
              <select
                value={selectedIntern?.name || ''}
                onChange={(e) => {
                  const intern = interns.find((i: any) => i.name === e.target.value)
                  if (intern) {
                    setSelectedIntern(intern)
                    setInternName(intern.name)
                    setInternEmail(intern.email)
                  } else {
                    setSelectedIntern(null)
                    setInternName('')
                    setInternEmail('')
                  }
                }}
                className="w-full p-2 border rounded"
              >
                <option value="">Select an intern</option>
                {interns.map((intern: any) => (
                  <option key={intern.id} value={intern.name}>
                    {intern.name} ({intern.email})
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="w-full py-2 bg-blue-600 text-white rounded">
              Assign Task
            </button>
            {isSendingEmail && <p className="mt-2 text-sm text-blue-600">Sending email...</p>}
          </form>
        </div>

        {/* Tasks Table */}
        <div className="bg-white rounded-lg p-6 shadow">
          <h2 className="text-lg font-medium mb-4">Tasks List</h2>
          {tasks.length === 0 ? (
            <p className="text-gray-500">No tasks found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full collapse">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left p-2 font-medium">Title</th>
                    <th className="text-left p-2 font-medium">Assigned To</th>
                    <th className="text-left p-2 font-medium">Status</th>
                    <th className="text-left p-2 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((task: any) => (
                    <tr key={task.id} className="border-b border-gray-200 hover:bg-gray-50">
                      <td className="p-2 font-medium">{task.title}</td>
                      <td className="p-2">
                        {task.assigned_to ? (
                          <span>{task.interns?.name || 'Unknown'}</span>
                        ) : (
                          <span className="text-gray-500">Unassigned</span>
                        )}
                      </td>
                      <td className="p-2">
                        <span
                          className={`inline-block px-2 py-1 rounded text-xs ${task.status === 'open' ? 'bg-blue-100 text-blue-800' : task.status === 'in-progress' ? 'bg-yellow-100 text-yellow-800' : 'bg-green-100 text-green-800'}`}
                        >
                          {task.status}
                        </span>
                      </td>
                      <td className="p-2">
                        <button
                          onClick={() => handleUpdateStatus(task.id, 'in-progress')}
                          className="underline text-yellow-600 cursor-pointer mr-2"
                        >
                          In Progress
                        </button>
                        <button
                          onClick={() => handleUpdateStatus(task.id, 'completed')}
                          className="underline text-green-600 cursor-pointer"
                        >
                          Completed
                        </button>
                        <button
                          onClick={() => handleDelete(task.id)}
                          className="underline text-red-600 cursor-pointer"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// Helper hook for auth state
function useAuthState() {
  const [user, setUser] = useState<string | null>(null)
  const [session, setSession] = useState<any>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setUser(data.session?.user?.id ?? null)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session)
      setUser(session?.user?.id ?? null)
    })

    return () => subscription.unsubscribe()
  }, [])

  return { user, session }
}