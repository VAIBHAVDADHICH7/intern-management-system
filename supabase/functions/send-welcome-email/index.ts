import { withSupabase } from 'npm:@supabase/server@1'

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

async function dispatchEmail(to: string, subject: string, html: string) {
  const sendgridKey = Deno.env.get('SENDGRID_API_KEY')
  const fromEmail = Deno.env.get('SENDGRID_FROM_EMAIL') ?? 'no-reply@internhub.local'

  if (sendgridKey) {
    const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${sendgridKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: to }] }],
        from: { email: fromEmail, name: 'InternHub' },
        subject,
        content: [{ type: 'text/html', value: html }],
      }),
    })
    if (!res.ok) {
      const detail = await res.text()
      throw new Error(`SendGrid error (${res.status}): ${detail}`)
    }
    return 'sendgrid'
  }

  console.log('=== EMAIL QUEUED (DEV LOG) ===')
  console.log(`To: ${to}`)
  console.log(`Subject: ${subject}`)
  console.log(`HTML:\n${html}`)
  return 'logged'
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req) => {
    try {
      const body = await req.json()
      const recipient = String(body.internEmail ?? body.email ?? '').trim()
      const internName = escapeHtml(body.internName ?? body.name ?? 'Intern')
      const template = String(body.template ?? 'welcome')
      const variables = (body.variables ?? {}) as Record<string, unknown>

      if (!recipient) {
        return Response.json(
          { error: 'Recipient email is required.' },
          { status: 400 }
        )
      }

      let subject = 'Welcome to InternHub'
      let emailContent: string

      switch (template) {
        case 'welcome':
          emailContent = `
            <h2>Welcome to Intern Management System, ${internName}!</h2>
            <p>Your intern profile has been created. Sign in to view assigned tasks, log daily check-ins, and upload deliverables.</p>
            <p>Best regards,<br/>InternHub Team</p>
          `
          break
        case 'task-assignment':
          subject = `New Task Assigned: ${String(variables.taskTitle ?? 'Task')}`
          emailContent = `
            <h2>New Task Assigned</h2>
            <p>${internName}, you have been assigned a new task.</p>
            <p>Task: ${escapeHtml(variables.taskTitle)}</p>
            <p>Description: ${escapeHtml(variables.taskDescription)}</p>
            <p>Due Date: ${escapeHtml(variables.dueDate || 'Not set')}</p>
          `
          break
        case 'submission-reminder':
          subject = 'Submission Reminder'
          emailContent = `
            <h2>Submission Reminder</h2>
            <p>${internName}, this is a reminder about pending task deliverables.</p>
          `
          break
        case 'grade-notification':
          subject = 'Submission Graded'
          emailContent = `
            <h2>Grade Notification</h2>
            <p>${internName}, your submission has been reviewed.</p>
            <p>Grade: ${escapeHtml(variables.grade ?? 'Reviewed')}</p>
            <p>Feedback: ${escapeHtml(variables.feedback ?? 'No feedback provided')}</p>
          `
          break
        default:
          return Response.json({ error: 'Unknown email template' }, { status: 400 })
      }

      const mode = await dispatchEmail(recipient, subject, emailContent)
      return Response.json({
        success: true,
        mode,
        message: 'Email queued successfully',
        content: emailContent,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return Response.json({ error: message }, { status: 500 })
    }
  }),
}
