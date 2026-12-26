import { supabase } from './supabase'

export const SUBMISSIONS_BUCKET = 'submissions'
export const STORAGE_PREFIX = 'storage://submissions/'
const MAX_FILE_BYTES = 10 * 1024 * 1024

export function isStorageDeliverable(
  filePath: string | null | undefined
): boolean {
  return Boolean(filePath && filePath.startsWith(STORAGE_PREFIX))
}

export function extractStorageObjectPath(filePath: string): string {
  return filePath.startsWith(STORAGE_PREFIX)
    ? filePath.slice(STORAGE_PREFIX.length)
    : filePath
}

export function formatDeliverableLabel(filePath: string): string {
  if (!isStorageDeliverable(filePath)) return filePath
  const objectPath = extractStorageObjectPath(filePath)
  const fileName = objectPath.split('/').pop() || objectPath
  return fileName.replace(/^\d+-/, '')
}

export async function uploadSubmissionFile(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('File must be 10 MB or smaller.')
  }

  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError || !userData.user) {
    throw new Error('Please sign in before uploading files.')
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '_')
  const objectPath = `${userData.user.id}/${Date.now()}-${safeName}`

  const { data, error } = await supabase.storage
    .from(SUBMISSIONS_BUCKET)
    .upload(objectPath, file, { upsert: false })

  if (error) throw error
  return `${STORAGE_PREFIX}${data.path}`
}

export async function getSubmissionDownloadUrl(filePath: string): Promise<string> {
  if (!isStorageDeliverable(filePath)) {
    return filePath
  }

  const objectPath = extractStorageObjectPath(filePath)
  const { data, error } = await supabase.storage
    .from(SUBMISSIONS_BUCKET)
    .createSignedUrl(objectPath, 300)

  if (error || !data?.signedUrl) {
    throw error ?? new Error('Unable to generate signed download URL.')
  }
  return data.signedUrl
}
