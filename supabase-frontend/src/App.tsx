import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from './lib/supabase'
import Dashboard from './pages/Dashboard'
import InternsPage from './pages/InternsPage'
import TasksPage from './pages/TasksPage'
import LoginPage from './pages/LoginPage'

function App() {
  const [authenticated, setAuthenticated] = useState(false)
  const [section, setSection] = useState<'dashboard' | 'interns' | 'tasks' | 'submissions'>('dashboard')
  const navigate = useNavigate()

  // Check auth state on mount
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        setAuthenticated(true)
      } else {
        setAuthenticated(false)
      }
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        setAuthenticated(true)
      } else {
        setAuthenticated(false)
        navigate('/login')
      }
    })

    return () => subscription.unsubscribe()
  }, [navigate])

  if (!authenticated) {
    return (
      <LoginPage
        navigate={navigate}
        onLogin={() => setAuthenticated(true)}
        onSignup={() => setAuthenticated(true)}
      />
    )
  }

  return (
    <div className="app">
      <nav className="bg-white border-b shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <span className="text-xl font-bold">Intern Management System</span>
          <div className="flex gap-4 text-sm text-gray-600">
            <button
              onClick={() => setSection('dashboard')}
              className={`px-4 py-2 rounded ${section === 'dashboard' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700'}`}
            >
              Dashboard
            </button>
            <button
              onClick={() => setSection('interns')}
              className={`px-4 py-2 rounded ${section === 'interns' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700'}`}
            >
              Interns
            </button>
            <button
              onClick={() => setSection('tasks')}
              className={`px-4 py-2 rounded ${section === 'tasks' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700'}`}
            >
              Tasks
            </button>
            <button
              onClick={() => setSection('submissions')}
              className={`px-4 py-2 rounded ${section === 'submissions' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700'}`}
            >
              Submissions
            </button>
            <button
              onClick={() => supabase.auth.signOut()}
              className="hidden sm:inline-block py-1 px-3 bg-red-100 text-red-800 rounded"
            >
              Sign Out
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto p-6">
        {section === 'dashboard' && <Dashboard navigate={navigate} />}
        {section === 'interns' && <InternsPage navigate={navigate} />}
        {section === 'tasks' && <TasksPage navigate={navigate} />}
        {section === 'submissions' && <LoginPage navigate={navigate} onLogin={() => setSection('submissions')} onSignup={() => {}} />}
      </main>
    </div>
  )
}

export default App