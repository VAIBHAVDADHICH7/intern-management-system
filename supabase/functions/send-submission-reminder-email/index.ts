import { serve } from '@hono/node-server'
import { Hono } from 'hono'

// Edge function for sending submission reminder emails
// Reads: internEmail, internName from request body
// Writes: JSON response with success status and email content (logged for dev)
const app = new Hono()

app.post('/', async (c) => {
  try {
    const { internEmail, internName } = await c.req.json()

    const emailContent = `
      <h2>Submission Reminder</h2>
      <p>${internName}, this is a reminder about pending submissions.</p>
      <p>Please check your submissions and provide any necessary feedback.</p>
    `

    // For local development, log the email content
    console.log('=== EMAIL TO SEND ===')
    console.log(`To: ${internEmail}`)
    console.log(`Template: submission-reminder`)
    console.log(`Content:\n${emailContent}`)
    console.log('=== END EMAIL ===')

    return c.json({ success: true, message: 'Email queued successfully', content: emailContent })
  } catch (error) {
    console.error('Email sending error:', error)
    return c.json({ error: error.message }, 500)
  }
})

serve(app)