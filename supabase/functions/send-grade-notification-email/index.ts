import { serve } from '@hono/node-server'
import { Hono } from 'hono'

// Edge function for sending grade notification emails
// Reads: internEmail, internName, grade, feedback from request body
// Writes: JSON response with success status and email content (logged for dev)
const app = new Hono()

app.post('/', async (c) => {
  try {
    const { internEmail, internName, grade, feedback } = await c.req.json()

    const emailContent = `
      <h2>Grade Notification</h2>
      <p>${internName}, your submission has been graded.</p>
      <p>Grade: ${grade}</p>
      <p>Feedback: ${feedback}</p>
      <p>Please log in to your account to view detailed feedback.</p>
    `

    // For local development, log the email content
    console.log('=== EMAIL TO SEND ===')
    console.log(`To: ${internEmail}`)
    console.log(`Template: grade-notification`)
    console.log(`Content:\n${emailContent}`)
    console.log('=== END EMAIL ===')

    return c.json({ success: true, message: 'Email queued successfully', content: emailContent })
  } catch (error) {
    console.error('Email sending error:', error)
    return c.json({ error: error.message }, 500)
  }
})

serve(app)