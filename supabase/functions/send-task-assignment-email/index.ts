import { serve } from '@hono/node-server'
import { Hono } from 'hono'

// Edge function for sending task assignment emails to interns
// Reads: internEmail, internName, taskTitle, taskDescription, dueDate from request body
// Writes: JSON response with success status and email content (logged for dev)
const app = new Hono()

app.post('/', async (c) => {
  try {
    const { internEmail, internName, taskTitle, taskDescription, dueDate } = await c.req.json()

    const emailContent = `
      <h2>New Task Assigned</h2>
      <p>${internName}, you have been assigned a new task.</p>
      <p>Task: ${taskTitle}</p>
      <p>Description: ${taskDescription}</p>
      <p>Due Date: ${dueDate}</p>
      <p>Please log in to your account to view task details and submit your work.</p>
    `

    // For local development, log the email content
    // In production, this would integrate with SendGrid or AWS SES
    console.log('=== EMAIL TO SEND ===')
    console.log(`To: ${internEmail}`)
    console.log(`Template: task-assignment`)
    console.log(`Content:\n${emailContent}`)
    console.log('=== END EMAIL ===')

    return c.json({ success: true, message: 'Email queued successfully', content: emailContent })
  } catch (error) {
    console.error('Email sending error:', error)
    return c.json({ error: error.message }, 500)
  }
})

serve(app)