import { useState } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import { supabase } from '../lib/supabase'

interface LoginPageProps {
  navigate: NavigateFunction
  onLogin: () => void
  onSignup: () => void
}

export default function LoginPage({ navigate, onLogin, onSignup }: LoginPageProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')

  const handleLogin = async () => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      setMessage('Login failed: ' + error.message)
    } else {
      setMessage('Logged in successfully')
      navigate('/dashboard')
      onLogin()
    }
  }

  const handleSignup = async () => {
    const { error } = await supabase.auth.signUp({
      email,
      password: 'temporary-password-123',
    })
    if (error) {
      setMessage('Signup failed: ' + error.message)
    } else {
      setMessage('Signup successful! Check email for verification link.')
      onSignup()
    }
  }

  return (
    <div className="login-page min-h-screen flex items-center justify-center bg-gray-50">
      <div className="bg-white p-8 rounded-lg shadow-xl max-w-md w-full">
        <h2 className="text-2xl font-bold mb-6 text-center">Intern Management System</h2>

        {message && <p className="mb-4 text-red-600">{message}</p>}

        <div className="space-y-4">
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
          <div>
            <label className="block text-sm font-medium mb-2">Password</label>
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full p-2 border rounded"
              type="password"
              required
            />
          </div>
        </div>

        <div className="space-y-3 mt-6">
          <button onClick={handleLogin} className="w-full py-2 bg-blue-600 text-white rounded">
            Sign In
          </button>
          <p className="text-center text-sm">
            Don't have an account?{' '}
            <button onClick={handleSignup} className="underline text-blue-600 cursor-pointer">
              Sign Up
            </button>
          </p>
        </div>
      </div>
    </div>
  )
}