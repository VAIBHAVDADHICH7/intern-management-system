import { withSupabase } from 'npm:@supabase/server@1'

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req) => {
    try {
      const { internEmail, internName, taskTitle, taskDescription, dueDate } =
        await req.json()

      const recipient = String(internEmail ?? '').trim()
      if (!recipient) {
        return Response.json(
          { error: 'internEmail is required.' },
          { status: 400 }
        )
      }

      const emailContent = `
        <h2>New Task Assigned</h2>
        <p>${escapeHtml(internName || 'Intern')}, you have been assigned a new task.</p>
        <p><strong>Task:</strong> ${escapeHtml(taskTitle)}</p>
        <p><strong>Description:</strong> ${escapeHtml(taskDescription || 'No description')}</p>
        <p><strong>Due Date:</strong> ${escapeHtml(dueDate || 'Not set')}</p>
        <p>Please sign in to your Intern Portal to view task details and submit your deliverable.</p>
      `

      const sendgridKey = Deno.env.get('SENDGRID_API_KEY')
      const fromEmail =
        Deno.env.get('SENDGRID_FROM_EMAIL') ?? 'no-reply@internhub.local'
      let mode = 'logged'

      if (sendgridKey) {
        const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${sendgridKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            personalizations: [{ to: [{ email: recipient }] }],
            from: { email: fromEmail, name: 'InternHub' },
            subject: `New Task Assigned: ${String(taskTitle ?? 'Task')}`,
            content: [{ type: 'text/html', value: emailContent }],
          }),
        })
        if (!res.ok) {
          throw new Error(`SendGrid error (${res.status}): ${await res.text()}`)
        }
        mode = 'sendgrid'
      } else {
        console.log('=== TASK ASSIGNMENT EMAIL (DEV LOG) ===')
        console.log(`To: ${recipient}`)
        console.log(emailContent)
      }

      return Response.json({
        success: true,
        mode,
        message: 'Task assignment email queued successfully',
        content: emailContent,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return Response.json({ error: message }, { status: 500 })
    }
  }),
}
