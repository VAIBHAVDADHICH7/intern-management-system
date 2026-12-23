import { useState, useEffect } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'

export default function InternsPage({
  navigate,
}: {
  navigate: any
}) {
  const [interns, setInterns] = useState<any[]>([])
  const { user } = useAuthState()
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [isSendingWelcomeEmail, setIsSendingWelcomeEmail] = useState(false)

  // Fetch interns
  useEffect(() => {
    fetchInterns()
  }, [])

  const fetchInterns = async () => {
    const { data, error } = await supabase.from('interns').select('*')
    if (error) throw error
    setInterns(data as any[])
  }

  // Create intern mutation
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    const { error } = await supabase
      .from('interns')
      .insert([{ name, email, status: 'active' }])
    if (error) throw error
    fetchInterns()
    setName('')
    setEmail('')

    // Send welcome email to the new intern
    if (email) {
      setIsSendingWelcomeEmail(true)
      try {
        await sendWelcomeEmail({ email, name })
      } catch (err) {
        console.error('Failed to send welcome email:', err)
      } finally {
        setIsSendingWelcomeEmail(false)
      }
    }
  }

  // Delete intern
  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('interns').delete().eq('id', id)
    if (error) throw error
    fetchInterns()
  }

  // Edit intern
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editEmail, setEditEmail] = useState('')

  const handleEdit = async (id: string, newName: string, newEmail: string) => {
    const { error } = await supabase
      .from('interns')
      .update({ name: newName, email: newEmail })
      .eq('id', id)
    if (error) throw error
    fetchInterns()
    setEditingId(null)
  }

  // Send welcome email mutation
  const { mutate: sendWelcomeEmail, isPending: isSendingWelcomeEmailMutation } = useMutation({
    mutationFn: async ({ email, name }: { email: string; name: string }) => {
      const { data, error } = await supabase.functions.invoke('send-welcome-email', {
        body: { email, name }
      })
      if (error) throw error
      return data
    }
  })

  return (
    <div className="interns-page min-h-screen">
      <div className="max-w-7xl mx-auto p-6">
        <header className="mb-8">
          <h1 className="text-3xl font-bold">Manage Interns</h1>
          <p className="text-gray-600 mt-2">Add, edit, or remove interns from the system</p>
        </header>

        {/* Add Intern Form */}
        <div className="bg-white rounded-lg p-6 shadow mb-8">
          <h2 className="text-lg font-medium mb-4">Add New Intern</h2>
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2">Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full p-2 border rounded"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Email</label>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full p-2 border rounded"
                type="email"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full py-2 bg-blue-600 text-white rounded"
            >
              Add Intern
            </button>
            {isSendingWelcomeEmail && <p className="mt-2 text-sm text-blue-600">Sending welcome email...</p>}
          </form>
        </div>

        {/* Interns Table */}
        <div className="bg-white rounded-lg p-6 shadow">
          <h2 className="text-lg font-medium mb-4">Interns List</h2>
          {interns.length === 0 ? (
            <p className="text-gray-500">No interns found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full collapse">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left p-2 font-medium">Name</th>
                    <th className="text-left p-2 font-medium">Email</th>
                    <th className="text-left p-2 font-medium">Status</th>
                    <th className="text-left p-2 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {interns.map((intern: any) => (
                    <tr key={intern.id} className="border-b border-gray-200 hover:bg-gray-50">
                      <td className="p-2 font-medium">{intern.name}</td>
                      <td className="p-2">{intern.email}</td>
                      <td className="p-2">
                        <span
                          className={`inline-block px-2 py-1 rounded text-xs ${intern.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'}`}
                        >
                          {intern.status}
                        </span>
                      </td>
                      <td className="p-2">
                        <button
                          onClick={() => setEditingId(intern.id)}
                          className="underline text-blue-600 cursor-pointer mr-2"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDelete(intern.id)}
                          className="underline text-red-600 cursor-pointer"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Edit Form (modal-like) */}
          {editingId && (
            <div className="mt-4">
              <h3 className="text-sm font-medium mb-3">Edit Intern</h3>
              <form
                onSubmit={
                  handleEdit
                    ? (e: React.FormEvent) => {
                        e.preventDefault()
                        if (editingId && editName && editEmail) {
                          handleEdit(editingId, editName, editEmail)
                        }
                      }
                    : null}
                }
                className="space-y-3"
              >
                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full p-2 border rounded"
                  required
                  defaultValue={interns.find((i: any) => i.id === editingId)?.name || ''}
                />
                <input
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full p-2 border rounded"
                  type="email"
                  required
                  defaultValue={interns.find((i: any) => i.id === editingId)?.email || ''}
                />
                <button
                  type="submit"
                  className="py-2 bg-blue-600 text-white rounded"
                >
                  Update
                </button>
                <button
                  onClick={() => setEditingId(null)}
                  className="py-2 bg-gray-200 text-gray-700 rounded ml-2"
                >
                  Cancel
                </button>
              </form>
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