import { serve } from '@hono/node-server'
import { Hono } from 'hono'

const app = new Hono()

app.post('/', async (c) => {
  try {
    const { internEmail, internName, template, variables } = await c.req.json()

    let emailContent: string

    switch (template) {
      case 'welcome':
        emailContent = `
          <h2>Welcome to Intern Management System, ${internName}!</h2>
          <p>Your account has been successfully created. You can now log in and start managing interns, tasks, and submissions.</p>
          <p>Best regards,<br/>Intern Management System Team</p>
        `
        break
      case 'task-assignment':
        emailContent = `
          <h2>New Task Assigned</h2>
          <p>${internName}, you have been assigned a new task.</p>
          <p>Task: ${variables.taskTitle}</p>
          <p>Description: ${variables.taskDescription}</p>
          <p>Due Date: ${variables.dueDate}</p>
          <p>Please log in to your account to view task details and submit your work.</p>
        `
        break
      case 'submission-reminder':
        emailContent = `
          <h2>Submission Reminder</h2>
          <p>${internName}, this is a reminder about pending submissions.</p>
          <p>Please check your submissions and provide any necessary feedback.</p>
        `
        break
      case 'grade-notification':
        emailContent = `
          <h2>Grade Notification</h2>
          <p>${internName}, your submission has been graded.</p>
          <p>Grade: ${variables.grade}</p>
          <p>Feedback: ${variables.feedback}</p>
          <p>Please log in to view detailed feedback.</p>
        `
        break
      default:
        return c.text('Unknown template', 400)
    }

    // For local development, we'll log the email content
    // In production, this would integrate with SendGrid or SES
    console.log('=== EMAIL TO SEND ===')
    console.log(`To: ${internEmail}`)
    console.log(`Template: ${template}`)
    console.log(`Content:\n${emailContent}`)
    console.log('=== END EMAIL ===')

    return c.json({ success: true, message: 'Email queued successfully', content: emailContent })
  } catch (error) {
    console.error('Email sending error:', error)
    return c.json({ error: error.message }, 500)
  }
})

serve(app)